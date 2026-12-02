import https from 'https';
import { generateSignupEmailTemplate } from '../templates/signupEmailTemplate.js';
import { generateInvoiceEmailTemplate as buildInvoiceEmailTemplate } from '../templates/invoiceEmailTemplate.js';

/**
 * GitToScale Email Service
 * Handles custom transactional email dispatch for new user signups,
 * invitations, and system notifications.
 */

export interface EmailAttachment {
  filename: string;
  content: string;
  contentType?: string;
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

export interface WelcomeEmailPayload {
  name?: string;
  email: string;
  userId?: string;
  provider?: string;
  appUrl?: string;
}

export interface InvoiceEmailPayload {
  name?: string;
  email: string;
  invoiceId: string;
  plan?: string;
  amount: number;
  currency?: string;
  paidAt?: string;
  expiresAt?: string | null;
  paymentMethod?: string;
  appUrl?: string;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  provider: 'resend' | 'sendgrid' | 'simulated';
  error?: string;
}

function getFromAddress(override?: string): string {
  if (override) return override;
  if (process.env.EMAIL_FROM) return process.env.EMAIL_FROM;
  // If custom domain is not yet verified on Resend, onboarding@resend.dev is the official default
  return 'GitToScale <onboarding@resend.dev>';
}

const APP_URL = process.env.APP_URL || 'https://gittoscale.tech';

/**
 * Strips HTML tags to generate a clean plain-text fallback.
 */
function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<a\s+[^>]*href=["']([^"']*)["'][^>]*>(.*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .trim();
}

/**
 * Generates an impeccably designed, responsive, dark/light email template for new GitToScale signups.
 */
export function generateWelcomeEmailTemplate(payload: WelcomeEmailPayload): { subject: string; html: string; text: string } {
  return generateSignupEmailTemplate({
    name: payload.name,
    email: payload.email,
    appUrl: payload.appUrl || APP_URL,
  });
}

/**
 * Dispatches an email through Resend API (HTTPS).
 */
async function sendViaResend(apiKey: string, options: SendEmailOptions): Promise<SendEmailResult> {
  return new Promise((resolve) => {
    const payloadBody: Record<string, any> = {
      from: getFromAddress(options.from),
      to: Array.isArray(options.to) ? options.to : [options.to],
      subject: options.subject,
      html: options.html,
      text: options.text || htmlToPlainText(options.html),
      reply_to: options.replyTo,
    };
    if (options.attachments && options.attachments.length > 0) {
      payloadBody.attachments = options.attachments.map((att) => ({
        filename: att.filename,
        content: Buffer.from(att.content, 'utf-8').toString('base64'),
      }));
    }
    const payload = JSON.stringify(payloadBody);

    const req = https.request(
      {
        hostname: 'api.resend.com',
        port: 443,
        path: '/emails',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 10000,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            const data = JSON.parse(body);
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300 && data.id) {
              console.log(`[EmailService] ✅ Email delivered via Resend (id: ${data.id}) to:`, options.to);
              resolve({
                success: true,
                messageId: data.id,
                provider: 'resend',
              });
            } else {
              console.warn('[EmailService] ⚠️ Resend API error response:', res.statusCode, body);
              resolve({
                success: false,
                provider: 'resend',
                error: data.message || `Resend error ${res.statusCode}: ${body}`,
              });
            }
          } catch (e: any) {
            resolve({
              success: false,
              provider: 'resend',
              error: e.message || 'Failed to parse Resend response',
            });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      resolve({
        success: false,
        provider: 'resend',
        error: 'Resend HTTP request timed out after 10000ms',
      });
    });

    req.on('error', (err) => {
      resolve({
        success: false,
        provider: 'resend',
        error: err.message,
      });
    });

    req.write(payload);
    req.end();
  });
}

/**
 * Dispatches an email through SendGrid API (HTTPS).
 */
