import { Decimal } from 'decimal.js';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export interface LmsrQuote {
  grossKobo: number;
  feeKobo: number;
  netKobo: number;
  newQuantities: string[];
  pricesBefore: number[];
  pricesAfter: number[];
  averagePrice: number;
}

function toDecimals(values: (number | string | Decimal)[]): Decimal[] {
  return values.map((v) => new Decimal(v));
}

/**
 * Numerically stable LMSR cost function:
 * C(q) = b * ln(sum_i exp(q_i / b))
 *      = m + b * ln(sum_i exp((q_i - m) / b)), where m = max_i(q_i)
 */
export function lmsrCost(quantities: (number | string | Decimal)[], bInput: number | string | Decimal): Decimal {
  const b = new Decimal(bInput);
  if (b.lte(0)) throw new Error('Liquidity parameter b must be positive');
  const q = toDecimals(quantities);
  if (q.length < 2) throw new Error('Market must have at least 2 outcomes');

  const maxQ = Decimal.max(...q);
  const sumExp = q.reduce((acc, qi) => acc.plus(qi.minus(maxQ).div(b).exp()), new Decimal(0));
  return maxQ.plus(b.times(sumExp.ln()));
}

/**
 * LMSR instantaneous outcome prices (probabilities summing to 1):
 * P(i) = exp(q_i / b) / sum_j exp(q_j / b)
 */
export function lmsrPrices(quantities: (number | string | Decimal)[], bInput: number | string | Decimal): number[] {
  const b = new Decimal(bInput);
  if (b.lte(0)) throw new Error('Liquidity parameter b must be positive');
  const q = toDecimals(quantities);
  if (q.length < 2) throw new Error('Market must have at least 2 outcomes');

  const maxQ = Decimal.max(...q);
  const exps = q.map((qi) => qi.minus(maxQ).div(b).exp());
  const sumExp = exps.reduce((acc, e) => acc.plus(e), new Decimal(0));
  return exps.map((e) => Number(e.div(sumExp).toFixed(8)));
}

/**
 * Seed initial quantities q_i = b * ln(p_i) so opening prices match target probabilities.
 */
export function seedQuantitiesFromProbabilities(probabilities: number[], bInput: number | string): string[] {
  const b = new Decimal(bInput);
  if (b.lte(0)) throw new Error('Liquidity parameter b must be positive');
  if (probabilities.length < 2) throw new Error('At least 2 outcomes required');

  const sum = probabilities.reduce((a, p) => a + p, 0);
  if (Math.abs(sum - 1) > 0.01) {
    throw new Error('Initial probabilities must sum to 1');
  }
  return probabilities.map((p) => {
    if (p <= 0 || p >= 1) throw new Error('Each probability must be strictly between 0 and 1');
    return b.times(new Decimal(p).ln()).toFixed(6);
  });
}

/**
 * Quote buying `shares` of `outcomeIndex` (1 winning share settles for `settlementValueKobo`, e.g. 100 kobo = NGN 1).
 */
export function quoteBuyShares(params: {
  quantities: (number | string)[];
  b: number | string;
  outcomeIndex: number;
  shares: number | string;
  feeBps: number;
  settlementValueKobo?: number;
}): LmsrQuote {
  const { quantities, b, outcomeIndex, shares, feeBps, settlementValueKobo = 100 } = params;
  const delta = new Decimal(shares);
  if (delta.lte(0)) throw new Error('Share quantity must be positive');
  if (outcomeIndex < 0 || outcomeIndex >= quantities.length) throw new Error('Invalid outcome index');

  const pricesBefore = lmsrPrices(quantities, b);
  const costBefore = lmsrCost(quantities, b);

  const nextQ = toDecimals(quantities);
  nextQ[outcomeIndex] = nextQ[outcomeIndex].plus(delta);

  const costAfter = lmsrCost(nextQ, b);
  const pricesAfter = lmsrPrices(nextQ, b);

  const grossDecimal = costAfter.minus(costBefore).times(settlementValueKobo);
  const grossKobo = Math.ceil(Number(grossDecimal.toFixed(6)));
  const feeKobo = Math.ceil((grossKobo * feeBps) / 10000);
  const netKobo = grossKobo + feeKobo;
  const averagePrice = Number(grossDecimal.div(delta.times(settlementValueKobo)).toFixed(6));

  return {
    grossKobo,
    feeKobo,
    netKobo,
    newQuantities: nextQ.map((v) => v.toFixed(6)),
    pricesBefore,
    pricesAfter,
    averagePrice,
  };
}

/**
 * Quote selling `shares` of `outcomeIndex` back to the LMSR market maker.
 */
