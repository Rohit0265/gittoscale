import { getSql } from '../services/neon.js';
import { FeedPost, FeedComment, UserProfileFeed, MediaItem, UpdateProfileInput } from './types.js';
import { extractR2KeyFromUrl, deleteFromR2 } from '../services/r2Service.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// In-memory fallbacks when Neon is offline (e.g. unit testing or network timeouts)
export const inMemPosts: any[] = [];
export const inMemLikes: { post_id: string; user_id: string }[] = [];
export const inMemDislikes: { post_id: string; user_id: string }[] = [];
export const inMemBookmarks: { post_id: string; user_id: string }[] = [];
export const inMemComments: any[] = [];
export const inMemFollows: { follower_id: string; following_id: string }[] = [];
export const inMemProfiles: Record<string, any> = {};

/**
 * Normalizes media items for a post, strictly prioritizing video to show first.
 */
function formatPostMedia(mediaUrl?: string | null, mediaType?: string | null, metadata?: any): {
  media_url: string | null;
  media_type: 'image' | 'video' | null;
  media_items: MediaItem[];
  media_metadata: any | null;
} {
  let items: MediaItem[] = [];
  if (metadata?.items && Array.isArray(metadata.items) && metadata.items.length > 0) {
    items = metadata.items.map((it: any) => ({
      ...it,
      r2Key: it.r2Key || extractR2KeyFromUrl(it.url) || null,
    }));
  } else if (mediaUrl) {
    items = [
      {
        url: mediaUrl,
        type: (mediaType as 'image' | 'video') || 'image',
        r2Key: metadata?.r2Key || extractR2KeyFromUrl(mediaUrl) || null,
      },
    ];
  }

  // Enforce: "remember if user upload any video keep it at first showing"
  items.sort((a, b) => (a.type === 'video' ? -1 : b.type === 'video' ? 1 : 0));

  const primaryR2Key = metadata?.r2Key || items[0]?.r2Key || extractR2KeyFromUrl(items[0]?.url || mediaUrl) || null;
  const enrichedMetadata = metadata
    ? {
        ...metadata,
        items,
        r2Key: metadata.r2Key || primaryR2Key,
        publicUrl: metadata.publicUrl || items[0]?.url || mediaUrl || null,
      }
    : items.length > 0
    ? { items, r2Key: primaryR2Key, publicUrl: items[0]?.url || mediaUrl || null }
    : null;

  return {
    media_url: items[0]?.url || mediaUrl || null,
    media_type: items[0]?.type || (mediaType as 'image' | 'video') || null,
    media_items: items,
    media_metadata: enrichedMetadata,
  };
}

/**
 * Normalizes username from full_name or email if not explicitly set.
 */
function deriveUsername(fullName?: string | null, email?: string | null): string {
  if (fullName && fullName.trim()) {
    const clean = fullName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (clean) return clean;
  }
  if (email && email.includes('@')) {
    const clean = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (clean) return clean;
  }
  return 'user';
}

function isDbConnectionError(err: any): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('eai_again') ||
    msg.includes('enotfound') ||
    msg.includes('etimedout') ||
    msg.includes('database_url is not set') ||
    msg.includes('neon') ||
    err.code === '42703'
  );
}

let hasEnsuredColumns = false;
export async function ensureFeedSchema(): Promise<void> {
  if (hasEnsuredColumns) return;
  try {
    const db = getSql();
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT;`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS banner_url TEXT;`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user';`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT FALSE;`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS warning_count INT DEFAULT 0;`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS warnings JSONB DEFAULT '[]'::jsonb;`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;`;
    await db`ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspension_reason TEXT;`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public';`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT true;`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS likes_count BIGINT NOT NULL DEFAULT 0;`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS dislikes_count BIGINT NOT NULL DEFAULT 0;`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS comments_count BIGINT NOT NULL DEFAULT 0;`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS views_count BIGINT DEFAULT 0;`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;`;
    await db`ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS architecture_data JSONB;`;
    await db`CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_unique ON public.profiles (LOWER(username)) WHERE username IS NOT NULL;`;
    await db`
      CREATE TABLE IF NOT EXISTS public.feed_reactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
        reaction_type TEXT NOT NULL CHECK (reaction_type IN ('like', 'dislike')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        UNIQUE(post_id, user_id)
      );
    `;
    await db`CREATE INDEX IF NOT EXISTS idx_feed_reactions_post_id ON public.feed_reactions(post_id);`;
    await db`CREATE INDEX IF NOT EXISTS idx_feed_reactions_user_id ON public.feed_reactions(user_id);`;
    await db`
      CREATE TABLE IF NOT EXISTS public.feed_post_media (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
        media_url TEXT NOT NULL,
        media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
        file_size BIGINT,
        position INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`CREATE INDEX IF NOT EXISTS idx_feed_post_media_post_pos ON public.feed_post_media(post_id, position ASC);`;
    await db`ALTER TABLE public.feed_comments ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.feed_comments(id) ON DELETE CASCADE;`;
    await db`ALTER TABLE public.feed_comments ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT false;`;
    await db`ALTER TABLE public.feed_comments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;`;
    await db`CREATE INDEX IF NOT EXISTS idx_feed_comments_parent_id ON public.feed_comments(parent_id);`;
    await db`
      CREATE TABLE IF NOT EXISTS public.feed_bookmarks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        UNIQUE(post_id, user_id)
      );
    `;
    await db`
      CREATE TABLE IF NOT EXISTS public.feed_follows (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        follower_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
        following_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        UNIQUE(follower_id, following_id)
      );
    `;
    // Seed default developer profile for local dev and testing
    await db`
      INSERT INTO public.profiles (id, full_name, username, email, avatar_url, bio, created_at, updated_at)
      VALUES (
        'usr_dev_default',
        'Local Developer',
        'dev_default',
        'developer@gittoscale.tech',
        NULL,
        'GitToScale Developer',
        timezone('utc'::text, now()),
        timezone('utc'::text, now())
      )
      ON CONFLICT (id) DO NOTHING;
    `;
    hasEnsuredColumns = true;
  } catch (err: any) {
    if (!isDbConnectionError(err)) {
      console.warn('[Feed Schema] Auto-migration check warning:', err?.message || err);
    }
  }
}

// Ensure schema columns are available asynchronously on boot
ensureFeedSchema().catch(() => {});

/**
 * Ensures a user profile exists in public.profiles to satisfy foreign key constraints.
 */
export async function ensureProfileExists(
  userId: string,
  fullName?: string | null,
  email?: string | null,
  avatarUrl?: string | null
): Promise<void> {
  if (!userId) return;
  try {
    const db = getSql();
    const existing = await db`SELECT id, full_name, email, username FROM public.profiles WHERE id::text = ${userId}::text LIMIT 1;`;
    if (existing.length === 0) {
      const resolvedEmail = email && email.trim() ? email.trim() : `${userId}@gittoscale.tech`;
      const resolvedName = fullName && fullName.trim() ? fullName.trim() : (resolvedEmail.includes('@') ? resolvedEmail.split('@')[0] : userId);
      let baseUsername = deriveUsername(resolvedName, resolvedEmail) || 'user';
      if (baseUsername.length < 3) baseUsername = `${baseUsername}dev`;
      let candidateUsername = baseUsername.slice(0, 20);

      const usernameExists = await db`SELECT id FROM public.profiles WHERE LOWER(username) = LOWER(${candidateUsername}) LIMIT 1;`;
      if (usernameExists.length > 0) {
        const suffix = crypto.randomBytes(3).toString('hex');
        candidateUsername = `${candidateUsername.slice(0, 15)}_${suffix}`;
      }

      try {
        await db`
          INSERT INTO public.profiles (id, full_name, username, email, avatar_url, bio, created_at, updated_at)
          VALUES (
            ${userId},
            ${resolvedName},
            ${candidateUsername},
            ${resolvedEmail},
            ${avatarUrl || null},
            '',
            timezone('utc'::text, now()),
            timezone('utc'::text, now())
          )
          ON CONFLICT (id) DO NOTHING;
        `;
      } catch (insertErr: any) {
        if (insertErr.code === '23505') {
          await db`
            INSERT INTO public.profiles (id, full_name, username, email, avatar_url, bio, created_at, updated_at)
            VALUES (
              ${userId},
              ${resolvedName},
              NULL,
              ${resolvedEmail},
              ${avatarUrl || null},
              '',
              timezone('utc'::text, now()),
              timezone('utc'::text, now())
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        } else {
          throw insertErr;
        }
      }
    } else {
      // Profile exists: update full_name if user provided a specific non-generic name
      const current = existing[0];
      const validName = fullName && fullName.trim() && fullName.trim() !== 'Local Developer' && fullName.trim() !== 'GitToScale Developer' ? fullName.trim() : null;
      if (validName && (current.full_name === 'Local Developer' || current.full_name === 'GitToScale Developer' || !current.full_name || current.full_name !== validName)) {
        await db`
          UPDATE public.profiles
          SET full_name = ${validName},
              updated_at = timezone('utc'::text, now())
          WHERE id::text = ${userId}::text;
        `;
      }
    }
  } catch (err: any) {
    if (!isDbConnectionError(err)) {
      console.warn('[Feed Profile] ensureProfileExists warning:', err?.message || err);
    }
  }
}

/**
 * Fetch feed posts with author profiles, like counts, comment counts, and like status.
 */
