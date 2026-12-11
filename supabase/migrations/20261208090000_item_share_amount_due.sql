-- "Split this item with table-mates" — Phase 2 (2026-12-08, explicit user
-- request): the real money math. Replaces the dead calculate_bill_split
-- and the duplicated TS computeParticipantSubtotal (confirm-card-payment/
-- confirm-cash-payment), per the root CLAUDE.md rule that bill-split math
-- lives only in PL/pgSQL.
--
-- Returns TWO components per participant, not one opaque total — this is
-- the key correction from this feature's own first draft, found wrong
-- through a worked example with the user (two people split a dish 12/12,
-- then a third person joins one of them in an UNRELATED personal-account
-- group): a personal-account group's even-split/full-cover math must only
-- ever pool a participant's PLAIN items, never money already locked into a
-- specific item-share agreement with specific people — otherwise an
-- outsider to that item-share ends up subsidizing (or escaping) part of
-- it. poolable_amount is exactly what a group's own split math may touch;
-- item_share_locked_amount is added back per-participant afterward,
-- unaffected by whatever group that participant is or isn't in.
create or replace function calculate_participant_amount_components(p_participant_id uuid)
returns table(poolable_amount numeric, item_share_locked_amount numeric)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_poolable numeric(10,2) := 0;
  v_locked numeric(10,2) := 0;
  v_row record;
  v_item_cost numeric(10,2);
  v_divisor int;
begin
  -- Own items: poolable at full price unless this exact item is the
  -- ORDERER's side of a RESOLVED request with >=1 real acceptance — this
  -- mirrors the mobile app's own shareIconState() exactly ('none'/'pending'
  -- both mean poolable; only 'shared' locks it). A resolved request every
  -- invitee declined (accepted_count = 0) is exactly as poolable as one
  -- never proposed at all.
  for v_row in
    select oi.id, oi.unit_price, oi.quantity,
      coalesce((select sum(oim.price_delta_at_order) from order_item_modifiers oim where oim.order_item_id = oi.id), 0) as modifier_total,
      isr.id as share_request_id, isr.status as share_status,
      (select count(*) from item_share_invites where share_request_id = isr.id and status = 'accepted') as accepted_count
    from order_items oi
      join orders o on o.id = oi.order_id
      left join item_share_request_items isri on isri.order_item_id = oi.id
      left join item_share_requests isr on isr.id = isri.share_request_id and isr.orderer_participant_id = p_participant_id
    where o.participant_id = p_participant_id and oi.status != 'cancelled'
  loop
    v_item_cost := (v_row.unit_price + v_row.modifier_total) * v_row.quantity;
    if v_row.share_request_id is not null and v_row.share_status = 'resolved' and v_row.accepted_count > 0 then
      v_divisor := 1 + v_row.accepted_count;
      v_locked := v_locked + round(v_item_cost / v_divisor, 2);
    else
      v_poolable := v_poolable + v_item_cost;
    end if;
  end loop;

  -- Items OTHER participants own, where this participant is an ACCEPTED
  -- invitee on a resolved-with->=1-accept request — always LOCKED, never
  -- poolable (it was never this participant's own item to begin with, so
  -- there's nothing "plain" about it to pool).
  for v_row in
    select oi.unit_price, oi.quantity,
      coalesce((select sum(oim.price_delta_at_order) from order_item_modifiers oim where oim.order_item_id = oi.id), 0) as modifier_total,
      isr.id as share_request_id
    from item_share_invites isi
      join item_share_requests isr on isr.id = isi.share_request_id
      join item_share_request_items isri on isri.share_request_id = isr.id
      join order_items oi on oi.id = isri.order_item_id
    where isi.invitee_participant_id = p_participant_id and isi.status = 'accepted'
      and isr.status = 'resolved' and oi.status != 'cancelled'
  loop
    v_item_cost := (v_row.unit_price + v_row.modifier_total) * v_row.quantity;
    select 1 + count(*) into v_divisor from item_share_invites where share_request_id = v_row.share_request_id and status = 'accepted';
    v_locked := v_locked + round(v_item_cost / v_divisor, 2);
  end loop;

  return query select v_poolable, v_locked;
end;
$$;
revoke all on function calculate_participant_amount_components(uuid) from public;

-- Convenience wrapper for every call site that only ever needs ONE number
-- (a solo payer with no group, Web Admin's per-row preview, the "everyone
-- else settled" loop) — never does its own group-pooling, just the plain
-- sum of both components.
create or replace function calculate_participant_amount_due(p_participant_id uuid)
returns numeric
language sql
security definer
set search_path = public
stable
as $$
  select poolable_amount + item_share_locked_amount from calculate_participant_amount_components(p_participant_id);
$$;
revoke all on function calculate_participant_amount_due(uuid) from public;

-- Server-side mirror of itemShareMath.ts's own hasUnresolvedItemShare —
-- the client already uses this exact rule to disable the pay button, but
-- nothing on the server ever enforced it (both payment Edge Functions get
-- a new guard using this in the same migration's own Edge Function
-- changes). True if any of the given participants is either the orderer of
-- a still-pending request, or an ACCEPTED invitee on a request that's
-- still pending overall (someone else hasn't answered yet) — a merely
-- pending, not-yet-answered invite never blocks, since nothing depends on
-- it until it's accepted.
create or replace function has_unresolved_item_share(p_participant_ids uuid[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists(
    select 1 from item_share_requests isr
    where isr.status = 'pending' and isr.orderer_participant_id = any(p_participant_ids)
  ) or exists(
    select 1 from item_share_invites isi
      join item_share_requests isr on isr.id = isi.share_request_id
    where isr.status = 'pending' and isi.status = 'accepted' and isi.invitee_participant_id = any(p_participant_ids)
  );
$$;
revoke all on function has_unresolved_item_share(uuid[]) from public;

-- Same shape, for the EXISTING personal-account-link pending-request block
-- (bill-summary.tsx's own ownerPendingRequests) — a pre-existing gap found
-- while building the guard above: that block was only ever enforced
-- client-side, so a direct API call could already pay through a pending
-- add-member request today. Bundled in here since it's the identical kind
-- of guard, on the identical call sites, found at the same time.
create or replace function has_unresolved_billing_request(p_participant_ids uuid[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists(
    select 1 from session_participants where id = any(p_participant_ids) and pending_billing_request_from is not null
  );
$$;
revoke all on function has_unresolved_billing_request(uuid[]) from public;
