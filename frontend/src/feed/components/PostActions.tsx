import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown, Bookmark, MessageSquare, Eye, GitFork } from 'lucide-react';

interface PostActionsProps {
  postId: string;
  likeCount: number;
  commentCount: number;
  viewsCount?: number;
  hasLiked?: boolean;
  hasDisliked?: boolean;
  hasBookmarked?: boolean;
  canFork?: boolean;
  onLike: () => void;
  onDislike: () => void;
  onBookmark?: () => void;
  onOpenComments: () => void;
  onFork?: () => void;
}

function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (num >= 1_000) {
    return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return String(num || 0);
}

export const PostActions: React.FC<PostActionsProps> = ({
  likeCount,
  commentCount,
  viewsCount = 0,
  hasLiked = false,
  hasDisliked = false,
  hasBookmarked = false,
  canFork = false,
  onLike,
  onDislike,
  onBookmark,
  onOpenComments,
  onFork,
}) => {
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [dislikeAnimating, setDislikeAnimating] = useState(false);
  const [bookmarkAnimating, setBookmarkAnimating] = useState(false);

  const handleLikeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLikeAnimating(true);
    setTimeout(() => setLikeAnimating(false), 300);
    onLike();
  };

  const handleDislikeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDislikeAnimating(true);
    setTimeout(() => setDislikeAnimating(false), 300);
    onDislike();
  };

  const handleBookmarkClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onBookmark) return;
    setBookmarkAnimating(true);
    setTimeout(() => setBookmarkAnimating(false), 300);
    onBookmark();
  };

  return (
    <div className="flex items-center justify-between pt-3 border-t border-slate-200/60 dark:border-neutral-800/60">
      {/* Left: Like, Dislike & Bookmark */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Like Button (shows count) */}
        <button
          type="button"
          onClick={handleLikeClick}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            hasLiked
              ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40'
              : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/60 dark:hover:bg-neutral-800/40'
          }`}
          title={hasLiked ? 'Unlike' : 'Like'}
          aria-label={hasLiked ? 'Unlike' : 'Like'}
        >
          <ThumbsUp
            className={`w-4 h-4 transition-transform ${
              hasLiked ? 'fill-current' : ''
            } ${likeAnimating ? 'scale-125' : 'scale-100'}`}
          />
          <span>{likeCount}</span>
        </button>

        {/* Dislike Button (NO count shown) */}
        <button
          type="button"
          onClick={handleDislikeClick}
          className={`flex items-center justify-center p-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            hasDisliked
              ? 'text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/40'
              : 'text-slate-600 dark:text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100/60 dark:hover:bg-neutral-800/40'
          }`}
          title={hasDisliked ? 'Remove Dislike' : 'Dislike'}
          aria-label={hasDisliked ? 'Remove Dislike' : 'Dislike'}
        >
          <ThumbsDown
            className={`w-4 h-4 transition-transform ${
              hasDisliked ? 'fill-current' : ''
            } ${dislikeAnimating ? 'scale-125' : 'scale-100'}`}
          />
        </button>

        {/* Bookmark Button */}
        {onBookmark && (
          <button
            type="button"
            onClick={handleBookmarkClick}
            className={`flex items-center justify-center p-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              hasBookmarked
                ? 'text-white dark:text-white bg-slate-900 dark:bg-white/15'
                : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/60 dark:hover:bg-neutral-800/40'
            }`}
            title={hasBookmarked ? 'Remove Bookmark' : 'Bookmark post'}
            aria-label={hasBookmarked ? 'Remove Bookmark' : 'Bookmark post'}
          >
            <Bookmark
              className={`w-4 h-4 transition-transform ${
                hasBookmarked ? 'fill-white text-white' : ''
              } ${bookmarkAnimating ? 'scale-125' : 'scale-100'}`}
            />
          </button>
        )}
      </div>

      {/* Right: Fork (when architecture attached), Views & Comments */}
      <div className="flex items-center gap-1 sm:gap-2">
        {canFork && onFork && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFork();
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer"
            title="Fork this architecture into your canvas & dashboard"
            aria-label="Fork architecture to canvas"
          >
            <GitFork className="w-3.5 h-3.5" />
            <span>Fork</span>
          </button>
        )}

        {/* Total Views of Post */}
        <div
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-neutral-400 select-none"
          title={`${(viewsCount ?? 0).toLocaleString()} people saw this post`}
          aria-label={`${viewsCount ?? 0} views`}
        >
          <Eye className="w-4 h-4 text-slate-400 dark:text-neutral-500" />
          <span>{formatCompactNumber(viewsCount ?? 0)}</span>
        </div>

        {/* Comments Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments();
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/60 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer"
          title="Open comments"
          aria-label="Open comments"
        >
          <MessageSquare className="w-4 h-4" />
          <span>{commentCount}</span>
        </button>
      </div>
    </div>
  );
};
