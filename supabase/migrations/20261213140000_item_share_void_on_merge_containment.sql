-- Real bug found live (2026-12-13, explicit user report, "sanity check 8"):
-- Dor ordered white bread and item-shared it evenly with Uri AND Shimon
-- (resolved, 3-way divisor). Dor then added BOTH Uri and Shimon to his own
-- personal account (link-personal-account-members -> respond-to-personal-
-- account-link, even split) — at that point every party to the bread share
-- (Dor the orderer, Uri and Shimon the accepted invitees) is inside the SAME
-- even-split billing group. Mathematically this was already a no-op (proven
-- earlier this session, see AccountScreen.tsx's own sharedOrdererGroups
-- comment and bill-summary.tsx's containedItemShareLines: pooling the item
-- instead of locking it produces the identical per-person total whenever
-- the share's own divisor and the group's own size are the same people) —
-- but the user's own live test found this was never actually CLEANED UP,
-- only mathematically harmless: Uri/Shimon's own screens already looked
-- "cancelled" (the display-only containment filters already built this
-- session), while Dor's own screen — the account owner, and in this test
-- also the item's own orderer — kept showing the bread as a live, separately
-- divided share. Explicit user framing: "the scenario of adding every
-- table-mate to one even-split personal account OVERRIDES an item-share
-- between those same table-mates" — not just a display nuance, a real rule:
-- once every accepted party to a resolved share is already inside the same
-- billing group, that specific share is void, the owner gets an advance
-- notice explaining why, and the item goes back to being an ordinary pooled
-- order line for everyone involved (same real DB mutation respond-to-item-
-- share's own orderer 'cancel' action already performs — every non-declined
-- invite reverts to 'declined' — not a new kind of state).
--
-- p_any_group_participant_id deliberately accepts ANY member of the group
-- (owner or dependent), not just the owner — resolved to the real anchor via
-- coalesce(billed_to_participant_id, id) — so this same function covers both
-- directions the two REAL call sites below need: a merge/link event (always
-- called with the owner's own id, already an anchor) and an item-share
-- itself resolving AFTER a group already exists (called with the orderer's
-- id, who may be a dependent of someone else's group).
--
-- SECURITY DEFINER with no auth.uid() check of its own, same as
-- calculate_participant_amount_components — this never validates that the
-- caller IS p_any_group_participant_id, so it is revoked from public below
-- and only ever invoked from trusted Edge Functions via the service-role
-- client, which have already authenticated and authorized the real caller
-- before reaching this call.
create or replace function void_item_shares_contained_in_group(p_session_id uuid, p_any_group_participant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_anchor_id uuid;
  v_group_ids uuid[];
  v_owner_user_id uuid;
  v_request record;
  v_dish_names text;
begin
  select coalesce(billed_to_participant_id, id) into v_anchor_id
    from session_participants where id = p_any_group_participant_id and session_id = p_session_id;
  if v_anchor_id is null then
    return;
  end if;

  select array_agg(id) into v_group_ids
    from session_participants
    where session_id = p_session_id and (id = v_anchor_id or billed_to_participant_id = v_anchor_id);

  select user_id into v_owner_user_id from session_participants where id = v_anchor_id;

  -- Every RESOLVED request, proposed by someone in the group, that has at
  -- least one real acceptance (a resolved-with-zero-accepts request is
  -- already fully poolable, nothing to void) AND where every accepted
  -- invitee is ALSO in the group — a single accepted invitee outside the
  -- group means the share still reflects a real agreement this group's own
  -- even split doesn't cover, and must stay live.
  for v_request in
    select isr.id
    from item_share_requests isr
    where isr.session_id = p_session_id
      and isr.status = 'resolved'
      and isr.orderer_participant_id = any(v_group_ids)
      and exists (select 1 from item_share_invites isi where isi.share_request_id = isr.id and isi.status = 'accepted')
      and not exists (
        select 1 from item_share_invites isi
        where isi.share_request_id = isr.id and isi.status = 'accepted' and isi.invitee_participant_id <> all(v_group_ids)
      )
  loop
    -- Same mutation as respond-to-item-share's own orderer-initiated
    -- 'cancel' action — every non-declined invite reverts to declined, the
    -- request itself stays 'resolved' (it already was), and
    -- calculate_participant_amount_components/computeEffectiveAmountComponents
    -- both already fold a request with zero accepted invites back into
    -- plain poolable cost with no further change needed on either side.
    update item_share_invites set status = 'declined', responded_at = now()
      where share_request_id = v_request.id and status <> 'declined';

    if v_owner_user_id is not null then
      select string_agg(d.name, ', ') into v_dish_names
        from item_share_request_items isri
        join order_items oi on oi.id = isri.order_item_id
        join dishes d on d.id = oi.dish_id
        where isri.share_request_id = v_request.id;

      insert into notifications (user_id, type, title, body, session_id)
        values (
          v_owner_user_id,
          'item_share_resolved',
          'שיתוף פריט בוטל אוטומטית',
          'שיתוף "' || coalesce(v_dish_names, 'הפריט') || '" בוטל אוטומטית — כל השותפים לשיתוף כלולים כעת בחלוקה השווה של החשבון המשותף שלך, כך שהפריט חוזר להיות מחושב כחלק מהחלוקה הכללית.',
          p_session_id
        );
    end if;
  end loop;
end;
$$;
revoke all on function void_item_shares_contained_in_group(uuid, uuid) from public;
