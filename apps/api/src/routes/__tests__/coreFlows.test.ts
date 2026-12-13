import { describe, it, expect } from 'vitest';

describe('CampusX Core Fee & PIN Validation Rules', () => {
  it('computes 8% withdrawal fee and net payout accurately in kobo', () => {
    const requestedKobo = 500_000; // ₦5,000
    const feeKobo = Math.round(requestedKobo * 0.08);
    const netKobo = requestedKobo - feeKobo;
    expect(feeKobo).toBe(40_000); // ₦400
    expect(netKobo).toBe(460_000); // ₦4,600
  });

  it('enforces 4-digit Wallet PIN format', () => {
    const isValidPin = (pin: string) => /^\d{4}$/.test(pin);
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12ab')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
  });

  it('detects manual bank transfer reference validity (>= 3 chars)', () => {
    const isValidRef = (ref: string) => ref.trim().length >= 3;
    expect(isValidRef('NIP/00123')).toBe(true);
    expect(isValidRef('ab')).toBe(false);
  });
});
