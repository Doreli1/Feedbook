-- Real bug found live (2026-12-13, "sanity check 7"): propose-item-share's
-- own documented design explicitly allows re-proposing a share on the same
-- order_item once every invitee on a prior request declined it ("An item
-- whose only prior request(s) resolved with every invitee declining is NOT
-- locked... so it's free to re-propose" — propose-item-share/index.ts's own
-- comment) — so one order_item can legitimately end up with MULTIPLE
-- item_share_requests rows over its life: a declined one, then an accepted
-- retry. Both calculate_participant_amount_components's own-items loop and
-- notify_order_item_cancelled queried ALL of an order_item's share_request
-- rows without picking just the one that actually matters, so either one
-- could silently use the stale declined request (accepted_count = 0)
-- instead of the real accepted one — confirmed live: a bread order shared,
-- declined once, re-shared and accepted, then cancelled by staff ended up
-- showing the FULL 24 ₪ price in both the orderer's and the invitee's
-- cancellation notification instead of the correct 12 ₪ half-share.
--
-- Worse, in calculate_participant_amount_components this isn't just a
-- notification-wording bug: that function's own-items loop runs once PER
-- MATCHING ROW, so with two share_request rows it would iterate the SAME
-- order_item twice — once adding the full base+modifier cost to poolable
-- (from the stale declined request) and again adding the correctly divided
-- amount to locked (from the real accepted one), DOUBLE-COUNTING the item.
-- This stayed dormant for the live report above only because the item was
-- cancelled (oi.status != 'cancelled' filters it out of that loop entirely)
-- — it's a real, live overcharge risk for any non-cancelled item that goes
-- through the same decline-then-reaccept pattern.
--
-- Fix: at most one request can ever have accepted_count > 0 for a given
-- order_item at a time (propose-item-share's own guard blocks re-proposing
-- while one is pending or resolved-with-an-acceptance), so picking the row
-- with the highest accepted_count (ties broken by most recent) is always
-- the one real, currently-relevant request — exactly like a human reading
-- the history would pick the one that actually stuck.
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
  v_base_cost numeric(10,2);
  v_modifier_cost numeric(10,2);
  v_divisor int;
begin
  for v_row in
    select oi.id, oi.unit_price, oi.quantity,
      coalesce((select sum(oim.price_delta_at_order) from order_item_modifiers oim where oim.order_item_id = oi.id), 0) as modifier_total,
      share.share_request_id, share.share_status, share.accepted_count
    from order_items oi
      join orders o on o.id = oi.order_id
      left join lateral (
        select isr.id as share_request_id, isr.status as share_status,
          (select count(*) from item_share_invites where share_request_id = isr.id and status = 'accepted') as accepted_count
        from item_share_request_items isri
        join item_share_requests isr on isr.id = isri.share_request_id and isr.orderer_participant_id = p_participant_id
        where isri.order_item_id = oi.id
        order by accepted_count desc, isr.created_at desc
        limit 1
      ) share on true
    where o.participant_id = p_participant_id and oi.status != 'cancelled'
  loop
    v_base_cost := v_row.unit_price * v_row.quantity;
    v_modifier_cost := v_row.modifier_total * v_row.quantity;
    if v_row.share_request_id is not null and v_row.share_status = 'resolved' and v_row.accepted_count > 0 then
      v_divisor := 1 + v_row.accepted_count;
      v_locked := v_locked + round(v_base_cost / v_divisor, 2);
      v_poolable := v_poolable + v_modifier_cost;
    else
      v_poolable := v_poolable + v_base_cost + v_modifier_cost;
    end if;
  end loop;

  -- Items OTHER participants own, where this participant is an ACCEPTED
  -- invitee on a resolved-with->=1-accept request — unaffected by the same
  -- bug: an invitee can only ever hold ONE 'accepted' invite on a given
  -- order_item at a time (the orderer can't re-propose an item that's
  -- already resolved-with-an-acceptance), so this loop was never at risk of
  -- the duplicate-request multiplicity above.
  for v_row in
    select oi.unit_price, oi.quantity, isr.id as share_request_id
    from item_share_invites isi
      join item_share_requests isr on isr.id = isi.share_request_id
      join item_share_request_items isri on isri.share_request_id = isr.id
      join order_items oi on oi.id = isri.order_item_id
    where isi.invitee_participant_id = p_participant_id and isi.status = 'accepted'
      and isr.status = 'resolved' and oi.status != 'cancelled'
  loop
    v_base_cost := v_row.unit_price * v_row.quantity;
    select 1 + count(*) into v_divisor from item_share_invites where share_request_id = v_row.share_request_id and status = 'accepted';
    v_locked := v_locked + round(v_base_cost / v_divisor, 2);
  end loop;

  return query select v_poolable, v_locked;
end;
$$;
revoke all on function calculate_participant_amount_components(uuid) from public;

