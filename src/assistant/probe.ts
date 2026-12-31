/** Which assistant answers behind the site, or null when there is none: no server, no secrets, or a host that gives its
 *  HTML for every address. It stands apart from transport.ts, which brings the whole SDK with it. */
export async function probe(): Promise<string | null> {
  try {
    const r = await fetch('/api/assistant');
    const { version } = r.ok ? ((await r.json()) as { version?: unknown }) : {};
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}
