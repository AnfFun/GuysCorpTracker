import { useId, useLayoutEffect, useState } from 'react';
import { dmy } from '../lib/format';
import { monthLabel } from '../lib/period';
import { usePopover } from './usePopover';

const pad = (n: number) => String(n).padStart(2, '0');
const shift = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
};

/** Pick a day (YYYY-MM-DD) from a month calendar, weeks from Monday, in the site's own style. Days after `max` can't be picked. */
export function DatePicker({ label, value, max, onChange, clearable = true }: { label: string; value: string; max: string; onChange: (date: string) => void; clearable?: boolean }) {
  const id = useId();
  const p = usePopover();
  const [view, setView] = useState((value || max).slice(0, 7));
  // A month can need five or six week rows: place the calendar again when it changes size.
  useLayoutEffect(() => {
    if (p.open) p.place();
  }, [view, p.open]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    if (p.open) return p.close();
    setView((value || max).slice(0, 7));
    p.setOpen(true);
  };
  const [y, m] = view.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstCol = ((new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7) + 1;
  const pick = (date: string) => {
    onChange(date);
    p.close();
  };

  return (
    <div className="dd" ref={p.root} onKeyDown={(e) => { if (e.key === 'Escape' && p.open) { e.preventDefault(); p.close(); } }}>
      <span className="ddl" id={`${id}l`}>{label}</span>
      <button ref={p.button} id={`${id}b`} type="button" className="ddb" aria-haspopup="dialog" aria-expanded={p.open} aria-labelledby={`${id}l ${id}b`} onClick={toggle}>
        <span className={value ? undefined : 'mut'}>{value ? dmy(value) : 'Any day'}</span>
        <svg className="chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {p.open && (
        <div ref={p.pop} className="ddp cal" role="dialog" aria-label={`Pick the ${label.toLowerCase()} day`}>
          <div className="calh">
            <button type="button" className="calnav" aria-label="Previous month" onClick={() => setView(shift(view, -1))}>‹</button>
            <b>{monthLabel(view)}</b>
            <button type="button" className="calnav" aria-label="Next month" disabled={view >= max.slice(0, 7)} onClick={() => setView(shift(view, 1))}>›</button>
          </div>
          <div className="days">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="wd" aria-hidden="true">{d}</span>)}
            {Array.from({ length: days }, (_, i) => {
              const date = `${view}-${pad(i + 1)}`;
              return (
                <button
                  key={date} type="button" aria-label={dmy(date)} aria-pressed={date === value} disabled={date > max}
                  style={i === 0 ? { gridColumnStart: firstCol } : undefined} onClick={() => pick(date)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          {clearable && value && <button type="button" className="lnk calclear" onClick={() => pick('')}>Clear</button>}
        </div>
      )}
    </div>
  );
}