create or replace function notify_order_item_cancelled(p_order_item_id uuid, p_cancelled_by_staff boolean default false)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_restaurant_id uuid;
  v_session_id uuid;
  v_diner_user_id uuid;
  v_dish_name text;
  v_dish_section text;
  v_quantity int;
  v_unit_price numeric(10,2);
  v_cancellation_reason text;
  v_table_type text;
  v_table_number text;
  v_session_account_number text;
  v_sub_account_number text;
  v_bar_ticket_number int;
  v_label text;
  v_reason_clause text;
  v_account_suffix text;
  v_relates_to_kitchen boolean;
  v_relates_to_bar boolean;
  v_invitee record;
  v_modifier_total numeric(10,2);
  v_base_cost numeric(10,2);
  v_share_status text;
  v_accepted_count int;
  v_orderer_amount numeric(10,2);
  v_who_clause text;
begin
  select ts.restaurant_id, ts.id, sp.user_id, d.name, oi.quantity, oi.unit_price, oi.cancellation_reason, t.table_type, t.table_number,
         o.bar_ticket_number, ts.session_account_number, sp.sub_account_number, mc.section
    into v_restaurant_id, v_session_id, v_diner_user_id, v_dish_name, v_quantity, v_unit_price, v_cancellation_reason, v_table_type, v_table_number,
         v_bar_ticket_number, v_session_account_number, v_sub_account_number, v_dish_section
    from order_items oi
    join orders o on o.id = oi.order_id
    join session_participants sp on sp.id = o.participant_id
    join table_sessions ts on ts.id = o.session_id
    join tables t on t.id = ts.table_id
    join dishes d on d.id = oi.dish_id
    join menu_categories mc on mc.id = d.category_id
    where oi.id = p_order_item_id;

  if v_restaurant_id is null then
    return;
  end if;

  select coalesce(sum(price_delta_at_order), 0) into v_modifier_total
    from order_item_modifiers where order_item_id = p_order_item_id;

  -- Picks the one share_request that actually matters when an order_item
  -- has more than one over its life (declined, then re-proposed and
  -- accepted) — same reasoning as calculate_participant_amount_components's
  -- own lateral pick above.
  select isr.status, isi_count.accepted_count
    into v_share_status, v_accepted_count
    from item_share_request_items isri
    join item_share_requests isr on isr.id = isri.share_request_id
    join lateral (
      select count(*) as accepted_count from item_share_invites where share_request_id = isr.id and status = 'accepted'
    ) isi_count on true
    where isri.order_item_id = p_order_item_id
    order by isi_count.accepted_count desc, isr.created_at desc
    limit 1;

  v_base_cost := v_unit_price * v_quantity;

  if v_share_status = 'resolved' and coalesce(v_accepted_count, 0) > 0 then
    v_orderer_amount := round(v_base_cost / (1 + v_accepted_count), 2) + (v_modifier_total * v_quantity);
  else
    v_orderer_amount := v_base_cost + (v_modifier_total * v_quantity);
  end if;

  v_relates_to_bar := (v_table_type = 'bar');
  v_relates_to_kitchen := (v_table_type is distinct from 'bar') or (v_dish_section = 'food');

  v_label := case when v_table_type = 'bar'
    then 'הזמנה #' || lpad(coalesce(v_bar_ticket_number, 0)::text, 4, '0')
    else 'שולחן ' || coalesce(v_table_number, '—')
  end;

  v_reason_clause := case when v_cancellation_reason is not null then '. סיבת הביטול: ' || v_cancellation_reason else '' end;
  v_account_suffix := case when v_table_type = 'bar' or v_sub_account_number is null
    then ''
    else ' · חשבון ' || coalesce(v_session_account_number, '—') || '-' || v_sub_account_number
  end;
  v_who_clause := case when p_cancelled_by_staff then ' על ידי צוות המסעדה' else '' end;

  insert into notifications (staff_id, type, title, body, related_order_item_id, relates_to_kitchen, relates_to_bar)
    select s.id, 'order_status', 'הזמנה בוטלה - ' || v_label, v_quantity || 'x ' || v_dish_name || v_account_suffix || v_reason_clause, p_order_item_id, v_relates_to_kitchen, v_relates_to_bar
    from staff s
    where s.restaurant_id = v_restaurant_id and s.is_active;

  if v_diner_user_id is not null then
    insert into notifications (user_id, type, title, body, related_order_item_id, session_id)
      values (
        v_diner_user_id,
        'order_status',
        'ההזמנה בוטלה',
        v_quantity || 'x ' || v_dish_name || ' בוטל' || v_who_clause || ' — לא תחויבו בסך ' || v_orderer_amount || ' ₪' || v_reason_clause,
        p_order_item_id,
        v_session_id
      );
  end if;

  for v_invitee in
    select distinct sp.user_id
    from item_share_request_items isri
    join item_share_requests isr on isr.id = isri.share_request_id and isr.status = 'resolved'
    join item_share_invites isi on isi.share_request_id = isr.id and isi.status = 'accepted'
    join session_participants sp on sp.id = isi.invitee_participant_id
    where isri.order_item_id = p_order_item_id and sp.user_id is not null
  loop
    insert into notifications (user_id, type, title, body, related_order_item_id, session_id)
      values (
        v_invitee.user_id,
        'order_status',
        'מנה משותפת בוטלה',
        v_dish_name || ' שהייתה משותפת עבורך בוטלה' || v_who_clause || ' — לא תחויבו בחלקכם (' || round(v_base_cost / (1 + v_accepted_count), 2) || ' ₪)' || v_reason_clause,
        p_order_item_id,
        v_session_id
      );
  end loop;
end;
$$;