export async function getFeedPosts(
  currentUserId?: string,
  options: { limit?: number; offset?: number; filter?: 'all' | 'following' } = {}
): Promise<FeedPost[]> {
  const limit = Math.min(Math.max(Number(options.limit) || 20, 1), 50);
  const offset = Math.max(Number(options.offset) || 0, 0);
  const isFollowingFilter = options.filter === 'following';

  if (isFollowingFilter && !currentUserId) {
    return [];
  }

  try {
    const db = getSql();
    const rows = isFollowingFilter
      ? await db`
          SELECT 
            p.id,
            p.user_id,
            p.content,
            p.media_url,
            p.media_type,
            p.media_metadata,
            p.architecture_data,
            p.created_at,
            p.updated_at,
            pr.full_name as author_name,
            pr.username as author_username,
            pr.avatar_url as author_avatar,
            pr.email as author_email,
            COALESCE(l_count.count, 0)::int as like_count,
            COALESCE(c_count.count, 0)::int as comment_count,
            COALESCE(p.views_count, 0)::int as views_count,
            CASE 
              WHEN ${currentUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'like' THEN true 
              ELSE false 
            END as has_liked,
            CASE 
              WHEN ${currentUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'dislike' THEN true 
              ELSE false 
            END as has_disliked,
            CASE 
              WHEN ${currentUserId || null}::text IS NOT NULL AND user_bookmarks.id IS NOT NULL THEN true 
              ELSE false 
            END as has_bookmarked,
            true as author_is_following
          FROM public.feed_posts p
          JOIN public.profiles pr ON pr.id = p.user_id
          INNER JOIN public.feed_follows author_follow
            ON author_follow.following_id = p.user_id AND author_follow.follower_id = ${currentUserId}::text
          LEFT JOIN (
            SELECT post_id, count(*)::int as count 
            FROM public.feed_reactions 
            WHERE reaction_type = 'like'
            GROUP BY post_id
          ) l_count ON l_count.post_id = p.id
          LEFT JOIN (
            SELECT post_id, count(*)::int as count 
            FROM public.feed_comments 
            GROUP BY post_id
          ) c_count ON c_count.post_id = p.id
          LEFT JOIN public.feed_reactions user_reaction 
            ON user_reaction.post_id = p.id AND user_reaction.user_id = ${currentUserId || null}::text
          LEFT JOIN public.feed_bookmarks user_bookmarks
            ON user_bookmarks.post_id = p.id AND user_bookmarks.user_id = ${currentUserId || null}::text
          WHERE p.deleted_at IS NULL AND p.status = 'published'
          ORDER BY p.created_at DESC
          LIMIT ${limit} OFFSET ${offset};
        `
      : await db`
          SELECT 
            p.id,
            p.user_id,
            p.content,
            p.media_url,
            p.media_type,
            p.media_metadata,
            p.architecture_data,
            p.created_at,
            p.updated_at,
            pr.full_name as author_name,
            pr.username as author_username,
            pr.avatar_url as author_avatar,
            pr.email as author_email,
            COALESCE(l_count.count, 0)::int as like_count,
            COALESCE(c_count.count, 0)::int as comment_count,
            COALESCE(p.views_count, 0)::int as views_count,
            CASE 
              WHEN ${currentUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'like' THEN true 
              ELSE false 
            END as has_liked,
            CASE 
              WHEN ${currentUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'dislike' THEN true 
              ELSE false 
            END as has_disliked,
            CASE 
              WHEN ${currentUserId || null}::text IS NOT NULL AND user_bookmarks.id IS NOT NULL THEN true 
              ELSE false 
            END as has_bookmarked,
            CASE 
              WHEN ${currentUserId || null}::text IS NOT NULL AND author_follow.id IS NOT NULL THEN true 
              ELSE false 
            END as author_is_following
          FROM public.feed_posts p
          JOIN public.profiles pr ON pr.id = p.user_id
          LEFT JOIN (
            SELECT post_id, count(*)::int as count 
            FROM public.feed_reactions 
            WHERE reaction_type = 'like'
            GROUP BY post_id
          ) l_count ON l_count.post_id = p.id
          LEFT JOIN (
            SELECT post_id, count(*)::int as count 
            FROM public.feed_comments 
            GROUP BY post_id
          ) c_count ON c_count.post_id = p.id
          LEFT JOIN public.feed_reactions user_reaction 
            ON user_reaction.post_id = p.id AND user_reaction.user_id = ${currentUserId || null}::text
          LEFT JOIN public.feed_bookmarks user_bookmarks
            ON user_bookmarks.post_id = p.id AND user_bookmarks.user_id = ${currentUserId || null}::text
          LEFT JOIN public.feed_follows author_follow
            ON author_follow.following_id = p.user_id AND author_follow.follower_id = ${currentUserId || null}::text
          WHERE p.deleted_at IS NULL AND p.status = 'published' AND p.visibility = 'public'
          ORDER BY p.created_at DESC
          LIMIT ${limit} OFFSET ${offset};
        `;

    return rows.map((r: any) => {
      const media = formatPostMedia(r.media_url, r.media_type, r.media_metadata);
      return {
        id: r.id,
        user_id: r.user_id,
        content: r.content,
        media_url: media.media_url,
        media_type: media.media_type,
        media_metadata: media.media_metadata,
        media_items: media.media_items,
        architecture_data: r.architecture_data || null,
        created_at: r.created_at,
        updated_at: r.updated_at,
        author: {
          id: r.user_id,
          full_name: r.author_name || r.author_email?.split('@')[0] || 'Anonymous',
          username: r.author_username || deriveUsername(r.author_name, r.author_email),
          avatar_url: r.author_avatar || null,
          is_following: Boolean(r.author_is_following),
        },
        like_count: Number(r.like_count) || 0,
        comment_count: Number(r.comment_count) || 0,
        views_count: Number(r.views_count) || 0,
        has_liked: Boolean(r.has_liked),
        has_disliked: Boolean(r.has_disliked),
        has_bookmarked: Boolean(r.has_bookmarked),
      };
    });
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      // In-memory fallback
      let list = [...inMemPosts];
      if (isFollowingFilter) {
        if (!currentUserId) return [];
        const followedIds = new Set(
          inMemFollows.filter((f) => f.follower_id === currentUserId).map((f) => f.following_id)
        );
        list = list.filter((p) => followedIds.has(p.user_id));
      }
      const sorted = list.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      const sliced = sorted.slice(offset, offset + limit);

      return sliced.map((r) => {
        const likeCount = inMemLikes.filter((l) => l.post_id === r.id).length;
        const commentCount = inMemComments.filter((c) => c.post_id === r.id).length;
        const hasLiked = currentUserId ? inMemLikes.some((l) => l.post_id === r.id && l.user_id === currentUserId) : false;
        const hasDisliked = currentUserId ? inMemDislikes.some((d) => d.post_id === r.id && d.user_id === currentUserId) : false;
        const hasBookmarked = currentUserId ? inMemBookmarks.some((b) => b.post_id === r.id && b.user_id === currentUserId) : false;
        const isFollowingAuthor = currentUserId
          ? inMemFollows.some((f) => f.follower_id === currentUserId && f.following_id === r.user_id)
          : false;

        const media = formatPostMedia(r.media_url, r.media_type, r.media_metadata);
        return {
          id: r.id,
          user_id: r.user_id,
          content: r.content,
          media_url: media.media_url,
          media_type: media.media_type,
          media_metadata: media.media_metadata,
          media_items: media.media_items,
          architecture_data: r.architecture_data || null,
          created_at: r.created_at,
          updated_at: r.updated_at,
          author: {
            id: r.user_id,
            full_name: r.author_name || 'Anonymous',
            username: r.author_username || deriveUsername(r.author_name, r.author_email),
            avatar_url: r.author_avatar || null,
            is_following: isFollowingAuthor,
          },
          like_count: likeCount,
          comment_count: commentCount,
          views_count: Number(r.views_count) || 0,
          has_liked: hasLiked,
          has_disliked: hasDisliked,
          has_bookmarked: hasBookmarked,
        };
      });
    }
    throw err;
  }
}

/**
 * Fetch a single post by ID.
 */
