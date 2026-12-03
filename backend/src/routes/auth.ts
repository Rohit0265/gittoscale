import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { sendSignupTelegramNotification } from '../services/telegramService.js';
import { sendWelcomeEmail } from '../services/emailService.js';
import {
  isNeonConfigured,
  upsertUserProfile,
  getUserProfile,
  getUserProfileByEmail,
  markWelcomeEmailSent,
  markTelegramNotified,
} from '../services/neon.js';

const router = Router();

// In-memory mock session storage (no DB connected)
const mockUsers: Array<{ id: string; email: string; name: string; createdAt: string }> = [
  {
    id: 'usr_demo',
    email: 'demo@gittoscale.tech',
    name: 'GitToScale Engineer',
    createdAt: new Date().toISOString(),
  },
];

/**
 * POST /api/auth/login
 * Mock user authentication without database connection
 */
router.post('/login', (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_MOCK_AUTH !== 'true') {
    return res.status(403).json({
      success: false,
      error: 'Forbidden',
      message: 'Passwordless mock authentication is disabled in production. Please sign in via Supabase Auth.',
    });
  }

  const { email } = req.body || {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({
      success: false,
      error: 'Please provide a valid email address.',
    });
  }

  // Find or create in-memory mock user
  let user = mockUsers.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user) {
    user = {
      id: `usr_${Math.random().toString(36).substring(2, 9)}`,
      email: email.trim().toLowerCase(),
      name: email.split('@')[0],
      createdAt: new Date().toISOString(),
    };
    mockUsers.push(user);
  }

  const mockToken = `mock_jwt_${Buffer.from(JSON.stringify({ id: user.id, email: user.email })).toString('base64')}`;

  return res.json({
    success: true,
    message: 'Signed in successfully (mock session).',
    token: mockToken,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
    },
  });
});

/**
 * POST /api/auth/signup
 * Mock user registration without database connection
 */
router.post('/signup', (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_MOCK_AUTH !== 'true') {
    return res.status(403).json({
      success: false,
      error: 'Forbidden',
      message: 'Passwordless mock registration is disabled in production. Please sign up via Supabase Auth.',
    });
  }

  const { name, email } = req.body || {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({
      success: false,
      error: 'Please provide a valid email address.',
    });
  }

  const cleanName = (typeof name === 'string' && name.trim()) || email.split('@')[0];

  const user = {
    id: `usr_${Math.random().toString(36).substring(2, 9)}`,
    email: email.trim().toLowerCase(),
    name: cleanName,
    createdAt: new Date().toISOString(),
  };

  mockUsers.push(user);

  // Send Telegram alert for new mock user signup
  sendSignupTelegramNotification({
    name: user.name,
    email: user.email,
    userId: user.id,
    provider: 'Mock / Dev',
    createdAt: user.createdAt,
  }).catch((err) => {
    console.warn('[Auth Route] Failed to send Telegram notification:', err);
  });

  // Send Custom Welcome Template Email to newly registered user
  sendWelcomeEmail({
    name: user.name,
    email: user.email,
    userId: user.id,
    provider: 'Mock / Dev',
  }).catch((err) => {
    console.warn('[Auth Route] Failed to dispatch welcome email:', err);
  });

  const mockToken = `mock_jwt_${Buffer.from(JSON.stringify({ id: user.id, email: user.email })).toString('base64')}`;

  return res.status(201).json({
    success: true,
    message: 'Account created successfully (mock session).',
    token: mockToken,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
    },
  });
});

/**
 * POST /api/auth/notify-signup
 * Dispatches a Telegram notification and welcome email when a user signs up via Supabase (OAuth or Email/Password).
 * Uses database-backed flags (telegram_notified & welcome_email_sent) to prevent duplicate alerts.
 */
