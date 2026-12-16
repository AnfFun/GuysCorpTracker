import { kyivToday } from '../lib/dates';
import type { Period } from '../lib/period';

/** All time by default; this or last month, a picked month, or a from–to range ("last 7 days" on Gold farm). */
export function PeriodPicker({ value, onChange, week = false }: { value: Period; onChange: (p: Period) => void; week?: boolean }) {
  const today = kyivToday();
  const pick = (kind: Period['kind']) => {
    if (kind === 'month') onChange({ kind, month: today.slice(0, 7) });
    else if (kind === 'range') onChange({ kind, from: '', to: '' });
    else onChange({ kind } as Period);
  };

  return (
    <div className="period">
      <label>Period
        <select value={value.kind} onChange={(e) => pick(e.target.value as Period['kind'])}>
          <option value="all">All time</option>
          <option value="this-month">This month</option>
          <option value="last-month">Last month</option>
          {week && <option value="last-7">Last 7 days</option>}
          <option value="month">Pick a month…</option>
          <option value="range">From – to…</option>
        </select>
      </label>
      {value.kind === 'month' && (
        <label>Month<input type="month" value={value.month} max={today.slice(0, 7)} onChange={(e) => e.target.value && onChange({ kind: 'month', month: e.target.value })} /></label>
      )}
      {value.kind === 'range' && (
        <>
          <label>From<input type="date" value={value.from} max={today} onChange={(e) => onChange({ ...value, from: e.target.value })} /></label>
          <label>To<input type="date" value={value.to} max={today} onChange={(e) => onChange({ ...value, to: e.target.value })} /></label>
        </>
      )}
    </div>
  );
}
