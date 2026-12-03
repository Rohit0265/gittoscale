import { getSql, isNeonConfigured } from './neon.js';
import { sendInvoiceEmail } from './emailService.js';

export interface UserSubscription {
  user_id: string;
  plan: 'free' | 'pro';
  subscription_status: 'free' | 'active' | 'canceled' | 'past_due' | 'revoked';
  polar_customer_id?: string | null;
  polar_subscription_id?: string | null;
  subscription_start_date?: string | null;
  subscription_expiration_date?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface UserUsage {
  user_id: string;
  ai_generation_count: number;
  ai_chat_count: number;
  meeting_creation_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface UserTransaction {
  id: string;
  user_id: string;
  plan: 'pro' | 'free';
  amount: number;
  currency: string;
  status: 'paid' | 'activated' | 'canceled' | 'refunded' | 'expired';
  payment_method?: string;
  session_id?: string | null;
  subscription_id?: string | null;
  start_date: string;
  expires_at: string | null;
  created_at: string;
}

export const FREE_LIMITS = {
  AI_GENERATIONS: 3,
  MEETINGS: 3,
} as const;

export const inMemSubscriptions = new Map<string, UserSubscription>();
export const inMemUsage = new Map<string, UserUsage>();
export const inMemTransactions: UserTransaction[] = [];
export const inMemProcessedEvents = new Set<string>();

let hasEnsuredSchema = false;

export async function ensureSubscriptionSchema(): Promise<void> {
  if (hasEnsuredSchema || !isNeonConfigured()) return;
  try {
    const db = getSql();
    await db`
      CREATE TABLE IF NOT EXISTS public.user_subscriptions (
        user_id TEXT PRIMARY KEY,
        plan TEXT NOT NULL DEFAULT 'free',
        subscription_status TEXT NOT NULL DEFAULT 'active',
        provider TEXT NOT NULL DEFAULT 'polar',
        provider_customer_id TEXT,
        provider_subscription_id TEXT,
        polar_customer_id TEXT,
        polar_subscription_id TEXT,
        subscription_start_date TIMESTAMPTZ,
        subscription_expiration_date TIMESTAMPTZ,
        current_period_start TIMESTAMPTZ,
        current_period_end TIMESTAMPTZ,
        cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'polar';`;
    await db`ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS provider_customer_id TEXT;`;
    await db`ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT;`;
    await db`ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS current_period_start TIMESTAMPTZ;`;
    await db`ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ;`;
    await db`ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;`;

    await db`
      CREATE TABLE IF NOT EXISTS public.subscription_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id TEXT,
        provider TEXT NOT NULL DEFAULT 'polar',
        provider_event_id TEXT,
        event_type TEXT NOT NULL,
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_events_provider_event_unique ON public.subscription_events (provider, provider_event_id) WHERE provider_event_id IS NOT NULL;`;

    await db`
      CREATE TABLE IF NOT EXISTS public.anonymous_usage (
        client_hash TEXT PRIMARY KEY,
        ai_generation_count INTEGER NOT NULL DEFAULT 0,
        ai_chat_count INTEGER NOT NULL DEFAULT 0,
        meeting_creation_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;

    await db`
      CREATE TABLE IF NOT EXISTS public.user_usage (
        user_id TEXT PRIMARY KEY,
        ai_generation_count INTEGER NOT NULL DEFAULT 0,
        ai_chat_count INTEGER NOT NULL DEFAULT 0,
        meeting_creation_count INTEGER NOT NULL DEFAULT 0,
        period_start TIMESTAMPTZ NOT NULL DEFAULT '1970-01-01T00:00:00Z'::timestamptz,
        period_end TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`ALTER TABLE public.user_usage ADD COLUMN IF NOT EXISTS period_start TIMESTAMPTZ NOT NULL DEFAULT '1970-01-01T00:00:00Z'::timestamptz;`;
    await db`ALTER TABLE public.user_usage ADD COLUMN IF NOT EXISTS period_end TIMESTAMPTZ;`;

    await db`
      CREATE TABLE IF NOT EXISTS public.user_transactions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        plan TEXT NOT NULL DEFAULT 'pro',
        amount NUMERIC NOT NULL DEFAULT 299,
        amount_minor BIGINT,
        currency TEXT NOT NULL DEFAULT 'INR',
        status TEXT NOT NULL DEFAULT 'paid',
        payment_method TEXT DEFAULT 'Card / UPI',
        provider TEXT NOT NULL DEFAULT 'polar',
        provider_transaction_id TEXT,
        provider_event_id TEXT,
        session_id TEXT,
        subscription_id TEXT,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        start_date TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`ALTER TABLE public.user_transactions ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'polar';`;
    await db`ALTER TABLE public.user_transactions ADD COLUMN IF NOT EXISTS provider_transaction_id TEXT;`;
    await db`ALTER TABLE public.user_transactions ADD COLUMN IF NOT EXISTS provider_event_id TEXT;`;
    await db`ALTER TABLE public.user_transactions ADD COLUMN IF NOT EXISTS amount_minor BIGINT;`;
    await db`ALTER TABLE public.user_transactions ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;`;
    await db`ALTER TABLE public.user_transactions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());`;
    await db`CREATE UNIQUE INDEX IF NOT EXISTS idx_user_transactions_provider_tx_unique ON public.user_transactions (provider, provider_transaction_id) WHERE provider_transaction_id IS NOT NULL;`;

    await db`CREATE INDEX IF NOT EXISTS idx_user_subscriptions_polar_sub ON public.user_subscriptions(polar_subscription_id);`;
    await db`CREATE INDEX IF NOT EXISTS idx_user_subscriptions_polar_cust ON public.user_subscriptions(polar_customer_id);`;
    await db`CREATE INDEX IF NOT EXISTS idx_user_transactions_user_id ON public.user_transactions(user_id);`;
    hasEnsuredSchema = true;
  } catch (err: any) {
    console.warn('[Subscription Schema] Migration warning (fallback to memory if offline):', err.message);
  }
}

export async function getUserSubscription(userId: string): Promise<UserSubscription> {
  if (!userId) {
    return {
      user_id: 'anonymous',
      plan: 'free',
      subscription_status: 'free',
    };
  }

  await ensureSubscriptionSchema();

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      const rows = await db`
        SELECT * FROM public.user_subscriptions
        WHERE user_id = ${userId}
        LIMIT 1;
      `;
      if (rows.length > 0) {
        return rows[0] as UserSubscription;
      }

      // Default new record
      const defaultSub: UserSubscription = {
        user_id: userId,
        plan: 'free',
        subscription_status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await db`
        INSERT INTO public.user_subscriptions (user_id, plan, subscription_status)
        VALUES (${userId}, 'free', 'active')
        ON CONFLICT (user_id) DO NOTHING;
      `;

      return defaultSub;
    } catch (err: any) {
      console.warn('[Subscription] Neon query failed, falling back to memory store:', err.message);
    }
  }

  // In-Memory store fallback
  let sub = inMemSubscriptions.get(userId);
  if (!sub) {
    sub = {
      user_id: userId,
      plan: 'free',
      subscription_status: 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    inMemSubscriptions.set(userId, sub);
  }
  return sub;
}

export async function getUserUsage(userId: string): Promise<UserUsage> {
  if (!userId) {
    return {
      user_id: 'anonymous',
      ai_generation_count: 0,
      ai_chat_count: 0,
      meeting_creation_count: 0,
    };
  }

  await ensureSubscriptionSchema();

  const isAnon = userId.startsWith('anon_');

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      if (isAnon) {
        const rows = await db`
          SELECT client_hash AS user_id, ai_generation_count, ai_chat_count, meeting_creation_count, created_at, updated_at
          FROM public.anonymous_usage
          WHERE client_hash = ${userId}
          LIMIT 1;
        `;
        if (rows.length > 0) return rows[0] as UserUsage;

        const defaultUsage: UserUsage = {
          user_id: userId,
          ai_generation_count: 0,
          ai_chat_count: 0,
          meeting_creation_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        await db`
          INSERT INTO public.anonymous_usage (client_hash, ai_generation_count, ai_chat_count, meeting_creation_count)
          VALUES (${userId}, 0, 0, 0)
          ON CONFLICT (client_hash) DO NOTHING;
        `;
        return defaultUsage;
      }

      const rows = await db`
        SELECT * FROM public.user_usage
        WHERE user_id = ${userId}
        LIMIT 1;
      `;
      if (rows.length > 0) {
        return rows[0] as UserUsage;
      }

      const defaultUsage: UserUsage = {
        user_id: userId,
        ai_generation_count: 0,
        ai_chat_count: 0,
        meeting_creation_count: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await db`
        INSERT INTO public.user_usage (user_id, ai_generation_count, ai_chat_count, meeting_creation_count)
        VALUES (${userId}, 0, 0, 0)
        ON CONFLICT (user_id) DO NOTHING;
      `;

      return defaultUsage;
    } catch (err: any) {
      console.warn('[Usage] Neon query failed, falling back to memory store:', err.message);
    }
  }

  // Memory fallback
  let usage = inMemUsage.get(userId);
  if (!usage) {
    usage = {
      user_id: userId,
      ai_generation_count: 0,
      ai_chat_count: 0,
      meeting_creation_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    inMemUsage.set(userId, usage);
  }
  return usage;
}

export async function getSubscriptionAndUsage(userId: string): Promise<{
  subscription: UserSubscription;
  usage: UserUsage;
}> {
  const [subscription, usage] = await Promise.all([
    getUserSubscription(userId),
    getUserUsage(userId),
  ]);
  return { subscription, usage };
}

/**
 * Check and increment AI usage.
 * Counted when users:
 * - Generate a new architecture using AI (/api/recommend)
 * - Import or scan a GitHub repo using AI (/api/repository/analyze)
 * - Use AI Architect chat to generate or improve an architecture (/api/chat/message)
 * - Request AI modifications to an existing architecture
 */
async function incrementUsageColumnAtomic(
  userId: string,
  column: 'ai_generation_count' | 'meeting_creation_count',
  maxAllowed: number | null
): Promise<{ allowed: boolean; count: number }> {
  const isAnon = userId.startsWith('anon_');

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      if (isAnon) {
        await db`
          INSERT INTO public.anonymous_usage (client_hash, ai_generation_count, ai_chat_count, meeting_creation_count)
          VALUES (${userId}, 0, 0, 0)
          ON CONFLICT (client_hash) DO NOTHING;
        `;
        if (column === 'ai_generation_count') {
          const rows = maxAllowed === null
            ? await db`UPDATE public.anonymous_usage SET ai_generation_count = ai_generation_count + 1, updated_at = timezone('utc'::text, now()) WHERE client_hash = ${userId} RETURNING ai_generation_count AS cnt;`
            : await db`UPDATE public.anonymous_usage SET ai_generation_count = ai_generation_count + 1, updated_at = timezone('utc'::text, now()) WHERE client_hash = ${userId} AND ai_generation_count < ${maxAllowed} RETURNING ai_generation_count AS cnt;`;
          if (rows.length > 0) return { allowed: true, count: Number(rows[0].cnt) };
          const cur = await db`SELECT ai_generation_count AS cnt FROM public.anonymous_usage WHERE client_hash = ${userId} LIMIT 1;`;
          return { allowed: false, count: Number(cur[0]?.cnt ?? maxAllowed ?? 0) };
        }
        const rows = maxAllowed === null
          ? await db`UPDATE public.anonymous_usage SET meeting_creation_count = meeting_creation_count + 1, updated_at = timezone('utc'::text, now()) WHERE client_hash = ${userId} RETURNING meeting_creation_count AS cnt;`
          : await db`UPDATE public.anonymous_usage SET meeting_creation_count = meeting_creation_count + 1, updated_at = timezone('utc'::text, now()) WHERE client_hash = ${userId} AND meeting_creation_count < ${maxAllowed} RETURNING meeting_creation_count AS cnt;`;
        if (rows.length > 0) return { allowed: true, count: Number(rows[0].cnt) };
        const cur = await db`SELECT meeting_creation_count AS cnt FROM public.anonymous_usage WHERE client_hash = ${userId} LIMIT 1;`;
        return { allowed: false, count: Number(cur[0]?.cnt ?? maxAllowed ?? 0) };
      }

      await db`
        INSERT INTO public.user_usage (user_id, ai_generation_count, ai_chat_count, meeting_creation_count)
        VALUES (${userId}, 0, 0, 0)
        ON CONFLICT (user_id) DO NOTHING;
      `;
      if (column === 'ai_generation_count') {
        const rows = maxAllowed === null
          ? await db`UPDATE public.user_usage SET ai_generation_count = ai_generation_count + 1, updated_at = timezone('utc'::text, now()) WHERE user_id = ${userId} RETURNING ai_generation_count AS cnt;`
          : await db`UPDATE public.user_usage SET ai_generation_count = ai_generation_count + 1, updated_at = timezone('utc'::text, now()) WHERE user_id = ${userId} AND ai_generation_count < ${maxAllowed} RETURNING ai_generation_count AS cnt;`;
        if (rows.length > 0) return { allowed: true, count: Number(rows[0].cnt) };
        const cur = await db`SELECT ai_generation_count AS cnt FROM public.user_usage WHERE user_id = ${userId} LIMIT 1;`;
        return { allowed: false, count: Number(cur[0]?.cnt ?? maxAllowed ?? 0) };
      }
      const rows = maxAllowed === null
        ? await db`UPDATE public.user_usage SET meeting_creation_count = meeting_creation_count + 1, updated_at = timezone('utc'::text, now()) WHERE user_id = ${userId} RETURNING meeting_creation_count AS cnt;`
        : await db`UPDATE public.user_usage SET meeting_creation_count = meeting_creation_count + 1, updated_at = timezone('utc'::text, now()) WHERE user_id = ${userId} AND meeting_creation_count < ${maxAllowed} RETURNING meeting_creation_count AS cnt;`;
      if (rows.length > 0) return { allowed: true, count: Number(rows[0].cnt) };
      const cur = await db`SELECT meeting_creation_count AS cnt FROM public.user_usage WHERE user_id = ${userId} LIMIT 1;`;
      return { allowed: false, count: Number(cur[0]?.cnt ?? maxAllowed ?? 0) };
    } catch (err: any) {
      console.warn('[Usage] Neon atomic increment failed, using in-memory store:', err.message);
    }
  }

  let usage = inMemUsage.get(userId);
  if (!usage) {
    usage = {
      user_id: userId,
      ai_generation_count: 0,
      ai_chat_count: 0,
      meeting_creation_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }
  if (maxAllowed !== null && usage[column] >= maxAllowed) {
    return { allowed: false, count: usage[column] };
  }
  usage[column] += 1;
  usage.updated_at = new Date().toISOString();
  inMemUsage.set(userId, usage);
  return { allowed: true, count: usage[column] };
}

export async function checkAndIncrementAiUsage(userId: string): Promise<{
  allowed: boolean;
  plan: 'free' | 'pro';
  used: number;
  limit: number | null;
  message?: string;
}> {
  const subscription = await getUserSubscription(userId);
  const isActivePro = subscription.plan === 'pro' && subscription.subscription_status === 'active';

  const result = await incrementUsageColumnAtomic(
    userId,
    'ai_generation_count',
    isActivePro ? null : FREE_LIMITS.AI_GENERATIONS
  );
  if (isActivePro) {
    return { allowed: true, plan: 'pro', used: result.count, limit: null };
  }
  if (!result.allowed) {
    return {
      allowed: false,
      plan: 'free',
      used: result.count,
      limit: FREE_LIMITS.AI_GENERATIONS,
      message: 'You have reached your free plan limit. Upgrade your plan to continue using AI-powered architecture generation.',
    };
  }
  return {
    allowed: true,
    plan: 'free',
    used: result.count,
    limit: FREE_LIMITS.AI_GENERATIONS,
  };
}

/**
 * Check and increment meeting creation usage atomically.
 * Free users can create up to 3 live meetings.
 */
export async function checkAndIncrementMeetingUsage(userId: string): Promise<{
  allowed: boolean;
  plan: 'free' | 'pro';
  used: number;
  limit: number | null;
  message?: string;
}> {
  const subscription = await getUserSubscription(userId);
  const isActivePro = subscription.plan === 'pro' && subscription.subscription_status === 'active';

  const result = await incrementUsageColumnAtomic(
    userId,
    'meeting_creation_count',
    isActivePro ? null : FREE_LIMITS.MEETINGS
  );
  if (isActivePro) {
    return { allowed: true, plan: 'pro', used: result.count, limit: null };
  }
  if (!result.allowed) {
    return {
      allowed: false,
      plan: 'free',
      used: result.count,
      limit: FREE_LIMITS.MEETINGS,
      message: 'You have reached your free plan limit of 3 meetings. Upgrade your plan to continue hosting live collaborative meetings.',
    };
  }
  return {
    allowed: true,
    plan: 'free',
    used: result.count,
    limit: FREE_LIMITS.MEETINGS,
  };
}

/**
 * Sends a payment invoice email idempotently (at most once per subscription/session/month).
 */
async function dispatchInvoiceEmailOnce(params: {
  userId: string;
  invoiceId: string;
  invoiceKey: string;
  customerEmail?: string | null;
  customerName?: string | null;
  amount: number;
  currency: string;
  expiresAt?: string | null;
  paymentMethod?: string;
}): Promise<void> {
  try {
    const shouldSend = await recordSubscriptionEventIdempotent({
      userId: params.userId,
      provider: 'polar',
      providerEventId: `invoice:${params.invoiceKey}`,
      eventType: 'invoice.sent',
      payload: { invoiceId: params.invoiceId, amount: params.amount, currency: params.currency },
    });

    if (!shouldSend) return;

    let email = params.customerEmail?.trim() || '';
    let name = params.customerName?.trim() || '';

    if ((!email || !name) && isNeonConfigured()) {
      try {
        const db = getSql();
        const profs = await db`
          SELECT email, full_name FROM public.profiles
          WHERE id::text = ${params.userId}::text
          LIMIT 1;
        `;
        if (profs && profs.length > 0) {
          if (!email && profs[0].email) email = String(profs[0].email);
          if (!name && profs[0].full_name) name = String(profs[0].full_name);
        }
      } catch {
        // Ignore profile lookup errors
      }
    }

    if (!email || !email.includes('@')) return;

    await sendInvoiceEmail({
      email,
      name: name || undefined,
      invoiceId: params.invoiceId,
      plan: 'GitToScale Pro (Monthly)',
      amount: params.amount,
      currency: params.currency,
      paidAt: new Date().toISOString(),
      expiresAt: params.expiresAt,
      paymentMethod: params.paymentMethod || 'Card / UPI',
      appUrl: process.env.FRONTEND_URL || process.env.APP_URL,
    });
  } catch (err: any) {
    console.warn('[Subscription] Non-fatal invoice email error:', err?.message || err);
  }
}

/**
 * Activate or upgrade user subscription to Pro
 */
export async function activateSubscription(params: {
  userId: string;
  polarCustomerId?: string | null;
  polarSubscriptionId?: string | null;
  expiresAt?: string | null;
  plan?: 'pro';
  customerEmail?: string | null;
  customerName?: string | null;
  amount?: number;
  currency?: string;
  invoiceKey?: string | null;
}): Promise<UserSubscription> {
  const {
    userId,
    polarCustomerId,
    polarSubscriptionId,
    expiresAt,
    plan = 'pro',
    customerEmail,
    customerName,
    amount = 299,
    currency = 'INR',
    invoiceKey,
  } = params;

  await ensureSubscriptionSchema();

  const now = new Date().toISOString();
  const resolvedExpiresAt = expiresAt
    ? new Date(expiresAt).toISOString()
    : new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  const resolvedInvoiceKey =
    invoiceKey || polarSubscriptionId || `${userId}:${now.slice(0, 7)}`;

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      const rows = await db`
        INSERT INTO public.user_subscriptions (
          user_id, plan, subscription_status, polar_customer_id, polar_subscription_id,
          subscription_start_date, subscription_expiration_date, updated_at
        ) VALUES (
          ${userId}, ${plan}, 'active', ${polarCustomerId || null}, ${polarSubscriptionId || null},
          timezone('utc'::text, now()), ${resolvedExpiresAt}, timezone('utc'::text, now())
        )
        ON CONFLICT (user_id) DO UPDATE SET
          plan = ${plan},
          subscription_status = 'active',
          polar_customer_id = COALESCE(EXCLUDED.polar_customer_id, public.user_subscriptions.polar_customer_id),
          polar_subscription_id = COALESCE(EXCLUDED.polar_subscription_id, public.user_subscriptions.polar_subscription_id),
          subscription_start_date = COALESCE(public.user_subscriptions.subscription_start_date, timezone('utc'::text, now())),
          subscription_expiration_date = COALESCE(EXCLUDED.subscription_expiration_date, public.user_subscriptions.subscription_expiration_date),
          updated_at = timezone('utc'::text, now())
        RETURNING *;
      `;
      if (rows.length > 0) {
        // Record transaction in database
        const tx = await recordUserTransaction({
          userId,
          plan: 'pro',
          amount,
          currency,
          status: 'paid',
          subscriptionId: polarSubscriptionId,
          expiresAt: resolvedExpiresAt,
        }).catch((e) => {
          console.warn('[Subscription] Failed to record transaction log:', e.message);
          return null;
        });

        void dispatchInvoiceEmailOnce({
          userId,
          invoiceId: tx?.id ? `INV-${tx.id.toUpperCase()}` : `INV-${Date.now()}`,
          invoiceKey: resolvedInvoiceKey,
          customerEmail,
          customerName,
          amount,
          currency,
          expiresAt: resolvedExpiresAt,
        });

        return rows[0] as UserSubscription;
      }
    } catch (err: any) {
      console.warn('[Subscription] Neon activate failed, updating memory store:', err.message);
    }
  }

  // Memory fallback
  const sub: UserSubscription = {
    user_id: userId,
    plan: 'pro',
    subscription_status: 'active',
    polar_customer_id: polarCustomerId || null,
    polar_subscription_id: polarSubscriptionId || null,
    subscription_start_date: now,
    subscription_expiration_date: resolvedExpiresAt,
    updated_at: now,
  };
  inMemSubscriptions.set(userId, sub);

  const memTx = await recordUserTransaction({
    userId,
    plan: 'pro',
    amount,
    currency,
    status: 'paid',
    subscriptionId: polarSubscriptionId,
    expiresAt: resolvedExpiresAt,
  }).catch((e) => {
    console.warn('[Subscription] Failed to record in-memory transaction log:', e.message);
    return null;
  });

  void dispatchInvoiceEmailOnce({
    userId,
    invoiceId: memTx?.id ? `INV-${memTx.id.toUpperCase()}` : `INV-${Date.now()}`,
    invoiceKey: resolvedInvoiceKey,
    customerEmail,
    customerName,
    amount,
    currency,
    expiresAt: resolvedExpiresAt,
  });

  return sub;
}

/**
 * Update subscription status (canceled, revoked, past_due)
 */
export async function updateSubscriptionStatus(params: {
  userId?: string;
  polarSubscriptionId?: string;
  polarCustomerId?: string;
  status: 'active' | 'canceled' | 'revoked' | 'past_due';
  plan?: 'free' | 'pro';
  expiresAt?: string | null;
}): Promise<boolean> {
  const { userId, polarSubscriptionId, polarCustomerId, status, plan, expiresAt } = params;

  await ensureSubscriptionSchema();

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      if (userId) {
        await db`
          UPDATE public.user_subscriptions
          SET
            subscription_status = ${status},
            plan = COALESCE(${plan || null}, plan),
            subscription_expiration_date = COALESCE(${expiresAt ? new Date(expiresAt).toISOString() : null}, subscription_expiration_date),
            updated_at = timezone('utc'::text, now())
          WHERE user_id = ${userId};
        `;
        return true;
      } else if (polarSubscriptionId) {
        await db`
          UPDATE public.user_subscriptions
          SET
            subscription_status = ${status},
            plan = COALESCE(${plan || null}, plan),
            subscription_expiration_date = COALESCE(${expiresAt ? new Date(expiresAt).toISOString() : null}, subscription_expiration_date),
            updated_at = timezone('utc'::text, now())
          WHERE polar_subscription_id = ${polarSubscriptionId};
        `;
        return true;
      } else if (polarCustomerId) {
        await db`
          UPDATE public.user_subscriptions
          SET
            subscription_status = ${status},
            plan = COALESCE(${plan || null}, plan),
            subscription_expiration_date = COALESCE(${expiresAt ? new Date(expiresAt).toISOString() : null}, subscription_expiration_date),
            updated_at = timezone('utc'::text, now())
          WHERE polar_customer_id = ${polarCustomerId};
        `;
        return true;
      }
    } catch (err: any) {
      console.warn('[Subscription] Neon status update failed, falling back to memory store:', err.message);
    }
  }

  // Memory fallback
  for (const [key, sub] of inMemSubscriptions.entries()) {
    if (
      (userId && key === userId) ||
      (polarSubscriptionId && sub.polar_subscription_id === polarSubscriptionId) ||
      (polarCustomerId && sub.polar_customer_id === polarCustomerId)
    ) {
      sub.subscription_status = status;
      if (plan) sub.plan = plan;
      if (expiresAt) sub.subscription_expiration_date = expiresAt;
      sub.updated_at = new Date().toISOString();
      inMemSubscriptions.set(key, sub);
      return true;
    }
  }

  return false;
}

/**
 * Find user id by Polar subscription ID or customer ID
 */
export async function findUserIdByPolarId(params: {
  polarSubscriptionId?: string;
  polarCustomerId?: string;
}): Promise<string | null> {
  const { polarSubscriptionId, polarCustomerId } = params;
  if (!polarSubscriptionId && !polarCustomerId) return null;

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      if (polarSubscriptionId) {
        const rows = await db`
          SELECT user_id FROM public.user_subscriptions
          WHERE polar_subscription_id = ${polarSubscriptionId}
          LIMIT 1;
        `;
        if (rows.length > 0) return rows[0].user_id;
      }
      if (polarCustomerId) {
        const rows = await db`
          SELECT user_id FROM public.user_subscriptions
          WHERE polar_customer_id = ${polarCustomerId}
          LIMIT 1;
        `;
        if (rows.length > 0) return rows[0].user_id;
      }
    } catch (err: any) {
      console.warn('[Subscription] Neon lookup failed:', err.message);
    }
  }

  for (const [key, sub] of inMemSubscriptions.entries()) {
    if (
      (polarSubscriptionId && sub.polar_subscription_id === polarSubscriptionId) ||
      (polarCustomerId && sub.polar_customer_id === polarCustomerId)
    ) {
      return key;
    }
  }

  return null;
}

/**
 * Record a transaction for a user payment
 */
export async function recordSubscriptionEventIdempotent(params: {
  userId?: string | null;
  provider?: string;
  providerEventId?: string | null;
  eventType: string;
  payload?: any;
}): Promise<boolean> {
  const { userId = null, provider = 'polar', providerEventId = null, eventType, payload = {} } = params;
  await ensureSubscriptionSchema();

  if (providerEventId) {
    const dedupeKey = `${provider}:${providerEventId}`;
    if (inMemProcessedEvents.has(dedupeKey)) {
      return false;
    }

    if (isNeonConfigured()) {
      try {
        const db = getSql();
        const rows = await db`
          INSERT INTO public.subscription_events (user_id, provider, provider_event_id, event_type, payload)
          VALUES (${userId}, ${provider}, ${providerEventId}, ${eventType}, ${JSON.stringify(payload)}::jsonb)
          ON CONFLICT (provider, provider_event_id) WHERE provider_event_id IS NOT NULL DO NOTHING
          RETURNING id;
        `;
        if (!rows || rows.length === 0) {
          inMemProcessedEvents.add(dedupeKey);
          return false;
        }
        inMemProcessedEvents.add(dedupeKey);
        return true;
      } catch (err: any) {
        console.warn('[Subscription Events] Neon insert warning:', err.message);
      }
    }

    inMemProcessedEvents.add(dedupeKey);
    return true;
  }

  // Event without external webhook-id -> still log for audit
  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        INSERT INTO public.subscription_events (user_id, provider, provider_event_id, event_type, payload)
        VALUES (${userId}, ${provider}, NULL, ${eventType}, ${JSON.stringify(payload)}::jsonb);
      `;
    } catch {}
  }
  return true;
}

export async function recordUserTransaction(params: {
  userId: string;
  plan?: 'pro' | 'free';
  amount?: number;
  currency?: string;
  status?: 'paid' | 'activated' | 'canceled' | 'refunded' | 'expired';
  paymentMethod?: string;
  sessionId?: string | null;
  subscriptionId?: string | null;
  providerEventId?: string | null;
  metadata?: Record<string, any>;
  startDate?: string;
  expiresAt?: string | null;
}): Promise<UserTransaction> {
  const {
    userId,
    plan = 'pro',
    amount = 299,
    currency = 'INR',
    status = 'paid',
    paymentMethod = 'Card / UPI',
    sessionId = null,
    subscriptionId = null,
    providerEventId = null,
    metadata = {},
    startDate = new Date().toISOString(),
    expiresAt = null,
  } = params;

  const id = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();
  const amountMinor = Math.round(Number(amount) * 100);

  await ensureSubscriptionSchema();

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      const rows = await db`
        INSERT INTO public.user_transactions (
          id, user_id, plan, amount, amount_minor, currency, status, payment_method,
          provider, provider_transaction_id, provider_event_id, session_id,
          subscription_id, metadata, start_date, expires_at, created_at, updated_at
        ) VALUES (
          ${id}, ${userId}, ${plan}, ${amount}, ${amountMinor}, ${currency}, ${status}, ${paymentMethod},
          'polar', ${sessionId}, ${providerEventId}, ${sessionId},
          ${subscriptionId}, ${JSON.stringify(metadata)}::jsonb, ${startDate}, ${expiresAt}, ${now}, ${now}
        )
        ON CONFLICT (provider, provider_transaction_id) WHERE provider_transaction_id IS NOT NULL
        DO UPDATE SET status = EXCLUDED.status, updated_at = EXCLUDED.updated_at
        RETURNING *;
      `;
      if (rows.length > 0) {
        return rows[0] as UserTransaction;
      }
    } catch (err: any) {
      console.warn('[Transaction] Neon insert failed, using memory store:', err.message);
    }
  }

  const tx: UserTransaction = {
    id,
    user_id: userId,
    plan,
    amount,
    currency,
    status,
    payment_method: paymentMethod,
    session_id: sessionId,
    subscription_id: subscriptionId,
    start_date: startDate,
    expires_at: expiresAt,
    created_at: now,
  };
  inMemTransactions.unshift(tx);
  return tx;
}

