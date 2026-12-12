import dns from 'node:dns';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';

try { dns.setDefaultResultOrder('ipv4first'); } catch {}

let smtpTransporter: nodemailer.Transporter | null = null;
function getSmtpTransporter(portOverride?: number): nodemailer.Transporter | null {
  if (!env.SMTP_USER || !env.SMTP_PASS) return null;
  const port = portOverride ?? (env.SMTP_PORT || 465);
  if (!portOverride && smtpTransporter) return smtpTransporter;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 7000,
    auth: {
      user: env.SMTP_USER.trim(),
      pass: env.SMTP_PASS.replace(/\s+/g, ''),
    },
  });
  if (!portOverride) smtpTransporter = transport;
  return transport;
}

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
}): Promise<{ sent: boolean; status: 'SENT' | 'SKIPPED_NO_KEY' | 'FAILED'; error?: string }> {
  const recipient = String(params.to || '').trim().toLowerCase();
  if (!recipient) return { sent: false, status: 'FAILED', error: 'Missing recipient email' };

  const transporter = getSmtpTransporter();

  if (!env.GMAIL_WEBHOOK_URL && !env.BREVO_API_KEY && !env.RESEND_API_KEY && !transporter) {
    console.info(`[Email Automation:${params.template}] Skipped (no GMAIL_WEBHOOK_URL, BREVO_API_KEY, RESEND_API_KEY, or SMTP configured) -> ${recipient} | ${params.subject}`);
    await logEmailAttempt({
      userId: params.userId,
      to: recipient,
      template: params.template,
      subject: params.subject,
      status: 'SKIPPED_NO_KEY',
    });
    return { sent: false, status: 'SKIPPED_NO_KEY', error: 'Email delivery not configured. Set GMAIL_WEBHOOK_URL, BREVO_API_KEY, or RESEND_API_KEY on the API server.' };
  }

  if (env.GMAIL_WEBHOOK_URL) {
    try {
      const resp = await fetch(env.GMAIL_WEBHOOK_URL.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: env.GMAIL_WEBHOOK_SECRET || '',
          to: recipient,
          subject: params.subject,
          html: params.html,
          text: params.text,
          name: 'CampusX',
        }),
      });
      const rawText = await resp.text().catch(() => '');
      let data: { ok?: boolean; error?: string } = {};
      try { data = JSON.parse(rawText); } catch {}
      if (!resp.ok || data.ok === false) {
        const errMsg = data?.error || `Gmail webhook HTTP ${resp.status}`;
        console.warn(`[Email Automation:${params.template}] Gmail Webhook Failed -> ${recipient}:`, errMsg);
        await logEmailAttempt({
          userId: params.userId,
          to: recipient,
          template: params.template,
          subject: params.subject,
          status: 'FAILED',
          errorMessage: errMsg,
        });
        return { sent: false, status: 'FAILED', error: errMsg };
      }
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'SENT',
        providerId: 'gmail-webhook',
      });
      return { sent: true, status: 'SENT' };
    } catch (err) {
      const errMsg = (err as Error)?.message || 'Gmail webhook error';
      console.warn(`[Email Automation:${params.template}] Gmail Webhook Error -> ${recipient}:`, errMsg);
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'FAILED',
        errorMessage: errMsg,
      });
      return { sent: false, status: 'FAILED', error: errMsg };
    }
  }

  if (env.BREVO_API_KEY) {
    const rawFrom = (env.SMTP_FROM || (env.SMTP_USER ? `CampusX <${env.SMTP_USER.trim()}>` : env.EMAIL_FROM)).trim();
    const match = rawFrom.match(/^(.*)<([^>]+)>$/);
    const senderName = (match?.[1] || 'CampusX').trim().replace(/^["']|["']$/g, '') || 'CampusX';
    const senderEmail = (match?.[2] || rawFrom).trim();
    try {
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': env.BREVO_API_KEY.trim(),
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: recipient }],
          subject: params.subject,
          htmlContent: params.html,
          textContent: params.text,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { messageId?: string; message?: string };
      if (!resp.ok) {
        const errMsg = `${data?.message || `HTTP ${resp.status}`} (from: ${senderEmail})`;
        console.warn(`[Email Automation:${params.template}] Brevo Failed -> ${recipient}:`, errMsg);
        await logEmailAttempt({
          userId: params.userId,
          to: recipient,
          template: params.template,
          subject: params.subject,
          status: 'FAILED',
          errorMessage: errMsg,
        });
        return { sent: false, status: 'FAILED', error: errMsg };
      }
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'SENT',
        providerId: data?.messageId || null,
      });
      return { sent: true, status: 'SENT' };
    } catch (err) {
      const errMsg = (err as Error)?.message || 'Brevo email error';
      console.warn(`[Email Automation:${params.template}] Brevo Error -> ${recipient}:`, errMsg);
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'FAILED',
        errorMessage: errMsg,
      });
      return { sent: false, status: 'FAILED', error: errMsg };
    }
  }

  if (transporter) {
    const smtpFrom = env.SMTP_FROM || `CampusX <${env.SMTP_USER.trim()}>`;
    const mailOpts = {
      from: smtpFrom,
      to: recipient,
      subject: params.subject,
      html: params.html,
      text: params.text,
    };
    const sendWithTimeout = (t: nodemailer.Transporter, ms: number) =>
      Promise.race([
        t.sendMail(mailOpts),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`SMTP timed out after ${ms}ms`)), ms)),
      ]);
    try {
      const info = await sendWithTimeout(transporter, 7000);
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'SENT',
        providerId: info?.messageId || null,
      });
      return { sent: true, status: 'SENT' };
    } catch (primaryErr) {
      const configuredPort = env.SMTP_PORT || 465;
      if (configuredPort === 465) {
        try {
          const fallbackTransport = getSmtpTransporter(587);
          if (fallbackTransport) {
            const info587 = await sendWithTimeout(fallbackTransport, 7000);
            await logEmailAttempt({
              userId: params.userId,
              to: recipient,
              template: params.template,
              subject: params.subject,
              status: 'SENT',
              providerId: info587?.messageId || null,
            });
            return { sent: true, status: 'SENT' };
          }
        } catch {
          // fall through to primary error logging
        }
      }
      const errMsg = (primaryErr as Error)?.message || 'SMTP send error';
      console.warn(`[Email Automation:${params.template}] SMTP Error -> ${recipient}:`, errMsg);
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'FAILED',
        errorMessage: errMsg,
      });
      return { sent: false, status: 'FAILED', error: errMsg };
    }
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
      const errMsg = `${data?.message || `HTTP ${resp.status}`} (from: ${env.EMAIL_FROM})`;
      console.warn(`[Email Automation:${params.template}] Failed -> ${recipient}:`, errMsg);
      await logEmailAttempt({
        userId: params.userId,
        to: recipient,
        template: params.template,
        subject: params.subject,
        status: 'FAILED',
        errorMessage: errMsg,
      });
      return { sent: false, status: 'FAILED', error: errMsg };
    }

    await logEmailAttempt({
      userId: params.userId,
      to: recipient,
      template: params.template,
      subject: params.subject,
      status: 'SENT',
      providerId: data?.id || null,
    });
    return { sent: true, status: 'SENT' };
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
    return { sent: false, status: 'FAILED', error: errMsg };
  }
}

