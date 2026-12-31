import type { ExpenseKind } from './types';

/** What each kind of expense is called on the pages. */
export const KIND: Record<ExpenseKind, string> = { sub: 'Subscription', services: 'Services', other: 'Other', fee: 'G2G payout fee' };
