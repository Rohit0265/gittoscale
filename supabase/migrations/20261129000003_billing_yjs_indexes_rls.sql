-- ==============================================================================
-- GitToScale: Comprehensive v2 Infrastructure Migration
-- 3. Subscriptions, Usage Periods, Anonymous Usage, Minor-Unit Transactions & Idempotency
-- 4. Collaborative Meetings, left_at tracking, and Yjs CRDT Binary Persistence
-- 5. Composite Database Indexes
-- 6. Privilege-escalation protection trigger on profiles
-- ==============================================================================

-- =============================================================================
-- 3. BILLING, USAGE & TRANSACTIONS
-- =============================================================================
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'polar',
  ADD COLUMN IF NOT EXISTS provider_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS current_period_start TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;

-- Backfill provider IDs from existing Polar columns
UPDATE public.user_subscriptions
SET
  provider_customer_id = COALESCE(provider_customer_id, polar_customer_id),
  provider_subscription_id = COALESCE(provider_subscription_id, polar_subscription_id),
  current_period_start = COALESCE(current_period_start, subscription_start_date),
  current_period_end = COALESCE(current_period_end, subscription_expiration_date)
WHERE provider_customer_id IS NULL OR provider_subscription_id IS NULL;

CREATE TABLE IF NOT EXISTS public.subscription_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  provider TEXT NOT NULL DEFAULT 'polar',
  provider_event_id TEXT,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_events_provider_event_unique
  ON public.subscription_events (provider, provider_event_id)
  WHERE provider_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscription_events_user_created
  ON public.subscription_events (user_id, created_at DESC);

-- Separate anonymous guest usage tracking (keeps authenticated user_usage clean)
CREATE TABLE IF NOT EXISTS public.anonymous_usage (
  client_hash TEXT PRIMARY KEY,
  ai_generation_count INTEGER NOT NULL DEFAULT 0,
  ai_chat_count INTEGER NOT NULL DEFAULT 0,
  meeting_creation_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Extend user_usage with period_start / period_end (1970-01-01 = lifetime Free bucket)
ALTER TABLE public.user_usage
  ADD COLUMN IF NOT EXISTS period_start TIMESTAMPTZ NOT NULL DEFAULT '1970-01-01T00:00:00Z'::timestamptz,
  ADD COLUMN IF NOT EXISTS period_end TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_usage_user_period_unique
  ON public.user_usage (user_id, period_start);

-- Extend user_transactions with provider tracking, minor integer units, and metadata
ALTER TABLE public.user_transactions
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'polar',
  ADD COLUMN IF NOT EXISTS provider_transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_event_id TEXT,
  ADD COLUMN IF NOT EXISTS amount_minor BIGINT,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

UPDATE public.user_transactions
SET
  provider_transaction_id = COALESCE(provider_transaction_id, session_id),
  amount_minor = COALESCE(amount_minor, ROUND(COALESCE(amount, 0) * 100)::BIGINT)
WHERE amount_minor IS NULL OR provider_transaction_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_transactions_provider_tx_unique
  ON public.user_transactions (provider, provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

-- =============================================================================
-- 4. COLLABORATIVE MEETINGS & YJS CRDT PERSISTENCE
-- =============================================================================
ALTER TABLE public.meeting_participants
  ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meeting_participants_role_check') THEN
    ALTER TABLE public.meeting_participants
      ADD CONSTRAINT meeting_participants_role_check CHECK (role IN ('host', 'editor', 'viewer'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.yjs_updates (
  id BIGSERIAL PRIMARY KEY,
  meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  update_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_yjs_updates_meeting_id
  ON public.yjs_updates (meeting_id, id ASC);

CREATE TABLE IF NOT EXISTS public.yjs_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  snapshot_data BYTEA NOT NULL,
  last_update_id BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_yjs_snapshots_meeting_created
  ON public.yjs_snapshots (meeting_id, created_at DESC);

-- =============================================================================
-- 5. COMPOSITE PERFORMANCE INDEXES
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_arch_history_user_created
  ON public.architecture_history (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_arch_history_chat_session
  ON public.architecture_history ((generation_config->>'chatSessionId'))
  WHERE generation_config->>'chatSessionId' IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repo_history_user_created
  ON public.repository_history (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_posts_feed_cursor
  ON public.feed_posts (created_at DESC, id DESC)
  WHERE deleted_at IS NULL AND status = 'published';

CREATE INDEX IF NOT EXISTS idx_feed_posts_user_created
  ON public.feed_posts (user_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_feed_follows_follower_created
  ON public.feed_follows (follower_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_follows_following_created
  ON public.feed_follows (following_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_meetings_project_created
  ON public.meetings (project_id, created_at DESC)
  WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_meeting_messages_meeting_desc
  ON public.meeting_messages (meeting_id, created_at DESC, id DESC);

-- =============================================================================
-- 6. SECURITY: PREVENT PRIVILEGE ESCALATION ON PROFILES VIA DIRECT CLIENT UPDATES
-- =============================================================================
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Block direct Supabase authenticated JWT updates from modifying admin/moderation flags
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.is_admin IS DISTINCT FROM OLD.is_admin
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended
       OR NEW.warning_count IS DISTINCT FROM OLD.warning_count
       OR NEW.warnings IS DISTINCT FROM OLD.warnings
       OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at
       OR NEW.suspension_reason IS DISTINCT FROM OLD.suspension_reason THEN
      RAISE EXCEPTION 'Cannot modify privileged profile fields from client session';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_columns();
