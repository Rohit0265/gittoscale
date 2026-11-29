-- ==============================================================================
-- GitToScale: Feed Comments v2 Schema Migration
-- Adds self-referencing parent_id (threading), is_edited flag, and deleted_at soft-delete
-- ==============================================================================

ALTER TABLE public.feed_comments
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.feed_comments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_feed_comments_parent_id
  ON public.feed_comments (parent_id);

CREATE INDEX IF NOT EXISTS idx_feed_comments_active_post
  ON public.feed_comments (post_id, created_at ASC)
  WHERE deleted_at IS NULL;
