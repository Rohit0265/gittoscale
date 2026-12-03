import crypto from 'node:crypto';
import {
  activateSubscription,
  updateSubscriptionStatus,
  findUserIdByPolarId,
  recordSubscriptionEventIdempotent,
} from './subscriptionService.js';

export function getPolarBaseUrl(): string {
  const server = (
    process.env.POLAR_SERVER ||
    (process.env.POLAR_ACCESS_TOKEN?.trim().startsWith('polar_live_') ? 'production' : 'sandbox')
  )
    .trim()
    .toLowerCase();
  return server === 'production' ? 'https://api.polar.sh/v1' : 'https://sandbox-api.polar.sh/v1';
}

export function getPolarAccessToken(): string {
  return (process.env.POLAR_ACCESS_TOKEN || '').trim();
}

export function getPolarWebhookSecret(): string {
  return (process.env.POLAR_WEBHOOK_SECRET || '').trim();
}

export function getPolarProductId(): string {
  return (process.env.POLAR_PRODUCT_ID || 'prod_gittoscale_pro').trim();
}

export function getFrontendUrl(): string {
  return (
    process.env.FRONTEND_URL ||
    process.env.APP_URL ||
    'http://localhost:5173'
  ).replace(/\/$/, '');
}

export interface CheckoutResult {
  url: string;
  id?: string;
  isMock?: boolean;
}

/**
 * Creates a Polar checkout session for a given user.
 * Returns the checkout URL to redirect the user to.
 */
