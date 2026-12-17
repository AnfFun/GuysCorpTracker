import { kyivToday } from '../lib/dates';
import type { Period } from '../lib/period';
import { DatePicker } from './DatePicker';
import { Dropdown, type Option } from './Dropdown';
import { MonthPicker } from './MonthPicker';

type Kind = Period['kind'];

/** All time by default; this or last month, a picked month, or a from–to range ("last 7 days" on Gold farm).
 *  Built from the site's own dropdown, month picker and calendar, not the system ones. */
export function PeriodPicker({ value, onChange, week = false }: { value: Period; onChange: (p: Period) => void; week?: boolean }) {
  const today = kyivToday();
  const options: Option<Kind>[] = [
    { value: 'all', label: 'All time' },
    { value: 'this-month', label: 'This month' },
    { value: 'last-month', label: 'Last month' },
    ...(week ? [{ value: 'last-7' as const, label: 'Last 7 days' }] : []),
    { value: 'month', label: 'Pick a month…' },
    { value: 'range', label: 'From – to…' },
  ];
  const pick = (kind: Kind) => {
    if (kind === 'month') onChange({ kind, month: today.slice(0, 7) });
    else if (kind === 'range') onChange({ kind, from: '', to: '' });
    else onChange({ kind } as Period);
  };

  return (
    <div className="period">
      <Dropdown label="Period" value={value.kind} options={options} onChange={pick} />
      {value.kind === 'month' && (
        <MonthPicker label="Month" value={value.month} max={today.slice(0, 7)} onChange={(month) => onChange({ kind: 'month', month })} />
      )}
      {value.kind === 'range' && (
        <>
          <DatePicker label="From" value={value.from} max={value.to || today} onChange={(from) => onChange({ ...value, from })} />
          <DatePicker label="To" value={value.to} max={today} onChange={(to) => onChange({ ...value, to })} />
        </>
      )}
    </div>
  );
}
