import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False when the build has no Supabase settings: the app then says so instead of failing to load. */
export const configured = Boolean(url && key);

export const supabase = createClient(url || 'http://127.0.0.1:54321', key || 'not-configured');
