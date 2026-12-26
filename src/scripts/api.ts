import { ApiError } from '../data/api';
import { fetchAll } from '../data/paging';
import { supabase } from '../lib/supabase';
import type { Script } from './scripts';

const check = (error: { message: string; code?: string } | null) => {
  if (error) throw new ApiError(error.message, error.code);
};

export const loadScripts = (): Promise<Script[]> =>
  fetchAll<Script>((a, b) => supabase.from('scripts').select('id, stage, title, body, position').order('position').order('id').range(a, b));

/** Adds a script; one that was just deleted comes back under its own id. */
export async function addScript(s: Omit<Script, 'id'> & { id?: string }): Promise<void> {
  check((await supabase.from('scripts').insert(s)).error);
}

export async function changeScript({ id, ...s }: Script): Promise<void> {
  const { data, error } = await supabase.from('scripts').update(s).eq('id', id).select('id');
  check(error);
  if (!data?.length) throw new ApiError('This script was deleted in the meantime.');
}

export async function deleteScript(id: string): Promise<void> {
  check((await supabase.from('scripts').delete().eq('id', id)).error);
}
