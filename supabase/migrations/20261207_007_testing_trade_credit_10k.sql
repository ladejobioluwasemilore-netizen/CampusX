-- ============================================================================
-- TEMPORARY TESTING CREDIT: ₦10,000 (1,000,000 kobo) per user for trade simulation
-- Non-withdrawable; remove this migration / column when going live.
-- ============================================================================

ALTER TABLE public.wallets
  ADD COLUMN IF NOT EXISTS test_credit_kobo bigint NOT NULL DEFAULT 0;

-- Credit ₦10,000 to all existing user wallets that have not received it yet
UPDATE public.wallets
SET
  available_kobo = available_kobo + 1000000,
  test_credit_kobo = 1000000,
  updated_at = now()
WHERE test_credit_kobo = 0;

-- Automatically grant ₦10,000 testing trade credit to newly created wallets
CREATE OR REPLACE FUNCTION public.grant_testing_trade_credit_on_wallet_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.test_credit_kobo = 0 THEN
    NEW.available_kobo := COALESCE(NEW.available_kobo, 0) + 1000000;
    NEW.test_credit_kobo := 1000000;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wallets_testing_trade_credit ON public.wallets;
CREATE TRIGGER trg_wallets_testing_trade_credit
  BEFORE INSERT ON public.wallets
  FOR EACH ROW
  EXECUTE FUNCTION public.grant_testing_trade_credit_on_wallet_insert();
