import { Decimal } from 'decimal.js';

export interface OutcomeOdds {
  probability: number;
  impliedPercent: number;
  decimalOdds: number;
  sharePriceNgn: number;
}

/**
 * Convert an outcome probability (0 < p < 1) into decimal odds (1 / p) and display metrics.
 * Fees are disclosed separately and never silently baked into odds.
 */
export function calculateOutcomeOdds(probability: number, settlementValueKobo = 100): OutcomeOdds {
  if (!(probability > 0 && probability < 1)) {
    throw new Error('Probability must be strictly between 0 and 1');
  }
  const p = new Decimal(probability);
  const decimalOdds = Number(new Decimal(1).div(p).toFixed(4));
  const sharePriceNgn = Number(p.times(settlementValueKobo).div(100).toFixed(4));
  const impliedPercent = Number(p.times(100).toFixed(2));

  return {
    probability: Number(p.toFixed(8)),
    impliedPercent,
    decimalOdds,
    sharePriceNgn,
  };
}
