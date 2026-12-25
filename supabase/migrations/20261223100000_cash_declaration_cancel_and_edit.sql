-- Cash-declaration cancel/edit (2026-12-23, explicit user request, scoped
-- to ServiceScreen.tsx's own new "הצהרת מזומנים" tab only). Real gap: no
-- waiter_call anywhere could ever be voided or corrected once created — a
-- mistaken/no-longer-needed OPEN cash_payment/cash_tip_sweep call (the only
-- two call_type values this applies to, per explicit user scoping) had no
-- way off the open list except actually confirming it. Deliberately NOT a
-- hard delete — the user explicitly wants every cash declaration record
-- kept for documentation (same reasoning as this tab's own full,
-- never-restricted history) — 'cancelled' is a real, permanent status
-- alongside 'resolved', not a removal. Deliberately NOT available for an
-- already-resolved call (explicit user decision): a resolved cash_payment/
-- cash_tip_sweep already created a real payments row, closed the diner's
-- session and sent them a "paid" notification — none of that is reversed
-- here.
--
-- Role gate, corrected same-day: both cancel and edit started manager-only,
-- then were each explicitly widened to waiter-or-manager (see
-- cancel-waiter-call/index.ts's and edit-waiter-call-reason/index.ts's own
-- comments — live examples given: a diner who chose cash then switches to
-- card needs their stale open call voided right away, no manager needed;
-- a waiter who mistyped the free-text details needs to fix their own typo)
-- — same gate as resolve-waiter-call for both actions.

alter table waiter_calls drop constraint waiter_calls_status_check;
alter table waiter_calls
  add constraint waiter_calls_status_check
  check (status in ('open', 'acknowledged', 'resolved', 'cancelled'));

alter table waiter_calls
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references staff (id);

-- Manager-only UPDATE, mirroring waiter_resolve_own_restaurant_waiter_
-- calls's own shape exactly (same restaurant-scoping pattern,
-- current_manager_restaurant_ids() already exists from 20260901120000_
-- staff_active_status.sql). Now redundant but harmless for both actions:
-- the pre-existing waiter_resolve_own_restaurant_waiter_calls policy
-- already grants a 'waiter' the same direct-PostgREST UPDATE access
-- restaurant-wide (same accepted, narrower-than-the-function gap
-- resolve-waiter-call's own comment already notes). Both sanctioned paths
-- (cancel-waiter-call, edit-waiter-call-reason Edge Functions, both
-- service_role) enforce the real call_type/open-status/role business
-- rules themselves regardless — these RLS policies are only the same
-- restaurant-scope defense-in-depth every other waiter_calls policy
-- already has for a direct PostgREST call.
create policy "manager_cancel_or_edit_own_restaurant_waiter_calls"
  on waiter_calls for update
  using (
    session_id in (
      select table_sessions.id from table_sessions
      where table_sessions.restaurant_id in (select current_manager_restaurant_ids())
    )
  )
  with check (
    session_id in (
      select table_sessions.id from table_sessions
      where table_sessions.restaurant_id in (select current_manager_restaurant_ids())
    )
  );
