import crypto from 'node:crypto';
import { env } from '../config/env.js';

const SQUAD_BASE = env.PAYMENTS_MODE === 'live' ? 'https://api-d.squadco.com' : 'https://sandbox-api-d.squadco.com';

/**
 * Verify SquadCo webhook HMAC-SHA512 signature (`x-squad-encrypted-body`) against raw request body.
 */
export function verifySquadSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean {
  if (!env.SQUAD_SECRET_KEY || !signatureHeader) return false;
  const computed = crypto
    .createHmac('sha512', env.SQUAD_SECRET_KEY)
    .update(rawBody)
    .digest('hex')
    .toLowerCase();
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(String(signatureHeader).trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Initialize a SquadCo hosted checkout session.
 */
export async function initializeSquadCheckout(params: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  paymentChannels?: string[];
}): Promise<{ authorizationUrl: string; accessCode: string; reference: string }> {
  if (!env.SQUAD_SECRET_KEY) {
    throw new Error('SQUAD_SECRET_KEY is not configured');
  }
  const channels = params.paymentChannels?.length ? params.paymentChannels : ['card', 'bank', 'ussd', 'transfer'];
  const res = await fetch(`${SQUAD_BASE}/transaction/initiate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.SQUAD_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountKobo,
      currency: 'NGN',
      initiate_type: 'inline',
      transaction_ref: params.reference,
      callback_url: params.callbackUrl,
      payment_channels: channels,
    }),
  });
  const data = (await res.json()) as {
    status?: number;
    success?: boolean;
    message?: string;
    data?: { checkout_url?: string; transaction_ref?: string };
  };
  if (!res.ok || !data.success || !data.data?.checkout_url) {
    throw new Error(data.message || 'SquadCo initialization failed');
  }
  return {
    authorizationUrl: data.data.checkout_url,
    accessCode: data.data.transaction_ref || params.reference,
    reference: data.data.transaction_ref || params.reference,
  };
}

/**
 * Initialize a SquadCo Dynamic Virtual Account for instant in-app bank transfers.
 */
export async function initiateSquadDynamicVirtualAccount(params: {
  email: string;
  amountKobo: number;
  reference: string;
  durationSeconds?: number;
}): Promise<{
  ok: boolean;
  accountNumber?: string;
  accountName?: string;
  bankName?: string;
  reference?: string;
  expiresAt?: string;
  message?: string;
}> {
  if (!env.SQUAD_SECRET_KEY) {
    return { ok: false, message: 'SQUAD_SECRET_KEY is not configured' };
  }
  const duration = params.durationSeconds ?? 1800;
  const res = await fetch(`${SQUAD_BASE}/virtual-account/initiate-dynamic-virtual-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.SQUAD_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountKobo,
      duration,
      transaction_ref: params.reference,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    data?: {
      account_number?: string;
      account_name?: string;
      bank?: string;
      bank_name?: string;
      transaction_ref?: string;
      expires_at?: string;
    };
  };
  if (!res.ok || !data.success || !data.data?.account_number) {
    console.warn('[SquadCo DVA failed]', res.status, data);
    return { ok: false, message: data.message || `Virtual account unavailable (HTTP ${res.status})` };
  }
  return {
    ok: true,
    accountNumber: data.data.account_number,
    accountName: data.data.account_name || 'CampusX Squad Transfer',
    bankName: data.data.bank_name || data.data.bank || 'GTBank / Squad',
    reference: data.data.transaction_ref || params.reference,
    expiresAt: data.data.expires_at || new Date(Date.now() + duration * 1000).toISOString(),
  };
}

/**
 * Independently verify a SquadCo transaction before crediting wallet.
 */
export async function verifySquadTransaction(reference: string): Promise<{
  verified: boolean;
  amountKobo: number;
  currency: string;
  status: string;
}> {
  if (!env.SQUAD_SECRET_KEY) {
    throw new Error('SQUAD_SECRET_KEY is not configured');
  }
  const res = await fetch(`${SQUAD_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${env.SQUAD_SECRET_KEY}` },
  });
  const data = (await res.json()) as {
    status?: number;
    success?: boolean;
    data?: { transaction_status?: string; transaction_amount?: number; transaction_currency_id?: string };
  };
  if (!res.ok || !data.success || !data.data) {
    return { verified: false, amountKobo: 0, currency: 'NGN', status: 'failed' };
  }
  const txStatus = String(data.data.transaction_status || '').toLowerCase();
  const curr = String(data.data.transaction_currency_id || 'NGN').toUpperCase();
  return {
    verified: txStatus === 'success' && curr === 'NGN',
    amountKobo: Number(data.data.transaction_amount || 0),
    currency: curr,
    status: txStatus || 'pending',
  };
}

