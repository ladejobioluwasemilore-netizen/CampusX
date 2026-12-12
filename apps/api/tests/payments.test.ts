import crypto from 'node:crypto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('Payment Webhook Verification', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_campusx_secret_123';
    process.env.FLUTTERWAVE_WEBHOOK_HASH = 'flw_test_hash_456';
    process.env.SQUAD_SECRET_KEY = 'sk_test_squad_secret_789';
    process.env.SQUAD_MERCHANT_ID = 'merchant123';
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

  it('falls back to Paystack account resolution when Squad lookup fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, message: 'An error 100464 occurred' }), { status: 500 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: true, data: { account_name: 'JENNY SQUAD' } }), { status: 200 })
      );
    vi.stubGlobal('fetch', fetchMock);
    const { resolveWithdrawalBankAccount } = await import('../src/services/payments.js');

    await expect(
      resolveWithdrawalBankAccount({ bankName: 'OPay', accountNumber: '0123456789' })
    ).resolves.toMatchObject({
      ok: true,
      accountName: 'JENNY SQUAD',
      bankCode: '999992',
      provider: 'PAYSTACK',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://api.paystack.co/bank/resolve?account_number=0123456789&bank_code=999992',
      expect.objectContaining({ headers: { Authorization: 'Bearer sk_test_campusx_secret_123' } })
    );
  });

  it('returns both provider failures when no account resolver can verify the account', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, message: 'Squad lookup unavailable' }), { status: 502 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: false, message: 'Account not found' }), { status: 422 })
      );
    vi.stubGlobal('fetch', fetchMock);
    const { resolveWithdrawalBankAccount } = await import('../src/services/payments.js');

    await expect(
      resolveWithdrawalBankAccount({ bankName: 'OPay', accountNumber: '0123456789' })
    ).resolves.toMatchObject({
      ok: false,
      message: 'Squad verification failed: Squad lookup unavailable. Paystack fallback failed: Account not found',
    });
  });

  it('submits Squad payout with merchant-suffixed reference and preserves pending state', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { transaction_reference: 'wd_123_attempt_merchant123', response_code: '001', response_description: 'Processing' },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const { initiateSquadBankPayout } = await import('../src/services/payments.js');

    await expect(
      initiateSquadBankPayout({
        bankName: 'GTBank',
        accountNumber: '0123456789',
        accountName: 'JENNY SQUAD',
        netKobo: 18400,
        reference: 'wd_123',
        transferReference: 'wd_123_attempt_merchant123',
        reason: 'CampusX withdrawal wd_123',
      })
    ).resolves.toEqual({
      ok: true,
      transferCode: 'wd_123_attempt_merchant123',
      status: 'pending',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api-d.squadco.com/payout/transfer',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          amount: '18400',
          bank_code: '000013',
          account_number: '0123456789',
          account_name: 'JENNY SQUAD',
          currency_id: 'NGN',
          remark: 'CampusX withdrawal wd_123',
          transaction_reference: 'wd_123_attempt_merchant123',
        }),
      })
    );
  });

  it('reports a completed Squad payout only for a successful transfer response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { transaction_reference: 'wd_456_attempt_merchant123', response_code: '000', response_description: 'Transaction Success' },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const { initiateSquadBankPayout } = await import('../src/services/payments.js');

    await expect(
      initiateSquadBankPayout({
        bankName: 'GTBank',
        accountNumber: '0123456789',
        accountName: 'JENNY SQUAD',
        netKobo: 18400,
        reference: 'wd_456',
        transferReference: 'wd_456_attempt_merchant123',
        reason: 'CampusX withdrawal wd_456',
      })
    ).resolves.toMatchObject({
      ok: true,
      transferCode: 'wd_456_attempt_merchant123',
      status: 'completed',
    });
  });

  it('keeps an ambiguous Squad server error out of completed state', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: false, message: 'Temporary provider error' }), { status: 500 })
    );
    vi.stubGlobal('fetch', fetchMock);
    const { initiateSquadBankPayout } = await import('../src/services/payments.js');

    await expect(
      initiateSquadBankPayout({
        bankName: 'GTBank',
        accountNumber: '0123456789',
        accountName: 'JENNY SQUAD',
        netKobo: 18400,
        reference: 'wd_789',
        transferReference: 'wd_789_attempt_merchant123',
        reason: 'CampusX withdrawal wd_789',
      })
    ).resolves.toMatchObject({
      ok: false,
      status: 'TRANSFER_UNKNOWN',
      message: 'Temporary provider error',
    });
  });
});
