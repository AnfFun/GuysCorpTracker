const P: Record<string, string> = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  cfg: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  warn: '<path d="M12 3.8 2.8 19.5h18.4z"/><path d="M12 10v4.3M12 16.9v.2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  del: '<path d="M6 6l12 12M18 6L6 18"/>',
  dash: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/><path d="M6 7V5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5V7"/>',
  deals: '<path d="M6 8h13M15 4l4 4-4 4M18 16H5M9 12l-4 4 4 4"/>',
  transfer: '<path d="M12 15V4M8 8l4-4 4 4M4 14v5h16v-5"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>',
  batch: '<path d="M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',
  script: '<path d="M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12h5"/>',
  line: '<path d="M6 18V8l6-4M18 6v10l-6 4"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  rail: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M9 5v14"/>',
  pc: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M12 16.5v3.5M8 20h8"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l9-11h-6.5z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  send: '<path d="M12 19V6M6 11.5 12 5.5l6 6"/>',
  clip: '<path d="M19 11.5l-7.2 7.2a4.4 4.4 0 0 1-6.2-6.2l7.6-7.6a2.9 2.9 0 0 1 4.1 4.1l-7.5 7.5a1.4 1.4 0 0 1-2-2l6.7-6.7"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1.5"/>',
  archive: '<path d="M4 7h16v3H4zM6 10v9h12v-9M10 14h4"/>',
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="ic" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: P[name] }}
    />
  );
}
