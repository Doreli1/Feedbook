-- Real request (2026-11-29): a discount-% badge on the mobile "ניהול חשבון"
-- screen (both tabs) for an item ordered at a discount — e.g. "חסכו 15%",
-- same convention PriceRow (MenuBrowser.tsx) already shows while browsing
-- the menu. The one thing that convention has that order_items never did:
-- order_items.unit_price is ALREADY the final, discounted price (resolved
-- server-side by place_order_transaction/update_order_item_transaction) —
-- the pre-discount base price and the discount percent itself are read into
-- local variables at order time and then discarded, never persisted. A
-- badge computed against the DISH's own CURRENT discount config instead
-- would be wrong (or wrongly absent) the moment a restaurant later changes
-- or removes that discount, for every order placed before that change — the
-- same "don't trust current state for a historical fact" reasoning
-- unit_price itself, and price_delta_at_order on order_item_modifiers,
-- already exist to avoid. This is that same snapshot, just never added for
-- the dish's own discount percent until now.
--
-- Nullable, not defaulted to 0: null means "no discount was applied" (the
-- common case, and every row that already exists before this migration,
-- which genuinely can't be known retroactively) — distinct from a real 0,
-- which this schema's own discount_percent columns treat as "no discount"
-- too, so null vs 0 never needs to be distinguished in practice, but null is
-- the honest value for existing rows this migration can't back-fill.
alter table order_items
  add column discount_percent_at_order numeric(5, 2)
    check (discount_percent_at_order is null or (discount_percent_at_order > 0 and discount_percent_at_order <= 100));

-- Re-snapshot: same signature as 20261110090000_restaurant_closed_blocks_
-- regular_table_orders.sql's version (the current one) — only the discount-
-- resolution block changes, computing the percent against the base price
-- BEFORE it gets overwritten with the discounted one, same way a size's own
-- discount_fixed_price or a dish's fixed_price mode has no stored percent of
-- its own and must be derived (same formula PriceRow/MenuBrowser.tsx already
-- uses client-side for the menu-browsing badge: 1 - discounted/base).
create or replace function public.place_order_transaction(p_session_id uuid, p_participant_id uuid, p_items jsonb, p_special_request text default null::text)
 returns table(order_id uuid, inventory_alerts jsonb, bar_ticket_number integer)
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_session_status text;
  v_restaurant_id uuid;
  v_table_type text;
  v_table_number text;
  v_session_account_number text;
  v_sub_account_number text;
  v_bar_ticket_number int;
  v_new_order_id uuid;
  v_item jsonb;
  v_dish_id uuid;
  v_quantity int;
  v_size_option_id uuid;
  v_dish_is_available boolean;
  v_discount_percent numeric(4, 1);
  v_discount_mode text;
  v_discount_fixed_price numeric(10, 2);
  v_size_discount_fixed_price numeric(10, 2);
  v_discount_percent_at_order numeric(5, 2);
  v_unit_price numeric(10, 2);
  v_new_order_item_id uuid;
  v_modifier jsonb;
  v_modifier_id uuid;
  v_variant_id uuid;
  v_modifier_price numeric(10, 2);
  v_total numeric(10, 2) := 0;
  v_item_total numeric(10, 2);
  v_alerts jsonb;
  v_item_summary text;
  v_diner_user_id uuid;
  v_label text;
  v_account_suffix text;
  v_has_food boolean;
  v_relates_to_kitchen boolean;
  v_relates_to_bar boolean;
begin
  select ts.status, ts.restaurant_id, t.table_type, t.table_number, ts.session_account_number
    into v_session_status, v_restaurant_id, v_table_type, v_table_number, v_session_account_number
    from table_sessions ts
    join tables t on t.id = ts.table_id
    where ts.id = p_session_id
    for update of ts;

  if v_session_status is distinct from 'open' then
    raise exception 'SESSION_NOT_OPEN';
  end if;

  if v_table_type is distinct from 'bar' and not restaurant_is_active(v_restaurant_id) then
    raise exception 'RESTAURANT_NOT_ACTIVE';
  end if;

  if v_table_type = 'bar' and not bar_is_active(v_restaurant_id) then
    raise exception 'BAR_NOT_ACTIVE';
  end if;

  if not kitchen_is_open(v_restaurant_id) and exists (
    select 1
    from jsonb_array_elements(p_items) as item
    join dishes d on d.id = (item ->> 'dish_id')::uuid
    join menu_categories mc on mc.id = d.category_id
    where mc.section = 'food'
  ) then
    raise exception 'KITCHEN_CLOSED';
  end if;

  if v_table_type = 'bar' then
    select sp.bar_ticket_number into v_bar_ticket_number
      from session_participants sp
      where sp.id = p_participant_id;
  end if;

  insert into orders (session_id, participant_id, bar_ticket_number, special_request)
    values (p_session_id, p_participant_id, v_bar_ticket_number, nullif(trim(p_special_request), ''))
    returning id into v_new_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_dish_id := (v_item ->> 'dish_id')::uuid;
    v_quantity := coalesce((v_item ->> 'quantity')::int, 1);
    v_size_option_id := nullif(v_item ->> 'dish_size_option_id', '')::uuid;
    v_size_discount_fixed_price := null;
    v_discount_percent_at_order := null;

    select is_available, price, discount_percent, discount_mode, discount_fixed_price
      into v_dish_is_available, v_unit_price, v_discount_percent, v_discount_mode, v_discount_fixed_price
      from dishes where id = v_dish_id;

    if v_dish_is_available is distinct from true then
      raise exception 'DISH_NOT_AVAILABLE';
    end if;

    if v_size_option_id is not null then
      select price, discount_fixed_price into v_unit_price, v_size_discount_fixed_price
        from dish_size_options
        where id = v_size_option_id and dish_id = v_dish_id;
      if v_unit_price is null then
        raise exception 'DISH_NOT_AVAILABLE';
      end if;
    end if;

    if v_size_option_id is not null and v_size_discount_fixed_price is not null then
      v_discount_percent_at_order := round((1 - v_size_discount_fixed_price / v_unit_price) * 100, 2);
      v_unit_price := round(v_size_discount_fixed_price);
    elsif v_size_option_id is null and v_discount_mode = 'fixed_price' and v_discount_fixed_price is not null then
      v_discount_percent_at_order := round((1 - v_discount_fixed_price / v_unit_price) * 100, 2);
      v_unit_price := round(v_discount_fixed_price);
    elsif v_discount_percent > 0 then
      v_discount_percent_at_order := v_discount_percent;
      v_unit_price := round(v_unit_price * (1 - v_discount_percent / 100));
    end if;

    insert into order_items (order_id, dish_id, dish_size_option_id, quantity, unit_price, discount_percent_at_order)
      values (v_new_order_id, v_dish_id, v_size_option_id, v_quantity, v_unit_price, v_discount_percent_at_order)
      returning id into v_new_order_item_id;

    v_item_total := v_unit_price * v_quantity;

    for v_modifier in select * from jsonb_array_elements(coalesce(v_item -> 'modifier_selections', '[]'::jsonb))
    loop
      v_modifier_id := (v_modifier ->> 'modifier_option_id')::uuid;
      v_variant_id := nullif(v_modifier ->> 'serving_variant_id', '')::uuid;

      if v_variant_id is not null then
        select price_delta into v_modifier_price
          from modifier_option_serving_variants
          where id = v_variant_id and modifier_option_id = v_modifier_id and is_active;
        if v_modifier_price is null then
          raise exception 'DISH_NOT_AVAILABLE';
        end if;
      else
        select price_delta into v_modifier_price
          from dish_modifier_options where id = v_modifier_id;
        if v_modifier_price is null then
          raise exception 'DISH_NOT_AVAILABLE';
        end if;
      end if;

      insert into order_item_modifiers (order_item_id, modifier_option_id, serving_variant_id, price_delta_at_order)
        values (v_new_order_item_id, v_modifier_id, v_variant_id, v_modifier_price);

      v_item_total := v_item_total + (v_modifier_price * v_quantity);
    end loop;

    v_total := v_total + v_item_total;
  end loop;

  select coalesce(
    jsonb_agg(jsonb_build_object('ingredient_id', d.ingredient_id, 'below_threshold', d.below_threshold))
      filter (where d.below_threshold),
    '[]'::jsonb
  )
  into v_alerts
  from deduct_inventory_for_order(v_new_order_id) d;

  insert into order_holds (order_id, participant_id, amount)
    values (v_new_order_id, p_participant_id, v_total);

  select string_agg(oi.quantity || 'x ' || d.name, ', ' order by d.name)
    into v_item_summary
    from order_items oi
    join dishes d on d.id = oi.dish_id
    where oi.order_id = v_new_order_id;

  select exists (
    select 1
    from order_items oi
    join dishes d on d.id = oi.dish_id
    join menu_categories mc on mc.id = d.category_id
    where oi.order_id = v_new_order_id and mc.section = 'food'
  ) into v_has_food;

  v_relates_to_bar := (v_table_type = 'bar');
  v_relates_to_kitchen := (v_table_type is distinct from 'bar') or v_has_food;

  select user_id, sub_account_number into v_diner_user_id, v_sub_account_number
    from session_participants where id = p_participant_id;

  v_label := case when v_table_type = 'bar'
    then 'הזמנה #' || lpad(coalesce(v_bar_ticket_number, 0)::text, 4, '0')
    else 'שולחן ' || coalesce(v_table_number, '—')
  end;

  v_account_suffix := case when v_table_type = 'bar' or v_sub_account_number is null
    then ''
    else ' · חשבון ' || coalesce(v_session_account_number, '—') || '-' || v_sub_account_number
  end;

  insert into notifications (staff_id, type, title, body, related_order_id, relates_to_kitchen, relates_to_bar)
    select s.id, 'order_status', 'הזמנה חדשה - ' || v_label, v_item_summary || v_account_suffix, v_new_order_id, v_relates_to_kitchen, v_relates_to_bar
    from staff s
    where s.restaurant_id = v_restaurant_id and s.is_active;

  if v_diner_user_id is not null then
    insert into notifications (user_id, type, title, body, related_order_id, session_id)
      values (v_diner_user_id, 'order_status', 'ההזמנה נשלחה בהצלחה', v_item_summary, v_new_order_id, p_session_id);
  end if;

  return query select v_new_order_id, v_alerts, v_bar_ticket_number;
end;
$function$;

-- Same snapshot for an item edited after it was first placed (2026-10-11
-- feature) — without this, re-saving an edit to a discounted item would
-- silently drop its discount_percent_at_order back to null (the column's
-- own default), making the badge disappear the moment a diner changes an
-- unrelated thing like quantity. Same signature as 20261011120000_fix_
-- update_order_item_transaction.sql's version (the current one).
create or replace function update_order_item_transaction(
  p_order_item_id uuid,
  p_quantity int,
  p_dish_size_option_id uuid,
  p_modifier_selections jsonb
)
returns numeric
language plpgsql
set search_path = public
as $$
declare
  v_dish_id uuid;
  v_discount_percent numeric(4, 1);
  v_discount_mode text;
  v_discount_fixed_price numeric(10, 2);
  v_size_discount_fixed_price numeric(10, 2);
  v_discount_percent_at_order numeric(5, 2);
  v_unit_price numeric(10, 2);
  v_selection jsonb;
  v_modifier_id uuid;
  v_variant_id uuid;
  v_modifier_price numeric(10, 2);
begin
  select dish_id into v_dish_id from order_items where id = p_order_item_id;
  if v_dish_id is null then
    raise exception 'DISH_NOT_AVAILABLE';
  end if;

  if p_quantity is null or p_quantity < 1 then
    raise exception 'DISH_NOT_AVAILABLE';
  end if;

  select discount_percent, discount_mode, discount_fixed_price
    into v_discount_percent, v_discount_mode, v_discount_fixed_price
    from dishes where id = v_dish_id;

  v_size_discount_fixed_price := null;
  v_discount_percent_at_order := null;
  if p_dish_size_option_id is not null then
    select price, discount_fixed_price into v_unit_price, v_size_discount_fixed_price
      from dish_size_options
      where id = p_dish_size_option_id and dish_id = v_dish_id;
    if v_unit_price is null then
      raise exception 'DISH_NOT_AVAILABLE';
    end if;
  else
    select price into v_unit_price from dishes where id = v_dish_id;
  end if;

  if p_dish_size_option_id is not null and v_size_discount_fixed_price is not null then
    v_discount_percent_at_order := round((1 - v_size_discount_fixed_price / v_unit_price) * 100, 2);
    v_unit_price := round(v_size_discount_fixed_price);
  elsif p_dish_size_option_id is null and v_discount_mode = 'fixed_price' and v_discount_fixed_price is not null then
    v_discount_percent_at_order := round((1 - v_discount_fixed_price / v_unit_price) * 100, 2);
    v_unit_price := round(v_discount_fixed_price);
  elsif v_discount_percent > 0 then
    v_discount_percent_at_order := v_discount_percent;
    v_unit_price := round(v_unit_price * (1 - v_discount_percent / 100));
  end if;

  update order_items
    set dish_size_option_id = p_dish_size_option_id,
        quantity = p_quantity,
        unit_price = v_unit_price,
        discount_percent_at_order = v_discount_percent_at_order,
        edited_at = now()
    where id = p_order_item_id;

  delete from order_item_modifiers where order_item_id = p_order_item_id;

  for v_selection in select * from jsonb_array_elements(coalesce(p_modifier_selections, '[]'::jsonb))
  loop
    v_modifier_id := (v_selection ->> 'modifier_option_id')::uuid;
    v_variant_id := nullif(v_selection ->> 'serving_variant_id', '')::uuid;

    if v_variant_id is not null then
      select price_delta into v_modifier_price
        from modifier_option_serving_variants
        where id = v_variant_id and modifier_option_id = v_modifier_id and is_active;
      if v_modifier_price is null then
        raise exception 'DISH_NOT_AVAILABLE';
      end if;
    else
      select price_delta into v_modifier_price
        from dish_modifier_options where id = v_modifier_id;
      if v_modifier_price is null then
        raise exception 'DISH_NOT_AVAILABLE';
      end if;
    end if;

    insert into order_item_modifiers (order_item_id, modifier_option_id, serving_variant_id, price_delta_at_order)
      values (p_order_item_id, v_modifier_id, v_variant_id, v_modifier_price);
  end loop;

  return (v_unit_price * p_quantity) + coalesce(
    (select sum(price_delta_at_order) from order_item_modifiers where order_item_id = p_order_item_id) * p_quantity,
    0
  );
end;
$$;
