/**
 * GitToScale Welcome / Signup Email Template
 * Styled to match the GitToScale Titanium monochrome website theme with
 * adaptive Dark & Light mode support (@media prefers-color-scheme).
 */

export interface SignupEmailTemplateParams {
  name?: string;
  email: string;
  appUrl?: string;
  contactEmail?: string;
}

const FREE_TIER_FEATURES = [
  'Unlimited manual diagram design &amp; node creation',
  '3 AI-generated architectures (prompts &amp; GitHub scans)',
  '3 live collaborative design meetings',
  'Unlimited joining of team meetings via invite link',
  'Real-time traffic &amp; bottleneck simulation engine',
  'Standard export to PNG, SVG, JSON &amp; Mermaid',
];

const PAID_TIER_FEATURES = [
  '+ Everything included in Free',
  'Unlimited AI-assisted architecture generation',
  'Unlimited AI Architect interactive chat',
  'Unlimited repository imports &amp; AI architecture scans',
  'Unlimited live collaborative meetings',
  'Unlimited manual diagram editing &amp; canvas designs',
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
    .replace(/&rarr;/g, '->')
    .replace(/&bull;/g, '*')
    .replace(/&copy;/g, '(c)')
    .replace(/&#8377;/g, '₹')
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .trim();
}

export function generateSignupEmailTemplate(params: SignupEmailTemplateParams): {
  subject: string;
  html: string;
  text: string;
} {
  const baseUrl = (params.appUrl || process.env.APP_URL || 'https://gittoscale.tech').replace(/\/+$/, '');
  const rawName = (params.name && params.name.trim()) || params.email.split('@')[0] || 'Architect';
  const safeName = escapeHtml(rawName);
  const safeEmail = escapeHtml(params.email);
  const contactEmail = params.contactEmail || 'rohit@myportfolio-rsm.in';

  const studioUrl = `${baseUrl}/app`;
  const feedUrl = `${baseUrl}/feed`;
  const pricingUrl = `${baseUrl}/payment`;
  const cookieUrl = `${baseUrl}/cookie`;
  const privacyUrl = `${baseUrl}/privacy`;
  const termsUrl = `${baseUrl}/terms`;

  const subject = `Welcome to GitToScale, ${rawName} — Design & Simulate Without Limits`;

  const freeRowsHtml = FREE_TIER_FEATURES.map(
    (feature) => `
      <tr>
        <td width="24" style="padding: 5px 0; vertical-align: top;">
          <span class="check-badge-free" style="display: inline-block; width: 18px; height: 18px; line-height: 18px; text-align: center; border-radius: 999px; background-color: rgba(16,185,129,0.14); color: #34d399; font-size: 11px; font-weight: 800;">&#10003;</span>
        </td>
        <td class="free-feature-text" style="padding: 5px 0 5px 8px; font-size: 13px; line-height: 1.5; color: #d4d4d8;">
          ${feature}
        </td>
      </tr>`
  ).join('');

  const paidRowsHtml = PAID_TIER_FEATURES.map(
    (feature) => `
      <tr>
        <td width="24" style="padding: 5px 0; vertical-align: top;">
          <span style="display: inline-block; width: 18px; height: 18px; line-height: 18px; text-align: center; border-radius: 999px; background-color: #e4e4e7; border: 1px solid #d4d4d8; color: #18181b; font-size: 11px; font-weight: 800;">&#10003;</span>
        </td>
        <td style="padding: 5px 0 5px 8px; font-size: 13px; line-height: 1.5; color: #3f3f46; font-weight: 500;">
          ${feature}
        </td>
      </tr>`
  ).join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark light">
  <meta name="supported-color-schemes" content="dark light">
  <title>${escapeHtml(subject)}</title>
  <style type="text/css">
    :root {
      color-scheme: dark light;
      supported-color-schemes: dark light;
    }
    .logo-light-img { display: none !important; }
    .logo-dark-img { display: inline-block !important; }

    @media (prefers-color-scheme: light) {
      .email-body-bg { background-color: #f8fafc !important; color: #0f172a !important; }
      .email-shell { background-color: #ffffff !important; border-color: #e2e8f0 !important; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08) !important; }
      .logo-pill { background-color: #f8fafc !important; border-color: #e2e8f0 !important; }
      .theme-pill { background-color: #f1f5f9 !important; border-color: #cbd5e1 !important; color: #334155 !important; }
      .theme-pill-active-dark { color: #475569 !important; font-weight: 500 !important; }
      .theme-pill-active-light { color: #0f172a !important; font-weight: 800 !important; }
      .heading-primary { color: #0f172a !important; }
      .text-muted { color: #334155 !important; }
      .text-subtle { color: #475569 !important; }
      .accent-link { color: #047857 !important; }
      .free-card { background-color: #ffffff !important; border-color: #e2e8f0 !important; }
      .free-card-title { color: #0f172a !important; }
      .free-card-divider { border-color: #e2e8f0 !important; }
      .free-feature-text { color: #334155 !important; }
      .check-badge-free { background-color: #ecfdf5 !important; color: #059669 !important; }
      .btn-free-cta { background-color: #09090b !important; color: #ffffff !important; }
      .btn-secondary-link { border-color: #cbd5e1 !important; color: #0f172a !important; background-color: #f8fafc !important; }
      .support-box { background-color: #f8fafc !important; border-color: #e2e8f0 !important; color: #475569 !important; }
      .footer-shell { background-color: #f1f5f9 !important; border-top-color: #e2e8f0 !important; }
      .footer-link { color: #334155 !important; }
      .logo-dark-img { display: none !important; }
      .logo-light-img { display: inline-block !important; }
    }
  </style>
</head>
<body class="email-body-bg" style="margin: 0; padding: 0; background-color: #020202; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; color: #ededed; -webkit-font-smoothing: antialiased;">
  <table role="presentation" class="email-body-bg" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #020202; width: 100%;">
    <tr>
      <td align="center" style="padding: 32px 14px;">
        <table role="presentation" class="email-shell" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #0a0a0a; border: 1px solid #262626; border-radius: 24px; overflow: hidden;">

          <!-- Top Header: Centered LOGO Pill + Top-Right DARK | LIGHT Indicator -->
          <tr>
            <td style="padding: 24px 28px 16px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="92" style="font-size: 1px; line-height: 1px;">&nbsp;</td>
                  <td align="center">
                    <a href="${baseUrl}" target="_blank" class="logo-pill" style="display: inline-block; padding: 8px 22px; border-radius: 999px; background-color: #141414; border: 1px solid #262626; text-decoration: none;">
                      <img class="logo-dark-img" src="${baseUrl}/logo.png" alt="GitToScale" height="24" style="display: inline-block; height: 24px; width: auto; vertical-align: middle; border: 0;" />
                      <img class="logo-light-img" src="${baseUrl}/logo-light.png" alt="GitToScale" height="24" style="display: none; height: 24px; width: auto; vertical-align: middle; border: 0;" />
                    </a>
                  </td>
                  <td width="92" align="right" style="vertical-align: middle;">
                    <span class="theme-pill" style="display: inline-block; padding: 5px 10px; border-radius: 999px; background-color: #141414; border: 1px solid #262626; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; letter-spacing: 0.6px; white-space: nowrap;">
                      <span class="theme-pill-active-dark" style="color: #ffffff; font-weight: 800;">DARK</span>
                      <span style="color: #a1a1aa;"> | </span>
                      <span class="theme-pill-active-light" style="color: #a1a1aa; font-weight: 500;">LIGHT</span>
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Greeting: Thanks for signing up + Look what you get -->
          <tr>
            <td style="padding: 12px 32px 22px; text-align: left;">
              <p class="accent-link" style="margin: 0 0 6px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 1.6px; color: #34d399; font-weight: 700;">
                Account Ready
              </p>
              <h1 class="heading-primary" style="margin: 0; font-size: 26px; font-weight: 800; line-height: 1.25; letter-spacing: -0.6px; color: #ffffff;">
                Thanks for signing up, ${safeName}.
              </h1>
              <p class="text-muted" style="margin: 10px 0 0; font-size: 15px; line-height: 1.55; color: #d4d4d8;">
                Welcome aboard, ${safeName}! Look what you get right away with your GitToScale account.
              </p>
            </td>
          </tr>

          <!-- Section 1: FREE TIER LIST DETAIL Card -->
          <tr>
            <td style="padding: 0 28px 22px;">
              <table role="presentation" class="free-card" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #111113; border: 1px solid #262626; border-radius: 20px;">
                <tr>
                  <td style="padding: 24px 26px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td>
                          <span class="text-subtle" style="display: block; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 1.6px; color: #a1a1aa; font-weight: 700;">
                            Starter · Free Tier
                          </span>
                          <h2 class="free-card-title" style="margin: 4px 0 0; font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: -0.3px;">
                            Free Plan Included
                          </h2>
                        </td>
                        <td align="right" style="vertical-align: top;">
                          <span class="free-card-title" style="font-size: 28px; font-weight: 900; color: #ffffff;">&#8377;0</span>
                          <span class="text-subtle" style="font-size: 12px; color: #a1a1aa;"> / forever</span>
                        </td>
                      </tr>
                    </table>

                    <div class="free-card-divider" style="margin: 16px 0; border-top: 1px solid #262626; height: 1px; line-height: 1px;">&nbsp;</div>

                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      ${freeRowsHtml}
                    </table>

                    <table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin-top: 20px;">
                      <tr>
                        <td style="padding-right: 10px;">
                          <a href="${studioUrl}" target="_blank" class="btn-free-cta" style="display: inline-block; padding: 11px 20px; border-radius: 10px; background-color: #ffffff; color: #09090b; font-size: 13px; font-weight: 700; text-decoration: none;">
                            Launch Studio &rarr;
                          </a>
                        </td>
                        <td>
                          <a href="${feedUrl}" target="_blank" class="btn-secondary-link" style="display: inline-block; padding: 10px 16px; border-radius: 10px; background-color: #141416; border: 1px solid #2e2e32; color: #e4e4e7; font-size: 13px; font-weight: 600; text-decoration: none;">
                            Explore Feed
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Bridge Copy: YOU CAN GET MORE WITH PREMIUM -->
          <tr>
            <td style="padding: 4px 32px 14px; text-align: center;">
              <p class="heading-primary" style="margin: 0; font-size: 16px; font-weight: 800; letter-spacing: -0.2px; color: #ffffff;">
                You can get more with Premium
              </p>
              <p class="text-subtle" style="margin: 4px 0 0; font-size: 13px; color: #a1a1aa;">
                Remove all AI &amp; meeting limits when your team is ready to scale.
              </p>
            </td>
          </tr>

          <!-- Section 2: PAID TIER LIST DETAIL Card (Titanium Off-White Card matching website) -->
          <tr>
            <td style="padding: 0 28px 24px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f4f5; border: 1px solid #d4d4d8; border-radius: 20px;">
                <tr>
                  <td style="padding: 24px 26px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td>
                          <span style="display: block; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.6px; color: #52525b;">
                            Full Access · Paid Tier
                          </span>
                          <h2 style="margin: 4px 0 0; font-size: 20px; font-weight: 900; color: #09090b; letter-spacing: -0.3px;">
                            GitToScale Pro
                          </h2>
                        </td>
                        <td align="right" style="vertical-align: top;">
                          <span style="font-size: 28px; font-weight: 900; color: #09090b;">&#8377;299</span>
                          <span style="font-size: 13px; font-weight: 600; color: #52525b; text-decoration: line-through; margin-left: 4px;">&#8377;399</span>
                          <div style="margin-top: 4px;">
                            <span style="display: inline-block; padding: 3px 8px; border-radius: 999px; background-color: #09090b; color: #ffffff; font-size: 11px; font-weight: 700; letter-spacing: 0.6px;">25% OFF / MO</span>
                          </div>
                        </td>
                      </tr>
                    </table>

                    <div style="margin: 16px 0; border-top: 1px solid #d4d4d8; height: 1px; line-height: 1px;">&nbsp;</div>

                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      ${paidRowsHtml}
                    </table>

                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 20px;">
                      <tr>
                        <td>
                          <a href="${pricingUrl}" target="_blank" style="display: block; width: 100%; box-sizing: border-box; text-align: center; padding: 12px 20px; border-radius: 10px; background-color: #09090b; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none;">
                            Upgrade to Pro &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Support Contact Line -->
          <tr>
            <td style="padding: 0 28px 24px;">
              <table role="presentation" class="support-box" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #141414; border: 1px solid #262626; border-radius: 12px;">
                <tr>
                  <td class="text-muted" style="padding: 14px 18px; font-size: 13px; color: #d4d4d8; text-align: center;">
                    Any problem? Contact us anytime at
                    <a href="mailto:${contactEmail}" class="accent-link" style="color: #34d399; font-weight: 700; text-decoration: none;">${contactEmail}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer matching Fotter.tsx -->
          <tr>
            <td class="footer-shell" style="padding: 22px 28px 26px; background-color: #060607; border-top: 1px solid #1f1f23; text-align: center;">
              <p style="margin: 0 0 10px; font-size: 12px; color: #a1a1aa;">
                <a href="${pricingUrl}" class="footer-link" style="color: #d4d4d8; text-decoration: none; font-weight: 500;">Pricing</a>
                <span style="color: #a1a1aa;"> &bull; </span>
                <a href="${cookieUrl}" class="footer-link" style="color: #d4d4d8; text-decoration: none; font-weight: 500;">Cookie Policy</a>
                <span style="color: #a1a1aa;"> &bull; </span>
                <a href="${privacyUrl}" class="footer-link" style="color: #d4d4d8; text-decoration: none; font-weight: 500;">Privacy Policy</a>
                <span style="color: #a1a1aa;"> &bull; </span>
                <a href="${termsUrl}" class="footer-link" style="color: #d4d4d8; text-decoration: none; font-weight: 500;">Terms &amp; Conditions</a>
              </p>
              <p class="text-subtle" style="margin: 0; font-size: 11px; line-height: 1.5; color: #a1a1aa;">
                Sent to <strong>${safeEmail}</strong> because you created a GitToScale account.
              </p>
              <p class="text-subtle" style="margin: 6px 0 0; font-size: 11px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #a1a1aa;">
                &copy; ${new Date().getFullYear()} GitToScale LLC. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    subject,
    html,
    text: htmlToPlainText(html),
  };
}
