-- Real feature (2026-11-30, explicit user request): personal, one-on-one
-- messages (e.g. GlobalBillingLinkListener's own personal-account-link
-- request dialog) used to either default to masculine or show a slash-
-- notation stand-in ("מבקש/ת") for BOTH the reader and the other diner
-- named in the message, since there was no real gender data to draw on.
-- Checked first against Google/Facebook OAuth (the user's own suggestion):
-- neither exposes a gender field through this app's actual sign-in flow
-- (sign-in.tsx's signInWithOAuth requests no extra scope, and Google
-- dropped the field from OAuth/OpenID entirely; Facebook moved it behind a
-- separate user_gender permission requiring App Review back in 2018) — so a
-- real, user-set field is the only reliable source. Nullable: 'not set' is
-- the honest default for an existing account and for anyone who skips the
-- one-time prompt (profile.tsx) — callers fall back to today's neutral
-- wording exactly as before.
alter table user_profiles
  add column gender text null check (gender in ('male', 'female'));

-- Re-snapshot of session_participant_profiles (20261125190000) — only
-- change is returning each participant's own gender too, so a per-
-- participant personal message (like the one above) can address both the
-- reader and whichever OTHER participant it names correctly, without a
-- separate fetch. Dropped first — adding a column to a RETURNS TABLE shape
-- isn't CREATE OR REPLACE-compatible.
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
  account_split_mode text,
  gender text
)
language sql
security definer
set search_path = public
stable
as $$
  select sp.id, up.display_name, up.profile_photo_url, sp.is_host, sp.billed_to_participant_id, sp.left_at, sp.pending_billing_request_from, sp.pending_billing_request_at, sp.account_split_mode, up.gender
  from session_participants sp
  join user_profiles up on up.user_id = sp.user_id
  where sp.session_id = p_session_id
    and p_session_id in (select current_participant_session_ids())
  order by sp.joined_at asc;
$$;

revoke all on function session_participant_profiles(uuid) from public;
grant execute on function session_participant_profiles(uuid) to authenticated;