export async function sendWelcomeEmail(params: {
  userId: string;
  to: string;
  fullName: string;
}): Promise<void> {
  const displayName = (params.fullName || 'CampusX Member').trim();
  const safeName = escapeHtml(displayName);
  const subject = `Welcome to CampusX, ${displayName}!`;
  const html = renderEmailShell(
    `Welcome to CampusX, ${displayName}!`,
    'CAMPUSX · ACCOUNT CREATED',
    `<p style="margin-top:0;">Hi <strong>${safeName}</strong>,</p>
     <p>Welcome to <strong>CampusX</strong> — your campus event prediction exchange built for students. Your account is active and ready.</p>
     <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border-radius:14px;background:linear-gradient(145deg,#0d3b29,#14543b);color:#ffffff;overflow:hidden;">
       <tr>
         <td style="padding:18px 20px;">
           <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#6ef0c8;font-weight:700;">QUICK START GUIDE</div>
           <div style="margin-top:10px;font-size:14px;line-height:1.7;color:#eefbf4;">
             <div><strong style="color:#fcd34d;">1. Set your 4-digit Wallet PIN</strong> — Required before funding, trading, or withdrawing.</div>
             <div><strong style="color:#fcd34d;">2. Explore Live Markets</strong> — Trade elections, hall debates, sports, and campus events.</div>
             <div><strong style="color:#fcd34d;">3. Track &amp; Cash Out</strong> — Follow live LMSR prices in <em>My Positions</em> or hold until official settlement (₦100/winning share).</div>
           </div>
         </td>
       </tr>
     </table>
     <div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#f4f8f5;border:1px solid #d5e2da;font-size:13px;color:#395246;">
       <strong>Security tip:</strong> Never share your password or 4-digit Wallet PIN with anyone, including CampusX support.
     </div>
     <p style="margin:20px 0 4px;">
       <a href="${escapeHtml(env.APP_URL)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#13825a;color:#ffffff;font-weight:700;text-decoration:none;">Open CampusX →</a>
     </p>`
  );
  const text = `Hi ${displayName},\n\nWelcome to CampusX — your campus event prediction exchange built for students.\n\nQuick start:\n1. Set your 4-digit Wallet PIN in Wallet Security before funding, trading, or withdrawing.\n2. Explore live markets across hall debates, elections, sports, and campus life.\n3. Track live LMSR prices in My Positions or hold until official settlement.\n\nOpen CampusX: ${env.APP_URL}`;

  await sendAutomatedEmail({
    userId: params.userId,
    to: params.to,
    template: 'WELCOME',
    subject,
    html,
    text,
  });
}

