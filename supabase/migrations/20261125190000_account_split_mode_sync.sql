-- Real bug found live (2026-11-25, user report): a friend added to someone
-- else's personal account always saw their own "סגרו חשבון" button
-- permanently dimmed/blocked on AccountScreen.tsx the moment billed_to_
-- participant_id was set — regardless of whether the account owner had
-- actually chosen to pay the WHOLE group themselves ("תשלום מלא עליי") or
-- just an even split (where the friend paying their own share, or either
-- side completing the one combined transaction, is exactly the point).
-- There was no live signal at all for which of the two the owner had
-- picked — splitMode on bill-summary.tsx was pure local component state,
-- never persisted or broadcast. account_split_mode fixes that: the owner's
-- own bill-summary.tsx screen writes it live (via set_account_split_mode)
-- every time they toggle the choice, and every other participant's row
-- read through session_participant_profiles() already carries it, so
-- AccountScreen.tsx can react to the OWNER's row (found via the viewer's
-- own billed_to_participant_id) instead of assuming "always blocked."
-- Defaults to 'even' (the already-existing default selection on bill-
-- summary.tsx) so a participant who never added anyone, or an owner who
-- hasn't opened bill-summary yet, reads as the permissive, no-one-blocked
-- state.
alter table session_participants
  add column account_split_mode text not null default 'even' check (account_split_mode in ('even', 'full'));

-- Narrow, single-purpose RPC (2026-11-25) rather than a broad client UPDATE
-- grant on session_participants — same "narrow RPC for a controlled write"
-- convention as next_bar_ticket_number elsewhere in this schema. Scoped to
-- exactly the caller's own active row in the named session; nothing else on
-- that row is touchable through this function.
create or replace function set_account_split_mode(p_session_id uuid, p_split_mode text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_split_mode not in ('even', 'full') then
    raise exception 'Invalid split mode: %', p_split_mode;
  end if;
  update session_participants
  set account_split_mode = p_split_mode
  where session_id = p_session_id
    and user_id = auth.uid()
    and left_at is null;
end;
$$;

grant execute on function set_account_split_mode(uuid, text) to authenticated;

-- Re-snapshot of session_participant_profiles (20261125181500) — only
-- change is returning account_split_mode too, so a dependent's own
-- AccountScreen can read the group owner's live choice. Dropped first —
-- adding a column to a RETURNS TABLE shape isn't CREATE OR REPLACE-
-- compatible.
drop function if exists session_participant_profiles(uuid);

create function session_participant_profiles(p_session_id uuid)
returns table (
  participant_id uuid,
  display_name text,
  profile_photo_url text,
  is_host boolean,
  billed_to_participant_id uuid,
  left_at timestamptz,
  pending_billing_request_from uuid,
  pending_billing_request_at timestamptz,
  account_split_mode text
)
language sql
security definer
set search_path = public
stable
as $$
  select sp.id, up.display_name, up.profile_photo_url, sp.is_host, sp.billed_to_participant_id, sp.left_at, sp.pending_billing_request_from, sp.pending_billing_request_at, sp.account_split_mode
  from session_participants sp
  join user_profiles up on up.user_id = sp.user_id
  where sp.session_id = p_session_id
    and p_session_id in (select current_participant_session_ids())
  order by sp.joined_at asc;
$$;

revoke all on function session_participant_profiles(uuid) from public;
grant execute on function session_participant_profiles(uuid) to authenticated;
