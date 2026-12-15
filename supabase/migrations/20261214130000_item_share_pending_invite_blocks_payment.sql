-- Real gap found live (2026-12-14, explicit user follow-up question): the
-- user asked what happens if C proposes a NEW evenly-split item share with
-- A and B while A and B are already merged into one even-split personal
-- account together. Tracing it through confirmed the proposal itself goes
-- through untouched (propose-item-share/respond-to-item-share know nothing
-- about billed_to_participant_id), and the merge-containment cleanup
-- correctly leaves the new 3-way share alone (its orderer, C, isn't inside
-- A+B's own group) — but it surfaced a real, narrower timing gap in
-- has_unresolved_item_share (20261208090000_item_share_amount_due.sql) that
-- function's own comment had deliberately scoped OUT at the time: "a merely
-- pending, not-yet-answered invite never blocks, since nothing depends on
-- it until it's accepted."
--
-- That was true in isolation, but misses the billing-group angle: A and B
-- are a GROUP now, and confirm-card-payment/confirm-cash-payment both check
-- this guard against the WHOLE group's member ids. If NEITHER A nor B has
-- answered C's pending invite yet, has_unresolved_item_share returns false
-- for both of them (no one has "accepted" anything yet) — so the group's
-- own payment is NOT blocked, and A+B could pay and close out their merged
-- account while C's invite to them is still genuinely undecided. Once paid,
-- both get left_at set (confirm-card-payment's own group-wide update), so
-- neither can act on the invite anymore (respond-to-item-share requires an
-- active, not-yet-left participant) — the invite is simply orphaned until
-- expire_stale_item_share_requests sweeps it a minute later, reverting C's
-- item to fully C's own. Mathematically harmless (C never loses money), but
-- the share silently fails to go through for a reason no one but C was ever
-- shown, triggered by two other people's own payment and entirely outside
-- C's control — a real bug.
--
-- Fix: also true when a group member has a STILL-PENDING (not yet
-- responded) invite on a request that's itself still pending — not only an
-- already-accepted one. Every unresolved invite — pending OR accepted —
-- blocks for as long as the request itself isn't resolved. The orderer leg
-- (isr.orderer_participant_id = any(...)) is unchanged; this only widens
-- the invitee leg's own status check.
create or replace function has_unresolved_item_share(p_participant_ids uuid[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists(
    select 1 from item_share_requests isr
    where isr.status = 'pending' and isr.orderer_participant_id = any(p_participant_ids)
  ) or exists(
    select 1 from item_share_invites isi
      join item_share_requests isr on isr.id = isi.share_request_id
    where isr.status = 'pending' and isi.status in ('pending', 'accepted') and isi.invitee_participant_id = any(p_participant_ids)
  );
$$;
revoke all on function has_unresolved_item_share(uuid[]) from public;