export async function getPostById(postId: string, currentUserId?: string): Promise<FeedPost | null> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        p.id,
        p.user_id,
        p.content,
        p.media_url,
        p.media_type,
        p.media_metadata,
        p.architecture_data,
        p.created_at,
        p.updated_at,
        pr.full_name as author_name,
        pr.username as author_username,
        pr.avatar_url as author_avatar,
        pr.email as author_email,
        COALESCE(l_count.count, 0)::int as like_count,
        COALESCE(c_count.count, 0)::int as comment_count,
        COALESCE(p.views_count, 0)::int as views_count,
        CASE 
          WHEN ${currentUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'like' THEN true 
          ELSE false 
        END as has_liked,
        CASE 
          WHEN ${currentUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'dislike' THEN true 
          ELSE false 
        END as has_disliked,
        CASE 
          WHEN ${currentUserId || null}::text IS NOT NULL AND user_bookmarks.id IS NOT NULL THEN true 
          ELSE false 
        END as has_bookmarked
      FROM public.feed_posts p
      JOIN public.profiles pr ON pr.id = p.user_id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_reactions 
        WHERE reaction_type = 'like'
        GROUP BY post_id
      ) l_count ON l_count.post_id = p.id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_comments 
        GROUP BY post_id
      ) c_count ON c_count.post_id = p.id
      LEFT JOIN public.feed_reactions user_reaction 
        ON user_reaction.post_id = p.id AND user_reaction.user_id = ${currentUserId || null}::text
      LEFT JOIN public.feed_bookmarks user_bookmarks
        ON user_bookmarks.post_id = p.id AND user_bookmarks.user_id = ${currentUserId || null}::text
      WHERE p.id = ${postId} AND p.deleted_at IS NULL
      LIMIT 1;
    `;

    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    const media = formatPostMedia(r.media_url, r.media_type, r.media_metadata);
    return {
      id: r.id,
      user_id: r.user_id,
      content: r.content,
      media_url: media.media_url,
      media_type: media.media_type,
      media_metadata: media.media_metadata,
      media_items: media.media_items,
      architecture_data: r.architecture_data || null,
      created_at: r.created_at,
      updated_at: r.updated_at,
      author: {
        id: r.user_id,
        full_name: r.author_name || r.author_email?.split('@')[0] || 'Anonymous',
        username: r.author_username || deriveUsername(r.author_name, r.author_email),
        avatar_url: r.author_avatar || null,
      },
      like_count: Number(r.like_count) || 0,
      comment_count: Number(r.comment_count) || 0,
      views_count: Number(r.views_count) || 0,
      has_liked: Boolean(r.has_liked),
      has_disliked: Boolean(r.has_disliked),
      has_bookmarked: Boolean(r.has_bookmarked),
    };
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const found = inMemPosts.find((p) => p.id === postId);
      if (!found) return null;
      const likeCount = inMemLikes.filter((l) => l.post_id === postId).length;
      const commentCount = inMemComments.filter((c) => c.post_id === postId).length;
      const hasLiked = currentUserId ? inMemLikes.some((l) => l.post_id === postId && l.user_id === currentUserId) : false;
      const hasDisliked = currentUserId ? inMemDislikes.some((d) => d.post_id === postId && d.user_id === currentUserId) : false;
      const hasBookmarked = currentUserId ? inMemBookmarks.some((b) => b.post_id === postId && b.user_id === currentUserId) : false;

      return {
        id: found.id,
        user_id: found.user_id,
        content: found.content,
        media_url: found.media_url,
        media_type: found.media_type,
        created_at: found.created_at,
        updated_at: found.updated_at,
        author: {
          id: found.user_id,
          full_name: found.author_name || 'Anonymous',
          username: found.author_username || deriveUsername(found.author_name, found.author_email),
          avatar_url: found.author_avatar || null,
        },
        like_count: likeCount,
        comment_count: commentCount,
        views_count: Number(found.views_count) || 0,
        has_liked: hasLiked,
        has_disliked: hasDisliked,
        has_bookmarked: hasBookmarked,
      };
    }
    throw err;
  }
}

/**
 * Create a new feed post.
 */
export async function createFeedPost(data: {
  userId: string;
  content: string;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | null;
  mediaItems?: MediaItem[];
  architectureData?: any | null;
  authorName?: string;
  authorEmail?: string;
}): Promise<FeedPost> {
  // Ensure author profile exists to satisfy foreign key constraint
  await ensureProfileExists(data.userId, data.authorName, data.authorEmail);

  try {
    const db = getSql();

    // Organize items: video must always show first
    let items: MediaItem[] = [];
    if (data.mediaItems && Array.isArray(data.mediaItems) && data.mediaItems.length > 0) {
      items = data.mediaItems.map((item) => ({
        ...item,
        r2Key: item.r2Key || extractR2KeyFromUrl(item.url) || null,
      }));
    } else if (data.mediaUrl) {
      items = [
        {
          url: data.mediaUrl,
          type: data.mediaType || 'image',
          r2Key: extractR2KeyFromUrl(data.mediaUrl) || null,
        },
      ];
    }
    // "remember if user upload any video keep it at first showing"
    items.sort((a, b) => (a.type === 'video' ? -1 : b.type === 'video' ? 1 : 0));

    const primaryUrl = items[0]?.url || data.mediaUrl || null;
    const primaryType = items[0]?.type || data.mediaType || null;
    const primaryR2Key = items[0]?.r2Key || extractR2KeyFromUrl(primaryUrl) || null;

    const metadataPayload = items.length > 0
      ? { items, r2Key: primaryR2Key, publicUrl: primaryUrl }
      : null;
    const metadataJson = metadataPayload ? JSON.stringify(metadataPayload) : null;
    const archJson = data.architectureData ? JSON.stringify(data.architectureData) : null;

    let rows: any[];
    rows = await db`
      INSERT INTO public.feed_posts (
        user_id, content, media_url, media_type, media_metadata, architecture_data, created_at, updated_at
      )
      VALUES (
        ${data.userId},
        ${data.content.trim()},
        ${primaryUrl},
        ${primaryType},
        ${metadataJson}::jsonb,
        ${archJson}::jsonb,
        timezone('utc'::text, now()),
        timezone('utc'::text, now())
      )
      RETURNING id;
    `;

    const newPostId = rows[0].id;

    // Persist ordered media attachments in feed_post_media
    if (items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i] as any;
        if (!item?.url) continue;
        await db`
          INSERT INTO public.feed_post_media (post_id, media_url, media_type, file_size, position, created_at)
          VALUES (
            ${newPostId},
            ${item.url},
            ${item.type || 'image'},
            ${typeof item.fileSize === 'number' ? item.fileSize : null},
            ${i},
            timezone('utc'::text, now())
          );
        `;
      }
    }

    const post = await getPostById(newPostId, data.userId);
    if (!post) throw new Error('Failed to retrieve newly created post');
    return post;
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      let items: MediaItem[] = [];
      if (data.mediaItems && Array.isArray(data.mediaItems) && data.mediaItems.length > 0) {
        items = data.mediaItems.map((item) => ({
          ...item,
          r2Key: item.r2Key || extractR2KeyFromUrl(item.url) || null,
        }));
      } else if (data.mediaUrl) {
        items = [
          {
            url: data.mediaUrl,
            type: data.mediaType || 'image',
            r2Key: extractR2KeyFromUrl(data.mediaUrl) || null,
          },
        ];
      }
      items.sort((a, b) => (a.type === 'video' ? -1 : b.type === 'video' ? 1 : 0));

      const primaryUrl = items[0]?.url || data.mediaUrl || null;
      const primaryType = items[0]?.type || data.mediaType || null;
      const primaryR2Key = items[0]?.r2Key || extractR2KeyFromUrl(primaryUrl) || null;
      const metadataPayload = items.length > 0
        ? { items, r2Key: primaryR2Key, publicUrl: primaryUrl }
        : null;

      const newId = crypto.randomUUID();
      const now = new Date().toISOString();
      const inMem: any = {
        id: newId,
        user_id: data.userId,
        content: data.content.trim(),
        media_url: primaryUrl,
        media_type: primaryType,
        media_items: items,
        media_metadata: metadataPayload,
        architecture_data: data.architectureData || null,
        created_at: now,
        updated_at: now,
        author_name: data.authorName || 'GitToScale User',
        author_username: deriveUsername(data.authorName, data.authorEmail),
        author_email: data.authorEmail || 'user@gittoscale.tech',
        author_avatar: null,
      };
      inMemPosts.unshift(inMem);
      return {
        id: inMem.id,
        user_id: inMem.user_id,
        content: inMem.content,
        media_url: inMem.media_url,
        media_type: inMem.media_type,
        media_metadata: inMem.media_metadata,
        media_items: inMem.media_items,
        architecture_data: inMem.architecture_data || null,
        created_at: inMem.created_at,
        updated_at: inMem.updated_at,
        author: {
          id: inMem.user_id,
          full_name: inMem.author_name,
          username: inMem.author_username,
          avatar_url: inMem.author_avatar,
        },
        like_count: 0,
        comment_count: 0,
        views_count: 0,
        has_liked: false,
      };
    }
    throw err;
  }
}

/**
 * Edit a post content. Verifies ownership in query.
 */
export async function updateFeedPost(
  postId: string,
  userId: string,
  newContent: string
): Promise<FeedPost | null> {
  try {
    const db = getSql();
    const checkRows = await db`
      SELECT user_id FROM public.feed_posts WHERE id = ${postId} LIMIT 1;
    `;

    if (!checkRows || checkRows.length === 0) {
      return null; // Post not found
    }
    if (checkRows[0].user_id !== userId) {
      throw new Error('FORBIDDEN_NOT_OWNER');
    }

    await db`
      UPDATE public.feed_posts
      SET content = ${newContent.trim()}, updated_at = timezone('utc'::text, now())
      WHERE id = ${postId} AND user_id = ${userId};
    `;

    return getPostById(postId, userId);
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const found = inMemPosts.find((p) => p.id === postId);
      if (!found) return null;
      if (found.user_id !== userId) throw new Error('FORBIDDEN_NOT_OWNER');
      found.content = newContent.trim();
      found.updated_at = new Date().toISOString();
      return getPostById(postId, userId);
    }
    throw err;
  }
}

/**
 * Delete a post. Verifies ownership, purges media from Cloudflare R2 and disk,
 * and deletes post from database (cascading all comments, likes, and bookmarks).
 */
export async function deleteFeedPost(postId: string, userId: string): Promise<boolean> {
  const cleanPostMedia = async (mediaUrl?: string | null, metadata?: any) => {
    const keysToDelete = new Set<string>();

    if (metadata?.r2Key) keysToDelete.add(metadata.r2Key);
    if (metadata?.items && Array.isArray(metadata.items)) {
      for (const it of metadata.items) {
        if (it.r2Key) keysToDelete.add(it.r2Key);
        const k = extractR2KeyFromUrl(it.url);
        if (k) keysToDelete.add(k);
      }
    }
    const directKey = extractR2KeyFromUrl(mediaUrl);
    if (directKey) keysToDelete.add(directKey);

    for (const rawKey of keysToDelete) {
      if (!rawKey || typeof rawKey !== 'string') continue;
      // Strip directory traversal patterns
      const safeKey = path.basename(rawKey);

      deleteFromR2(rawKey).catch((err) => {
        console.warn(`[Feed Delete] Failed to delete object from R2 (${rawKey}):`, err?.message || err);
      });

      // Also remove local file if present on disk within uploads folder strictly
      try {
        const uploadsDir = path.resolve(process.cwd(), 'uploads');
        const localPath = path.resolve(uploadsDir, safeKey);
        if (localPath.startsWith(uploadsDir) && fs.existsSync(localPath)) {
          await fs.promises.unlink(localPath).catch(() => {});
        }
      } catch {}
    }
  };

  try {
    const db = getSql();
    const checkRows = await db`
      SELECT user_id, media_url, media_metadata FROM public.feed_posts WHERE id = ${postId} LIMIT 1;
    `;

    if (!checkRows || checkRows.length === 0) {
      return false; // Not found
    }
    if (checkRows[0].user_id !== userId) {
      throw new Error('FORBIDDEN_NOT_OWNER');
    }

    // 1. Purge media from Cloudflare R2 and local disk
    await cleanPostMedia(checkRows[0].media_url, checkRows[0].media_metadata);

    // 2. Soft-delete post row in PostgreSQL (Neon)
    await db`
      UPDATE public.feed_posts
      SET deleted_at = timezone('utc'::text, now()),
          updated_at = timezone('utc'::text, now())
      WHERE id = ${postId} AND user_id = ${userId} AND deleted_at IS NULL;
    `;
    return true;
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const idx = inMemPosts.findIndex((p) => p.id === postId);
      if (idx === -1) return false;
      if (inMemPosts[idx].user_id !== userId) throw new Error('FORBIDDEN_NOT_OWNER');

      const post = inMemPosts[idx];
      await cleanPostMedia(post.media_url, post.media_metadata);
      inMemPosts.splice(idx, 1);
      return true;
    }
    throw err;
  }
}

/**
 * Toggle like for a post. Returns whether it is currently liked and updated count.
 */
export async function toggleFeedLike(postId: string, userId: string): Promise<{ liked: boolean; count: number }> {
  await ensureProfileExists(userId);
  try {
    const db = getSql();

    // Check if post exists and is active
    const postCheck = await db`SELECT id FROM public.feed_posts WHERE id = ${postId} AND deleted_at IS NULL LIMIT 1;`;
    if (!postCheck || postCheck.length === 0) {
      throw new Error('POST_NOT_FOUND');
    }

    const existingReaction = await db`
      SELECT id, reaction_type FROM public.feed_reactions WHERE post_id = ${postId} AND user_id = ${userId} LIMIT 1;
    `;

    let liked = false;
    if (existingReaction && existingReaction.length > 0 && existingReaction[0].reaction_type === 'like') {
      await db`
        DELETE FROM public.feed_reactions WHERE post_id = ${postId} AND user_id = ${userId};
      `;
      liked = false;
    } else {
      await db`
        INSERT INTO public.feed_reactions (post_id, user_id, reaction_type, created_at)
        VALUES (${postId}, ${userId}, 'like', timezone('utc'::text, now()))
        ON CONFLICT (post_id, user_id) DO UPDATE SET reaction_type = 'like', created_at = timezone('utc'::text, now());
      `;
      liked = true;
    }

    const countsResult = await db`
      SELECT
        COUNT(*) FILTER (WHERE reaction_type = 'like')::int AS likes_count,
        COUNT(*) FILTER (WHERE reaction_type = 'dislike')::int AS dislikes_count
      FROM public.feed_reactions
      WHERE post_id = ${postId};
    `;
    const count = Number(countsResult[0]?.likes_count) || 0;
    const dislikesCount = Number(countsResult[0]?.dislikes_count) || 0;

    await db`
      UPDATE public.feed_posts
      SET likes_count = ${count}, dislikes_count = ${dislikesCount}
      WHERE id = ${postId};
    `;

    return { liked, count };
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const postExists = inMemPosts.some((p) => p.id === postId);
      if (!postExists) throw new Error('POST_NOT_FOUND');

      const idx = inMemLikes.findIndex((l) => l.post_id === postId && l.user_id === userId);
      let liked = false;
      if (idx !== -1) {
        inMemLikes.splice(idx, 1);
        liked = false;
      } else {
        inMemLikes.push({ post_id: postId, user_id: userId });
        liked = true;
        const disIdx = inMemDislikes.findIndex((d) => d.post_id === postId && d.user_id === userId);
        if (disIdx !== -1) inMemDislikes.splice(disIdx, 1);
      }
      const count = inMemLikes.filter((l) => l.post_id === postId).length;
      return { liked, count };
    }
    throw err;
  }
}

/**
 * Toggle dislike for a post. Returns whether it is currently disliked.
 */
export async function toggleFeedDislike(postId: string, userId: string): Promise<{ disliked: boolean }> {
  await ensureProfileExists(userId);
  try {
    const db = getSql();

    const postCheck = await db`SELECT id FROM public.feed_posts WHERE id = ${postId} AND deleted_at IS NULL LIMIT 1;`;
    if (!postCheck || postCheck.length === 0) {
      throw new Error('POST_NOT_FOUND');
    }

    const existingReaction = await db`
      SELECT id, reaction_type FROM public.feed_reactions WHERE post_id = ${postId} AND user_id = ${userId} LIMIT 1;
    `;

    let disliked = false;
    if (existingReaction && existingReaction.length > 0 && existingReaction[0].reaction_type === 'dislike') {
      await db`
        DELETE FROM public.feed_reactions WHERE post_id = ${postId} AND user_id = ${userId};
      `;
      disliked = false;
    } else {
      await db`
        INSERT INTO public.feed_reactions (post_id, user_id, reaction_type, created_at)
        VALUES (${postId}, ${userId}, 'dislike', timezone('utc'::text, now()))
        ON CONFLICT (post_id, user_id) DO UPDATE SET reaction_type = 'dislike', created_at = timezone('utc'::text, now());
      `;
      disliked = true;
    }

    const countsResult = await db`
      SELECT
        COUNT(*) FILTER (WHERE reaction_type = 'like')::int AS likes_count,
        COUNT(*) FILTER (WHERE reaction_type = 'dislike')::int AS dislikes_count
      FROM public.feed_reactions
      WHERE post_id = ${postId};
    `;
    await db`
      UPDATE public.feed_posts
      SET likes_count = ${Number(countsResult[0]?.likes_count) || 0},
          dislikes_count = ${Number(countsResult[0]?.dislikes_count) || 0}
      WHERE id = ${postId};
    `;

    return { disliked };
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const postExists = inMemPosts.some((p) => p.id === postId);
      if (!postExists) throw new Error('POST_NOT_FOUND');

      const idx = inMemDislikes.findIndex((d) => d.post_id === postId && d.user_id === userId);
      let disliked = false;
      if (idx !== -1) {
        inMemDislikes.splice(idx, 1);
        disliked = false;
      } else {
        inMemDislikes.push({ post_id: postId, user_id: userId });
        disliked = true;
        const likeIdx = inMemLikes.findIndex((l) => l.post_id === postId && l.user_id === userId);
        if (likeIdx !== -1) inMemLikes.splice(likeIdx, 1);
      }
      return { disliked };
    }
    throw err;
  }
}

/**
 * Toggle bookmark/save for a post. Returns whether it is currently bookmarked.
 */
export async function toggleFeedBookmark(postId: string, userId: string): Promise<{ bookmarked: boolean }> {
  await ensureProfileExists(userId);
  try {
    const db = getSql();

    const postCheck = await db`SELECT id FROM public.feed_posts WHERE id = ${postId} LIMIT 1;`;
    if (!postCheck || postCheck.length === 0) {
      throw new Error('POST_NOT_FOUND');
    }

    const existingBookmark = await db`
      SELECT id FROM public.feed_bookmarks WHERE post_id = ${postId} AND user_id = ${userId} LIMIT 1;
    `;

    let bookmarked = false;
    if (existingBookmark && existingBookmark.length > 0) {
      await db`
        DELETE FROM public.feed_bookmarks WHERE post_id = ${postId} AND user_id = ${userId};
      `;
      bookmarked = false;
    } else {
      await db`
        INSERT INTO public.feed_bookmarks (post_id, user_id, created_at)
        VALUES (${postId}, ${userId}, timezone('utc'::text, now()))
        ON CONFLICT (post_id, user_id) DO NOTHING;
      `;
      bookmarked = true;
    }

    return { bookmarked };
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const postExists = inMemPosts.some((p) => p.id === postId);
      if (!postExists) throw new Error('POST_NOT_FOUND');

      const idx = inMemBookmarks.findIndex((b) => b.post_id === postId && b.user_id === userId);
      let bookmarked = false;
      if (idx !== -1) {
        inMemBookmarks.splice(idx, 1);
        bookmarked = false;
      } else {
        inMemBookmarks.push({ post_id: postId, user_id: userId });
        bookmarked = true;
      }
      return { bookmarked };
    }
    throw err;
  }
}

/**
 * Increment view count for a post.
 */
export async function incrementPostView(postId: string): Promise<number> {
  try {
    const db = getSql();
    const rows = await db`
      UPDATE public.feed_posts
      SET views_count = COALESCE(views_count, 0) + 1
      WHERE id = ${postId}
      RETURNING COALESCE(views_count, 0)::int as views_count;
    `;
    if (rows && rows.length > 0) {
      return Number(rows[0].views_count) || 1;
    }
  } catch (err: any) {
    if (!isDbConnectionError(err)) {
      console.warn('[feedService] incrementPostView error:', err?.message || err);
    }
  }

  // In-memory fallback
  const found = inMemPosts.find((p) => p.id === postId);
  if (found) {
    found.views_count = (found.views_count || 0) + 1;
    return found.views_count;
  }
  return 1;
}

/**
 * Get comments for a post.
 */
export async function getPostComments(postId: string): Promise<FeedComment[]> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        c.id,
        c.post_id,
        c.user_id,
        c.content,
        c.parent_id,
        COALESCE(c.depth, 0)::int as depth,
        COALESCE(c.is_edited, false) as is_edited,
        c.created_at,
        c.updated_at,
        pr.full_name as author_name,
        pr.username as author_username,
        pr.avatar_url as author_avatar,
        pr.email as author_email
      FROM public.feed_comments c
      JOIN public.profiles pr ON pr.id = c.user_id
      WHERE c.post_id = ${postId} AND c.deleted_at IS NULL
      ORDER BY c.created_at ASC;
    `;

    return rows.map((r: any) => ({
      id: r.id,
      post_id: r.post_id,
      user_id: r.user_id,
      content: r.content,
      parent_id: r.parent_id || null,
      depth: typeof r.depth === 'number' ? r.depth : 0,
      created_at: r.created_at,
      updated_at: r.updated_at,
      author: {
        id: r.user_id,
        full_name: r.author_name || r.author_email?.split('@')[0] || 'Anonymous',
        username: r.author_username || deriveUsername(r.author_name, r.author_email),
        avatar_url: r.author_avatar || null,
      },
    }));
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      return inMemComments
        .filter((c) => c.post_id === postId)
        .map((c) => ({
          id: c.id,
          post_id: c.post_id,
          user_id: c.user_id,
          content: c.content,
          parent_id: c.parent_id || null,
          depth: c.depth ?? 0,
          created_at: c.created_at,
          updated_at: c.updated_at,
          author: {
            id: c.user_id,
            full_name: c.author_name || 'Anonymous',
            username: c.author_username || deriveUsername(c.author_name, c.author_email),
            avatar_url: c.author_avatar || null,
          },
        }));
    }
    throw err;
  }
}

