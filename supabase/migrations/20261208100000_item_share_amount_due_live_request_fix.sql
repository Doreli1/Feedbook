-- Real bug found live (2026-12-08, same day as 20261208090000): a dish
-- re-proposed after every invitee declined the first time (explicitly
-- supported — propose-item-share's own ITEM_ALREADY_SHARED check treats a
-- fully-declined request as freely re-shareable) leaves BOTH the dead,
-- fully-declined item_share_requests row AND the new, accepted one
-- referencing the SAME order_item via item_share_request_items — nothing
-- ever deletes the old row. calculate_participant_amount_components's own
-- first loop joined item_share_request_items to order_items with a plain
-- LEFT JOIN, which produced ONE ROW PER MATCHING REQUEST when more than
-- one existed for the same order_item — the loop then iterated the dead,
-- zero-accepted request too, and (since that row's own accepted_count is
-- 0) folded the item back to fully poolable even though a LATER request
-- on the exact same dish was genuinely resolved-with-an-accept. Confirmed
-- live: a diner's own bill-summary breakdown silently stopped showing
-- their own "משותף עם" line the moment this exact re-share-after-decline
-- sequence happened — found and fixed for the TS preview mirror
-- (itemShareMath.ts's new findLiveOrdererRequestForItem) in the same
-- round; this is the matching server-side fix.
--
-- Fixed with a LATERAL join that picks, per order_item, the single LIVE
-- request for THIS orderer — still pending (not yet resolved either way),
-- or resolved with >=1 real acceptance — never a dead, fully-declined one.
-- The app's own ITEM_ALREADY_SHARED rule guarantees at most one live
-- request per order_item at a time, so `order by created_at desc limit 1`
-- is a defensive backstop, not something expected to ever actually
-- disambiguate between two real candidates.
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
  for v_row in
    select oi.id, oi.unit_price, oi.quantity,
      coalesce((select sum(oim.price_delta_at_order) from order_item_modifiers oim where oim.order_item_id = oi.id), 0) as modifier_total,
      live_isr.id as share_request_id, live_isr.status as share_status,
      (select count(*) from item_share_invites where share_request_id = live_isr.id and status = 'accepted') as accepted_count
    from order_items oi
      join orders o on o.id = oi.order_id
      left join lateral (
        select isr.id, isr.status
        from item_share_request_items isri
          join item_share_requests isr on isr.id = isri.share_request_id
        where isri.order_item_id = oi.id
          and isr.orderer_participant_id = p_participant_id
          and (
            isr.status = 'pending'
            or exists (select 1 from item_share_invites where share_request_id = isr.id and status = 'accepted')
          )
        order by isr.created_at desc
        limit 1
      ) live_isr on true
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

  -- Unchanged — already safe (see this migration's own header comment):
  -- filtering on THIS participant's own accepted invite status naturally
  -- rules out a dead request they declined on, no live-request logic
  -- needed here.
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
