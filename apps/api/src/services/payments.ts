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
