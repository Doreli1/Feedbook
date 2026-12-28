-- Diner-initiated cancellation of their own OPEN cash-payment request
-- (2026-12-27, explicit user request, live report on bill-summary.tsx's
-- new pending-confirmation screen). cancel-waiter-call/index.ts already
-- lets a WAITER/MANAGER void an open cash_payment/cash_tip_sweep call
-- (20261223100000_cash_declaration_cancel_and_edit.sql); this is a
-- parallel, diner-facing path for the moment BEFORE staff has finalized
-- anything — the diner changed their mind (e.g. wants to pay by card
-- instead) while their own request is still sitting open or mid-
-- verification.
--
-- cancelled_at/cancelled_by (existing columns from 20261223100000) are
-- reused for the timestamp, but cancelled_by is FK'd to staff(id) and
-- cannot represent a diner. A separate column keeps the two audit trails
-- distinct rather than loosening that FK or overloading its meaning.
-- cancellation_note is free text, always written by the server (never
-- client-trusted raw) — see cancel-cash-payment-request/index.ts.
alter table waiter_calls
  add column cancelled_by_participant_id uuid references session_participants (id),
  add column cancellation_note text;

-- A diner needs to see their OWN cash_payment_declarations row to render
-- the real-time "staff is verifying the amount" stage (previously
-- staff-only, see 20261219100000_cash_payment_declarations.sql's own
-- policy) — scoped tightly to the exact waiter_call this diner's own
-- cash-payment request created, resolved the same way
-- current_participant_session_ids()-style policies already do elsewhere
-- (never by trusting a client-supplied participant id). A cash_tip_sweep
-- declaration has no single owning participant (cash_payment_participant_id
-- is null for that call_type) and stays staff-only, unaffected by this.
create policy "participant_read_own_cash_payment_declarations"
  on cash_payment_declarations for select
  using (
    waiter_call_id in (
      select id from waiter_calls
      where cash_payment_participant_id in (
        select id from session_participants where user_id = auth.uid()
      )
    )
  );