/**
 * Add a comment to a post.
 */
export async function addPostComment(data: {
  postId: string;
  userId: string;
  content: string;
  parentId?: string | null;
  authorName?: string;
  authorEmail?: string;
}): Promise<FeedComment> {
  await ensureProfileExists(data.userId, data.authorName, data.authorEmail);
  try {
    const db = getSql();

    // Check post exists, is not soft-deleted, and has comments enabled
    const postCheck = await db`
      SELECT id, comments_enabled FROM public.feed_posts
      WHERE id = ${data.postId} AND deleted_at IS NULL LIMIT 1;
    `;
    if (!postCheck || postCheck.length === 0) {
      throw new Error('POST_NOT_FOUND');
    }
    if (postCheck[0].comments_enabled === false) {
      throw new Error('COMMENTS_DISABLED');
    }

    let parentId: string | null = data.parentId || null;
    let depth = 0;

    if (parentId) {
      const parentRow = await db`SELECT id, parent_id, depth FROM public.feed_comments WHERE id = ${parentId} LIMIT 1;`;
      if (parentRow && parentRow.length > 0) {
        const p = parentRow[0];
        const pDepth = typeof p.depth === 'number' ? p.depth : 0;
        // Limit of max 3 tree conversation (0, 1, 2) like YouTube
        if (pDepth >= 2) {
          depth = 2;
          parentId = p.id;
        } else {
          depth = pDepth + 1;
          parentId = p.id;
        }
      } else {
        parentId = null;
        depth = 0;
      }
    }

    const insertRows = await db`
      INSERT INTO public.feed_comments (post_id, user_id, content, parent_id, depth, created_at, updated_at)
      VALUES (
        ${data.postId},
        ${data.userId},
        ${data.content.trim()},
        ${parentId},
        ${depth},
        timezone('utc'::text, now()),
        timezone('utc'::text, now())
      )
      RETURNING id;
    `;

    const newCommentId = insertRows[0].id;
    await db`
      UPDATE public.feed_posts
      SET comments_count = (SELECT COUNT(*) FROM public.feed_comments WHERE post_id = ${data.postId} AND deleted_at IS NULL)
      WHERE id = ${data.postId};
    `;

    const row = await db`
      SELECT 
        c.id,
        c.post_id,
        c.user_id,
        c.content,
        c.parent_id,
        COALESCE(c.depth, 0)::int as depth,
        c.created_at,
        c.updated_at,
        pr.full_name as author_name,
        pr.username as author_username,
        pr.avatar_url as author_avatar,
        pr.email as author_email
      FROM public.feed_comments c
      JOIN public.profiles pr ON pr.id = c.user_id
      WHERE c.id = ${newCommentId}
      LIMIT 1;
    `;

    const r = row[0];
    return {
      id: r.id,
      post_id: r.post_id,
      user_id: r.user_id,
      content: r.content,
      parent_id: r.parent_id || null,
      depth: typeof r.depth === 'number' ? r.depth : 0,
      created_at: r.created_at,
      updated_at: r.updated_at,
      author: {
        id: r.user_id,
        full_name: r.author_name || r.author_email?.split('@')[0] || 'Anonymous',
        username: r.author_username || deriveUsername(r.author_name, r.author_email),
        avatar_url: r.author_avatar || null,
      },
    };
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const postExists = inMemPosts.some((p) => p.id === data.postId);
      if (!postExists) throw new Error('POST_NOT_FOUND');

      let parentId: string | null = data.parentId || null;
      let depth = 0;
      if (parentId) {
        const parent = inMemComments.find((c) => c.id === parentId);
        if (parent) {
          const pDepth = parent.depth ?? 0;
          depth = Math.min(pDepth + 1, 2);
        } else {
          parentId = null;
        }
      }

      const newId = crypto.randomUUID();
      const now = new Date().toISOString();
      const inMem: any = {
        id: newId,
        post_id: data.postId,
        user_id: data.userId,
        content: data.content.trim(),
        parent_id: parentId,
        depth: depth,
        created_at: now,
        updated_at: now,
        author_name: data.authorName || 'Commenter',
        author_username: deriveUsername(data.authorName, data.authorEmail),
        author_email: data.authorEmail || 'user@gittoscale.tech',
        author_avatar: null,
      };
      inMemComments.push(inMem);

      return {
        id: inMem.id,
        post_id: inMem.post_id,
        user_id: inMem.user_id,
        content: inMem.content,
        parent_id: inMem.parent_id,
        depth: inMem.depth,
        created_at: inMem.created_at,
        updated_at: inMem.updated_at,
        author: {
          id: inMem.user_id,
          full_name: inMem.author_name,
          username: inMem.author_username,
          avatar_url: inMem.author_avatar,
        },
      };
    }
    throw err;
  }
}

