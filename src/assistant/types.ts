import type { BookingDraft } from '../computer/bookingActions';
import type { AllData, Note } from '../data/api';
import type { Power } from '../data/power';
import type { DealDraft } from '../deals/dealActions';
import type { ExpenseDraft } from '../deals/expenseActions';
import type { PayoutDraft } from '../deals/payoutActions';
import type { Booking, Bot, Deal, Expense, Payout, Profile } from '../lib/types';
import type { BotDraft, ProfileDraft, Shares } from '../settings/settingsActions';
import type { NoteDraft } from './noteActions';

export interface CardLine {
  label: string;
  /** What it is now, when the card changes it. */
  was?: string;
  now: string;
}

/** What pressing a card's button does. An edit and a deletion keep the row as it was when the card was made. */
export type Action =
  | { type: 'deal'; op: 'add'; deal: null; draft: DealDraft }
  | { type: 'deal'; op: 'edit'; deal: Deal; draft: DealDraft }
  | { type: 'deal'; op: 'delete'; deal: Deal }
  | { type: 'expense'; op: 'add'; expense: null; draft: ExpenseDraft }
  | { type: 'expense'; op: 'edit'; expense: Expense; draft: ExpenseDraft }
  | { type: 'expense'; op: 'delete'; expense: Expense }
  /** lines: what the card says, worked out when it was made (see payoutLines). */
  | { type: 'payout'; op: 'add'; payout: null; draft: PayoutDraft; lines: CardLine[] }
  | { type: 'payout'; op: 'edit'; payout: Payout; draft: PayoutDraft; lines: CardLine[] }
  | { type: 'payout'; op: 'delete'; payout: Payout; lines: CardLine[] }
  | { type: 'booking'; op: 'add'; booking: null; draft: BookingDraft }
  | { type: 'booking'; op: 'edit'; booking: Booking; draft: BookingDraft }
  | { type: 'booking'; op: 'delete'; booking: Booking }
  | { type: 'bot'; op: 'add'; bot: null; draft: BotDraft }
  | { type: 'bot'; op: 'archive'; bot: Bot }
  | { type: 'shares'; op: 'edit'; was: Shares; draft: Shares }
  | { type: 'profile'; op: 'edit'; profile: Profile; draft: ProfileDraft }
  | { type: 'message'; op: 'send'; draft: NoteDraft };

/** The actions whose card opens a form of the site. */
export const hasForm = (a: Action): boolean => a.op !== 'delete' && ['deal', 'expense', 'payout', 'booking'].includes(a.type);

/** open: waits for a press. changed: saved through the form, maybe with other values. replaced: corrected in words. */
export type CardState = 'open' | 'saving' | 'saved' | 'changed' | 'undone' | 'replaced';

export interface Card {
  /** c1, c2… within one chat. */
  id: string;
  action: Action;
  state: CardState;
  /** Something to look at before saving; it doesn't stop it. */
  warning?: string;
  /** How many deals like this one were entered already when the card last looked. */
  twins?: number;
  error?: string;
}

/** What the tools see. */
export interface ToolEnv {
  data: AllData;
  /** The data could not be loaded anew for this message. */
  stale: boolean;
  me: Profile;
  power: Power | null;
  /** The messages to and from the person asking, newest first. */
  notes?: Note[];
  now: number;
  cards: Card[];
  nextId: () => string;
}

export interface Column {
  label: string;
  /** A number: it stands on the right. */
  n?: boolean;
  /** Shown in the chat too, which has room for three or so. */
  brief?: boolean;
}

export interface Part {
  caption?: string;
  head: Column[];
  rows: string[][];
  /** Where each row leads, when the rows are records with a place on a page. */
  to?: string[];
  foot?: string[];
}

/** What a tool found, for the person to see. All of it is text ready to show, as it was when they asked. */
export interface Table {
  title: string;
  /** What was looked for: the period, the bot… */
  about?: string;
  figures: { label: string; value: string }[];
  parts: Part[];
}

export interface ToolAnswer {
  content: string;
  isError?: boolean;
  table?: Table;
  card?: Card;
  /** The id of the open card this one takes the place of. */
  replaces?: string;
}

export type Tool = (input: unknown, env: ToolEnv) => ToolAnswer;
