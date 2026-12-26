import { ApiError } from '../data/api';
import { fetchAll } from '../data/paging';
import { supabase } from '../lib/supabase';

/** One text, one screenshot or one file. The last two are stored in the private "transfers" bucket. */
export interface Transfer {
  id: string;
  body: string | null;
  image_path: string | null;
  file_path: string | null;
  file_name: string | null;
  file_size: number | null;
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
/** The same limit as the bucket's. */
export const MAX_FILE = 50 * 1024 * 1024;
/** Pictures shown on the page as screenshots, and the extension each type is stored with. */
export const IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

/** Everything else, and a picture too big to show, goes as a file to download. */
export const isScreenshot = (f: Blob): boolean => f.type in IMAGE_TYPES && f.size <= MAX_IMAGE;
export const pathOf = (t: Transfer): string | null => t.image_path ?? t.file_path;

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

async function store(path: string, file: Blob, row: Partial<Transfer>): Promise<void> {
  check((await files().upload(path, file, { contentType: file.type })).error);
  const { error } = await supabase.from('transfers').insert(row);
  if (error) {
    await files().remove([path]); // no row points at it, so nobody could delete it later
    check(error);
  }
}

export async function sendImage(file: Blob): Promise<void> {
  const image_path = `${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}`;
  await store(image_path, file, { image_path });
}

/** Stored as plain bytes whatever its type, so a browser only ever saves it and never opens it as a page. */
export async function sendFile(file: File): Promise<void> {
  const file_path = crypto.randomUUID();
  const bytes = file.slice(0, file.size, 'application/octet-stream');
  await store(file_path, bytes, { file_path, file_name: file.name, file_size: file.size });
}

/** The browser downloads the file itself, with its own progress, from a link that works for a minute. */
export async function downloadFile(path: string, name: string): Promise<void> {
  const { data, error } = await files().createSignedUrl(path, 60);
  check(error);
  const a = document.createElement('a');
  // The name is added here: createSignedUrl's own `download` option encodes it twice and spoils Cyrillic and spaces.
  a.href = `${data!.signedUrl}&download=${encodeURIComponent(name)}`;
  a.click();
}

export async function loadStored(path: string): Promise<Blob> {
  const { data, error } = await files().download(path);
  check(error);
  return data!;
}

/** `file` is what is stored for the item, if it loaded; Undo needs it. The file goes first: were it to stay behind after
 *  the row, it would still be stored but nobody could see or delete it. */
export async function deleteTransfer(item: Transfer, file: Blob | null): Promise<Deleted> {
  const path = pathOf(item);
  if (path) check((await files().remove([path])).error);
  const { error } = await supabase.from('transfers').delete().eq('id', item.id);
  check(error);
  return { item, file };
}

export async function restoreTransfer({ item, file }: Deleted): Promise<void> {
  const path = pathOf(item);
  if (path && file) check((await files().upload(path, file, { contentType: file.type })).error);
  const { error } = await supabase.from('transfers').insert(item);
  check(error);
}