/**
 * Delete a comment. Verifies ownership.
 */
export async function deletePostComment(commentId: string, userId: string): Promise<boolean> {
  try {
    const db = getSql();
    const check = await db`
      SELECT user_id, post_id FROM public.feed_comments
      WHERE id = ${commentId} AND deleted_at IS NULL LIMIT 1;
    `;
    if (!check || check.length === 0) return false;
    if (check[0].user_id !== userId) throw new Error('FORBIDDEN_NOT_OWNER');

    await db`
      UPDATE public.feed_comments
      SET deleted_at = timezone('utc'::text, now()),
          updated_at = timezone('utc'::text, now())
      WHERE id = ${commentId} AND user_id = ${userId} AND deleted_at IS NULL;
    `;
    await db`
      UPDATE public.feed_posts
      SET comments_count = (SELECT COUNT(*) FROM public.feed_comments WHERE post_id = ${check[0].post_id} AND deleted_at IS NULL)
      WHERE id = ${check[0].post_id};
    `;
    return true;
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const idx = inMemComments.findIndex((c) => c.id === commentId);
      if (idx === -1) return false;
      if (inMemComments[idx].user_id !== userId) throw new Error('FORBIDDEN_NOT_OWNER');
      inMemComments.splice(idx, 1);
      return true;
    }
    throw err;
  }
}

/**
 * Get user profile for feed and social stats.
 */
