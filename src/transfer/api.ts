import { ApiError } from '../data/api';
import { fetchAll } from '../data/paging';
import { supabase } from '../lib/supabase';

/** One text or one screenshot (a file in the private "transfers" bucket). */
export interface Transfer {
  id: string;
  body: string | null;
  image_path: string | null;
  created_by: string | null;
  created_at: string;
}

/** A deleted item with its file, for Undo. */
export interface Deleted {
  item: Transfer;
  file: Blob | null;
}

export const MAX_TEXT = 100_000;
export const MAX_IMAGE = 10 * 1024 * 1024;
/** What the bucket accepts, and the extension each type is stored with. */
export const IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

const files = () => supabase.storage.from('transfers');
const check = (error: { message: string; code?: string } | null) => {
  if (error) throw new ApiError(error.message, error.code);
};

export async function loadTransfers(): Promise<Transfer[]> {
  return fetchAll<Transfer>((a, b) => supabase.from('transfers').select('*').order('created_at', { ascending: false }).order('id').range(a, b));
}

/** Changes when an item is added or deleted (items are never edited), so a check costs almost nothing. */
export async function transfersMark(): Promise<string> {
  const { data, count, error } = await supabase
    .from('transfers').select('id', { count: 'exact' }).order('created_at', { ascending: false }).order('id').limit(1);
  check(error);
  return markOf(data?.[0]?.id, count ?? 0);
}

export const markOf = (newestId: string | undefined, count: number): string => `${count}:${newestId ?? ''}`;

export async function sendText(body: string): Promise<void> {
  const { error } = await supabase.from('transfers').insert({ body });
  check(error);
}

export async function sendImage(file: Blob): Promise<void> {
  const image_path = `${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}`;
  check((await files().upload(image_path, file, { contentType: file.type })).error);
  const { error } = await supabase.from('transfers').insert({ image_path });
  if (error) {
    await files().remove([image_path]); // no row points at it, so nobody could delete it later
    check(error);
  }
}

export async function loadImage(path: string): Promise<Blob> {
  const { data, error } = await files().download(path);
  check(error);
  return data!;
}

/** `file` is the screenshot as shown on the page, if it loaded. The file goes first: were it to stay behind after
 *  the row, it would still be stored but nobody could see or delete it. */
export async function deleteTransfer(item: Transfer, file: Blob | null): Promise<Deleted> {
  if (item.image_path) check((await files().remove([item.image_path])).error);
  const { error } = await supabase.from('transfers').delete().eq('id', item.id);
  check(error);
  return { item, file };
}

export async function restoreTransfer({ item, file }: Deleted): Promise<void> {
  if (item.image_path && file) check((await files().upload(item.image_path, file, { contentType: file.type })).error);
  const { error } = await supabase.from('transfers').insert(item);
  check(error);
}
