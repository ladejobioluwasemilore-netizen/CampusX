import { describe, it, expect } from 'vitest';
import {
  lmsrCost,
  lmsrPrices,
  seedQuantitiesFromProbabilities,
  quoteBuyShares,
  quoteSellShares,
  computeAmmExposureKobo,
} from '@campusx/shared';

describe('LMSR Pricing Engine', () => {
  it('YES and NO probabilities always sum to 1', () => {
    const prices = lmsrPrices([120, 45], 100);
    expect(prices).toHaveLength(2);
    expect(prices[0] + prices[1]).toBeCloseTo(1, 6);
  });

  it('Multi-outcome probabilities (5 candidates) always sum to 1', () => {
    const prices = lmsrPrices([10, 40, 25, 0, -15], 80);
    const sum = prices.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 6);
  });

  it('Seeds initial quantities to match target probabilities', () => {
    const target = [0.65, 0.35];
    const q = seedQuantitiesFromProbabilities(target, 150);
    const actual = lmsrPrices(q, 150);
    expect(actual[0]).toBeCloseTo(0.65, 6);
    expect(actual[1]).toBeCloseTo(0.35, 6);
  });

  it('Buying shares increases outcome probability and matches C(q\') - C(q)', () => {
    const q = [0, 0];
    const b = 100;
    const shares = 50;
    const quote = quoteBuyShares({ quantities: q, b, outcomeIndex: 0, shares, feeBps: 200, settlementValueKobo: 100 });

    expect(quote.pricesAfter[0]).toBeGreaterThan(quote.pricesBefore[0]);
    expect(quote.pricesAfter[1]).toBeLessThan(quote.pricesBefore[1]);
    expect(quote.pricesAfter[0] + quote.pricesAfter[1]).toBeCloseTo(1, 6);

    const expectedGrossDecimal = lmsrCost(quote.newQuantities, b).minus(lmsrCost(q, b)).times(100);
    expect(quote.grossKobo).toBe(Math.ceil(Number(expectedGrossDecimal.toFixed(6))));
    expect(quote.feeKobo).toBe(Math.ceil((quote.grossKobo * 200) / 10000));
    expect(quote.netKobo).toBe(quote.grossKobo + quote.feeKobo);
  });

  it('Selling shares decreases outcome probability and reverses cost', () => {
    const q = [0, 0];
    const b = 100;
    const buy = quoteBuyShares({ quantities: q, b, outcomeIndex: 0, shares: 40, feeBps: 0, settlementValueKobo: 100 });
    const sell = quoteSellShares({
      quantities: buy.newQuantities,
      b,
      outcomeIndex: 0,
      shares: 40,
      feeBps: 0,
      settlementValueKobo: 100,
    });

    expect(sell.pricesAfter[0]).toBeCloseTo(0.5, 6);
    expect(Math.abs(buy.grossKobo - sell.grossKobo)).toBeLessThanOrEqual(1);
  });

  it('Remains numerically stable at extreme share quantities without overflow', () => {
    const prices = lmsrPrices([50000, -50000], 100);
    expect(Number.isFinite(prices[0])).toBe(true);
    expect(Number.isFinite(prices[1])).toBe(true);
    expect(prices[0] + prices[1]).toBeCloseTo(1, 6);
  });

  it('Bounds worst-case AMM net deficit by b * ln(n) * settlementValueKobo', () => {
    const b = 100;
    const initialQ = [0, 0];
    const buy = quoteBuyShares({ quantities: initialQ, b, outcomeIndex: 0, shares: 300, feeBps: 0, settlementValueKobo: 100 });
    const exposure = computeAmmExposureKobo({
      netShares: buy.newQuantities,
      initialQuantities: initialQ,
      poolCollectedKobo: buy.grossKobo,
      settlementValueKobo: 100,
    });
    const theoreticalMaxLoss = Math.ceil(b * Math.log(2) * 100);
    expect(exposure.maxAmmNetDeficitKobo).toBeLessThanOrEqual(theoreticalMaxLoss + 1);
  });
});