// SquadCo 6-digit NIP bank codes (including common display aliases)
const SQUAD_BANK_CODES: Record<string, string> = {
  'access bank': '000014',
  'citibank nigeria': '000009',
  'citibank': '000009',
  'ecobank nigeria': '000010',
  'ecobank': '000010',
  'fidelity bank': '000007',
  'first bank of nigeria': '000016',
  'first bank': '000016',
  'firstbank': '000016',
  'fcmb': '000003',
  'globus bank': '000027',
  'gtbank': '000013',
  'gtb': '000013',
  'guaranty trust bank': '000013',
  'keystone bank': '000002',
  'kuda bank': '090267',
  'kuda': '090267',
  'moniepoint mfb': '090405',
  'moniepoint': '090405',
  'opay': '100004',
  'palmpay': '100033',
  'polaris bank': '000008',
  'providus bank': '000023',
  'stanbic ibtc bank': '000012',
  'stanbic ibtc': '000012',
  'standard chartered bank': '000021',
  'sterling bank': '000001',
  'uba': '000004',
  'united bank for africa': '000004',
  'union bank': '000018',
  'unity bank': '000011',
  'wema bank': '000017',
  'alat by wema': '000017',
  'zenith bank': '000015',
};

function resolveSquadBankCode(bankNameOrCode: string): string | undefined {
  const clean = bankNameOrCode.trim();
  if (/^\d{6}$/.test(clean)) return clean;
  return SQUAD_BANK_CODES[clean.toLowerCase()];
}

export async function resolveSquadBankAccount(params: {
  bankName: string;
  accountNumber: string;
}): Promise<{ ok: boolean; accountName?: string; bankCode?: string; message?: string }> {
  if (!env.SQUAD_SECRET_KEY) {
    return { ok: false, message: 'SQUAD_SECRET_KEY is not configured' };
  }
  const bankCode = resolveSquadBankCode(params.bankName);
  if (!bankCode) {
    return { ok: false, message: `Unsupported bank: ${params.bankName}` };
  }
  const res = await fetch(`${SQUAD_BASE}/payout/account/lookup`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.SQUAD_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      bank_code: bankCode,
      account_number: params.accountNumber,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    status?: number;
    success?: boolean;
    message?: string;
    data?: { account_name?: string; account_number?: string };
  };
  if (!res.ok || !data.success || !data.data?.account_name) {
    console.warn('[SquadCo account lookup failed]', res.status, bankCode, data);
    return { ok: false, message: data.message || `Could not verify bank account name (HTTP ${res.status})` };
  }
  return { ok: true, accountName: data.data.account_name, bankCode };
}

let cachedSquadMerchantId = '';

