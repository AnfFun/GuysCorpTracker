import { useId } from 'react';
import { useData } from '../data/DataProvider';
import { cardText } from './cards';
import type { Card } from './types';

const STATE = { saved: 'Saved', changed: 'Saved', undone: 'Undone', replaced: 'Replaced' } as const;

/** An action Claude prepared: what will be saved, and the button that saves it. */
export function CardView({ card, onPress, onEdit }: { card: Card; onPress: () => void; onEdit?: () => void }) {
  const { data } = useData();
  const title = useId();
  const t = cardText(card, data), waits = card.state === 'open' || card.state === 'saving';
  return (
    <article className={`acard ${card.state}`} aria-labelledby={title}>
      <h3 id={title}>{t.title}</h3>
      <dl>
        {t.lines.map((l) => (
          <div key={l.label}><dt>{l.label}</dt><dd>{l.was && <><s>{l.was}</s> </>}<b>{l.now}</b></dd></div>
        ))}
      </dl>
      {card.note && <p className="hint">{card.note}</p>}
      {waits && card.warning && <p className="hint warn">{card.warning}</p>}
      <p className="err" role="alert">{card.error}</p>
      {waits ? (
        <div className="acts">
          <button className="btn sm pri" type="button" disabled={card.state === 'saving'} aria-busy={card.state === 'saving'} onClick={onPress}>{t.button}</button>
          {onEdit && <button className="btn sm" type="button" disabled={card.state === 'saving'} onClick={onEdit}>Edit</button>}
        </div>
      ) : <p className="astate">{STATE[card.state as keyof typeof STATE]}</p>}
    </article>
  );
}
