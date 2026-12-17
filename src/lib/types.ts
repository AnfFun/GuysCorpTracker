export type Slug = 'vlad' | 'max' | 'bogdan';

export interface Profile {
  id: string;
  slug: Slug;
  display_name: string;
  initial: string;
  is_owner: boolean;
}

export interface Line {
  id: string;
  name: string;
  is_live: boolean;
}

export interface Bot {
  id: string;
  line_id: string;
  name: string;
  vm: string | null;
  color: string;
  archived_at: string | null;
  created_by: string | null;
}

/** One bot, one Kyiv calendar day. `date` is YYYY-MM-DD. */
export interface FarmEntry {
  id: string;
  bot_id: string;
  date: string;
  gold_per_hour: number;
  hours: number;
  note: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface Deal {
  id: string;
  bot_id: string;
  occurred_at: string;
  gold_qty: number;
  amount_eur: number;
  status: 'done' | 'in_progress';
  source: 'manual' | 'g2g';
  created_by: string | null;
  /** When the row was entered; orders operations within a day. */
  created_at?: string;
}

/** sub and services are shared costs: they count in everyone's share at once and a payout returns them by itself.
 *  other (and the old, hidden fee) waits as “invested” until Vlad picks it in a payout. */
export type ExpenseKind = 'sub' | 'services' | 'other' | 'fee';

/** What one payout returned of an Other expense. */
export interface ExpenseReturn {
  payout_id: string;
  amount_eur: number;
}

export interface Expense {
  id: string;
  date: string;
  amount_eur: number;
  kind: ExpenseKind;
  note: string;
  /** Profile id of the partner who paid it from his own pocket. */
  paid_by: string;
  /** The payout that returned this subscription or service to whoever paid it; null while it waits. */
  payout_id: string | null;
  /** What payouts returned of this Other expense, a part at a time. */
  returns?: ExpenseReturn[];
  created_by: string | null;
  created_at?: string;
}

/** Money Vlad withdrew from G2G. amount_eur leaves the G2G balance and is what is shared out: G2G's withdrawal fees
 *  are not counted, so whatever reaches each partner is what it is. */
export interface Payout {
  id: string;
  date: string;
  amount_eur: number;
  note: string;
  created_by: string | null;
  created_at?: string;
}

/** `parts` maps a profile id to that partner's percentage. */
export interface SharePeriod {
  id: string;
  starts_on: string;
  parts: Record<string, number>;
}
