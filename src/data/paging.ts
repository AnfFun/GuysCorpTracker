export type Page<T> = { data: T[] | null; error: { message: string; code?: string } | null };

export class PageError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

/** Reads every row, page by page: the API returns at most 1000 rows per request. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Page<T>>, size = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new PageError(error.message, error.code);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < size) return out;
  }
}
