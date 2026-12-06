import { describe, expect, it } from 'vitest';
import {
  computeAmmExposureKobo,
  computeDynamicRegulatedFeeBps,
  formatNaira,
  koboToNaira,
  lmsrPrices,
  nairaToKobo,
  quoteBuyShares,
  quoteSellShares,
  seedQuantitiesFromProbabilities,
} from '@campusx/shared';

describe('Financial & Exposure Invariants', () => {
  it('converts kobo <-> naira with integer kobo precision', () => {
    expect(nairaToKobo(125.5)).toBe(12550);
    expect(koboToNaira(12550)).toBe(125.5);
    expect(formatNaira(12550)).toContain('125.50');
  });

  it('maintains multi-outcome probability sum = 1 across sequential trades', () => {
    const b = 120;
    let q = seedQuantitiesFromProbabilities([0.5, 0.3, 0.2], b);
    const buy = quoteBuyShares({ quantities: q, b, outcomeIndex: 1, shares: 25, feeBps: 200 });
    q = buy.newQuantities;
    const sumAfterBuy = buy.pricesAfter.reduce((a, p) => a + p, 0);
    expect(Math.abs(sumAfterBuy - 1)).toBeLessThan(1e-6);

    const sell = quoteSellShares({ quantities: q, b, outcomeIndex: 1, shares: 10, feeBps: 200 });
    const sumAfterSell = sell.pricesAfter.reduce((a, p) => a + p, 0);
    expect(Math.abs(sumAfterSell - 1)).toBeLessThan(1e-6);
    expect(lmsrPrices(sell.newQuantities, b)[1]).toBeCloseTo(sell.pricesAfter[1], 6);
  });

  it('bounds worst-case AMM net deficit by b * ln(n) * settlementValueKobo', () => {
    const b = 100;
    const initQ = seedQuantitiesFromProbabilities([0.5, 0.5], b);
    const buy = quoteBuyShares({ quantities: initQ, b, outcomeIndex: 0, shares: 500, feeBps: 0 });
    const exposure = computeAmmExposureKobo({
      netShares: buy.newQuantities,
      initialQuantities: initQ,
      poolCollectedKobo: buy.grossKobo,
      settlementValueKobo: 100,
    });
    const theoreticalMaxDeficit = b * Math.log(2) * 100;
    expect(exposure.maxAmmNetDeficitKobo).toBeLessThanOrEqual(Math.ceil(theoreticalMaxDeficit) + 5);
  });

  it('increases regulated fee spread when exposure and skew increase, and keeps base fee on balancing trades', () => {
    const balancingFee = computeDynamicRegulatedFeeBps({
      baseFeeBps: 200,
      currentExposureKobo: 500_000,
      projectedExposureKobo: 400_000,
      maxExposureKobo: 1_000_000,
      outcomePriceAfter: 0.45,
      side: 'BUY',
    });
    expect(balancingFee).toBe(200);

    const skewedFee = computeDynamicRegulatedFeeBps({
      baseFeeBps: 200,
      currentExposureKobo: 500_000,
      projectedExposureKobo: 800_000,
      maxExposureKobo: 1_000_000,
      outcomePriceAfter: 0.85,
      side: 'BUY',
    });
    expect(skewedFee).toBeGreaterThan(200);
    expect(skewedFee).toBeLessThanOrEqual(1000);
  });
});
