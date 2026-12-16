import { goldParts, int } from '../lib/format';

/** Gold as the prototype shows it: 1 380g 17s 83c, or just 1 380g when short. */
export function Gold({ value, short = false }: { value: number; short?: boolean }) {
  const p = goldParts(value);
  return (
    <span className="gd">
      {p.sign}{int(p.g)}<i className="cg">g</i>
      {!short && (
        <small> {String(p.s).padStart(2, '0')}<i className="cs">s</i> {String(p.c).padStart(2, '0')}<i className="cc">c</i></small>
      )}
    </span>
  );
}
