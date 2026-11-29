-- ==============================================================================
-- GitToScale: Feed Post Media Table Migration
-- Table: feed_post_media (supports multiple ordered media attachments per post)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.feed_post_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  media_url TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  file_size BIGINT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_feed_post_media_post_pos
  ON public.feed_post_media (post_id, position ASC);

ALTER TABLE public.feed_post_media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "feed_post_media_select_policy" ON public.feed_post_media;
CREATE POLICY "feed_post_media_select_policy"
  ON public.feed_post_media FOR SELECT USING (true);

DROP POLICY IF EXISTS "feed_post_media_insert_policy" ON public.feed_post_media;
CREATE POLICY "feed_post_media_insert_policy"
  ON public.feed_post_media FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.feed_posts p
      WHERE p.id = feed_post_media.post_id AND p.user_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "feed_post_media_delete_policy" ON public.feed_post_media;
CREATE POLICY "feed_post_media_delete_policy"
  ON public.feed_post_media FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.feed_posts p
      WHERE p.id = feed_post_media.post_id AND p.user_id = auth.uid()::text
    )
  );

-- Backfill existing single-media posts into feed_post_media where none exist yet
INSERT INTO public.feed_post_media (post_id, media_url, media_type, position, created_at)
SELECT p.id, p.media_url, COALESCE(p.media_type, 'image'), 0, p.created_at
FROM public.feed_posts p
WHERE p.media_url IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.feed_post_media m WHERE m.post_id = p.id
  );
