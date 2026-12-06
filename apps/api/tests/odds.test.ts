import { describe, it, expect } from 'vitest';
import { calculateOutcomeOdds } from '@campusx/shared';

describe('Decimal Odds Engine', () => {
  it('calculates exact decimal odds for standard probabilities', () => {
    expect(calculateOutcomeOdds(0.8).decimalOdds).toBe(1.25);
    expect(calculateOutcomeOdds(0.6).decimalOdds).toBeCloseTo(1.6667, 4);
    expect(calculateOutcomeOdds(0.5).decimalOdds).toBe(2.0);
    expect(calculateOutcomeOdds(0.4).decimalOdds).toBe(2.5);
    expect(calculateOutcomeOdds(0.2).decimalOdds).toBe(5.0);
  });

  it('rejects out-of-range probabilities', () => {
    expect(() => calculateOutcomeOdds(0)).toThrow();
    expect(() => calculateOutcomeOdds(1)).toThrow();
    expect(() => calculateOutcomeOdds(-0.2)).toThrow();
  });
});