export async function getUserFeedProfile(
  targetUserId: string,
  viewerUserId?: string
): Promise<UserProfileFeed | null> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        p.id,
        p.full_name,
        p.username,
        p.email,
        p.avatar_url,
        p.banner_url,
        p.bio,
        COALESCE(p.is_admin, false) as is_admin,
        COALESCE(p.role, 'user') as role,
        COALESCE(p.is_suspended, false) as is_suspended,
        COALESCE(p.warning_count, 0)::int as warning_count,
        COALESCE(p.warnings, '[]'::jsonb) as warnings,
        p.suspended_at,
        p.suspension_reason,
        COALESCE(followers.count, 0)::int as followers_count,
        COALESCE(following.count, 0)::int as following_count,
        COALESCE(posts.count, 0)::int as posts_count,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_follow.id IS NOT NULL THEN true 
          ELSE false 
        END as is_following
      FROM public.profiles p
      LEFT JOIN (
        SELECT following_id, count(*)::int as count 
        FROM public.feed_follows 
        GROUP BY following_id
      ) followers ON followers.following_id = p.id
      LEFT JOIN (
        SELECT follower_id, count(*)::int as count 
        FROM public.feed_follows 
        GROUP BY follower_id
      ) following ON following.follower_id = p.id
      LEFT JOIN (
        SELECT user_id, count(*)::int as count 
        FROM public.feed_posts 
        GROUP BY user_id
      ) posts ON posts.user_id = p.id
      LEFT JOIN public.feed_follows user_follow 
        ON user_follow.following_id = p.id AND user_follow.follower_id = ${viewerUserId || null}::text
      WHERE p.id = ${targetUserId}
      LIMIT 1;
    `;

    if (!rows || rows.length === 0) return null;
    const r = rows[0];

    const adminEmails = (process.env.ADMIN_EMAILS || 'rohitmathur00981@gmail.com')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const emailLower = (r.email || '').trim().toLowerCase();
    const isSuper = Boolean(r.is_admin) || r.role === 'admin' || adminEmails.includes(emailLower);

    return {
      id: r.id,
      full_name: r.full_name || r.email?.split('@')[0] || 'GitToScale User',
      username: r.username || deriveUsername(r.full_name, r.email),
      email: r.email,
      avatar_url: r.avatar_url || null,
      banner_url: r.banner_url || null,
      bio: r.bio || '',
      followers_count: Number(r.followers_count) || 0,
      following_count: Number(r.following_count) || 0,
      posts_count: Number(r.posts_count) || 0,
      is_following: Boolean(r.is_following),
      is_owner: viewerUserId ? viewerUserId === r.id : false,
      is_admin: isSuper,
      role: isSuper ? 'admin' : (r.role || 'user'),
      is_suspended: Boolean(r.is_suspended) || Number(r.warning_count) >= 3,
      warning_count: Number(r.warning_count) || 0,
      warnings: Array.isArray(r.warnings) ? r.warnings : [],
      suspended_at: r.suspended_at || null,
      suspension_reason: r.suspension_reason || null,
    };
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const followersCount = inMemFollows.filter((f) => f.following_id === targetUserId).length;
      const followingCount = inMemFollows.filter((f) => f.follower_id === targetUserId).length;
      const postsCount = inMemPosts.filter((p) => p.user_id === targetUserId).length;
      const isFollowing = viewerUserId ? inMemFollows.some((f) => f.follower_id === viewerUserId && f.following_id === targetUserId) : false;
      const inMem = inMemProfiles[targetUserId] || {};

      const adminEmails = (process.env.ADMIN_EMAILS || 'rohitmathur00981@gmail.com')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      const isSuper = Boolean(inMem.is_admin) || inMem.role === 'admin' || (inMem.email && adminEmails.includes(inMem.email.toLowerCase()));

      return {
        id: targetUserId,
        full_name: inMem.full_name || 'Mock Architect',
        username: inMem.username || 'mock_architect',
        email: inMem.email || 'user@gittoscale.tech',
        avatar_url: inMem.avatar_url !== undefined ? inMem.avatar_url : null,
        banner_url: inMem.banner_url !== undefined ? inMem.banner_url : null,
        bio: inMem.bio !== undefined ? inMem.bio : 'Distributed systems architect',
        followers_count: followersCount,
        following_count: followingCount,
        posts_count: postsCount,
        is_following: isFollowing,
        is_owner: viewerUserId ? viewerUserId === targetUserId : false,
        is_admin: isSuper,
        role: isSuper ? 'admin' : (inMem.role || 'user'),
        is_suspended: Boolean(inMem.is_suspended) || Number(inMem.warning_count) >= 3,
        warning_count: Number(inMem.warning_count) || 0,
        warnings: inMem.warnings || [],
        suspended_at: inMem.suspended_at || null,
        suspension_reason: inMem.suspension_reason || null,
      };
    }
    throw err;
  }
}

/**
 * Update user profile details (name, username, bio, avatar, banner).
 * Enforces strict username uniqueness case-insensitively across all users.
 */
export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
  userEmail?: string
): Promise<UserProfileFeed> {
  const cleanUsername = input.username !== undefined ? input.username.trim().toLowerCase() : undefined;

  // Validate username format if supplied
  if (cleanUsername !== undefined) {
    if (cleanUsername.length < 3 || cleanUsername.length > 30 || !/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
      const err: any = new Error('Username must be 3-30 characters long and can only contain letters, numbers, and underscores.');
      err.code = 'INVALID_USERNAME';
      err.status = 400;
      throw err;
    }
  }

  const cleanFullName = input.full_name !== undefined ? input.full_name.trim().slice(0, 100) : undefined;
  const cleanBio = input.bio !== undefined ? input.bio.trim().slice(0, 500) : undefined;

  try {
    const db = getSql();

    // 1. Enforce unique username check (case-insensitive)
    if (cleanUsername) {
      const conflictRows = await db`
        SELECT id FROM public.profiles 
        WHERE LOWER(username) = LOWER(${cleanUsername}) 
          AND id::text != ${userId}::text 
        LIMIT 1;
      `;
      if (conflictRows && conflictRows.length > 0) {
        const err: any = new Error('This username is already taken. Please choose another username.');
        err.code = 'USERNAME_TAKEN';
        err.status = 409;
        throw err;
      }
    }

    // 2. Fetch existing profile to preserve any unprovided fields
    const existing = await db`
      SELECT id, full_name, username, email, avatar_url, banner_url, bio
      FROM public.profiles
      WHERE id::text = ${userId}::text
      LIMIT 1;
    `;

    const existingRow = existing && existing.length > 0 ? existing[0] : null;
    const finalFullName = cleanFullName !== undefined ? cleanFullName : (existingRow?.full_name || '');
    const finalUsername = cleanUsername !== undefined ? (cleanUsername || null) : (existingRow?.username || null);
    const finalBio = cleanBio !== undefined ? cleanBio : (existingRow?.bio || '');
    const finalAvatar = input.avatar_url !== undefined ? (input.avatar_url || null) : (existingRow?.avatar_url || null);
    const finalBanner = input.banner_url !== undefined ? (input.banner_url || null) : (existingRow?.banner_url || null);
    const finalEmail = userEmail || existingRow?.email || '';

    if (existingRow) {
      // Update existing record directly
      await db`
        UPDATE public.profiles
        SET
          full_name = ${finalFullName},
          username = ${finalUsername},
          bio = ${finalBio},
          avatar_url = ${finalAvatar},
          banner_url = ${finalBanner},
          email = CASE WHEN ${Boolean(finalEmail)} THEN ${finalEmail} ELSE email END,
          updated_at = timezone('utc'::text, now())
        WHERE id::text = ${userId}::text;
      `;
    } else {
      // Insert new profile
      await db`
        INSERT INTO public.profiles (id, full_name, username, email, avatar_url, banner_url, bio, created_at, updated_at)
        VALUES (
          ${userId},
          ${finalFullName},
          ${finalUsername},
          ${finalEmail},
          ${finalAvatar},
          ${finalBanner},
          ${finalBio},
          timezone('utc'::text, now()),
          timezone('utc'::text, now())
        );
      `;
    }

    // Keep in-memory caches in sync
    inMemProfiles[userId] = {
      id: userId,
      full_name: finalFullName,
      username: finalUsername || deriveUsername(finalFullName, finalEmail),
      email: finalEmail,
      avatar_url: finalAvatar,
      banner_url: finalBanner,
      bio: finalBio,
    };

    for (const p of inMemPosts) {
      if (String(p.user_id) === String(userId)) {
        p.author_name = finalFullName;
        p.author_username = finalUsername || p.author_username;
        p.author_avatar = finalAvatar;
      }
    }

    const updated = await getUserFeedProfile(userId, userId);
    if (!updated) {
      throw new Error('Failed to retrieve updated profile');
    }
    return updated;
  } catch (err: any) {
    if (err.code === 'USERNAME_TAKEN' || err.code === 'INVALID_USERNAME') {
      throw err;
    }

    if (isDbConnectionError(err)) {
      // In-memory fallback
      if (cleanUsername) {
        const conflict = Object.entries(inMemProfiles).find(
          ([id, p]) => id !== userId && p.username?.toLowerCase() === cleanUsername
        );
        if (conflict) {
          const conflictErr: any = new Error('This username is already taken. Please choose another username.');
          conflictErr.code = 'USERNAME_TAKEN';
          conflictErr.status = 409;
          throw conflictErr;
        }
      }

      const prev = inMemProfiles[userId] || {
        id: userId,
        full_name: 'Mock Architect',
        username: 'mock_architect',
        email: userEmail || 'user@gittoscale.tech',
        avatar_url: null,
        banner_url: null,
        bio: 'Distributed systems architect',
      };

      inMemProfiles[userId] = {
        ...prev,
        full_name: cleanFullName !== undefined ? cleanFullName : prev.full_name,
        username: cleanUsername !== undefined ? cleanUsername : prev.username,
        bio: cleanBio !== undefined ? cleanBio : prev.bio,
        avatar_url: input.avatar_url !== undefined ? input.avatar_url : prev.avatar_url,
        banner_url: input.banner_url !== undefined ? input.banner_url : prev.banner_url,
      };

      for (const p of inMemPosts) {
        if (String(p.user_id) === String(userId)) {
          if (cleanFullName !== undefined) p.author_name = cleanFullName;
          if (cleanUsername !== undefined) p.author_username = cleanUsername;
          if (input.avatar_url !== undefined) p.author_avatar = input.avatar_url;
        }
      }

      const updated = await getUserFeedProfile(userId, userId);
      return updated!;
    }

    throw err;
  }
}

/**
 * Get all posts created by a specific user.
 */
export async function getUserPosts(
  targetUserId: string,
  viewerUserId?: string
): Promise<FeedPost[]> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        p.id,
        p.user_id,
        p.content,
        p.media_url,
        p.media_type,
        p.media_metadata,
        p.architecture_data,
        p.created_at,
        p.updated_at,
        pr.full_name as author_name,
        pr.username as author_username,
        pr.avatar_url as author_avatar,
        pr.email as author_email,
        COALESCE(l_count.count, 0)::int as like_count,
        COALESCE(c_count.count, 0)::int as comment_count,
        COALESCE(p.views_count, 0)::int as views_count,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'like' THEN true 
          ELSE false 
        END as has_liked,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'dislike' THEN true 
          ELSE false 
        END as has_disliked,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_bookmarks.id IS NOT NULL THEN true 
          ELSE false 
        END as has_bookmarked
      FROM public.feed_posts p
      JOIN public.profiles pr ON pr.id = p.user_id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_reactions 
        WHERE reaction_type = 'like'
        GROUP BY post_id
      ) l_count ON l_count.post_id = p.id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_comments 
        GROUP BY post_id
      ) c_count ON c_count.post_id = p.id
      LEFT JOIN public.feed_reactions user_reaction 
        ON user_reaction.post_id = p.id AND user_reaction.user_id = ${viewerUserId || null}::text
      LEFT JOIN public.feed_bookmarks user_bookmarks 
        ON user_bookmarks.post_id = p.id AND user_bookmarks.user_id = ${viewerUserId || null}::text
      WHERE p.user_id = ${targetUserId} AND p.deleted_at IS NULL
      ORDER BY p.created_at DESC;
    `;

    return rows.map((r: any) => {
      const media = formatPostMedia(r.media_url, r.media_type, r.media_metadata);
      return {
        id: r.id,
        user_id: r.user_id,
        content: r.content,
        media_url: media.media_url,
        media_type: media.media_type,
        media_metadata: media.media_metadata,
        media_items: media.media_items,
        architecture_data: r.architecture_data || null,
        created_at: r.created_at,
        updated_at: r.updated_at,
        author: {
          id: r.user_id,
          full_name: r.author_name || r.author_email?.split('@')[0] || 'Anonymous',
          username: r.author_username || deriveUsername(r.author_name, r.author_email),
          avatar_url: r.author_avatar || null,
        },
        like_count: Number(r.like_count) || 0,
        comment_count: Number(r.comment_count) || 0,
        views_count: Number(r.views_count) || 0,
        has_liked: Boolean(r.has_liked),
        has_disliked: Boolean(r.has_disliked),
        has_bookmarked: Boolean(r.has_bookmarked),
      };
    });
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      return inMemPosts
        .filter((p) => p.user_id === targetUserId)
        .map((p) => ({
          id: p.id,
          user_id: p.user_id,
          content: p.content,
          media_url: p.media_url,
          media_type: p.media_type,
          created_at: p.created_at,
          updated_at: p.updated_at,
          author: {
            id: p.user_id,
            full_name: p.author_name || 'Anonymous',
            username: p.author_username || deriveUsername(p.author_name, p.author_email),
            avatar_url: p.author_avatar || null,
          },
          like_count: inMemLikes.filter((l) => l.post_id === p.id).length,
          comment_count: inMemComments.filter((c) => c.post_id === p.id).length,
          views_count: Number(p.views_count) || 0,
          has_liked: viewerUserId ? inMemLikes.some((l) => l.post_id === p.id && l.user_id === viewerUserId) : false,
          has_disliked: viewerUserId ? inMemDislikes.some((d) => d.post_id === p.id && d.user_id === viewerUserId) : false,
          has_bookmarked: viewerUserId ? inMemBookmarks.some((b) => b.post_id === p.id && b.user_id === viewerUserId) : false,
        }));
    }
    throw err;
  }
}