export async function sendDepositEmail(params: {
  userId: string;
  to: string;
  fullName: string;
  amountKobo: number;
  reference: string;
  balanceAfterKobo: number;
  provider?: string;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName || 'Member');
  const subject = `CampusX Deposit Confirmed: ${formatNgnFromKobo(params.amountKobo)} credited`;
  const html = renderEmailShell(
    'Deposit Confirmed',
    'CAMPUSX · WALLET CREDIT',
    `<p>Hi <strong>${safeName}</strong>,</p>
     <p>Your wallet deposit has been verified and credited to your CampusX account.</p>
     <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f4f8f5;border-radius:12px;border:1px solid #d5e2da;margin:14px 0;">
       <tr><td>Amount credited</td><td align="right"><strong style="color:#0d6842;">+${formatNgnFromKobo(params.amountKobo)}</strong></td></tr>
       <tr><td>Payment method</td><td align="right"><strong>${escapeHtml(params.provider || 'Paystack')}</strong></td></tr>
       <tr><td>Reference</td><td align="right"><strong>${escapeHtml(params.reference)}</strong></td></tr>
       <tr><td>New wallet balance</td><td align="right"><strong>${formatNgnFromKobo(params.balanceAfterKobo)}</strong></td></tr>
     </table>`
  );
  const text = `Hi ${params.fullName || 'Member'},\n\nYour deposit of ${formatNgnFromKobo(params.amountKobo)} (${params.reference}) has been credited.\nNew balance: ${formatNgnFromKobo(params.balanceAfterKobo)}`;
  await sendAutomatedEmail({ userId: params.userId, to: params.to, template: 'DEPOSIT_CONFIRMED', subject, html, text });
}