async function getSquadMerchantId(): Promise<string> {
  if (env.SQUAD_MERCHANT_ID.trim()) return env.SQUAD_MERCHANT_ID.trim();
  if (cachedSquadMerchantId) return cachedSquadMerchantId;
  if (!env.SQUAD_SECRET_KEY) return '';
  try {
    const res = await fetch(`${SQUAD_BASE}/merchant/balance?currency_id=NGN`, {
      headers: { Authorization: `Bearer ${env.SQUAD_SECRET_KEY}` },
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      data?: { merchant_id?: string };
    };
    const mid = String(data?.data?.merchant_id || '').trim();
    if (mid) {
      cachedSquadMerchantId = mid;
      console.log('[SquadCo] Auto-detected merchant_id:', mid);
    }
    return mid;
  } catch {
    return '';
  }
}

export async function initiateSquadBankPayout(params: {
  bankName: string;
  accountNumber: string;
  accountName: string;
  netKobo: number;
  reference: string;
  reason: string;
}): Promise<{ ok: boolean; transferCode?: string; status: string; message?: string }> {
  if (!env.SQUAD_SECRET_KEY) {
    return { ok: false, status: 'SKIPPED', message: 'SQUAD_SECRET_KEY not configured' };
  }
  const bankCode = resolveSquadBankCode(params.bankName);
  if (!bankCode) {
    return { ok: false, status: 'MANUAL_REQUIRED', message: `Unsupported bank code for ${params.bankName}` };
  }
  const merchantPrefix = await getSquadMerchantId();
  const txRef = merchantPrefix && !params.reference.startsWith(`${merchantPrefix}_`)
    ? `${merchantPrefix}_${params.reference}`
    : params.reference;

  const res = await fetch(`${SQUAD_BASE}/payout/transfer`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.SQUAD_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: String(params.netKobo),
      bank_code: bankCode,
      account_number: params.accountNumber,
      account_name: params.accountName,
      currency_id: 'NGN',
      remark: params.reason,
      transaction_reference: txRef,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    status?: number;
    success?: boolean;
    message?: string;
    data?: { transaction_reference?: string; response_code?: string };
  };
  if (!res.ok || !data.success) {
    console.warn('[SquadCo payout transfer failed]', res.status, txRef, data);
    return { ok: false, status: 'TRANSFER_FAILED', message: data.message || `SquadCo transfer initiation failed (HTTP ${res.status})` };
  }
  return {
    ok: true,
    transferCode: data.data?.transaction_reference || txRef,
    status: 'pending',
  };
}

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
  'citibank': '023',
  'ecobank nigeria': '050',
  'ecobank': '050',
  'fidelity bank': '070',
  'first bank of nigeria': '011',
  'first bank': '011',
  'firstbank': '011',
  'fcmb': '214',
  'globus bank': '00103',
  'gtbank': '058',
  'gtb': '058',
  'guaranty trust bank': '058',
  'keystone bank': '082',
  'kuda bank': '50211',
  'kuda': '50211',
  'moniepoint mfb': '50515',
  'moniepoint': '50515',
  'opay': '999992',
  'palmpay': '999991',
  'polaris bank': '076',
  'providus bank': '101',
  'stanbic ibtc bank': '221',
  'stanbic ibtc': '221',
  'standard chartered bank': '068',
  'sterling bank': '232',
  'uba': '033',
  'united bank for africa': '033',
  'union bank': '032',
  'unity bank': '215',
  'wema bank': '035',
  'alat by wema': '035',
  'zenith bank': '057',
};

let cachedPaystackBanks: Array<{ name: string; code: string }> | null = null;
let cachedPaystackBanksAt = 0;

async function lookupPaystackBankCode(bankName: string): Promise<string | null> {
  const key = bankName.trim().toLowerCase();
  if (NIGERIAN_BANK_CODES[key]) return NIGERIAN_BANK_CODES[key];
  if (!env.PAYSTACK_SECRET_KEY) return null;

  if (!cachedPaystackBanks || Date.now() - cachedPaystackBanksAt > 3600_000) {
    try {
      const res = await fetch('https://api.paystack.co/bank?country=nigeria&perPage=200', {
        headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
        signal: AbortSignal.timeout(5000),
      });
      const json = (await res.json()) as { status?: boolean; data?: Array<{ name: string; code: string }> };
      if (res.ok && json.status && Array.isArray(json.data)) {
        cachedPaystackBanks = json.data;
        cachedPaystackBanksAt = Date.now();
      }
    } catch {
      // fall through
    }
  }
  const match = cachedPaystackBanks?.find(
    (b) => b.name.toLowerCase() === key || b.name.toLowerCase().includes(key) || key.includes(b.name.toLowerCase())
  );
  return match?.code ?? null;
}