/**
 * Get all posts liked by a user.
 */
export async function getUserLikedPosts(
  targetUserId: string,
  viewerUserId?: string
): Promise<FeedPost[]> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        p.id,
        p.user_id,
        p.content,
        p.media_url,
        p.media_type,
        p.media_metadata,
        p.architecture_data,
        p.created_at,
        p.updated_at,
        pr.full_name as author_name,
        pr.username as author_username,
        pr.avatar_url as author_avatar,
        pr.email as author_email,
        COALESCE(l_count.count, 0)::int as like_count,
        COALESCE(c_count.count, 0)::int as comment_count,
        COALESCE(p.views_count, 0)::int as views_count,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'like' THEN true 
          ELSE false 
        END as has_liked,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'dislike' THEN true 
          ELSE false 
        END as has_disliked,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_bookmarks.id IS NOT NULL THEN true 
          ELSE false 
        END as has_bookmarked
      FROM public.feed_reactions ul
      JOIN public.feed_posts p ON p.id = ul.post_id
      JOIN public.profiles pr ON pr.id = p.user_id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_reactions 
        WHERE reaction_type = 'like'
        GROUP BY post_id
      ) l_count ON l_count.post_id = p.id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_comments 
        GROUP BY post_id
      ) c_count ON c_count.post_id = p.id
      LEFT JOIN public.feed_reactions user_reaction 
        ON user_reaction.post_id = p.id AND user_reaction.user_id = ${viewerUserId || null}::text
      LEFT JOIN public.feed_bookmarks user_bookmarks 
        ON user_bookmarks.post_id = p.id AND user_bookmarks.user_id = ${viewerUserId || null}::text
      WHERE ul.user_id = ${targetUserId} AND ul.reaction_type = 'like' AND p.deleted_at IS NULL
      ORDER BY ul.created_at DESC;
    `;

    return rows.map((r: any) => {
      const media = formatPostMedia(r.media_url, r.media_type, r.media_metadata);
      return {
        id: r.id,
        user_id: r.user_id,
        content: r.content,
        media_url: media.media_url,
        media_type: media.media_type,
        media_metadata: media.media_metadata,
        media_items: media.media_items,
        architecture_data: r.architecture_data || null,
        created_at: r.created_at,
        updated_at: r.updated_at,
        author: {
          id: r.user_id,
          full_name: r.author_name || r.author_email?.split('@')[0] || 'Anonymous',
          username: r.author_username || deriveUsername(r.author_name, r.author_email),
          avatar_url: r.author_avatar || null,
        },
        like_count: Number(r.like_count) || 0,
        comment_count: Number(r.comment_count) || 0,
        views_count: Number(r.views_count) || 0,
        has_liked: Boolean(r.has_liked),
        has_disliked: Boolean(r.has_disliked),
        has_bookmarked: Boolean(r.has_bookmarked),
      };
    });
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const likedPostIds = inMemLikes.filter((l) => l.user_id === targetUserId).map((l) => l.post_id);
      return inMemPosts
        .filter((p) => likedPostIds.includes(p.id))
        .map((p) => ({
          id: p.id,
          user_id: p.user_id,
          content: p.content,
          media_url: p.media_url,
          media_type: p.media_type,
          created_at: p.created_at,
          updated_at: p.updated_at,
          author: {
            id: p.user_id,
            full_name: p.author_name || 'Anonymous',
            username: p.author_username || deriveUsername(p.author_name, p.author_email),
            avatar_url: p.author_avatar || null,
          },
          like_count: inMemLikes.filter((l) => l.post_id === p.id).length,
          comment_count: inMemComments.filter((c) => c.post_id === p.id).length,
          views_count: Number(p.views_count) || 0,
          has_liked: viewerUserId ? inMemLikes.some((l) => l.post_id === p.id && l.user_id === viewerUserId) : false,
          has_disliked: viewerUserId ? inMemDislikes.some((d) => d.post_id === p.id && d.user_id === viewerUserId) : false,
          has_bookmarked: viewerUserId ? inMemBookmarks.some((b) => b.post_id === p.id && b.user_id === viewerUserId) : false,
        }));
    }
    throw err;
  }
}

/**
 * Get all posts bookmarked/saved by a user.
 */
export async function getUserSavedPosts(
  targetUserId: string,
  viewerUserId?: string
): Promise<FeedPost[]> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        p.id,
        p.user_id,
        p.content,
        p.media_url,
        p.media_type,
        p.media_metadata,
        p.architecture_data,
        p.created_at,
        p.updated_at,
        pr.full_name as author_name,
        pr.username as author_username,
        pr.avatar_url as author_avatar,
        pr.email as author_email,
        COALESCE(l_count.count, 0)::int as like_count,
        COALESCE(c_count.count, 0)::int as comment_count,
        COALESCE(p.views_count, 0)::int as views_count,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'like' THEN true 
          ELSE false 
        END as has_liked,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_reaction.reaction_type = 'dislike' THEN true 
          ELSE false 
        END as has_disliked,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_bookmarks.id IS NOT NULL THEN true 
          ELSE false 
        END as has_bookmarked
      FROM public.feed_bookmarks ub
      JOIN public.feed_posts p ON p.id = ub.post_id
      JOIN public.profiles pr ON pr.id = p.user_id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_reactions 
        WHERE reaction_type = 'like'
        GROUP BY post_id
      ) l_count ON l_count.post_id = p.id
      LEFT JOIN (
        SELECT post_id, count(*)::int as count 
        FROM public.feed_comments 
        GROUP BY post_id
      ) c_count ON c_count.post_id = p.id
      LEFT JOIN public.feed_reactions user_reaction 
        ON user_reaction.post_id = p.id AND user_reaction.user_id = ${viewerUserId || null}::text
      LEFT JOIN public.feed_bookmarks user_bookmarks 
        ON user_bookmarks.post_id = p.id AND user_bookmarks.user_id = ${viewerUserId || null}::text
      WHERE ub.user_id = ${targetUserId} AND p.deleted_at IS NULL
      ORDER BY ub.created_at DESC;
    `;

    return rows.map((r: any) => {
      const media = formatPostMedia(r.media_url, r.media_type, r.media_metadata);
      return {
        id: r.id,
        user_id: r.user_id,
        content: r.content,
        media_url: media.media_url,
        media_type: media.media_type,
        media_metadata: media.media_metadata,
        media_items: media.media_items,
        architecture_data: r.architecture_data || null,
        created_at: r.created_at,
        updated_at: r.updated_at,
        author: {
          id: r.user_id,
          full_name: r.author_name || r.author_email?.split('@')[0] || 'Anonymous',
          username: r.author_username || deriveUsername(r.author_name, r.author_email),
          avatar_url: r.author_avatar || null,
        },
        like_count: Number(r.like_count) || 0,
        comment_count: Number(r.comment_count) || 0,
        views_count: Number(r.views_count) || 0,
        has_liked: Boolean(r.has_liked),
        has_disliked: Boolean(r.has_disliked),
        has_bookmarked: Boolean(r.has_bookmarked),
      };
    });
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const savedPostIds = inMemBookmarks.filter((b) => b.user_id === targetUserId).map((b) => b.post_id);
      return inMemPosts
        .filter((p) => savedPostIds.includes(p.id))
        .map((p) => ({
          id: p.id,
          user_id: p.user_id,
          content: p.content,
          media_url: p.media_url,
          media_type: p.media_type,
          created_at: p.created_at,
          updated_at: p.updated_at,
          author: {
            id: p.user_id,
            full_name: p.author_name || 'Anonymous',
            username: p.author_username || deriveUsername(p.author_name, p.author_email),
            avatar_url: p.author_avatar || null,
          },
          like_count: inMemLikes.filter((l) => l.post_id === p.id).length,
          comment_count: inMemComments.filter((c) => c.post_id === p.id).length,
          views_count: Number(p.views_count) || 0,
          has_liked: viewerUserId ? inMemLikes.some((l) => l.post_id === p.id && l.user_id === viewerUserId) : false,
          has_disliked: viewerUserId ? inMemDislikes.some((d) => d.post_id === p.id && d.user_id === viewerUserId) : false,
          has_bookmarked: viewerUserId ? inMemBookmarks.some((b) => b.post_id === p.id && b.user_id === viewerUserId) : false,
        }));
    }
    throw err;
  }
}

