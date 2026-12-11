-- Feedbook Backend Schema — two real gaps found live (2026-12-10, explicit
-- user report) while designing the Web Admin item-sharing sync:
--
-- 1. A staff-side cancellation never notified anyone at all. update-order-
--    item/index.ts (the diner-initiated edit path) calls
--    notify_order_item_cancelled; decide-order-item-cancellation-request
--    (the waiter-requests/manager-approves path — the ONLY way staff ever
--    cancels a dish, confirmed directly: AccountsScreen.tsx has no direct
--    unilateral cancel button) never called it at all. A manager approving
--    a cancellation produced zero notifications — not to staff (kitchen/bar
--    tabs never saw it), not to the diner.
-- 2. notify_order_item_cancelled itself only ever notified the order_item's
--    own orderer — never any OTHER participant who has an ACCEPTED,
--    RESOLVED item-share invite on that same order_item ("Split this item
--    with table-mates", 20261203090000). Cancelling the dish already zeroes
--    their own locked amount out correctly (calculate_participant_amount_
--    components already filters oi.status != 'cancelled' in its own
--    accepted-invite loop) — but with no notice at all, that diner's own
--    bill would just silently drop with no explanation.
--
-- Per the user's own explicit framing: cancellation is never conditioned on
-- how many diners share a dish (a legitimate reason — spoiled food, a
-- complaint, restaurant-initiated compensation — cancels it regardless of
-- who's financially attached to it) — every diner actually sharing it
-- should simply be notified accordingly, same as the orderer already is.
create or replace function notify_order_item_cancelled(p_order_item_id uuid)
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
  v_cancellation_reason text;
  v_table_type text;
  v_table_number text;
  v_session_account_number text;
  v_sub_account_number text;
  v_bar_ticket_number int;
  v_label text;
  v_reason_suffix text;
  v_account_suffix text;
  v_relates_to_kitchen boolean;
  v_relates_to_bar boolean;
  v_invitee record;
begin
  select ts.restaurant_id, ts.id, sp.user_id, d.name, oi.quantity, oi.cancellation_reason, t.table_type, t.table_number,
         o.bar_ticket_number, ts.session_account_number, sp.sub_account_number, mc.section
    into v_restaurant_id, v_session_id, v_diner_user_id, v_dish_name, v_quantity, v_cancellation_reason, v_table_type, v_table_number,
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

  v_relates_to_bar := (v_table_type = 'bar');
  v_relates_to_kitchen := (v_table_type is distinct from 'bar') or (v_dish_section = 'food');

  v_label := case when v_table_type = 'bar'
    then 'הזמנה #' || lpad(coalesce(v_bar_ticket_number, 0)::text, 4, '0')
    else 'שולחן ' || coalesce(v_table_number, '—')
  end;

  v_reason_suffix := case when v_cancellation_reason is not null then ' — ' || v_cancellation_reason else '' end;
  v_account_suffix := case when v_table_type = 'bar' or v_sub_account_number is null
    then ''
    else ' · חשבון ' || coalesce(v_session_account_number, '—') || '-' || v_sub_account_number
  end;

  insert into notifications (staff_id, type, title, body, related_order_item_id, relates_to_kitchen, relates_to_bar)
    select s.id, 'order_status', 'הזמנה בוטלה - ' || v_label, v_quantity || 'x ' || v_dish_name || v_account_suffix || v_reason_suffix, p_order_item_id, v_relates_to_kitchen, v_relates_to_bar
    from staff s
    where s.restaurant_id = v_restaurant_id and s.is_active;

  if v_diner_user_id is not null then
    insert into notifications (user_id, type, title, body, related_order_item_id, session_id)
      values (v_diner_user_id, 'order_status', 'ההזמנה בוטלה', v_quantity || 'x ' || v_dish_name || ' בוטל בהצלחה וללא חיוב' || v_reason_suffix, p_order_item_id, v_session_id);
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
        v_dish_name || ' שהייתה משותפת עבורך בוטלה — לא תחויבו בחלקכם' || v_reason_suffix,
        p_order_item_id,
        v_session_id
      );
  end loop;
end;
$$;
