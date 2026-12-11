-- "Joining someone already linked to a personal account" (2026-12-08,
-- explicit user request) — link-personal-account-members already detects
-- this today (409 ALREADY_LINKED, confirmed in the current code) but just
-- rejects outright. This replaces that dead end with a real flow,
-- deliberately scoped narrow: only when the existing relationship is
-- exactly one owner + one dependent (the owner has no OTHER dependent)
-- and the initiator has no group of their own (neither owns one nor is a
-- dependent of one). Any bigger topology stays a hard rejection — merging
-- two pre-existing multi-person groups is out of scope.
--
-- Two REAL approvals are required — from the target (the person the
-- initiator originally picked) AND from the existing owner (whose group
-- composition this actually changes) — tracked as two independent status
-- columns on one row, same "all-or-nothing, both sides matter" shape as
-- item_share_invites but bounded to exactly two parties instead of a list,
-- since the business rule above guarantees there's only ever these two to
-- ask. The merge (setting the initiator's own billed_to_participant_id,
-- resetting the owner's account_split_mode to 'even') only ever applies
-- once BOTH are 'accepted' — applied by respond-to-personal-account-merge
-- itself, not by this migration.
create table personal_account_merge_requests (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references table_sessions (id) on delete cascade,
  initiator_participant_id uuid not null references session_participants (id),
  target_participant_id uuid not null references session_participants (id),
  owner_participant_id uuid not null references session_participants (id),
  target_status text not null default 'pending' check (target_status in ('pending', 'accepted', 'declined')),
  owner_status text not null default 'pending' check (owner_status in ('pending', 'accepted', 'declined')),
  status text not null default 'pending' check (status in ('pending', 'resolved')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint personal_account_merge_requests_target_not_initiator check (target_participant_id is distinct from initiator_participant_id),
  constraint personal_account_merge_requests_owner_not_initiator check (owner_participant_id is distinct from initiator_participant_id)
);

-- Same SECURITY DEFINER pattern every participant-scoped RLS policy on a
-- session-scoped table in this schema already goes through (an inline
-- subquery against session_participants recurses) — see
-- current_item_share_request_ids() for the identical precedent this
-- mirrors.
create function current_personal_account_merge_request_ids()
returns setof uuid language sql security definer stable set search_path = public as $$
  select id from personal_account_merge_requests
  where initiator_participant_id in (select current_participant_ids())
     or target_participant_id in (select current_participant_ids())
     or owner_participant_id in (select current_participant_ids());
$$;
revoke all on function current_personal_account_merge_request_ids() from public;
grant execute on function current_personal_account_merge_request_ids() to authenticated;

alter table personal_account_merge_requests enable row level security;
-- Read-only for every client role, same "writes only via service_role Edge
-- Functions" precedent as item_share_requests/payment_events — no insert/
-- update/delete policy for participants or staff.
create policy "participant_read_own_personal_account_merge_requests" on personal_account_merge_requests for select
  using (id in (select current_personal_account_merge_request_ids()));
create policy "staff_read_own_restaurant_personal_account_merge_requests" on personal_account_merge_requests for select
  using (session_id in (select id from table_sessions where restaurant_id in (select current_staff_restaurant_ids())));

-- Same 1-minute opportunistic-sweep shape as expire_stale_billing_requests/
-- expire_stale_item_share_requests — a still-pending side past the window
-- is treated as a decline (terminal), resolving the whole request.
create or replace function expire_stale_personal_account_merge_requests()
returns void language plpgsql security definer set search_path = public as $$
begin
  update personal_account_merge_requests
  set status = 'resolved',
    target_status = case when target_status = 'pending' then 'declined' else target_status end,
    owner_status = case when owner_status = 'pending' then 'declined' else owner_status end,
    responded_at = now()
  where status = 'pending' and created_at < now() - interval '1 minute';
end;
$$;
grant execute on function expire_stale_personal_account_merge_requests() to authenticated;

alter table notifications drop constraint notifications_type_check;
alter table notifications add constraint notifications_type_check
  check (type = any (array['order_status', 'waiter_ack', 'promotion', 'inventory_alert', 'review_ready', 'payment_completed', 'table_capacity_exceeded', 'billing_link_cancelled', 'item_share_requested', 'item_share_resolved', 'personal_account_merge_requested', 'personal_account_merge_resolved']));
