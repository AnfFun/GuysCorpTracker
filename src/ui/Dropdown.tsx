import { useId, useLayoutEffect, useState, type KeyboardEvent } from 'react';
import { usePopover } from './usePopover';

export interface Option<T extends string> {
  value: T;
  label: string;
}

/** A select drawn in the site's own style instead of the system one. Keyboard: arrows, Home/End, Enter, Escape. */
export function Dropdown<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Option<T>[]; onChange: (v: T) => void }) {
  const id = useId();
  const p = usePopover();
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  const [active, setActive] = useState(at);

  const show = () => {
    setActive(at);
    p.setOpen(true);
  };
  const pick = (i: number) => {
    onChange(options[i].value);
    p.close();
  };

  // A long list scrolls: bring the active option into view on opening and as the arrows move.
  useLayoutEffect(() => {
    if (p.open) p.pop.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [p.open, active]); // eslint-disable-line react-hooks/exhaustive-deps

  const keys = (e: KeyboardEvent) => {
    const last = options.length - 1;
    if (!p.open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    const move: Record<string, () => number> = {
      ArrowDown: () => Math.min(last, active + 1),
      ArrowUp: () => Math.max(0, active - 1),
      Home: () => 0,
      End: () => last,
    };
    if (move[e.key]) {
      e.preventDefault();
      setActive(move[e.key]());
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      p.close(e.key === 'Escape');
    }
  };

  return (
    <div className="dd" ref={p.root}>
      <span className="ddl" id={`${id}l`}>{label}</span>
      <button
        ref={p.button} id={`${id}b`} type="button" className="ddb"
        aria-haspopup="listbox" aria-expanded={p.open} aria-labelledby={`${id}l ${id}b`}
        aria-controls={p.open ? `${id}x` : undefined} aria-activedescendant={p.open ? `${id}o${active}` : undefined}
        onClick={() => (p.open ? p.close() : show())} onKeyDown={keys}
      >
        <span>{options[at]?.label}</span>
        <svg className="chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {p.open && (
        <ul ref={p.pop} id={`${id}x`} className="ddp" role="listbox" aria-labelledby={`${id}l`}>
          {options.map((o, i) => (
            <li
              key={o.value} id={`${id}o${i}`} role="option" aria-selected={o.value === value}
              className={i === active ? 'on' : undefined}
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(i)}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