export async function createPolarCheckoutSession(user: {
  id: string;
  email: string;
  fullName?: string;
}): Promise<CheckoutResult> {
  const token = getPolarAccessToken();
  const productId = getPolarProductId();
  const frontendUrl = getFrontendUrl();
  const successUrl = `${frontendUrl}/payment?status=success&session_id={CHECKOUT_ID}`;

  // If no Polar token is configured or in test mode, return a simulated checkout URL
  if (!token || token === 'mock' || process.env.NODE_ENV === 'test') {
    const mockCheckoutId = `chk_mock_${crypto.randomBytes(8).toString('hex')}`;
    return {
      url: `${frontendUrl}/payment?status=mock_checkout&session_id=${mockCheckoutId}&userId=${encodeURIComponent(user.id)}`,
      id: mockCheckoutId,
      isMock: true,
    };
  }

  const baseUrl = getPolarBaseUrl();

  // Call official Polar v1 Checkouts endpoint
  const response = await fetch(`${baseUrl}/checkouts/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      products: [productId],
      success_url: successUrl,
      customer_email: user.email,
      metadata: {
        userId: user.id,
        userEmail: user.email,
        fullName: user.fullName || '',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error(`[Polar Checkout API Error] (${baseUrl}) HTTP ${response.status}:`, errText);
    throw new Error(`Polar checkout creation failed (${response.status} from ${baseUrl}): ${errText}`);
  }

  const data = (await response.json()) as any;
  const checkoutUrl = data.url || data.client_secret;

  if (!checkoutUrl) {
    console.error('[Polar Checkout] No url in checkout response:', data);
    throw new Error('Polar did not return a valid checkout URL.');
  }

  return {
    url: checkoutUrl,
    id: data.id,
    isMock: false,
  };
}

/**
 * Directly verifies a checkout session with Polar's API
 * and immediately activates the user's Pro subscription.
 * Provides instant sync upon return to success_url without relying solely on webhooks.
 */
export async function verifyAndActivateCheckoutSession(
  sessionId: string,
  fallbackUserId?: string
): Promise<{ success: boolean; plan: string; message: string }> {
  const token = getPolarAccessToken();
  const baseUrl = getPolarBaseUrl();

  if (!token || token === 'mock') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Payment provider is not configured in production.');
    }
    if (fallbackUserId) {
      await activateSubscription({
        userId: fallbackUserId,
        polarCustomerId: `cust_mock_${Date.now()}`,
        polarSubscriptionId: `sub_mock_${Date.now()}`,
        expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
        plan: 'pro',
      });
      return { success: true, plan: 'pro', message: 'Mock subscription activated.' };
    }
    throw new Error('No user or token provided.');
  }

  const response = await fetch(`${baseUrl}/checkouts/${encodeURIComponent(sessionId)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error(`[Polar Verify Checkout Error ${response.status}]`, errText);
    throw new Error(`Failed to verify checkout session with Polar (${response.status}): ${errText}`);
  }

  const checkout = (await response.json()) as any;
  const status = checkout.status; // 'succeeded' | 'confirmed' | 'open'
  console.log(`[Polar Checkout Verification] Session ${sessionId} status: ${status}`);

  if (status === 'succeeded' || status === 'confirmed') {
    const metadataUserId = checkout.metadata?.userId || checkout.metadata?.user_id;
    if (metadataUserId && fallbackUserId && metadataUserId !== fallbackUserId) {
      throw new Error('Checkout session does not belong to the authenticated user.');
    }
    const userId = metadataUserId || fallbackUserId;
    if (!userId) {
      throw new Error('Unable to identify user for this checkout session.');
    }

    // Note: checkout.expires_at is when the checkout link expires (~24h), NOT the subscription period end.
    let expiresAt: string =
      checkout.current_period_end ||
      checkout.subscription?.current_period_end ||
      '';

    if (!expiresAt && checkout.subscription_id) {
      try {
        const subRes = await fetch(`${baseUrl}/subscriptions/${encodeURIComponent(checkout.subscription_id)}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        if (subRes.ok) {
          const subData = (await subRes.json()) as any;
          if (subData?.current_period_end) {
            expiresAt = subData.current_period_end;
          }
        }
      } catch {
        // Fallback to 30-day cycle below
      }
    }

    if (!expiresAt) {
      expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    }

    const rawAmount = typeof checkout.total_amount === 'number' ? checkout.total_amount : checkout.amount;
    const resolvedAmount = typeof rawAmount === 'number' && rawAmount > 0 ? rawAmount / 100 : 299;
    const resolvedCurrency = (checkout.currency || 'INR').toUpperCase();

    await activateSubscription({
      userId,
      polarCustomerId: checkout.customer_id || null,
      polarSubscriptionId: checkout.subscription_id || checkout.id,
      expiresAt,
      plan: 'pro',
      customerEmail: checkout.customer_email || checkout.metadata?.userEmail || null,
      customerName: checkout.customer_name || checkout.metadata?.fullName || null,
      amount: resolvedAmount,
      currency: resolvedCurrency,
      invoiceKey: checkout.subscription_id || checkout.id,
    });

    return {
      success: true,
      plan: 'pro',
      message: 'Subscription successfully verified and activated.',
    };
  }

  return {
    success: false,
    plan: 'free',
    message: `Checkout session status is '${status}'. Not yet completed.`,
  };
}

/**
 * Verify Polar webhook cryptographic signature.
 * Supports Standard Webhooks (Svix) specification headers:
 * - webhook-id
 * - webhook-timestamp
 * - webhook-signature
 * as well as direct HMAC-SHA256 signature headers.
 */
export function verifyPolarWebhookSignature(
  rawBody: Buffer | string,
  headers: Record<string, string | string[] | undefined>
): boolean {
  const secret = getPolarWebhookSecret();
  if (!secret) {
    console.warn('[Polar Webhook] POLAR_WEBHOOK_SECRET is not configured.');
    return false;
  }

  const rawBodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf-8');
  const rawBodyStr = rawBodyBuffer.toString('utf-8');

  // 1. Check Standard Webhooks headers
  const webhookId = (headers['webhook-id'] || headers['Webhook-Id']) as string | undefined;
  const webhookTimestamp = (headers['webhook-timestamp'] || headers['Webhook-Timestamp']) as string | undefined;
  const webhookSignature = (headers['webhook-signature'] || headers['Webhook-Signature']) as string | undefined;

  if (webhookId && webhookTimestamp && webhookSignature) {
    // Check timestamp freshness (within 5 minutes = 300 seconds)
    const timestampSec = parseInt(webhookTimestamp, 10);
    const nowSec = Math.floor(Date.now() / 1000);
    if (isNaN(timestampSec) || Math.abs(nowSec - timestampSec) > 300) {
      console.warn('[Polar Webhook] Timestamp out of tolerance or invalid.');
      return false;
    }

    // Secret can be whsec_... (base64 encoded) or raw string
    let keyBuffer: Buffer;
    if (secret.startsWith('whsec_')) {
      keyBuffer = Buffer.from(secret.substring(6), 'base64');
    } else {
      keyBuffer = Buffer.from(secret, 'utf-8');
    }

    const signedPayload = `${webhookId}.${webhookTimestamp}.${rawBodyStr}`;
    const hmac = crypto.createHmac('sha256', keyBuffer);
    hmac.update(signedPayload);
    const expectedSig = hmac.digest('base64');

    // webhookSignature can be a list: "v1,sig1 v1,sig2"
    const sigTokens = webhookSignature.split(' ');
    for (const token of sigTokens) {
      const parts = token.split(',');
      if (parts.length >= 2 && parts[0] === 'v1') {
        const receivedSig = parts.slice(1).join(',');
        try {
          if (
            expectedSig.length === receivedSig.length &&
            crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(receivedSig))
          ) {
            return true;
          }
        } catch {}
      }
    }
  }

  // 2. Direct HMAC-SHA256 signature header check (e.g., 'x-polar-signature')
  const directSig = (headers['x-polar-signature'] || headers['x-signature']) as string | undefined;
  if (directSig) {
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(rawBodyBuffer);
    const expectedHex = hmac.digest('hex');
    const expectedBase64 = hmac.digest('base64');
    if (
      directSig === expectedHex ||
      directSig === expectedBase64 ||
      directSig === `sha256=${expectedHex}`
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Process a verified Polar webhook event.
 * Never trust client-side messages; only activate or update through backend webhook validation.
 */
export async function handlePolarWebhookEvent(
  event: any,
  webhookId?: string
): Promise<{
  processed: boolean;
  duplicate?: boolean;
  event: string;
  userId?: string | null;
  message?: string;
}> {
  const eventType = event.type || event.event;
  const data = event.data || {};

  console.log(`[Polar Webhook] Received event: ${eventType}`);

  let userId =
    data.metadata?.userId ||
    data.metadata?.user_id ||
    data.customer?.metadata?.userId ||
    null;

  // Idempotency guard against webhook replay / duplicate deliveries
  const isNewEvent = await recordSubscriptionEventIdempotent({
    userId,
    provider: 'polar',
    providerEventId: webhookId || event.id || null,
    eventType: String(eventType || 'unknown'),
    payload: event,
  });
  if (!isNewEvent) {
    return {
      processed: false,
      duplicate: true,
      event: String(eventType || 'unknown'),
      userId,
      message: 'Duplicate webhook event ignored',
    };
  }

  const polarSubscriptionId = data.subscription_id || (eventType.startsWith('subscription.') ? data.id : null);
  const polarCustomerId = data.customer_id || data.customer?.id || null;

  if (!userId) {
    // Try to find user from existing records by subscription or customer id
    userId = await findUserIdByPolarId({
      polarSubscriptionId: polarSubscriptionId || undefined,
      polarCustomerId: polarCustomerId || undefined,
    });
  }

  // Note: Do NOT read data.expires_at here — on checkout.updated events, data.expires_at is the 24h checkout link expiry.
  const expiresAt =
    data.current_period_end ||
    data.ends_at ||
    (data.current_period_end_timestamp ? new Date(data.current_period_end_timestamp * 1000).toISOString() : null) ||
    new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

  const customerEmail = data.customer_email || data.customer?.email || data.metadata?.userEmail || data.metadata?.email || null;
  const customerName = data.customer_name || data.customer?.name || data.metadata?.fullName || null;
  const rawAmount = typeof data.total_amount === 'number' ? data.total_amount : data.amount;
  const resolvedAmount = typeof rawAmount === 'number' && rawAmount > 0 ? rawAmount / 100 : 299;
  const resolvedCurrency = (data.currency || 'INR').toUpperCase();

  switch (eventType) {
    case 'checkout.updated': {
      if (data.status === 'succeeded' || data.status === 'confirmed') {
        if (userId) {
          await activateSubscription({
            userId,
            polarCustomerId,
            polarSubscriptionId: data.subscription_id || data.id,
            expiresAt,
            plan: 'pro',
            customerEmail,
            customerName,
            amount: resolvedAmount,
            currency: resolvedCurrency,
            invoiceKey: data.subscription_id || data.id,
          });
          return { processed: true, event: eventType, userId, message: 'Subscription activated via checkout' };
        }
      }
      break;
    }

    case 'order.created': {
      // One-time or first order for a subscription
      if (userId) {
        await activateSubscription({
          userId,
          polarCustomerId,
          polarSubscriptionId,
          expiresAt,
          plan: 'pro',
          customerEmail,
          customerName,
          amount: resolvedAmount,
          currency: resolvedCurrency,
          invoiceKey: polarSubscriptionId || data.id,
        });
        return { processed: true, event: eventType, userId, message: 'Subscription activated via order' };
      }
      break;
    }

    case 'subscription.created':
    case 'subscription.active': {
      if (userId) {
        await activateSubscription({
          userId,
          polarCustomerId,
          polarSubscriptionId: data.id || polarSubscriptionId,
          expiresAt,
          plan: 'pro',
          customerEmail,
          customerName,
          amount: resolvedAmount,
          currency: resolvedCurrency,
          invoiceKey: data.id || polarSubscriptionId,
        });
        return { processed: true, event: eventType, userId, message: 'Subscription activated' };
      }
      break;
    }

    case 'subscription.updated': {
      const status = data.status === 'active' ? 'active' : data.status === 'canceled' ? 'canceled' : 'active';
      const plan = status === 'active' ? 'pro' : 'free';
      await updateSubscriptionStatus({
        userId: userId || undefined,
        polarSubscriptionId: data.id || polarSubscriptionId,
        polarCustomerId,
        status,
        plan,
        expiresAt,
      });
      return { processed: true, event: eventType, userId, message: 'Subscription updated' };
    }

    case 'subscription.canceled': {
      await updateSubscriptionStatus({
        userId: userId || undefined,
        polarSubscriptionId: data.id || polarSubscriptionId,
        polarCustomerId,
        status: 'canceled',
        expiresAt,
      });
      return { processed: true, event: eventType, userId, message: 'Subscription canceled' };
    }

    case 'subscription.revoked': {
      await updateSubscriptionStatus({
        userId: userId || undefined,
        polarSubscriptionId: data.id || polarSubscriptionId,
        polarCustomerId,
        status: 'revoked',
        plan: 'free',
      });
      return { processed: true, event: eventType, userId, message: 'Subscription revoked' };
    }

    case 'checkout.created':
      return { processed: true, event: eventType, userId, message: 'Checkout session initiated' };

    default:
      console.log(`[Polar Webhook] Unhandled event type: ${eventType}`);
      return { processed: false, event: eventType, userId, message: 'Event ignored' };
  }

  return { processed: false, event: eventType, userId, message: 'User could not be identified' };
}
