import { useCallback, useEffect, useState } from 'react';
import { loadNotes, readNotes, type Note } from '../data/api';

const EVERY = 60_000;

/** The messages to and from this partner, looked for every minute while the page is in view. Without them (no connection,
 *  or no table yet) there are simply none: the assistant works the same. */
export function useNotes(uid: string | undefined): { notes: Note[]; unread: Note[]; reload: () => Promise<Note[]>; markRead: (ids: string[]) => void } {
  const [notes, setNotes] = useState<Note[]>([]);
  /** Shown here already, though the database may not know it. */
  const [shown, setShown] = useState<string[]>([]);

  const reload = useCallback(async (): Promise<Note[]> => {
    if (!uid) return [];
    try {
      const list = await loadNotes();
      setNotes(list);
      return list;
    } catch {
      return [];
    }
  }, [uid]);

  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') void reload(); };
    look();
    const t = setInterval(look, EVERY);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [reload]);

  const markRead = useCallback((ids: string[]) => {
    setShown((old) => [...old, ...ids]);
    readNotes(ids).catch(() => { /* it is marked when it is next shown */ });
  }, []);
  // Oldest first, as they were written.
  const unread = notes.filter((x) => x.to_id === uid && !x.read_at && !shown.includes(x.id)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { notes, unread, reload, markRead };
}