export function quoteSellShares(params: {
  quantities: (number | string)[];
  b: number | string;
  outcomeIndex: number;
  shares: number | string;
  feeBps: number;
  settlementValueKobo?: number;
}): LmsrQuote {
  const { quantities, b, outcomeIndex, shares, feeBps, settlementValueKobo = 100 } = params;
  const delta = new Decimal(shares);
  if (delta.lte(0)) throw new Error('Share quantity must be positive');
  if (outcomeIndex < 0 || outcomeIndex >= quantities.length) throw new Error('Invalid outcome index');

  const pricesBefore = lmsrPrices(quantities, b);
  const costBefore = lmsrCost(quantities, b);

  const nextQ = toDecimals(quantities);
  nextQ[outcomeIndex] = nextQ[outcomeIndex].minus(delta);

  const costAfter = lmsrCost(nextQ, b);
  const pricesAfter = lmsrPrices(nextQ, b);

  const grossDecimal = costBefore.minus(costAfter).times(settlementValueKobo);
  const grossKobo = Math.floor(Number(grossDecimal.toFixed(6)));
  const feeKobo = Math.ceil((grossKobo * feeBps) / 10000);
  const netKobo = Math.max(0, grossKobo - feeKobo);
  const averagePrice = Number(grossDecimal.div(delta.times(settlementValueKobo)).toFixed(6));

  return {
    grossKobo,
    feeKobo,
    netKobo,
    newQuantities: nextQ.map((v) => v.toFixed(6)),
    pricesBefore,
    pricesAfter,
    averagePrice,
  };
}

/**
 * Worst-case net AMM deficit in kobo:
 * max_i( (q_i - initialQ_i) * settlementValueKobo ) - poolCollectedKobo
 * Bounded theoretically by b * ln(n) * settlementValueKobo.
 */
export function computeAmmExposureKobo(params: {
  netShares: (number | string)[];
  initialQuantities: (number | string)[];
  poolCollectedKobo: number;
  settlementValueKobo?: number;
}): { maxGrossLiabilityKobo: number; maxAmmNetDeficitKobo: number } {
  const { netShares, initialQuantities, poolCollectedKobo, settlementValueKobo = 100 } = params;
  let maxGross = 0;
  for (let i = 0; i < netShares.length; i++) {
    const outstanding = new Decimal(netShares[i]).minus(initialQuantities[i] ?? 0);
    const payout = Math.max(0, Math.ceil(Number(outstanding.times(settlementValueKobo).toFixed(2))));
    if (payout > maxGross) maxGross = payout;
  }
  const maxAmmNetDeficitKobo = Math.max(0, maxGross - poolCollectedKobo);
  return { maxGrossLiabilityKobo: maxGross, maxAmmNetDeficitKobo };
}

/**
 * Exposure-aware dynamic fee regulator (in basis points) protecting platform/creator treasury:
 * - Balancing BUY trades (reducing worst-case AMM deficit) pay standard baseFeeBps.
 * - SELL trades include a 150 bps exit-liquidity spread so round-trips always favor the treasury.
 * - Exposure-increasing trades pay baseFeeBps + utilization spread (0..350 bps)
 *   + skew spread (0..250 bps above 0.60) + deficit recovery spread (+100 bps when deficit > 0),
 *   capped at 1000 bps (10%).
 */
export function computeDynamicRegulatedFeeBps(params: {
  baseFeeBps: number;
  currentExposureKobo: number;
  projectedExposureKobo: number;
  maxExposureKobo: number;
  outcomePriceAfter: number;
  side: 'BUY' | 'SELL';
}): number {
  const { baseFeeBps, currentExposureKobo, projectedExposureKobo, maxExposureKobo, outcomePriceAfter, side } = params;
  const increasesExposure = projectedExposureKobo > currentExposureKobo;
  if (!increasesExposure && side === 'BUY') {
    return baseFeeBps;
  }
  const cap = Math.max(1, maxExposureKobo);
  const utilization = Math.min(1, Math.max(0, projectedExposureKobo / cap));
  const utilizationSpreadBps = Math.round(utilization * 350);
  const skewSpreadBps = outcomePriceAfter > 0.6 ? Math.round(((outcomePriceAfter - 0.6) / 0.4) * 250) : 0;
  const exitSpreadBps = side === 'SELL' ? 150 : 0;
  const deficitRecoveryBps = projectedExposureKobo > 0 ? 100 : 0;
  return Math.min(1000, baseFeeBps + utilizationSpreadBps + skewSpreadBps + exitSpreadBps + deficitRecoveryBps);
}
