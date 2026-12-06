import crypto from 'node:crypto';
import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('Payment Webhook Verification', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_campusx_secret_123';
    process.env.FLUTTERWAVE_WEBHOOK_HASH = 'flw_test_hash_456';
  });

  it('accepts valid Paystack HMAC-SHA512 signature and rejects tampered payloads', async () => {
    const { verifyPaystackSignature } = await import('../src/services/payments.js');
    const body = JSON.stringify({ event: 'charge.success', data: { reference: 'dep_123', amount: 50000 } });
    const sig = crypto.createHmac('sha512', 'sk_test_campusx_secret_123').update(body).digest('hex');

    expect(verifyPaystackSignature(body, sig)).toBe(true);
    expect(verifyPaystackSignature(body + ' ', sig)).toBe(false);
    expect(verifyPaystackSignature(body, 'invalid_sig')).toBe(false);
  });

  it('accepts valid Flutterwave verif-hash and rejects invalid hash', async () => {
    const { verifyFlutterwaveSignature } = await import('../src/services/payments.js');
    expect(verifyFlutterwaveSignature('flw_test_hash_456')).toBe(true);
    expect(verifyFlutterwaveSignature('wrong_hash')).toBe(false);
    expect(verifyFlutterwaveSignature(undefined)).toBe(false);
  });
});
