import { env } from '../config/env.js';
import { pool } from '../db/pool.js';

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNgnFromKobo(kobo: number): string {
  return `₦${(Number(kobo || 0) / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function renderEmailShell(title: string, eyebrow: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#eef3ef;font-family:Arial,Helvetica,sans-serif;color:#162920;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:18px;border:1px solid #d5e2da;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;background:linear-gradient(135deg,#11161b,#172427);color:#eef3f6;">
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:14px;">
          <tr>
            <td style="width:34px;height:34px;border-radius:10px;background:#2ec48a;color:#082b27;text-align:center;font-weight:800;font-size:18px;line-height:34px;">X</td>
            <td style="padding-left:10px;font-size:17px;font-weight:800;color:#eef3f6;letter-spacing:-0.3px;">Campus<span style="color:#56e2ad;">X</span></td>
          </tr>
        </table>
        <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#56e2ad;font-weight:700;">${escapeHtml(eyebrow)}</div>
        <h1 style="margin:6px 0 0;font-size:21px;line-height:1.3;color:#ffffff;">${escapeHtml(title)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;font-size:15px;line-height:1.65;color:#273a30;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 28px;background:#f4f8f5;border-top:1px solid #e1ebe4;font-size:12px;color:#587064;">
        CampusX · Campus Event Prediction Markets · <a href="${escapeHtml(env.APP_URL)}" style="color:#13825a;text-decoration:none;">Open CampusX</a>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function logEmailAttempt(params: {
  userId?: string | null;
  to: string;
  template: string;
  subject: string;
  status: 'SENT' | 'SKIPPED_NO_KEY' | 'FAILED';
  providerId?: string | null;
  errorMessage?: string | null;
}): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO public.email_logs (user_id, recipient_email, template, subject, status, provider_id, error_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        params.userId ?? null,
        params.to,
        params.template,
        params.subject,
        params.status,
        params.providerId ?? null,
        params.errorMessage ?? null,
      ]
    );
  } catch {
    // Logging should never break request execution
  }
}

export async function sendAutomatedEmail(params: {
  userId?: string | null;
  to: string;
  template: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const recipient = String(params.to || '').trim().toLowerCase();
  if (!recipient) return;

  if (!env.RESEND_API_KEY) {
    console.info(`[Email Automation:${params.template}] Skipped (RESEND_API_KEY not configured) -> ${recipient} | ${params.subject}`);
    await logEmailAttempt({
      userId: params.userId,
      to: recipient,
      template: params.template,
      subject: params.subject,
      status: 'SKIPPED_NO_KEY',
    });
    return;
  }

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [recipient],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!resp.ok) {
      const errMsg = data?.message || `HTTP ${resp.status}`;
      console.warn(`[Email Automation:${params.template}] Failed -> ${recipient}:`, errMsg);
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'FAILED',
        errorMessage: errMsg,
      });
      return;
    }

    await logEmailAttempt({
      userId: params.userId,
      to: recipient,
      template: params.template,
      subject: params.subject,
      status: 'SENT',
      providerId: data?.id || null,
    });
  } catch (err) {
    const errMsg = (err as Error)?.message || 'Unknown email error';
    console.warn(`[Email Automation:${params.template}] Error -> ${recipient}:`, errMsg);
    await logEmailAttempt({
      userId: params.userId,
      to: recipient,
      template: params.template,
      subject: params.subject,
      status: 'FAILED',
      errorMessage: errMsg,
    });
  }
}

export async function sendWelcomeEmail(params: {
  userId: string;
  to: string;
  fullName: string;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName || 'CampusX Member');
  const subject = `Welcome to CampusX, ${params.fullName || 'Member'}!`;
  const html = renderEmailShell(
    `Welcome to CampusX, ${params.fullName || 'Member'}!`,
    'CAMPUSX · WELCOME',
    `<p>Hi <strong>${safeName}</strong>,</p>
     <p>Welcome to <strong>CampusX</strong> — your campus event prediction market built for students.</p>
     <p>On CampusX, you can explore live campus markets across elections, sports, academics, entertainment, and campus life, take positions on outcomes you believe will happen, track real-time market probabilities, and see verified official outcomes.</p>
     <div style="margin:18px 0;padding:14px 16px;border-radius:12px;background:#f4f8f5;border:1px solid #d5e2da;">
       <strong style="display:block;margin-bottom:6px;color:#162920;">Getting started in 3 quick steps:</strong>
       <ol style="margin:0;padding-left:18px;color:#395246;">
         <li>Set your <strong>4-digit Wallet PIN</strong> in Wallet Security before trading or funding your wallet.</li>
         <li>Browse live markets and review each market's resolution criteria and official source.</li>
         <li>Track your open positions, live share prices, and activity from your dashboard.</li>
       </ol>
     </div>
     <p style="margin-top:20px;">
       <a href="${escapeHtml(env.APP_URL)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#13825a;color:#ffffff;font-weight:700;text-decoration:none;">Explore CampusX</a>
     </p>`
  );
  const text = `Hi ${params.fullName || 'Member'},\n\nWelcome to CampusX — your campus event prediction market built for students.\n\nOn CampusX, you can explore live campus markets across elections, sports, academics, entertainment, and campus life, take positions on outcomes, track real-time prices, and follow verified official results.\n\nGetting started:\n1. Set your 4-digit Wallet PIN in Wallet Security before trading or funding your wallet.\n2. Browse live markets and review each market's rules and official source.\n3. Track your positions and activity from your dashboard.\n\nOpen CampusX: ${env.APP_URL}`;

  await sendAutomatedEmail({
    userId: params.userId,
    to: params.to,
    template: 'WELCOME',
    subject,
    html,
    text,
  });
}

