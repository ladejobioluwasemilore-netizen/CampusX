import crypto from 'node:crypto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('Payment Webhook Verification', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_campusx_secret_123';
    process.env.FLUTTERWAVE_WEBHOOK_HASH = 'flw_test_hash_456';
    process.env.SQUAD_SECRET_KEY = 'sk_test_squad_secret_789';
    process.env.PAYMENTS_MODE = 'live';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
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

  it('resolves supported Squad bank accounts through provider lookup', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { account_name: 'JENNY SQUAD' } }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);
    const { resolveSquadBankAccount } = await import('../src/services/payments.js');

    await expect(resolveSquadBankAccount({ bankName: 'GTBank', accountNumber: '0123456789' })).resolves.toEqual({
      ok: true,
      accountName: 'JENNY SQUAD',
      bankCode: '000013',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api-d.squadco.com/payout/account/lookup',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ bank_code: '000013', account_number: '0123456789' }),
      })
    );
  });

  it('rejects unsupported banks without attempting provider lookup', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { resolveSquadBankAccount } = await import('../src/services/payments.js');

    await expect(resolveSquadBankAccount({ bankName: 'Other', accountNumber: '0123456789' })).resolves.toMatchObject({
      ok: false,
      message: 'Unsupported bank: Other',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