router.post('/notify-signup', requireAuth, async (req: Request, res: Response) => {
  const authUser = (req as any).user!;
  const { name, email, userId, avatarUrl, provider, createdAt } = req.body || {};

  if (userId && String(userId).trim() !== authUser.id) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: Cannot trigger signup notification for another user.',
    });
  }

  const resolvedEmail = authUser.email || email;
  if (!resolvedEmail || typeof resolvedEmail !== 'string' || !resolvedEmail.includes('@')) {
    return res.status(400).json({
      success: false,
      error: 'Valid email is required',
    });
  }

  const cleanEmail = resolvedEmail.trim().toLowerCase();
  const cleanName = (typeof name === 'string' && name.trim()) || authUser.fullName || cleanEmail.split('@')[0];
  const effectiveUserId = authUser.id;

  let needsTelegramAlert = true;
  let needsWelcomeEmail = true;

  // 1. Check existing state in PostgreSQL (Neon) database
  if (isNeonConfigured()) {
    try {
      const existing = (await getUserProfile(effectiveUserId)) || (await getUserProfileByEmail(cleanEmail));
      if (existing) {
        if (existing.telegram_notified) {
          needsTelegramAlert = false;
        }
        if (existing.welcome_email_sent) {
          needsWelcomeEmail = false;
        }
      }

      await upsertUserProfile({
        id: effectiveUserId,
        full_name: cleanName,
        email: cleanEmail,
        avatar_url: typeof avatarUrl === 'string' ? avatarUrl : null,
      });
      console.log('[Auth Route] Stored/updated user profile in Neon database:', cleanEmail);
    } catch (dbErr) {
      console.error('[Auth Route] Failed to check/save user profile in Neon:', dbErr);
    }
  }

  try {
    // Dispatch Telegram alert if not yet sent for this account
    if (needsTelegramAlert) {
      sendSignupTelegramNotification({
        name: cleanName,
        email: cleanEmail,
        userId: effectiveUserId,
        provider: typeof provider === 'string' ? provider : undefined,
        createdAt: typeof createdAt === 'string' ? createdAt : new Date().toISOString(),
      })
        .then((sent) => {
          if (sent) {
            markTelegramNotified(effectiveUserId);
          }
        })
        .catch((err) => {
          console.warn('[Auth Route] Telegram signup alert error:', err);
        });
    }

    // Dispatch custom template welcome email to the newly onboarded user
    if (needsWelcomeEmail) {
      sendWelcomeEmail({
        name: cleanName,
        email: cleanEmail,
        userId: effectiveUserId,
        provider: typeof provider === 'string' ? provider : undefined,
      })
        .then((res) => {
          if (res.success) {
            markWelcomeEmailSent(effectiveUserId);
          }
        })
        .catch((err) => {
          console.warn('[Auth Route] Welcome email dispatch error:', err);
        });
    }

    return res.json({
      success: true,
      message: needsTelegramAlert || needsWelcomeEmail ? 'New signup processed and notifications queued.' : 'Existing user profile synced.',
      needsTelegramAlert,
      needsWelcomeEmail,
      user: {
        id: effectiveUserId,
        name: cleanName,
        email: cleanEmail,
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to dispatch notification',
    });
  }
});

/**
 * POST /api/auth/sync-profile
 * Saves or updates authenticated user profile in PostgreSQL (Neon).
 * Automatically delivers pending welcome email and telegram alerts if not yet fulfilled.
 */
