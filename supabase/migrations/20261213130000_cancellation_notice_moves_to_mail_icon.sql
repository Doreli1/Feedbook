-- Real user report (2026-12-13): the diner-facing cancellation notices
-- notify_order_item_cancelled inserts for the orderer ("ההזמנה בוטלה") and
-- any item-share invitee ("מנה משותפת בוטלה") were typed 'order_status' —
-- the same type place_order_transaction uses for "your order was placed" —
-- so useNotifications.ts's bell (reserved for in-progress order events)
-- showed them, when the user wants a cancellation notice treated the same
-- way as the app's other current-visit-only receipts (billing_link_
-- cancelled, item_share_resolved — see usePaymentNotifications.ts's own
-- comments): on the mail icon instead.
--
-- New, distinct type (order_item_cancelled) rather than just moving
-- 'order_status' wholesale — "your order was placed" must stay on the bell
-- unchanged; only the cancellation notice moves. The staff-facing kitchen/
-- bar notice in this same function is untouched (still 'order_status',
-- read via staff_id by the web admin's own useNotifications.ts, which never
-- had a bell/mail split to begin with).
alter table notifications drop constraint notifications_type_check;
alter table notifications add constraint notifications_type_check
  check (type = any (array[
    'order_status', 'waiter_ack', 'promotion', 'inventory_alert', 'review_ready',
    'payment_completed', 'table_capacity_exceeded', 'billing_link_cancelled',
    'item_share_requested', 'item_share_resolved', 'personal_account_merge_requested',
    'personal_account_merge_resolved', 'order_item_cancelled'
  ]));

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

  -- Staff-facing (kitchen/bar tabs) — unaffected, stays 'order_status';
  -- this is read via staff_id by the web admin's own useNotifications.ts.
  insert into notifications (staff_id, type, title, body, related_order_item_id, relates_to_kitchen, relates_to_bar)
    select s.id, 'order_status', 'הזמנה בוטלה - ' || v_label, v_quantity || 'x ' || v_dish_name || v_account_suffix || v_reason_clause, p_order_item_id, v_relates_to_kitchen, v_relates_to_bar
    from staff s
    where s.restaurant_id = v_restaurant_id and s.is_active;

  -- Diner-facing — 'order_item_cancelled' (2026-12-13), not 'order_status',
  -- so this lands on the mail icon (usePaymentNotifications.ts) instead of
  -- the bell (useNotifications.ts), same current-visit-only treatment as
  -- billing_link_cancelled/item_share_resolved.
  if v_diner_user_id is not null then
    insert into notifications (user_id, type, title, body, related_order_item_id, session_id)
      values (
        v_diner_user_id,
        'order_item_cancelled',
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
        'order_item_cancelled',
        'מנה משותפת בוטלה',
        v_dish_name || ' שהייתה משותפת עבורך בוטלה' || v_who_clause || ' — לא תחויבו בחלקכם (' || round(v_base_cost / (1 + v_accepted_count), 2) || ' ₪)' || v_reason_clause,
        p_order_item_id,
        v_session_id
      );
  end loop;
end;
$$;
