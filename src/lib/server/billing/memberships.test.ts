/** @vitest-environment node */
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { mapSubscriptionStatus } from './memberships';

describe('billing memberships', () => {
  it.each([['active', 'active'], ['trialing', 'active'], ['canceled', 'cancelled'], ['past_due', 'expired'], ['unpaid', 'expired']] as const)('maps Stripe %s to Melody %s', (stripe, melody) => {
    expect(mapSubscriptionStatus(stripe)).toBe(melody);
  });
});
