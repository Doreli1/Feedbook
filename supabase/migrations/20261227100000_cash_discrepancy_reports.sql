-- Cash-declaration discrepancy reporting (2026-12-27, explicit user
-- request). Real gap: confirm-cash-payment's bill/tip checks and
-- confirm-cash-tip-sweep's own check all share the exact same behavior on
-- a declared-vs-actual mismatch — a hard 409, nothing ever persisted. A
-- real mismatch today leaves no trace at all.
--
-- Deliberately a NEW table, not a reuse of the existing (and already
-- unused) non_conformances table: that table's own RLS policy
-- (staff_manage_own_restaurant_non_conformances, 20260830145852) grants
-- ANY staff role full read/write, and Postgres RLS policies are OR'd —
-- a new, stricter policy can't carve out an exception on an
-- already-permissive table. This feature needs manager-only access from
-- the start (explicit user requirement), so it gets its own table.
--
-- Not every mismatch is equally serious (explicit user decision,
-- 2026-12-27): a mismatch on the real bill/charge is critical enough that
-- the diner must still be held at the table (confirm-cash-payment's
-- existing hard-block behavior for that one case is UNCHANGED) — only a
-- tip-only mismatch (confirm-cash-payment's tip half, or
-- confirm-cash-tip-sweep, always tip-only) now finalizes immediately
-- with the real counted amount. Every case still gets reported here
-- either way.
create table cash_discrepancy_reports (
  id uuid primary key default extensions.uuid_generate_v4(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  session_id uuid not null references table_sessions(id),
  waiter_call_id uuid not null references waiter_calls(id),
  category text not null check (category in ('bill', 'tip', 'tip_sweep')),
  subject text not null,
  details text not null,
  declared_amount numeric not null,
  actual_amount numeric not null,
  declaring_staff_name text not null,
  -- Nullable: a tip_sweep mismatch is a consolidated total across several
  -- diners' card payments, so there's no single personal account/diner to
  -- attribute it to.
  general_account_number text,
  personal_account_number text,
  diner_name text,
  status text not null default 'open' check (status in ('open', 'closed')),
  resolution_notes text,
  resolved_by uuid references staff(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index idx_cash_discrepancy_reports_restaurant_id on cash_discrepancy_reports(restaurant_id);
create index idx_cash_discrepancy_reports_waiter_call_id on cash_discrepancy_reports(waiter_call_id);

-- current_manager_restaurant_ids() already exists (20260901120000_staff_
-- active_status.sql, used by staff's own manager-only policy) — reused
-- directly, no new function needed. This is the first table in the app
-- gated by role, not just by restaurant (see Implementation Plan's
-- 2026-12-27 entry for the full reasoning) — a narrow, explicit exception
-- the user asked for directly, not a step toward the deferred general
-- RBAC overhaul (see the open project_team_module_permission_matrix note).
alter table cash_discrepancy_reports enable row level security;
create policy "manager_manage_own_restaurant_cash_discrepancy_reports"
  on cash_discrepancy_reports for all
  using (restaurant_id in (select current_manager_restaurant_ids()));

-- Must be added to the realtime publication in this same migration — two
-- prior real bugs (20260919160000_realtime_publication_tables.sql,
-- 20261212120000_realtime_publication_order_item_modifiers.sql) were
-- exactly "subscribed but silently never received an event" from
-- forgetting this exact step.
alter publication supabase_realtime add table cash_discrepancy_reports;
