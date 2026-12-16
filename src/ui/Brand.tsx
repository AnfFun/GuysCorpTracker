export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg className="ic" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <circle cx="20" cy="20" r="15.5" fill="none" stroke="#e2ddd7" strokeWidth="5" />
      <path d="M2 26h10l12-12h14" fill="none" stroke="#d63c47" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Brand({ size = 40 }: { size?: number }) {
  return (
    <>
      <BrandMark size={size} />
      <span>
        <b>WoWForever</b>
        <span>Farm</span>
      </span>
    </>
  );
}