/**
 * Toggle follow status for a target user.
 */
export async function toggleFollowUser(
  followerId: string,
  followingId: string
): Promise<{ following: boolean; followersCount: number }> {
  if (followerId === followingId) {
    throw new Error('CANNOT_FOLLOW_SELF');
  }

  await ensureProfileExists(followerId);

  try {
    const db = getSql();

    // Check target user exists
    let targetExists = false;
    const userCheck = await db`SELECT id FROM public.profiles WHERE id::text = ${followingId}::text LIMIT 1;`;
    if (userCheck && userCheck.length > 0) {
      targetExists = true;
    } else if (inMemProfiles[followingId] || inMemPosts.some((p) => p.user_id === followingId)) {
      targetExists = true;
    }

    if (!targetExists) {
      throw new Error('USER_NOT_FOUND');
    }

    const existingFollow = await db`
      SELECT id FROM public.feed_follows 
      WHERE follower_id::text = ${followerId}::text AND following_id::text = ${followingId}::text
      LIMIT 1;
    `;

    let following = false;
    if (existingFollow && existingFollow.length > 0) {
      await db`
        DELETE FROM public.feed_follows 
        WHERE follower_id::text = ${followerId}::text AND following_id::text = ${followingId}::text;
      `;
      following = false;
    } else {
      await db`
        INSERT INTO public.feed_follows (follower_id, following_id, created_at)
        VALUES (${followerId}, ${followingId}, timezone('utc'::text, now()))
        ON CONFLICT (follower_id, following_id) DO NOTHING;
      `;
      following = true;
    }

    const countRes = await db`
      SELECT count(*)::int as count FROM public.feed_follows WHERE following_id::text = ${followingId}::text;
    `;
    const followersCount = Number(countRes[0]?.count) || 0;

    // keep inMem in sync too
    const memIdx = inMemFollows.findIndex((f) => f.follower_id === followerId && f.following_id === followingId);
    if (following && memIdx === -1) {
      inMemFollows.push({ follower_id: followerId, following_id: followingId });
    } else if (!following && memIdx !== -1) {
      inMemFollows.splice(memIdx, 1);
    }

    return { following, followersCount };
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const idx = inMemFollows.findIndex((f) => f.follower_id === followerId && f.following_id === followingId);
      let following = false;
      if (idx !== -1) {
        inMemFollows.splice(idx, 1);
        following = false;
      } else {
        inMemFollows.push({ follower_id: followerId, following_id: followingId });
        following = true;
      }
      const followersCount = inMemFollows.filter((f) => f.following_id === followingId).length;
      return { following, followersCount };
    }
    throw err;
  }
}

export interface FollowUserItem {
  id: string;
  full_name: string;
  username: string;
  avatar_url: string | null;
  bio: string;
  is_following?: boolean;
}

/**
 * Get list of followers for a user
 */
export async function getUserFollowers(targetUserId: string, viewerUserId?: string): Promise<FollowUserItem[]> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        p.id,
        p.full_name,
        p.username,
        p.avatar_url,
        p.bio,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_follow.id IS NOT NULL THEN true 
          ELSE false 
        END as is_following
      FROM public.feed_follows f
      JOIN public.profiles p ON p.id = f.follower_id
      LEFT JOIN public.feed_follows user_follow 
        ON user_follow.following_id = p.id AND user_follow.follower_id = ${viewerUserId || null}::text
      WHERE f.following_id::text = ${targetUserId}::text
      ORDER BY f.created_at DESC;
    `;
    return (rows || []).map((r: any) => ({
      id: r.id,
      full_name: r.full_name || r.username || 'GitToScale User',
      username: r.username || deriveUsername(r.full_name, ''),
      avatar_url: r.avatar_url || null,
      bio: r.bio || '',
      is_following: Boolean(r.is_following),
    }));
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const followers = inMemFollows.filter((f) => f.following_id === targetUserId);
      return followers.map((f) => {
        const p = inMemProfiles[f.follower_id] || {};
        const isFollowing = viewerUserId ? inMemFollows.some((mf) => mf.follower_id === viewerUserId && mf.following_id === f.follower_id) : false;
        return {
          id: f.follower_id,
          full_name: p.full_name || p.username || 'Mock Architect',
          username: p.username || f.follower_id,
          avatar_url: p.avatar_url || null,
          bio: p.bio || '',
          is_following: isFollowing,
        };
      });
    }
    throw err;
  }
}

/**
 * Get list of users that a user is following
 */
export async function getUserFollowing(targetUserId: string, viewerUserId?: string): Promise<FollowUserItem[]> {
  try {
    const db = getSql();
    const rows = await db`
      SELECT 
        p.id,
        p.full_name,
        p.username,
        p.avatar_url,
        p.bio,
        CASE 
          WHEN ${viewerUserId || null}::text IS NOT NULL AND user_follow.id IS NOT NULL THEN true 
          ELSE false 
        END as is_following
      FROM public.feed_follows f
      JOIN public.profiles p ON p.id = f.following_id
      LEFT JOIN public.feed_follows user_follow 
        ON user_follow.following_id = p.id AND user_follow.follower_id = ${viewerUserId || null}::text
      WHERE f.follower_id::text = ${targetUserId}::text
      ORDER BY f.created_at DESC;
    `;
    return (rows || []).map((r: any) => ({
      id: r.id,
      full_name: r.full_name || r.username || 'GitToScale User',
      username: r.username || deriveUsername(r.full_name, ''),
      avatar_url: r.avatar_url || null,
      bio: r.bio || '',
      is_following: Boolean(r.is_following),
    }));
  } catch (err: any) {
    if (isDbConnectionError(err)) {
      const following = inMemFollows.filter((f) => f.follower_id === targetUserId);
      return following.map((f) => {
        const p = inMemProfiles[f.following_id] || {};
        const isFollowing = viewerUserId ? inMemFollows.some((mf) => mf.follower_id === viewerUserId && mf.following_id === f.following_id) : false;
        return {
          id: f.following_id,
          full_name: p.full_name || p.username || 'Mock Architect',
          username: p.username || f.following_id,
          avatar_url: p.avatar_url || null,
          bio: p.bio || '',
          is_following: isFollowing,
        };
      });
    }
    throw err;
  }
}
