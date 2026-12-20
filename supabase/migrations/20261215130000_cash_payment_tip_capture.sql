-- Cash-payment tip capture (2026-12-15, real feature — closes a real gap
-- found live: a diner paying the whole bill in cash chooses a tip on
-- bill-summary.tsx exactly like a card payment does, but confirm-cash-
-- payment has always hardcoded tip_amount to 0 for every row (see that
-- function's own header comment) — the diner's chosen tip never had
-- anywhere to persist past the free-text waiter_calls.reason string, so it
-- vanished entirely the moment a waiter confirmed payment. These two
-- columns let call-waiter persist the diner's real choice at the moment
-- they file the cash-payment request — mirroring confirm-card-payment's
-- own tip_percent/tip_amount request-body duality (see that function's own
-- comment) — so confirm-cash-payment can compute and record a real
-- per-member tip instead of a placeholder zero, and ServiceScreen.tsx can
-- show it split from the general bill.
--
-- Scoped to call_type='cash_payment' only, same consistency-check pattern
-- already established for cash_payment_participant_id
-- (20261108100000_cash_payment_confirmation.sql).
alter table waiter_calls
  add column cash_tip_percent numeric,
  add column cash_tip_amount numeric;

alter table waiter_calls
  add constraint waiter_calls_cash_tip_percent_range
  check (cash_tip_percent is null or (cash_tip_percent >= 0 and cash_tip_percent <= 100));

alter table waiter_calls
  add constraint waiter_calls_cash_tip_amount_nonnegative
  check (cash_tip_amount is null or cash_tip_amount >= 0);

alter table waiter_calls
  add constraint waiter_calls_cash_tip_only_for_cash_payment
  check (call_type = 'cash_payment' or (cash_tip_percent is null and cash_tip_amount is null));
