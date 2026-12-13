-- Real bug found live (2026-12-13, explicit user report + confirmed design
-- decision): sharing "the steak" (120 ₪) with one accepted invitee, where
-- the orderer had ALSO added a priced drink modifier to that same
-- order_item (ווינשטפן beer, +37 ₪, "תוספת שתייה בתוספת תשלום") — the
-- mobile client preview (itemShareMath.ts's computeEffectiveAmountComponents,
-- unchanged, already correct) showed the orderer owing 97 ₪ (120/2 = 60
-- locked to the steak split, + the 37 ₪ modifier staying fully their own,
-- poolable) — but THIS function, the one `confirm-card-payment`/
-- `confirm-cash-payment` actually charge from, computed
-- (unit_price + modifier_total) * quantity = 157 BEFORE dividing, locking
-- 78.50 ₪ to EACH side instead. Confirmed wrong by the user: a modifier is
-- the orderer's own personal choice on top of a shared dish (a drink they
-- picked for themselves, not something the two friends agreed to split) —
-- it must stay entirely poolable to the orderer, exactly like any other
-- plain item of theirs, never divided by an item-share's own divisor. Only
-- the dish's own base price (unit_price * quantity) is ever part of a
-- share's divided amount, in both directions (as the orderer, and as an
-- accepted invitee of someone else's item). This also makes the two
-- already-correct client-preview functions in itemShareMath.ts and this
-- server function agree again — they must never diverge per CLAUDE.md's own
-- rule that bill-split math lives only here, in PL/pgSQL.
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
  -- Own items: poolable at full price (base + modifiers) unless this exact
  -- item is the ORDERER's side of a RESOLVED request with >=1 real
  -- acceptance — this mirrors the mobile app's own shareIconState() exactly
  -- ('none'/'pending' both mean poolable; only 'shared' locks it). A
  -- resolved request every invitee declined (accepted_count = 0) is exactly
  -- as poolable as one never proposed at all. Once shared, ONLY the base
  -- dish price is divided — any priced modifier on the same order_item
  -- always stays fully poolable to the orderer, never split (see this
  -- migration's own comment above).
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
  -- invitee on a resolved-with->=1-accept request — always LOCKED, never
  -- poolable (it was never this participant's own item to begin with, so
  -- there's nothing "plain" about it to pool). Same base-price-only rule —
  -- an invitee never owes any share of the orderer's own modifier choice.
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
