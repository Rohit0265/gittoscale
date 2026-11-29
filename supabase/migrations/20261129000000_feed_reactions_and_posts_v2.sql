-- ==============================================================================
-- GitToScale: Social Feed v2 Schema Migration
-- A. Combine feed_likes & feed_dislikes into unified feed_reactions
-- B. Extend feed_posts with visibility, status, comments_enabled, cached counts, soft-delete
-- ==============================================================================

-- 1. Create unified feed_reactions table
CREATE TABLE IF NOT EXISTS public.feed_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction_type TEXT NOT NULL CHECK (reaction_type IN ('like', 'dislike')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_feed_reactions_post_id ON public.feed_reactions(post_id);
CREATE INDEX IF NOT EXISTS idx_feed_reactions_user_id ON public.feed_reactions(user_id);
CREATE INDEX IF NOT EXISTS idx_feed_reactions_post_type ON public.feed_reactions(post_id, reaction_type);

-- Enable RLS on feed_reactions
ALTER TABLE public.feed_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "feed_reactions_select_policy" ON public.feed_reactions;
CREATE POLICY "feed_reactions_select_policy" ON public.feed_reactions FOR SELECT USING (true);

DROP POLICY IF EXISTS "feed_reactions_insert_policy" ON public.feed_reactions;
CREATE POLICY "feed_reactions_insert_policy" ON public.feed_reactions FOR INSERT WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "feed_reactions_update_policy" ON public.feed_reactions;
CREATE POLICY "feed_reactions_update_policy" ON public.feed_reactions FOR UPDATE USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "feed_reactions_delete_policy" ON public.feed_reactions;
CREATE POLICY "feed_reactions_delete_policy" ON public.feed_reactions FOR DELETE USING (auth.uid()::text = user_id);

-- Migrate existing rows from feed_likes / feed_dislikes if those tables exist
DO $$
BEGIN
  IF to_regclass('public.feed_likes') IS NOT NULL THEN
    INSERT INTO public.feed_reactions (post_id, user_id, reaction_type, created_at)
    SELECT post_id, user_id, 'like', created_at FROM public.feed_likes
    ON CONFLICT (post_id, user_id) DO NOTHING;
  END IF;

  IF to_regclass('public.feed_dislikes') IS NOT NULL THEN
    INSERT INTO public.feed_reactions (post_id, user_id, reaction_type, created_at)
    SELECT post_id, user_id, 'dislike', created_at FROM public.feed_dislikes
    ON CONFLICT (post_id, user_id) DO NOTHING;
  END IF;
END $$;

-- 2. Extend feed_posts with visibility, status, moderation, cached counts, and soft-delete
ALTER TABLE public.feed_posts
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS likes_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dislikes_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comments_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS views_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS architecture_data JSONB,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'feed_posts_visibility_check') THEN
    ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_visibility_check CHECK (visibility IN ('public', 'followers', 'private'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'feed_posts_status_check') THEN
    ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_status_check CHECK (status IN ('published', 'draft', 'hidden'));
  END IF;
END $$;

-- Backfill cached counts from existing reactions & comments
UPDATE public.feed_posts p
SET
  likes_count = COALESCE((SELECT COUNT(*) FROM public.feed_reactions r WHERE r.post_id = p.id AND r.reaction_type = 'like'), 0),
  dislikes_count = COALESCE((SELECT COUNT(*) FROM public.feed_reactions r WHERE r.post_id = p.id AND r.reaction_type = 'dislike'), 0),
  comments_count = COALESCE((SELECT COUNT(*) FROM public.feed_comments c WHERE c.post_id = p.id), 0);

-- Fast partial index for active public feed
CREATE INDEX IF NOT EXISTS idx_feed_posts_active_feed
  ON public.feed_posts (created_at DESC)
  WHERE deleted_at IS NULL AND status = 'published' AND visibility = 'public';
