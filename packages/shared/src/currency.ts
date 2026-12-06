export const KOBO_PER_NGN = 100;

export function koboToNaira(kobo: number | string): number {
  const n = typeof kobo === 'string' ? Number(kobo) : kobo;
  if (!Number.isFinite(n)) return 0;
  return n / KOBO_PER_NGN;
}

export function nairaToKobo(naira: number): number {
  if (!Number.isFinite(naira)) return 0;
  return Math.round(naira * KOBO_PER_NGN);
}

export function formatNaira(kobo: number | string, opts?: { compact?: boolean; decimals?: number }): string {
  const naira = koboToNaira(kobo);
  const decimals = opts?.decimals ?? 2;
  if (opts?.compact && Math.abs(naira) >= 1000) {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(naira);
  }
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(naira);
}