router.post('/sync-profile', requireAuth, async (req: Request, res: Response) => {
  const { id, email, fullName, avatarUrl, provider } = req.body || {};
  const authUser = (req as any).user!;

  if (id && String(id).trim() !== authUser.id) {
    return res.status(403).json({ success: false, error: 'Cannot sync profile for another user' });
  }

  const effectiveEmail = email || authUser.email;
  if (!effectiveEmail) {
    return res.status(400).json({ success: false, error: 'email is required' });
  }

  if (isNeonConfigured()) {
    try {
      const cleanEmail = String(effectiveEmail).trim().toLowerCase();
      const effectiveId = authUser.id;
      const existing = (await getUserProfile(effectiveId)) || (await getUserProfileByEmail(cleanEmail));

      const profile = await upsertUserProfile({
        id: effectiveId,
        full_name: fullName,
        email: cleanEmail,
        avatar_url: avatarUrl || null,
      });

      // Check whether this account still requires welcome email or telegram alert
      const needsTelegram = !existing?.telegram_notified;
      const needsEmail = !existing?.welcome_email_sent;

      if (needsTelegram) {
        sendSignupTelegramNotification({
          name: fullName || cleanEmail.split('@')[0],
          email: cleanEmail,
          userId: effectiveId,
          provider: typeof provider === 'string' ? provider : 'OAuth / SSO',
          createdAt: existing?.created_at || new Date().toISOString(),
        })
          .then((sent) => {
            if (sent) markTelegramNotified(effectiveId);
          })
          .catch((err) => {
            console.warn('[Auth Route Sync] Telegram alert error:', err);
          });
      }

      if (needsEmail) {
        sendWelcomeEmail({
          name: fullName || cleanEmail.split('@')[0],
          email: cleanEmail,
          userId: effectiveId,
          provider: typeof provider === 'string' ? provider : 'OAuth / SSO',
        })
          .then((res) => {
            if (res.success) markWelcomeEmailSent(effectiveId);
          })
          .catch((err) => {
            console.warn('[Auth Route Sync] Welcome email error:', err);
          });
      }

      return res.json({ success: true, profile });
    } catch (err: any) {
      console.error('[Auth Route] Error syncing user profile:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.json({ success: true, message: 'Database not configured, skipped' });
});

/**
 * GET /api/auth/profile/:id
 * Fetches user profile from database
 */
router.get('/profile/:id', requireAuth, async (req: Request, res: Response) => {
  const userId = req.params.id;
  if (!userId) {
    return res.status(400).json({ success: false, error: 'userId is required' });
  }

  if (isNeonConfigured()) {
    try {
      const profile = await getUserProfile(userId);
      if (profile) {
        if ((req as any).user?.id === userId) {
          return res.json({ success: true, profile });
        }
        return res.json({
          success: true,
          profile: {
            id: profile.id,
            full_name: profile.full_name,
            avatar_url: profile.avatar_url,
          },
        });
      }
      return res.status(404).json({ success: false, error: 'Profile not found' });
    } catch (err: any) {
      console.warn('[Auth Route] Warning fetching user profile from Neon:', err.message);
      return res.status(404).json({ success: false, error: 'Profile not found' });
    }
  }

  return res.status(404).json({ success: false, error: 'Profile not found' });
});

/**
 * POST /api/auth/logout
 * Clears session and authentication cookies
 */
router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('sb-access-token', { path: '/' });
  res.clearCookie('sb-refresh-token', { path: '/' });
  res.clearCookie('session', { path: '/' });
  res.clearCookie('token', { path: '/' });
  return res.json({
    success: true,
    message: 'Logged out and session cookies cleared.',
  });
});

/**
 * GET /api/auth/me
 * Returns current authenticated user state
 */
router.get('/me', requireAuth, (req: Request, res: Response) => {
  const authUser = (req as any).user;
  return res.json({
    success: true,
    authenticated: true,
    user: authUser,
  });
});

/**
 * POST /api/auth/test-welcome-email
 * Sends or previews a test custom welcome email (for verification or admin testing)
 */
router.post('/test-welcome-email', requireAuth, async (req: Request, res: Response) => {
  const authUser = (req as any).user;
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!authUser?.email || !adminEmails.includes(authUser.email.toLowerCase())) {
    return res.status(403).json({ success: false, error: 'Admin access required' });
  }
  const { email, name } = req.body || {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({
      success: false,
      error: 'Please provide a valid email address.',
    });
  }

  const result = await sendWelcomeEmail({
    email,
    name: typeof name === 'string' ? name : undefined,
  });

  return res.json({
    success: result.success,
    result,
  });
});

export default router;