export async function sendTradeConfirmationEmail(params: {
  userId: string;
  to: string;
  fullName: string;
  side: 'BUY' | 'SELL';
  marketTitle: string;
  outcomeLabel: string;
  shares: number;
  netKobo: number;
  balanceAfterKobo: number;
}): Promise<void> {
  const actionWord = params.side === 'BUY' ? 'Purchased' : 'Sold';
  const subject = `CampusX Trade Confirmed: ${actionWord} ${params.shares} ${params.outcomeLabel} shares`;
  const html = renderEmailShell(
    `Trade Confirmed`,
    `CAMPUSX · ${params.side} ORDER`,
    `<p>Hi <strong>${escapeHtml(params.fullName || 'Member')}</strong>,</p>
     <p>Your market order has been completed:</p>
     <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f4f8f5;border-radius:12px;border:1px solid #d5e2da;margin:14px 0;">
       <tr><td>Market</td><td align="right"><strong>${escapeHtml(params.marketTitle)}</strong></td></tr>
       <tr><td>Selection</td><td align="right"><strong>${escapeHtml(params.outcomeLabel)}</strong></td></tr>
       <tr><td>Action</td><td align="right"><strong>${actionWord} ${params.shares} share${params.shares === 1 ? '' : 's'}</strong></td></tr>
       <tr><td>${params.side === 'BUY' ? 'Total cost' : 'Net proceeds'}</td><td align="right"><strong>${formatNgnFromKobo(params.netKobo)}</strong></td></tr>
       <tr><td>Wallet balance</td><td align="right"><strong>${formatNgnFromKobo(params.balanceAfterKobo)}</strong></td></tr>
     </table>`
  );
  const text = `Hi ${params.fullName || 'Member'},\n\nYour CampusX trade is confirmed:\nMarket: ${params.marketTitle}\nSelection: ${params.outcomeLabel}\nAction: ${actionWord} ${params.shares} shares\nAmount: ${formatNgnFromKobo(params.netKobo)}\nWallet balance: ${formatNgnFromKobo(params.balanceAfterKobo)}`;

  await sendAutomatedEmail({
    userId: params.userId,
    to: params.to,
    template: 'TRADE_CONFIRMATION',
    subject,
    html,
    text,
  });
}

export async function sendWalletSecurityPinEmail(params: {
  userId: string;
  to: string;
  fullName: string;
  action: 'SET' | 'CHANGED' | 'RESET';
}): Promise<void> {
  const label = params.action === 'SET' ? 'created' : params.action === 'RESET' ? 'reset' : 'updated';
  const subject = `CampusX Security Alert: Your Wallet PIN was ${label}`;
  const html = renderEmailShell(
    `Wallet PIN ${label}`,
    'CAMPUSX · SECURITY NOTICE',
    `<p>Hi <strong>${escapeHtml(params.fullName || 'Member')}</strong>,</p>
     <p>Your 4-digit CampusX Wallet PIN was just <strong>${label}</strong>.</p>
     <p>If you did not perform this action, please reset your account password immediately and contact CampusX support.</p>`
  );
  const text = `Hi ${params.fullName || 'Member'},\n\nYour 4-digit CampusX Wallet PIN was just ${label}. If this wasn't you, reset your password immediately and contact CampusX support.`;

  await sendAutomatedEmail({
    userId: params.userId,
    to: params.to,
    template: 'WALLET_PIN_ALERT',
    subject,
    html,
    text,
  });
}
