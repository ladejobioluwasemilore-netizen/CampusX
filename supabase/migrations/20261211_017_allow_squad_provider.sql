-- Allow 'SQUAD' as a payment provider on deposits and withdrawals

ALTER TABLE public.deposits DROP CONSTRAINT IF EXISTS deposits_provider_check;
ALTER TABLE public.deposits
  ADD CONSTRAINT deposits_provider_check
  CHECK (provider IN ('PAYSTACK', 'SQUAD', 'FLUTTERWAVE', 'BANK_TRANSFER', 'SANDBOX'));

ALTER TABLE public.withdrawals DROP CONSTRAINT IF EXISTS withdrawals_provider_check;
ALTER TABLE public.withdrawals
  ADD CONSTRAINT withdrawals_provider_check
  CHECK (provider IN ('PAYSTACK', 'SQUAD', 'FLUTTERWAVE', 'BANK_TRANSFER', 'SANDBOX'));
