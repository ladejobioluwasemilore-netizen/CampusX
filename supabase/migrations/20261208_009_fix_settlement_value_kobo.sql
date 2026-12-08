-- ============================================================================
-- CAMPUS X 2.0 — NORMALIZE MARKET SETTLEMENT VALUE TO 10,000 KOBO (₦100/SHARE)
-- Safe: only updates public.markets.settlement_value_kobo; never touches wallets.
-- ============================================================================

UPDATE public.markets
SET settlement_value_kobo = 10000,
    updated_at = now()
WHERE settlement_value_kobo <= 100;
