import { eur } from '../lib/format';
import type { Split } from '../lib/money';
import { nameOf, ordered } from '../lib/people';
import type { Expense, Profile } from '../lib/types';
import { KIND } from './ExpenseDialog';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const label = (x: Expense) => x.note || KIND[x.kind];

/** Who gets what from a payout, one partner a block: what they get in all, and under it, one step a line, the share
 *  before investments, what they chipped in to whom and for what, and what came back to them. */
export function PayoutSplit({ split, profiles }: { split: Split; profiles: Profile[] }) {
  return (
    <ul className="payto" aria-label="Who gets what">
      {ordered(profiles).map((p) => {
        const steps: [string, string][] = [
          ['Share of profit', eur(split.start[p.id] ?? 0)],
          ...split.cuts.filter((c) => (c.by[p.id] ?? 0) > 0)
            .map((c): [string, string] => [c.x.paid_by ? `${nameOf(profiles, c.x.paid_by)}: ${label(c.x)}` : label(c.x), `−${eur(c.by[p.id])}`]),
          ...split.returned.filter((x) => x.paid_by === p.id).map((x): [string, string] => [`Investment back: ${label(x)}`, eur(x.amount_eur, true)]),
        ];
        return (
          <li key={p.id}>
            <span className="payee"><b>{p.display_name}</b> <span className="mut">{pctFmt.format(split.period?.parts[p.id] ?? 0)}%</span></span>
            <b className="amt">{eur(split.total[p.id] ?? 0)}</b>
            <dl className="steps">
              {steps.map(([what, amt], i) => <div key={i}><dt>{what}</dt><dd>{amt}</dd></div>)}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
