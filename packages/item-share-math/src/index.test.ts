import { describe, expect, it } from 'vitest';
import { splitSharedItemCost } from './index';

describe('splitSharedItemCost', () => {
  it('keeps a paid modifier fully with the orderer when the dish is shared (real case, 2026-12-13)', () => {
    // A 120₪ steak shared evenly between the orderer and one accepted
    // invitee, with a 37₪ Weihenstephan add-on on the same order_item.
    // Base splits 60/60; the orderer alone keeps the modifier, so their
    // own total is 97 while the invitee only ever owes 60.
    const result = splitSharedItemCost({ baseCost: 120, modifierCost: 37, acceptedInviteeCount: 1 });
    expect(result.ordererShare).toBe(97);
    expect(result.inviteeShare).toBe(60);
  });

  it('splits a dish with no modifier the same way for both sides', () => {
    const result = splitSharedItemCost({ baseCost: 80, modifierCost: 0, acceptedInviteeCount: 1 });
    expect(result.ordererShare).toBe(40);
    expect(result.inviteeShare).toBe(40);
  });

  it('splits evenly across more than one accepted invitee', () => {
    const result = splitSharedItemCost({ baseCost: 90, modifierCost: 0, acceptedInviteeCount: 2 });
    expect(result.ordererShare).toBe(30);
    expect(result.inviteeShare).toBe(30);
  });

  it('never divides the modifier even across multiple invitees', () => {
    const result = splitSharedItemCost({ baseCost: 90, modifierCost: 15, acceptedInviteeCount: 2 });
    expect(result.ordererShare).toBe(45);
    expect(result.inviteeShare).toBe(30);
  });

  it('rounds each share independently to the nearest cent (documented, pre-existing behavior)', () => {
    const result = splitSharedItemCost({ baseCost: 100, modifierCost: 0, acceptedInviteeCount: 2 });
    expect(result.inviteeShare).toBe(33.33);
    expect(result.ordererShare).toBe(33.33);
  });
});
