// The one place this project's "split a shared item's cost evenly between
// an orderer and N accepted invitees" rule lives for TypeScript callers.
// Both apps/mobile's itemShareMath.ts and apps/web's useAccounts.ts import
// this instead of recomputing the division inline — before this package
// existed, both had grown their own independent copy, and when the "a paid
// modifier/add-on must never be divided — it always stays fully with
// whoever added it" rule was fixed server-side on 2026-12-13
// (supabase/migrations/20261213100000_item_share_excludes_modifiers.sql),
// only mobile's copy happened to already be correct (by construction — its
// modifiers are separate synthetic line items, never merged into a dish's
// own cost) while web's copy silently kept dividing the modifier along
// with the dish for another full session before being caught live.
//
// The real, authoritative charge is still computed server-side in
// PL/pgSQL (calculate_participant_amount_components) — this mirrors that
// function's math for preview/display purposes only; nothing here is ever
// trusted for an actual charge.
//
// baseCost and modifierCost are deliberately separate, required inputs
// (not one pre-combined "total") so that recreating the original bug would
// require a caller to actively misuse this signature — e.g. passing a
// modifier's price into baseCost — rather than it being the natural thing
// to write inline, which is exactly what happened before.
export interface SplitSharedItemCostInput {
  /** The item's own divisible price — e.g. unitPrice * quantity for a shared dish. Never include a modifier/add-on's price here. */
  baseCost: number;
  /** A paid modifier/add-on's price (already scaled by quantity, if relevant). Always stays entirely with the orderer, never divided among invitees. Pass 0 if this item has no modifier, or if modifiers are tracked as their own separate line items (as apps/mobile does) rather than merged into baseCost. */
  modifierCost: number;
  /** How many invitees have ACCEPTED a resolved share request for this item. Callers should only invoke this once a request has resolved with at least one acceptance. */
  acceptedInviteeCount: number;
}

export interface SplitSharedItemCostResult {
  /** The orderer's own final amount for this item: their even share of baseCost, plus the full, undivided modifierCost. */
  ordererShare: number;
  /** Each accepted invitee's share — baseCost divided evenly among (1 + acceptedInviteeCount) people. Never includes any part of modifierCost. */
  inviteeShare: number;
}

// Rounding note (pre-existing behavior in every caller before this package
// existed, kept as-is — not something this consolidation changes): each
// share is rounded independently to the nearest cent, so an unevenly
// divisible baseCost (e.g. 100 split 3 ways) can leave a cent unaccounted
// for across all shares combined (33.33 x 3 = 99.99, not 100).
export function splitSharedItemCost({ baseCost, modifierCost, acceptedInviteeCount }: SplitSharedItemCostInput): SplitSharedItemCostResult {
  const divisor = 1 + acceptedInviteeCount;
  const inviteeShare = Math.round((baseCost / divisor) * 100) / 100;
  const ordererShare = Math.round((inviteeShare + modifierCost) * 100) / 100;
  return { ordererShare, inviteeShare };
}
