/**
 * GitToScale Purchase Invoice Email Template
 * Styled to match the GitToScale Titanium monochrome website theme with
 * adaptive Dark & Light mode support (@media prefers-color-scheme),
 * plus a printable standalone invoice attachment.
 */

export interface InvoiceEmailTemplateParams {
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
  contactEmail?: string;
}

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
    .replace(/&#10003;/g, '✓')
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .trim();
}

function formatMoney(amount: number, currency: string): string {
  const upper = (currency || 'INR').toUpperCase();
  if (upper === 'INR') {
    return `&#8377;${Number(amount || 0).toLocaleString('en-IN')}`;
  }
  return `${escapeHtml(upper)} ${Number(amount || 0).toFixed(2)}`;
}

export function generatePrintableInvoiceAttachment(params: {
  recipientName: string;
  email: string;
  invoiceId: string;
  planLabel: string;
  formattedAmount: string;
  paidDate: string;
  validUntil: string;
  paymentMethod: string;
  contactEmail: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${escapeHtml(params.invoiceId)} — GitToScale</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 20px;
      background: #f8fafc;
      color: #09090b;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
    }
    .sheet {
      max-width: 680px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 36px;
    }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 24px; margin-bottom: 24px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.4px; }
    .sub { font-size: 12px; color: #475569; margin-top: 4px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; font-size: 11px; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { padding: 12px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; text-align: left; }
    td.right, th.right { text-align: right; font-variant-numeric: tabular-nums; }
    .total-row td { border-bottom: none; font-size: 16px; font-weight: 800; padding-top: 18px; }
    .foot { margin-top: 32px; padding-top: 18px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #475569; display: flex; justify-content: space-between; }
    @media print { body { padding: 0; background: #ffffff; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">GitToScale</div>
        <div class="sub">Systems Architecture Studio · Official Tax Receipt</div>
      </div>
      <div style="text-align: right;">
        <div class="badge">PAID</div>
        <div class="sub" style="font-family: ui-monospace, Menlo, monospace; margin-top: 8px;">${escapeHtml(params.invoiceId)}</div>
      </div>
    </div>

    <table>
      <tr><th>Billed To</th><td class="right">${escapeHtml(params.recipientName)} (${escapeHtml(params.email)})</td></tr>
      <tr><th>Plan</th><td class="right">${escapeHtml(params.planLabel)}</td></tr>
      <tr><th>Payment Date</th><td class="right">${escapeHtml(params.paidDate)}</td></tr>
      <tr><th>Valid Until</th><td class="right">${escapeHtml(params.validUntil)}</td></tr>
      <tr><th>Payment Method</th><td class="right">${escapeHtml(params.paymentMethod)}</td></tr>
      <tr class="total-row"><td>Total Paid</td><td class="right">${params.formattedAmount}</td></tr>
    </table>

    <div class="foot">
      <span>Questions? ${escapeHtml(params.contactEmail)}</span>
      <span>&copy; ${new Date().getFullYear()} GitToScale LLC</span>
    </div>
  </div>
</body>
</html>`;
}

export function generateInvoiceEmailTemplate(params: InvoiceEmailTemplateParams): {
  subject: string;
  html: string;
  text: string;
  attachmentHtml: string;
  attachmentFilename: string;
} {
  const baseUrl = (params.appUrl || process.env.APP_URL || 'https://gittoscale.tech').replace(/\/+$/, '');
  const rawName = (params.name && params.name.trim()) || params.email.split('@')[0] || 'Customer';
  const safeName = escapeHtml(rawName);
  const safeEmail = escapeHtml(params.email);
  const safeInvoiceId = escapeHtml(params.invoiceId);
  const contactEmail = params.contactEmail || 'rohit@myportfolio-rsm.in';

  const currency = (params.currency || 'INR').toUpperCase();
  const formattedAmount = formatMoney(params.amount, currency);
  const paidDate = new Date(params.paidAt || Date.now()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const validUntil = params.expiresAt
    ? new Date(params.expiresAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Monthly Renewal';
  const planLabel = params.plan || 'GitToScale Pro (Monthly)';
  const paymentMethod = params.paymentMethod || 'Card / UPI';

  const studioUrl = `${baseUrl}/app`;
  const billingUrl = `${baseUrl}/payment/history`;
  const pricingUrl = `${baseUrl}/payment`;
  const cookieUrl = `${baseUrl}/cookie`;
  const privacyUrl = `${baseUrl}/privacy`;
  const termsUrl = `${baseUrl}/terms`;

  const subject = `Thanks for your purchase — Invoice (${params.invoiceId}) — GitToScale`;

  const attachmentFilename = `GitToScale-Invoice-${params.invoiceId.replace(/[^a-zA-Z0-9_-]/g, '')}.html`;
  const attachmentHtml = generatePrintableInvoiceAttachment({
    recipientName: rawName,
    email: params.email,
    invoiceId: params.invoiceId,
    planLabel,
    formattedAmount,
    paidDate,
    validUntil,
    paymentMethod,
    contactEmail,
  });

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
      .invoice-card { background-color: #ffffff !important; border-color: #e2e8f0 !important; }
      .invoice-row-border { border-bottom-color: #e2e8f0 !important; }
      .invoice-value { color: #0f172a !important; }
      .paid-badge { background-color: #ecfdf5 !important; border-color: #a7f3d0 !important; color: #047857 !important; }
      .support-box { background-color: #f8fafc !important; border-color: #e2e8f0 !important; color: #334155 !important; }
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

          <!-- Headline: THANKS FOR YOUR PURCHASE + YOUR INVOICE IS ATTACHED BELOW -->
          <tr>
            <td style="padding: 12px 32px 20px; text-align: left;">
              <p class="accent-link" style="margin: 0 0 6px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 1.6px; color: #34d399; font-weight: 700;">
                Payment Confirmed
              </p>
              <h1 class="heading-primary" style="margin: 0; font-size: 26px; font-weight: 800; line-height: 1.25; letter-spacing: -0.6px; color: #ffffff;">
                Thanks for your purchase, ${safeName}.
              </h1>
              <p class="text-muted" style="margin: 10px 0 0; font-size: 15px; line-height: 1.55; color: #d4d4d8;">
                Your invoice is attached below (also included as a downloadable file) for your records.
              </p>
            </td>
          </tr>

          <!-- Attached Invoice Card -->
          <tr>
            <td style="padding: 0 28px 24px;">
              <table role="presentation" class="invoice-card" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #111113; border: 1px solid #262626; border-radius: 20px;">
                <tr>
                  <td style="padding: 20px 24px 14px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td>
                          <span class="text-subtle" style="display: block; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 1.6px; color: #a1a1aa; font-weight: 700;">
                            Invoice Summary
                          </span>
                          <div class="invoice-value" style="margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; font-weight: 700; color: #ffffff;">
                            ${safeInvoiceId}
                          </div>
                        </td>
                        <td align="right" style="vertical-align: top;">
                          <span class="paid-badge" style="display: inline-block; padding: 4px 12px; border-radius: 999px; background-color: rgba(16,185,129,0.16); border: 1px solid rgba(52,211,153,0.4); color: #34d399; font-size: 11px; font-weight: 800; letter-spacing: 0.6px;">
                            PAID
                          </span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 0 24px 20px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td class="text-subtle invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #a1a1aa;">Billed To</td>
                        <td align="right" class="invoice-value invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #ffffff;">${safeName} (${safeEmail})</td>
                      </tr>
                      <tr>
                        <td class="text-subtle invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #a1a1aa;">Plan</td>
                        <td align="right" class="invoice-value invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; font-weight: 600; color: #ffffff;">${escapeHtml(planLabel)}</td>
                      </tr>
                      <tr>
                        <td class="text-subtle invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #a1a1aa;">Payment Date</td>
                        <td align="right" class="invoice-value invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #ffffff;">${escapeHtml(paidDate)}</td>
                      </tr>
                      <tr>
                        <td class="text-subtle invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #a1a1aa;">Valid Until</td>
                        <td align="right" class="invoice-value invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #ffffff;">${escapeHtml(validUntil)}</td>
                      </tr>
                      <tr>
                        <td class="text-subtle invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #a1a1aa;">Payment Method</td>
                        <td align="right" class="invoice-value invoice-row-border" style="padding: 11px 0; border-bottom: 1px solid #262626; font-size: 13px; color: #ffffff;">${escapeHtml(paymentMethod)}</td>
                      </tr>
                      <tr>
                        <td class="invoice-value" style="padding: 14px 0 4px; font-size: 14px; font-weight: 800; color: #ffffff;">Total Paid</td>
                        <td align="right" class="accent-link" style="padding: 14px 0 4px; font-size: 18px; font-weight: 900; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #34d399;">${formattedAmount}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- FEATURES YOU UNLOCK -->
          <tr>
            <td style="padding: 2px 32px 14px; text-align: left;">
              <h2 class="heading-primary" style="margin: 0; font-size: 17px; font-weight: 800; letter-spacing: -0.2px; color: #ffffff;">
                Features you unlock
              </h2>
              <p class="text-subtle" style="margin: 4px 0 0; font-size: 13px; color: #a1a1aa;">
                Your Pro benefits are active immediately across your entire workspace.
              </p>
            </td>
          </tr>

          <!-- PAID TIER LIST DETAIL Card (Titanium Off-White Card matching website) -->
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
                          <h3 style="margin: 4px 0 0; font-size: 20px; font-weight: 900; color: #09090b; letter-spacing: -0.3px;">
                            GitToScale Pro
                          </h3>
                        </td>
                        <td align="right" style="vertical-align: top;">
                          <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; background-color: #09090b; color: #ffffff; font-size: 11px; font-weight: 700; letter-spacing: 0.6px;">ACTIVE PRO</span>
                        </td>
                      </tr>
                    </table>

                    <div style="margin: 16px 0; border-top: 1px solid #d4d4d8; height: 1px; line-height: 1px;">&nbsp;</div>

                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      ${paidRowsHtml}
                    </table>

                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 20px;">
                      <tr>
                        <td style="padding-right: 8px;">
                          <a href="${studioUrl}" target="_blank" style="display: inline-block; padding: 11px 20px; border-radius: 10px; background-color: #09090b; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none;">
                            Launch Pro Studio &rarr;
                          </a>
                        </td>
                        <td>
                          <a href="${billingUrl}" target="_blank" style="display: inline-block; padding: 10px 16px; border-radius: 10px; background-color: #ffffff; border: 1px solid #d4d4d8; color: #09090b; font-size: 13px; font-weight: 600; text-decoration: none;">
                            Billing History
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ANY PROBLEM CONTACT : MAIL -->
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
                Receipt sent to <strong>${safeEmail}</strong> for your GitToScale Pro subscription.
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
    attachmentHtml,
    attachmentFilename,
  };
}
