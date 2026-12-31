import { useId, useRef } from 'react';
import { useData } from '../data/DataProvider';
import { Icon } from '../ui/Icon';
import { rise, tick } from '../ui/motion';
import { cardText } from './cards';
import type { Card } from './types';

const STATE = { saved: 'Saved', changed: 'Saved', undone: 'Undone', replaced: 'Replaced' } as const;

/** An action Claude prepared: what will be saved, and the button that saves it. */
export function CardView({ card, onPress, onEdit }: { card: Card; onPress: () => void; onEdit?: () => void }) {
  const { data } = useData();
  const title = useId();
  /** As it was when it came: a card saved long ago has nothing to celebrate. */
  const first = useRef(card.state);
  const t = cardText(card, data), waits = card.state === 'open' || card.state === 'saving';
  return (
    <article className={`acard ${card.state} ${card.action.type}`} aria-labelledby={title} ref={rise}>
      <h3 id={title}>{t.title}</h3>
      <dl>
        {t.lines.map((l) => (
          <div key={l.label}><dt>{l.label}</dt><dd>{l.was && <><s>{l.was}</s> </>}<b>{l.now}</b></dd></div>
        ))}
      </dl>
      {waits && card.warning && <p className="hint warn">{card.warning}</p>}
      <p className="err" role="alert">{card.error}</p>
      {waits ? (
        <div className="acts">
          <button className="btn sm pri" type="button" disabled={card.state === 'saving'} aria-busy={card.state === 'saving'} onClick={onPress}>{t.button}</button>
          {onEdit && <button className="btn sm" type="button" disabled={card.state === 'saving'} onClick={onEdit}>Edit</button>}
        </div>
      ) : (
        <p className="astate" key={card.state} ref={card.state === first.current ? undefined : tick}>
          {(card.state === 'saved' || card.state === 'changed') && <Icon name="ok" size={18} />}{card.action.type === 'message' && card.state === 'saved' ? 'Sent' : STATE[card.state as keyof typeof STATE]}
        </p>
      )}
    </article>
  );
}
