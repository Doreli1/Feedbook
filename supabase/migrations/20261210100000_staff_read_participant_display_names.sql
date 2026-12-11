-- Feedbook Backend Schema — diner name column for Web Admin's level-2
-- accounts table (2026-12-10, explicit user request). user_profiles is
-- owner-only (owner_manage_own_profile, 20260830145832) — staff cannot
-- read it directly, and widening that RLS wholesale would also expose
-- birthdate/gender/profile_photo_url, none of which this screen needs.
-- Same narrow precedent as get_reviewer_public_info
-- (20260924170000_reviewer_public_info.sql): a SECURITY DEFINER function
-- exposing exactly one field, scoped so a caller only ever gets a name
-- back for a diner who has actually been a participant at one of THEIR
-- OWN restaurant's sessions (any session, not just currently open ones —
-- staff can look up history too) — not a general "look up anyone's name
-- by user_id" endpoint.
create or replace function get_participant_display_names(p_user_ids uuid[])
returns table (user_id uuid, display_name text)
language sql
security definer
set search_path = public
stable
as $$
  select distinct up.user_id, up.display_name
  from user_profiles up
  where up.user_id = any(p_user_ids)
    and exists (
      select 1
      from session_participants sp
      join table_sessions ts on ts.id = sp.session_id
      where sp.user_id = up.user_id
        and ts.restaurant_id in (select current_staff_restaurant_ids())
    );
$$;
revoke all on function get_participant_display_names(uuid[]) from public;
grant execute on function get_participant_display_names(uuid[]) to authenticated;
