-- Guards against the per-account verification-reuse Edge Function
-- (check-cash-account-verification, 2026-12-24) creating a duplicate
-- unfinalized declaration for the same waiter_call_id — found live while
-- testing that function: its own modal fires the check from a mount effect
-- (CashVerificationModal.tsx), and React 19 StrictMode's deliberate dev-only
-- double-invoke of effects can run two overlapping requests before either
-- has inserted its row, so both pass the "does my own declaration already
-- exist" check and both insert. The same race is possible in production
-- from any other double-fire of that effect (e.g. a fast remount), not just
-- StrictMode — this constraint makes the DB the single source of truth
-- rather than relying on client-side timing.
--
-- Partial (not a plain unique index): a call can accumulate several
-- declarations over time if an earlier one is cancelled/edited, as long as
-- only one is ever unfinalized at once — see
-- 20261223100000_cash_declaration_cancel_and_edit.sql's own cancel/edit
-- flow, which this must not break.

create unique index cash_payment_declarations_one_unfinalized_per_call
  on cash_payment_declarations (waiter_call_id)
  where finalized_at is null;

create unique index cash_tip_sweep_declarations_one_unfinalized_per_call
  on cash_tip_sweep_declarations (waiter_call_id)
  where finalized_at is null;