async function sendViaSendGrid(apiKey: string, options: SendEmailOptions): Promise<SendEmailResult> {
  return new Promise((resolve) => {
    const recipients = Array.isArray(options.to)
      ? options.to.map((email) => ({ email }))
      : [{ email: options.to }];

    const payloadBody: Record<string, any> = {
      personalizations: [{ to: recipients }],
      from: { email: getFromAddress(options.from).replace(/.*<([^>]+)>.*/, '$1') },
      subject: options.subject,
      content: [
        { type: 'text/plain', value: options.text || htmlToPlainText(options.html) },
        { type: 'text/html', value: options.html },
      ],
    };
    if (options.attachments && options.attachments.length > 0) {
      payloadBody.attachments = options.attachments.map((att) => ({
        filename: att.filename,
        type: att.contentType || 'text/html',
        disposition: 'attachment',
        content: Buffer.from(att.content, 'utf-8').toString('base64'),
      }));
    }
    const payload = JSON.stringify(payloadBody);

    const req = https.request(
      {
        hostname: 'api.sendgrid.com',
        port: 443,
        path: '/v3/mail/send',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 10000,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve({
              success: true,
              messageId: (res.headers['x-message-id'] as string) || `sg_${Date.now()}`,
              provider: 'sendgrid',
            });
          } else {
            console.warn('[EmailService] SendGrid API error response:', res.statusCode, body);
            resolve({
              success: false,
              provider: 'sendgrid',
              error: `SendGrid error ${res.statusCode}: ${body}`,
            });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      resolve({
        success: false,
        provider: 'sendgrid',
        error: 'SendGrid HTTP request timed out after 10000ms',
      });
    });

    req.on('error', (err) => {
      resolve({
        success: false,
        provider: 'sendgrid',
        error: err.message,
      });
    });

    req.write(payload);
    req.end();
  });
}

/**
 * Universal email dispatcher:
 * Automatically uses RESEND_API_KEY, SENDGRID_API_KEY, or development simulation mode.
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const isTest = process.env.NODE_ENV === 'test' && !process.env.TEST_LIVE_EMAIL;
  const resendKey = !isTest ? process.env.RESEND_API_KEY : undefined;
  const sendgridKey = !isTest ? process.env.SENDGRID_API_KEY : undefined;

  if (resendKey) {
    return sendViaResend(resendKey, options);
  }

  if (sendgridKey) {
    return sendViaSendGrid(sendgridKey, options);
  }

  // Development / Simulation Fallback
  // Formats and logs the email cleanly so registration never blocks in local/staging environments.
  const recipient = Array.isArray(options.to) ? options.to.join(', ') : options.to;
  console.log(`[EmailService] 📧 Simulated email dispatched to: ${recipient} | Subject: "${options.subject}"`);

  return {
    success: true,
    simulated: true,
    messageId: `sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    provider: 'simulated',
  };
}

/**
 * Public helper to send the custom GitToScale welcome email to new users.
 */
export async function sendWelcomeEmail(payload: WelcomeEmailPayload): Promise<SendEmailResult> {
  if (!payload.email || typeof payload.email !== 'string' || !payload.email.includes('@')) {
    return {
      success: false,
      error: 'Invalid recipient email address provided.',
      provider: 'simulated',
    };
  }

  const { subject, html, text } = generateWelcomeEmailTemplate(payload);

  return sendEmail({
    to: payload.email.trim().toLowerCase(),
    subject,
    html,
    text,
  });
}

/**
 * Generates an itemized HTML & plain-text invoice email (plus downloadable attachment) for completed Pro payments.
 */
export function generateInvoiceEmailTemplate(payload: InvoiceEmailPayload): {
  subject: string;
  html: string;
  text: string;
  attachmentHtml: string;
  attachmentFilename: string;
} {
  return buildInvoiceEmailTemplate({
    name: payload.name,
    email: payload.email,
    invoiceId: payload.invoiceId,
    plan: payload.plan,
    amount: payload.amount,
    currency: payload.currency,
    paidAt: payload.paidAt,
    expiresAt: payload.expiresAt,
    paymentMethod: payload.paymentMethod,
    appUrl: payload.appUrl || APP_URL,
  });
}

/**
 * Sends a payment receipt / invoice email with the printable invoice attached to the user.
 */
export async function sendInvoiceEmail(payload: InvoiceEmailPayload): Promise<SendEmailResult> {
  if (!payload.email || typeof payload.email !== 'string' || !payload.email.includes('@')) {
    return {
      success: false,
      error: 'Invalid recipient email address provided.',
      provider: 'simulated',
    };
  }

  const { subject, html, text, attachmentHtml, attachmentFilename } = generateInvoiceEmailTemplate(payload);
  return sendEmail({
    to: payload.email.trim().toLowerCase(),
    subject,
    html,
    text,
    attachments: [
      {
        filename: attachmentFilename,
        content: attachmentHtml,
        contentType: 'text/html',
      },
    ],
  });
}

/**
 * Returns whether a live email provider API key is configured.
 */
export function isEmailServiceConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY || process.env.SENDGRID_API_KEY);
}

export default {
  sendEmail,
  sendWelcomeEmail,
  sendInvoiceEmail,
  generateWelcomeEmailTemplate,
  generateInvoiceEmailTemplate,
  isEmailServiceConfigured,
};
