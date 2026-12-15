/** "‹ 2026 ›" — steps through the years that have data. Hidden when there's only one. */
export function YearPicker({ years, value, onChange }: { years: number[]; value: number; onChange: (y: number) => void }) {
  if (years.length < 2) return null;
  const i = years.indexOf(value);
  const older = years[i + 1];
  const newer = years[i - 1];
  const btn = { border: 0, background: 'none', padding: '4px 8px', fontSize: 18, lineHeight: 1, color: 'var(--ink)' } as const;
  return (
    <div className="row pill" style={{ gap: 0, background: 'var(--card)', padding: '2px 4px' }}>
      <button style={{ ...btn, opacity: older ? 1 : 0.25 }} disabled={!older} onClick={() => older && onChange(older)} aria-label={older ? `Show ${older}` : 'No older years'}>‹</button>
      <span style={{ fontSize: 13, fontWeight: 700, minWidth: 38, textAlign: 'center' }}>{value}</span>
      <button style={{ ...btn, opacity: newer ? 1 : 0.25 }} disabled={!newer} onClick={() => newer && onChange(newer)} aria-label={newer ? `Show ${newer}` : 'No newer years'}>›</button>
    </div>
  );
}
