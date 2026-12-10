import { toISODate } from '../db';
import type { MediaType } from '../types';
import { TYPE_META } from '../types';

const L = 'JFMAMJJASOND';

export function YearPoster({ year, colors, markers = [] }: { year: number; colors: Map<string, MediaType>; markers?: MediaType[][] }) {
  const todayStr = toISODate(new Date());
  return (
    <div className="stack" style={{ gap: 3 }} role="img" aria-label={`${colors.size} active days in ${year}`}>
      {Array.from({ length: 12 }, (_, m) => {
        const days = new Date(year, m + 1, 0).getDate();
        return (
          <div key={m} className="row" style={{ gap: 6 }}>
            <span style={{ width: 12, fontSize: 10, fontWeight: 600, color: 'var(--muted)' }}>{L[m]}</span>
            <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(31, minmax(0, 1fr))', gap: 2 }}>
              {Array.from({ length: 31 }, (_, d) => {
                if (d >= days) return <span key={d} />;
                const date = `${year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`;
                const t = colors.get(date);
                const isToday = date === todayStr;
                const future = date > todayStr;
                return (
                  <span
                    key={d}
                    style={{
                      aspectRatio: '1 / 1',
                      borderRadius: 2,
                      background: t ? TYPE_META[t].color : isToday ? '#FFFFFF' : future ? '#EAE5D9' : '#E2DCCD',
                      outline: isToday ? '1.5px solid var(--ink)' : undefined,
                      animation: t && isToday ? 'pop .5s ease' : undefined,
                    }}
                  />
                );
              })}
            </div>
            {/* Finished that month, exact day unknown */}
            <span style={{ width: 22, display: 'flex', gap: 2, alignItems: 'center', flexShrink: 0 }} aria-label={markers[m]?.length ? `${markers[m].length} finished in this month, day unknown` : undefined}>
              {(markers[m] ?? []).slice(0, 2).map((t, i) => (
                <span key={i} style={{ width: 7, height: 7, borderRadius: 999, background: TYPE_META[t].color }} />
              ))}
              {(markers[m]?.length ?? 0) > 2 && <span style={{ fontSize: 8, fontWeight: 700, color: 'var(--muted)' }}>+{markers[m].length - 2}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Legend({ right, monthNote }: { right?: string; monthNote?: boolean }) {
  return (
    <div className="row" style={{ gap: 12, fontSize: 11, color: '#3D392F', flexWrap: 'wrap' }}>
      {(Object.keys(TYPE_META) as MediaType[]).map((t) => (
        <span key={t} className="row" style={{ gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: TYPE_META[t].color }} />
          {TYPE_META[t].plural}
        </span>
      ))}
      {monthNote && (
        <span className="row" style={{ gap: 4 }}>
          <span style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--muted)' }} />
          month only
        </span>
      )}
      {right && <span style={{ marginLeft: 'auto', fontWeight: 600 }}>{right}</span>}
    </div>
  );
}
