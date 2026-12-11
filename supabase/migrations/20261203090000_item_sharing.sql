-- "Split this item with table-mates" (2026-12-03, explicit user request):
-- lets any diner mark an order item they personally ordered (a shared
-- appetizer, a bottle for the table) as split evenly among selected table
-- members — ACROSS independent payment transactions, not limited to
-- diners already combined via billed_to_participant_id (that's the
-- existing, separate "personal account" feature). Because this crosses
-- independent transactions, each invited diner must explicitly consent
-- before it affects their own bill — the request/response shape below
-- directly mirrors personal_account_members's own consent flow
-- (pending_billing_request_from/_at -> approve/decline), generalized to
-- support a diner having several simultaneous pending invites from
-- different orderers, which that single-scalar-field design can't.
--
-- Three tables: a share REQUEST (one per orderer action — N items + M
-- invitees picked together in one picker confirm), its item list, and its
-- per-invitee INVITES (each with its own independent pending/accepted/
-- declined status, since invitees respond asynchronously and one decline
-- must never block the others). The orderer is not a separate invite row —
-- they're always an implicit 1 share; the divisor (1 + count of accepted
-- invites) is only final once every invite on the request has resolved
-- (item_share_requests.status flips pending -> resolved). All invites on
-- one request are all-or-nothing per invitee (accept/decline covers every
-- item bundled into that one action) — no per-item cherry-picking within a
-- single request, to keep the consent UI to one simple approve/decline.
--
-- This migration ships the schema + consent flow only (Phase 1) — no
-- payment-math changes yet. calculate_participant_amount_due (Phase 2,
-- separate migration) is what actually makes a resolved share affect any
-- real charge; until then these tables only drive the approve/decline UI.
create table item_share_requests (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references table_sessions (id) on delete cascade,
  orderer_participant_id uuid not null references session_participants (id),
  status text not null default 'pending' check (status in ('pending', 'resolved')),
  created_at timestamptz not null default now()
);

create table item_share_request_items (
  id uuid primary key default uuid_generate_v4(),
  share_request_id uuid not null references item_share_requests (id) on delete cascade,
  order_item_id uuid not null references order_items (id) on delete cascade,
  unique (share_request_id, order_item_id)
);

create table item_share_invites (
  id uuid primary key default uuid_generate_v4(),
  share_request_id uuid not null references item_share_requests (id) on delete cascade,
  invitee_participant_id uuid not null references session_participants (id),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  -- Same 1-minute-expiry convention as pending_billing_request_at
  -- (20261125170000) — see expire_stale_item_share_requests below.
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (share_request_id, invitee_participant_id)
);

-- Cross-table facts a CHECK constraint can't express (invitee isn't the
-- request's own orderer, order_item/invitee belong to the same session) are
-- enforced at the application layer in propose-item-share, same precedent
-- as billed_to_participant_id's own note in 20261115090000_personal_account_members.sql.

-- SECURITY DEFINER helper, same recursion-avoidance shape as
-- current_participant_ids()/current_participant_session_ids()
-- (20260908090000_fix_session_participants_rls_recursion.sql) — "every
-- share_request_id I'm the orderer of OR invited to" — reused by all three
-- tables' own participant policies below instead of repeating the same
-- subquery three times.
create function current_item_share_request_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public
as $$
  select id from item_share_requests where orderer_participant_id in (select current_participant_ids())
  union
  select share_request_id from item_share_invites where invitee_participant_id in (select current_participant_ids());
$$;

revoke all on function current_item_share_request_ids() from public;
grant execute on function current_item_share_request_ids() to authenticated;

alter table item_share_requests enable row level security;
alter table item_share_request_items enable row level security;
alter table item_share_invites enable row level security;

-- Read-only for every client role — same "all writes go through
-- service_role Edge Functions" precedent as personal_account_members
-- (link-personal-account-members/respond-to-personal-account-link use the
-- admin client, never a direct client RLS write) — neither participants
-- nor staff get an insert/update/delete policy on any of these three
-- tables; propose-item-share/respond-to-item-share/
-- expire_stale_item_share_requests are the only writers.
create policy "participant_read_own_item_share_requests"
  on item_share_requests for select
  using (id in (select current_item_share_request_ids()));

create policy "staff_read_own_restaurant_item_share_requests"
  on item_share_requests for select
  using (session_id in (select id from table_sessions where restaurant_id in (select current_staff_restaurant_ids())));

create policy "participant_read_own_item_share_request_items"
  on item_share_request_items for select
  using (share_request_id in (select current_item_share_request_ids()));

create policy "staff_read_own_restaurant_item_share_request_items"
  on item_share_request_items for select
  using (
    order_item_id in (
      select oi.id from order_items oi
      join orders o on o.id = oi.order_id
      join table_sessions ts on ts.id = o.session_id
      where ts.restaurant_id in (select current_staff_restaurant_ids())
    )
  );

create policy "participant_read_own_item_share_invites"
  on item_share_invites for select
  using (share_request_id in (select current_item_share_request_ids()));

create policy "staff_read_own_restaurant_item_share_invites"
  on item_share_invites for select
  using (
    share_request_id in (
      select isr.id from item_share_requests isr
      join table_sessions ts on ts.id = isr.session_id
      where ts.restaurant_id in (select current_staff_restaurant_ids())
    )
  );

-- Expiry sweep, same opportunistic-call shape (polled from a global mobile
-- listener + called at the top of both new Edge Functions) and the same
-- 1-minute window as expire_stale_billing_requests
-- (20261125170000_pending_billing_request_expiry.sql). A still-pending
-- invite past its window is treated as a DECLINE (terminal, affects the
-- divisor the same as an explicit decline — not deleted), and once no
-- pending invite remains on a request it flips to 'resolved'.
create or replace function expire_stale_item_share_requests()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affected_request_ids uuid[];
begin
  select array_agg(distinct share_request_id) into v_affected_request_ids
  from item_share_invites
  where status = 'pending' and requested_at < now() - interval '1 minute';

  if v_affected_request_ids is null then
    return;
  end if;

  update item_share_invites
  set status = 'declined', responded_at = now()
  where status = 'pending' and requested_at < now() - interval '1 minute';

  update item_share_requests
  set status = 'resolved'
  where id = any(v_affected_request_ids)
    and status = 'pending'
    and not exists (
      select 1 from item_share_invites
      where item_share_invites.share_request_id = item_share_requests.id
        and item_share_invites.status = 'pending'
    );
end;
$$;

grant execute on function expire_stale_item_share_requests() to authenticated;

-- Two new notification types, same drop/recreate pattern as every prior
-- notifications_type_check change (most recently
-- 20261129150000_billing_link_cancelled_notification.sql).
alter table notifications drop constraint notifications_type_check;
alter table notifications add constraint notifications_type_check
  check (type = any (array['order_status', 'waiter_ack', 'promotion', 'inventory_alert', 'review_ready', 'payment_completed', 'table_capacity_exceeded', 'billing_link_cancelled', 'item_share_requested', 'item_share_resolved']));