export async function sendWithdrawalEmail(params: {
  userId: string;
  to: string;
  fullName: string;
  status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED';
  amountKobo: number;
  feeKobo: number;
  netKobo: number;
  bankName: string;
  accountNumber: string;
  reference: string;
  reason?: string;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName || 'Member');
  const titleMap = {
    PENDING: 'Withdrawal Submitted',
    APPROVED: 'Withdrawal Processing',
    COMPLETED: 'Withdrawal Successful',
    REJECTED: 'Withdrawal Rejected & Refunded',
  };
  const subject = `CampusX ${titleMap[params.status]}: ${formatNgnFromKobo(params.amountKobo)}`;
  const introMap = {
    PENDING: 'Your bank withdrawal request has been received and is queued for processing.',
    APPROVED: 'Your withdrawal has been approved and submitted to the bank for processing. We will update you when the bank confirms delivery.',
    COMPLETED: 'Squad confirmed that your withdrawal was sent to your bank account.',
    REJECTED: `Your withdrawal request could not be completed and ${formatNgnFromKobo(params.amountKobo)} has been refunded to your wallet.`,
  };
  const html = renderEmailShell(
    titleMap[params.status],
    `CAMPUSX · WITHDRAWAL ${params.status}`,
    `<p>Hi <strong>${safeName}</strong>,</p>
     <p>${escapeHtml(introMap[params.status])}</p>
     <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f4f8f5;border-radius:12px;border:1px solid #d5e2da;margin:14px 0;">
       <tr><td>Requested amount</td><td align="right"><strong>${formatNgnFromKobo(params.amountKobo)}</strong></td></tr>
       <tr><td>Transactional fee</td><td align="right"><strong>${formatNgnFromKobo(params.feeKobo)}</strong></td></tr>
       <tr><td>Net bank payout</td><td align="right"><strong>${formatNgnFromKobo(params.netKobo)}</strong></td></tr>
       <tr><td>Destination</td><td align="right"><strong>${escapeHtml(params.bankName)} · ${escapeHtml(params.accountNumber)}</strong></td></tr>
       <tr><td>Reference</td><td align="right"><strong>${escapeHtml(params.reference)}</strong></td></tr>
       ${params.reason ? `<tr><td>Note</td><td align="right"><strong>${escapeHtml(params.reason)}</strong></td></tr>` : ''}
     </table>`
  );
  const text = `Hi ${params.fullName || 'Member'},\n\n${introMap[params.status]}\nAmount: ${formatNgnFromKobo(params.amountKobo)}\nFee: ${formatNgnFromKobo(params.feeKobo)}\nNet Payout: ${formatNgnFromKobo(params.netKobo)}\nBank: ${params.bankName} (${params.accountNumber})\nRef: ${params.reference}`;
  await sendAutomatedEmail({ userId: params.userId, to: params.to, template: `WITHDRAWAL_${params.status}`, subject, html, text });
}

export async function sendSettlementEmail(params: {
  userId: string;
  to: string;
  fullName: string;
  marketTitle: string;
  settlementType: 'WIN_PAYOUT' | 'VOID_REFUND' | 'LOSS';
  payoutKobo: number;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName || 'Member');
  const heading =
    params.settlementType === 'VOID_REFUND'
      ? 'Market Voided — Stake Refunded'
      : params.settlementType === 'WIN_PAYOUT'
        ? 'Market Settled — You Won!'
        : 'Market Settled';
  const subject = `CampusX ${heading}: ${params.marketTitle}`;
  const detail =
    params.settlementType === 'VOID_REFUND'
      ? `The market was voided and your stake of ${formatNgnFromKobo(params.payoutKobo)} has been refunded to your wallet.`
      : params.settlementType === 'WIN_PAYOUT'
        ? `Congratulations! Your winning shares settled for ${formatNgnFromKobo(params.payoutKobo)}, credited directly to your wallet.`
        : `This market has been officially resolved. Your position did not match the winning outcome.`;
  const html = renderEmailShell(
    heading,
    'CAMPUSX · MARKET SETTLEMENT',
    `<p>Hi <strong>${safeName}</strong>,</p>
     <p>${escapeHtml(detail)}</p>
     <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f4f8f5;border-radius:12px;border:1px solid #d5e2da;margin:14px 0;">
       <tr><td>Market</td><td align="right"><strong>${escapeHtml(params.marketTitle)}</strong></td></tr>
       <tr><td>Credited to wallet</td><td align="right"><strong>${formatNgnFromKobo(params.payoutKobo)}</strong></td></tr>
     </table>`
  );
  const text = `Hi ${params.fullName || 'Member'},\n\n${detail}\nMarket: ${params.marketTitle}\nCredited: ${formatNgnFromKobo(params.payoutKobo)}`;
  await sendAutomatedEmail({ userId: params.userId, to: params.to, template: 'MARKET_SETTLEMENT', subject, html, text });
}

