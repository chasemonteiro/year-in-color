import { toISODate } from '../db';
import type { MediaType } from '../types';
import { TYPE_META } from '../types';

const L = 'JFMAMJJASOND';

export function YearPoster({ year, colors }: { year: number; colors: Map<string, MediaType> }) {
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
          </div>
        );
      })}
    </div>
  );
}

export function Legend({ right }: { right?: string }) {
  return (
    <div className="row" style={{ gap: 12, fontSize: 11, color: '#3D392F', flexWrap: 'wrap' }}>
      {(Object.keys(TYPE_META) as MediaType[]).map((t) => (
        <span key={t} className="row" style={{ gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: TYPE_META[t].color }} />
          {TYPE_META[t].plural}
        </span>
      ))}
      {right && <span style={{ marginLeft: 'auto', fontWeight: 600 }}>{right}</span>}
    </div>
  );
}
