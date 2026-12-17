import { useId, useState } from 'react';
import { monthLabel } from '../lib/period';
import { usePopover } from './usePopover';

const pad = (n: number) => String(n).padStart(2, '0');

/** Pick a month (YYYY-MM) from a year of months, in the site's own style. Months after `max` can't be picked. */
export function MonthPicker({ label, value, max, onChange }: { label: string; value: string; max: string; onChange: (month: string) => void }) {
  const id = useId();
  const p = usePopover();
  const [year, setYear] = useState(+value.slice(0, 4));
  const maxYear = +max.slice(0, 4);

  const toggle = () => {
    if (p.open) return p.close();
    setYear(+value.slice(0, 4));
    p.setOpen(true);
  };

  return (
    <div className="dd" ref={p.root} onKeyDown={(e) => { if (e.key === 'Escape' && p.open) { e.preventDefault(); p.close(); } }}>
      <span className="ddl" id={`${id}l`}>{label}</span>
      <button ref={p.button} id={`${id}b`} type="button" className="ddb" aria-haspopup="dialog" aria-expanded={p.open} aria-labelledby={`${id}l ${id}b`} onClick={toggle}>
        <span>{monthLabel(value)}</span>
        <svg className="chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {p.open && (
        <div ref={p.pop} className="ddp cal" role="dialog" aria-label={`Pick a ${label.toLowerCase()}`}>
          <div className="calh">
            <button type="button" className="calnav" aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
            <b>{year}</b>
            <button type="button" className="calnav" aria-label="Next year" disabled={year >= maxYear} onClick={() => setYear(year + 1)}>›</button>
          </div>
          <div className="months">
            {Array.from({ length: 12 }, (_, i) => {
              const m = `${year}-${pad(i + 1)}`;
              return (
                <button key={m} type="button" aria-label={monthLabel(m)} aria-pressed={m === value} disabled={m > max} onClick={() => { onChange(m); p.close(); }}>
                  {monthLabel(m).slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
