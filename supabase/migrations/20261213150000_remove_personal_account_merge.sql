-- "No group merging, ever" (2026-12-13, explicit user request) — reverses
-- 20261208110000_personal_account_merge.sql entirely. The user re-specified
-- the business rule: adding someone who is already linked to another
-- personal account (as a dependent OR as an owner of their own group) must
-- be a hard block, full stop — never negotiated into a merge. Only the
-- existing owner of a group may add further members to it; two existing
-- groups can never be combined directly — a group must first split (every
-- member individually removed back to their own independent billing) before
-- any of its former members can be added to a different group, through the
-- ordinary one-at-a-time add-request flow (link-personal-account-members)
-- that already existed before this merge feature was ever built.
--
-- link-personal-account-members already rejects both of these cases
-- outright with 409 ALREADY_LINKED (confirmed in its current code, including
-- the 2026-12-13 addition that also catches "target is itself an owner") —
-- that rejection is now the ONLY outcome, surfaced to the caller as a plain
-- blocking message instead of an alternate merge pathway. Nothing on the
-- "plain add" side needs to change; only this now-dead alternate flow is
-- being removed.
drop policy if exists "participant_read_own_personal_account_merge_requests" on personal_account_merge_requests;
drop policy if exists "staff_read_own_restaurant_personal_account_merge_requests" on personal_account_merge_requests;
drop table if exists personal_account_merge_requests;
drop function if exists current_personal_account_merge_request_ids();
drop function if exists expire_stale_personal_account_merge_requests();