/**
 * Get all transactions for a user
 */
export async function getUserTransactions(userId: string): Promise<UserTransaction[]> {
  await ensureSubscriptionSchema();

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      const rows = await db`
        SELECT * FROM public.user_transactions
        WHERE user_id = ${userId}
        ORDER BY created_at DESC;
      `;
      return rows as UserTransaction[];
    } catch (err: any) {
      console.warn('[Transaction] Neon fetch failed, falling back to memory store:', err.message);
    }
  }

  return inMemTransactions.filter((tx) => tx.user_id === userId);
}

/**
 * Cancel a user's active subscription
 */
export async function cancelUserSubscription(userId: string): Promise<{
  success: boolean;
  message: string;
  subscription: UserSubscription;
}> {
  await ensureSubscriptionSchema();

  // 1. Update subscription status to 'canceled'
  await updateSubscriptionStatus({
    userId,
    status: 'canceled',
  });

  const updatedSub = await getUserSubscription(userId);

  // 2. Mark any active transaction as canceled
  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        UPDATE public.user_transactions
        SET status = 'canceled'
        WHERE user_id = ${userId} AND status = 'paid';
      `;
    } catch (err: any) {
      console.warn('[Transaction] Neon cancel update failed:', err.message);
    }
  }

  inMemTransactions.forEach((tx) => {
    if (tx.user_id === userId && tx.status === 'paid') {
      tx.status = 'canceled';
    }
  });

  return {
    success: true,
    message: 'Subscription has been canceled successfully. You will retain access until the end of the billing period.',
    subscription: updatedSub,
  };
}
