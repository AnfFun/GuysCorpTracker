import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { dropChat } from '../assistant/store';
import { supabase } from '../lib/supabase';
import type { Profile } from '../lib/types';

interface AuthState {
  /** undefined while the stored session is being read. */
  session: Session | null | undefined;
  /** undefined while the profile loads or failed to load; null when the account has no profile (no access). */
  me: Profile | null | undefined;
  /** Set when the profile could not be loaded (offline, paused database), so it isn't mistaken for "no access". */
  meError: string | null;
  retryMe: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

async function fetchProfile(id: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { id: data.id, slug: data.slug, display_name: data.display_name, initial: data.initial, is_owner: data.is_owner } : null;
}

type Loaded = { uid: string; profile: Profile | null; error: string | null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    let live = true;
    fetchProfile(uid).then(
      (profile) => live && setLoaded({ uid, profile, error: null }),
      (e) => live && setLoaded({ uid, profile: null, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, [uid, attempt]);

  // The profile only counts for the user it was loaded for, so switching accounts never shows the old one.
  const mine = uid && loaded?.uid === uid ? loaded : null;
  const me = session === undefined ? undefined : !uid ? null : mine && !mine.error ? mine.profile : undefined;

  const value: AuthState = {
    session,
    me,
    meError: mine?.error ?? null,
    retryMe: () => setAttempt((n) => n + 1),
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signOut() {
      // Local scope clears this device even when the server can't be reached.
      await supabase.auth.signOut({ scope: 'local' });
      // The shared computer has other partners on it: the chat with the assistant doesn't stay behind.
      if (uid) await dropChat(uid);
    },
    async refreshMe() {
      if (uid) setLoaded({ uid, profile: await fetchProfile(uid), error: null });
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