export async function resolvePaystackBankAccount(params: {
  bankName: string;
  accountNumber: string;
}): Promise<{ ok: boolean; accountName?: string; bankCode?: string; message?: string; httpStatus?: number }> {
  if (!env.PAYSTACK_SECRET_KEY) {
    return { ok: false, message: 'PAYSTACK_SECRET_KEY is not configured' };
  }
  const bankCode = await lookupPaystackBankCode(params.bankName);
  if (!bankCode) {
    return { ok: false, message: `Unsupported bank: ${params.bankName}`, httpStatus: 400 };
  }
  const res = await fetch(
    `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(params.accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
    {
      headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
      signal: AbortSignal.timeout(6000),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    status: boolean;
    message?: string;
    data?: { account_name?: string; account_number?: string };
  };
  if (!res.ok || !data.status || !data.data?.account_name) {
    return { ok: false, message: data.message || 'Could not verify bank account name', httpStatus: res.status };
  }
  return { ok: true, accountName: data.data.account_name, bankCode, httpStatus: res.status };
}

const resolvedAccountCache = new Map<string, { accountName: string; bankCode: string; cachedAt: number }>();

/**
 * Hybrid account name verification: prefers Paystack bank/resolve when PAYSTACK_SECRET_KEY
 * is configured, caches successful lookups for 24h, and avoids slow fallback on 4xx responses.
 */
export async function resolveBankAccountHybrid(params: {
  bankName: string;
  accountNumber: string;
}): Promise<{ ok: boolean; accountName?: string; bankCode?: string; message?: string }> {
  const cacheKey = `${params.bankName.trim().toLowerCase()}:${params.accountNumber.trim()}`;
  const cached = resolvedAccountCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < 86_400_000) {
    return { ok: true, accountName: cached.accountName, bankCode: cached.bankCode };
  }

  let paystackErr = '';
  if (env.PAYSTACK_SECRET_KEY) {
    const paystackRes = await resolvePaystackBankAccount(params).catch((err: Error) => ({
      ok: false as const,
      message: err.message || 'Paystack verification failed',
      httpStatus: 504,
    }));
    if (paystackRes.ok && paystackRes.accountName && paystackRes.bankCode) {
      resolvedAccountCache.set(cacheKey, {
        accountName: paystackRes.accountName,
        bankCode: paystackRes.bankCode,
        cachedAt: Date.now(),
      });
      return paystackRes;
    }
    paystackErr = paystackRes.message || 'Paystack verification failed';
    console.warn('[Paystack account lookup failed]', paystackRes.httpStatus, paystackErr);
    // Return immediately on definitive 4xx responses instead of waiting on a second gateway
    if (!env.SQUAD_SECRET_KEY || (paystackRes.httpStatus && paystackRes.httpStatus >= 400 && paystackRes.httpStatus < 500)) {
      return { ok: false, message: paystackErr };
    }
  }
  const squadRes = await resolveSquadBankAccount(params);
  if (squadRes.ok && squadRes.accountName && squadRes.bankCode) {
    resolvedAccountCache.set(cacheKey, {
      accountName: squadRes.accountName,
      bankCode: squadRes.bankCode,
      cachedAt: Date.now(),
    });
    return squadRes;
  }
  return {
    ok: false,
    message: paystackErr ? `${paystackErr} (fallback: ${squadRes.message || 'failed'})` : squadRes.message,
  };
}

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
  const bankCode = await lookupPaystackBankCode(params.bankName);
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
