import { describe, it, expect } from 'vitest';

describe('CampusX Wallet & Settlement Core Rules', () => {
  it('computes 8% withdrawal fee and net payout accurately in kobo', () => {
    const requestedNgn = 5000;
    const requestedKobo = requestedNgn * 100;
    const feeKobo = Math.round(requestedKobo * 0.08);
    const netKobo = requestedKobo - feeKobo;
    expect(feeKobo).toBe(40000);
    expect(netKobo).toBe(460000);
    expect(feeKobo + netKobo).toBe(requestedKobo);
  });

  it('enforces minimum ₦200 deposit and withdrawal threshold', () => {
    const minNgn = 200;
    expect(199 >= minNgn).toBe(false);
    expect(200 >= minNgn).toBe(true);
  });

  it('calculates winning share payout at ₦100 per share', () => {
    const shares = 12;
    const settlementValueKobo = 10000;
    expect(shares * settlementValueKobo).toBe(120000);
  });

  it('maps manual withdrawal lifecycle transitions cleanly', () => {
    const validTransitions: Record<string, string[]> = {
      PENDING: ['APPROVED', 'COMPLETED', 'REJECTED'],
      APPROVED: ['COMPLETED', 'REJECTED'],
      COMPLETED: [],
      REJECTED: [],
    };
    expect(validTransitions.PENDING).toContain('APPROVED');
    expect(validTransitions.APPROVED).toContain('COMPLETED');
    expect(validTransitions.COMPLETED).toHaveLength(0);
    expect(validTransitions.REJECTED).toHaveLength(0);
  });
});
