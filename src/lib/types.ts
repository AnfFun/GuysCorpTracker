export type Slug = 'vlad' | 'max' | 'bogdan';

export interface Profile {
  id: string;
  slug: Slug;
  display_name: string;
  initial: string;
  tax_pct: number | null;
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

export type ExpenseKind = 'sub' | 'inv' | 'other' | 'fee';

export interface Expense {
  id: string;
  date: string;
  amount_eur: number;
  kind: ExpenseKind;
  note: string;
  /** Profile id of the partner who paid it from his own pocket. */
  paid_by: string;
  /** The payout that returned this expense to whoever paid it; null while it waits. */
  payout_id: string | null;
  created_by: string | null;
  created_at?: string;
}

/** Money Vlad withdrew from G2G. amount_eur leaves the G2G balance; G2G's withdrawal fee (a percentage and/or a
 *  fixed amount, either may be empty) comes off it, and the rest is what is shared out. */
export interface Payout {
  id: string;
  date: string;
  amount_eur: number;
  fee_pct: number | null;
  fee_fixed_eur: number | null;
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
