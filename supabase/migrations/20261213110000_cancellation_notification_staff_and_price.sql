-- Real user report (2026-12-13, sanity check 6): a manager-approved
-- cancellation in Web Admin correctly notified both the orderer and an
-- item-share invitee (notify_order_item_cancelled, 20261210090000), but the
-- wording didn't say WHO cancelled it, didn't show the amount no longer
-- owed, and buried the cancellation reason in an unlabeled " — reason"
-- suffix. The user asked for all three: an explicit "cancelled by the
-- restaurant staff" framing, the actual cancelled amount, and the reason
-- shown as its own clearly labeled line.
--
-- "Cancelled by staff" is only true for two of this function's three
-- callers — decide-order-item-cancellation-request (manager approves a
-- waiter's request) and request-order-item-cancellation's manager-direct
-- branch, NOT update-order-item's diner-initiated self-cancel path — so
-- this can't be hardcoded; it's a new p_cancelled_by_staff parameter the
-- two staff-side callers now pass true, defaulting to false for the
-- diner-initiated caller (unchanged call site).
--
-- The cancelled amount differs per recipient exactly the way
-- calculate_participant_amount_components already computes it (base price
-- only ever divided; any priced modifier always stays the orderer's own,
-- 20261213100000) — reusing that same math here instead of inventing a
-- third copy of it: the orderer's own cancelled amount is their locked
-- divided share of the base price (or the full base+modifier price if the
-- item was never actually shared) plus their own modifier cost; each
-- invitee's cancelled amount is only their own locked divided share of the
-- base price.
drop function if exists notify_order_item_cancelled(uuid);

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

  select isr.status, (select count(*) from item_share_invites where share_request_id = isr.id and status = 'accepted')
    into v_share_status, v_accepted_count
    from item_share_request_items isri
    join item_share_requests isr on isr.id = isri.share_request_id
    where isri.order_item_id = p_order_item_id;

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

  -- Every OTHER participant with an accepted, resolved item-share invite on
  -- THIS exact order_item (2026-12-10) — same 'resolved' + 'accepted' gate
  -- calculate_participant_amount_components itself uses to decide whether
  -- this item is actually locked into their own bill, so this never
  -- notifies someone whose invite never actually counted for anything.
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