export async function sendSupportUpdateEmail(params: {
  userId: string;
  to: string;
  fullName: string;
  subjectTitle: string;
  status: string;
  reply?: string | null;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName || 'Member');
  const subject = `CampusX Support Update: ${params.subjectTitle} (${params.status})`;
  const html = renderEmailShell(
    'Support & Dispute Update',
    'CAMPUSX · SUPPORT',
    `<p>Hi <strong>${safeName}</strong>,</p>
     <p>There is an update on your CampusX support request <strong>${escapeHtml(params.subjectTitle)}</strong>:</p>
     <div style="margin:14px 0;padding:14px 16px;border-radius:12px;background:#f4f8f5;border:1px solid #d5e2da;">
       <div><strong>Status:</strong> ${escapeHtml(params.status)}</div>
       ${params.reply ? `<div style="margin-top:8px;"><strong>Response:</strong> ${escapeHtml(params.reply)}</div>` : ''}
     </div>`
  );
  const text = `Hi ${params.fullName || 'Member'},\n\nUpdate on "${params.subjectTitle}": Status is ${params.status}.${params.reply ? '\nResponse: ' + params.reply : ''}`;
  await sendAutomatedEmail({ userId: params.userId, to: params.to, template: 'SUPPORT_UPDATE', subject, html, text });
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

export async function sendSignupCodeEmail(params: {
  userId?: string | null;
  to: string;
  fullName: string;
  code: string;
  expiresMinutes?: number;
}): Promise<{ sent: boolean; status: 'SENT' | 'SKIPPED_NO_KEY' | 'FAILED'; error?: string }> {
  const mins = params.expiresMinutes ?? 10;
  const subject = `${params.code} is your CampusX verification code`;
  const html = renderEmailShell(
    'Confirm your CampusX email',
    'CAMPUSX · EMAIL VERIFICATION CODE',
    `<p>Hi <strong>${escapeHtml(params.fullName || 'there')}</strong>,</p>
     <p>Enter the 6-digit verification code below to confirm your CampusX account and continue:</p>
     <div style="margin:20px 0;padding:18px 20px;border-radius:14px;background:#f4fbf7;border:1.5px solid #bfe4d0;text-align:center;">
       <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#13825a;margin-bottom:8px;">VERIFICATION CODE</div>
       <div style="font-family:'Courier New',monospace;font-size:34px;font-weight:800;letter-spacing:8px;color:#0f2e22;">${escapeHtml(params.code)}</div>
       <div style="margin-top:8px;font-size:12px;color:#4e6e5f;">Expires in <strong>${mins} minutes</strong></div>
     </div>
     <p style="font-size:13px;color:#587064;">If you didn't request this code, you can safely ignore this email.</p>`
  );
  const text = `Hi ${params.fullName || 'there'},\n\nYour CampusX verification code is: ${params.code}\n\nThis code expires in ${mins} minutes. Enter it on CampusX to confirm your account and continue.`;

  return sendAutomatedEmail({
    userId: params.userId,
    to: params.to,
    template: 'SIGNUP_CODE',
    subject,
    html,
    text,
  });
}
