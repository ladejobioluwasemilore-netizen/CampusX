import crypto from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Verify Paystack webhook HMAC-SHA512 signature against raw request body.
 */
export function verifyPaystackSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean {
  if (!env.PAYSTACK_SECRET_KEY || !signatureHeader) return false;
  const computed = crypto
    .createHmac('sha512', env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verify Flutterwave webhook `verif-hash` header against configured secret hash.
 */
export function verifyFlutterwaveSignature(verifHashHeader: string | undefined): boolean {
  if (!env.FLUTTERWAVE_WEBHOOK_HASH || !verifHashHeader) return false;
  const a = Buffer.from(env.FLUTTERWAVE_WEBHOOK_HASH, 'utf8');
  const b = Buffer.from(verifHashHeader, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Initialize a Paystack checkout session (only when live/test Paystack secret is configured).
 */
export async function initializePaystackCheckout(params: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
}): Promise<{ authorizationUrl: string; accessCode: string; reference: string }> {
  if (!env.PAYSTACK_SECRET_KEY) {
    throw new Error('PAYSTACK_SECRET_KEY is not configured');
  }
  const res = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountKobo,
      currency: 'NGN',
      reference: params.reference,
      callback_url: params.callbackUrl,
    }),
  });
  const data = (await res.json()) as {
    status: boolean;
    message?: string;
    data?: { authorization_url: string; access_code: string; reference: string };
  };
  if (!res.ok || !data.status || !data.data) {
    throw new Error(data.message || 'Paystack initialization failed');
  }
  return {
    authorizationUrl: data.data.authorization_url,
    accessCode: data.data.access_code,
    reference: data.data.reference,
  };
}

/**
 * Independently verify a Paystack transaction with Paystack API before crediting wallet.
 */
export async function verifyPaystackTransaction(reference: string): Promise<{
  verified: boolean;
  amountKobo: number;
  currency: string;
  status: string;
}> {
  if (!env.PAYSTACK_SECRET_KEY) {
    throw new Error('PAYSTACK_SECRET_KEY is not configured');
  }
  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
  });
  const data = (await res.json()) as {
    status: boolean;
    data?: { status: string; amount: number; currency: string };
  };
  if (!res.ok || !data.status || !data.data) {
    return { verified: false, amountKobo: 0, currency: 'NGN', status: 'failed' };
  }
  return {
    verified: data.data.status === 'success' && data.data.currency === 'NGN',
    amountKobo: Number(data.data.amount),
    currency: data.data.currency,
    status: data.data.status,
  };
}

const NIGERIAN_BANK_CODES: Record<string, string> = {
  'access bank': '044',
  'citibank nigeria': '023',
  'ecobank nigeria': '050',
  'fidelity bank': '070',
  'first bank of nigeria': '011',
  'fcmb': '214',
  'globus bank': '00103',
  'gtbank': '058',
  'keystone bank': '082',
  'kuda bank': '50211',
  'moniepoint mfb': '50515',
  'opay': '999992',
  'polaris bank': '076',
  'providus bank': '101',
  'stanbic ibtc bank': '221',
  'standard chartered bank': '068',
  'sterling bank': '232',
  'uba': '033',
  'union bank': '032',
  'unity bank': '215',
  'wema bank': '035',
  'zenith bank': '057',
};

export async function initiatePaystackBankPayout(params: {
  bankName: string;
  accountNumber: string;
  accountName: string;
  netKobo: number;
  reference: string;
  reason: string;
}): Promise<{ ok: boolean; transferCode?: string; status: string; message?: string }> {
  if (!env.PAYSTACK_SECRET_KEY) {
    return { ok: false, status: 'SKIPPED', message: 'PAYSTACK_SECRET_KEY not configured' };
  }
  const bankCode = NIGERIAN_BANK_CODES[params.bankName.trim().toLowerCase()];
  if (!bankCode) {
    return { ok: false, status: 'MANUAL_REQUIRED', message: `Unsupported bank code for ${params.bankName}` };
  }

  const rcRes = await fetch('https://api.paystack.co/transferrecipient', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'nuban',
      name: params.accountName,
      account_number: params.accountNumber,
      bank_code: bankCode,
      currency: 'NGN',
    }),
  });
  const rcData = (await rcRes.json()) as { status: boolean; message?: string; data?: { recipient_code: string } };
  if (!rcRes.ok || !rcData.status || !rcData.data?.recipient_code) {
    return { ok: false, status: 'RECIPIENT_FAILED', message: rcData.message || 'Could not create transfer recipient' };
  }

  const trRes = await fetch('https://api.paystack.co/transfer', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      source: 'balance',
      amount: params.netKobo,
      recipient: rcData.data.recipient_code,
      reference: params.reference,
      reason: params.reason,
    }),
  });
  const trData = (await trRes.json()) as {
    status: boolean;
    message?: string;
    data?: { transfer_code: string; status: string };
  };
  if (!trRes.ok || !trData.status || !trData.data) {
    return { ok: false, status: 'TRANSFER_FAILED', message: trData.message || 'Paystack transfer initiation failed' };
  }
  return { ok: true, transferCode: trData.data.transfer_code, status: trData.data.status || 'pending' };
}
