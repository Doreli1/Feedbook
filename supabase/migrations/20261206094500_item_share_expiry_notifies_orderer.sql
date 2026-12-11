-- "Split this item with table-mates" (2026-12-06, explicit user request):
-- "תגדיר מקרה כזה כפעולת סירוב - ותשלח לחבר השולח הודעת סירוב בהתאם" — an
-- invite that times out without a response is now explicitly DEFINED as a
-- decline, not a separate silent "expired" case: the orderer gets the exact
-- same item_share_resolved notification, with the exact same gendered
-- wording, that respond-to-item-share's own manual-decline branch already
-- sends. The original expire_stale_item_share_requests
-- (20261203090000_item_sharing.sql) only ever flipped the row's status —
-- this replaces it with a per-invite loop so each one can look up its own
-- invitee's name/gender and its own request's orderer to notify.
create or replace function expire_stale_item_share_requests()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_invitee_name text;
  v_invitee_gender text;
  v_decline_verb text;
  v_choose_verb text;
  v_orderer_user_id uuid;
  v_remaining_pending int;
begin
  for v_row in
    select isi.id as invite_id, isi.invitee_participant_id, isr.id as request_id, isr.orderer_participant_id, isr.session_id
    from item_share_invites isi
    join item_share_requests isr on isr.id = isi.share_request_id
    where isi.status = 'pending' and isi.requested_at < now() - interval '1 minute'
  loop
    update item_share_invites
      set status = 'declined', responded_at = now()
      where id = v_row.invite_id;

    select count(*) into v_remaining_pending
    from item_share_invites
    where share_request_id = v_row.request_id and status = 'pending';

    if v_remaining_pending = 0 then
      update item_share_requests set status = 'resolved' where id = v_row.request_id and status = 'pending';
    end if;

    -- Best-effort, same "don't fail an already-successful state change over
    -- its own notification" rule as every Edge Function in this family —
    -- a missing orderer user_id (shouldn't happen) just skips the insert.
    select sp.user_id into v_orderer_user_id
    from session_participants sp
    where sp.id = v_row.orderer_participant_id;

    if v_orderer_user_id is not null then
      select up.display_name, up.gender
        into v_invitee_name, v_invitee_gender
      from session_participants sp
      join user_profiles up on up.user_id = sp.user_id
      where sp.id = v_row.invitee_participant_id;

      v_invitee_name := coalesce(nullif(trim(v_invitee_name), ''), 'החבר שהזמנת לשתף');
      v_decline_verb := case v_invitee_gender when 'male' then 'סירב' when 'female' then 'סירבה' else 'סירב/ה' end;
      v_choose_verb := case v_invitee_gender when 'male' then 'בחר' when 'female' then 'בחרה' else 'בחר/ה' end;

      insert into notifications (user_id, type, title, body, session_id)
      values (
        v_orderer_user_id,
        'item_share_resolved',
        v_invitee_name || ' ' || v_decline_verb || ' לשתף',
        v_invitee_name || ' ' || v_choose_verb || ' שלא להשתתף בפריט ששיתפת. ההזמנה נשארת באחריותך בלבד.',
        v_row.session_id
      );
    end if;
  end loop;
end;
$$;

grant execute on function expire_stale_item_share_requests() to authenticated;
