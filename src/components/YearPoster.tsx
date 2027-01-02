import { use, useLayoutEffect, useRef, type RefObject } from 'react';
import { toISODate } from '../db';
import { Covered } from '../lib/covered';
import { reducedMotion } from '../lib/spring';
import type { MediaType } from '../types';
import { MEDIA_TYPES, TYPE_META } from '../types';

const L = 'JFMAMJJASOND';

/** Today's square as it last appeared, so it pops when it's colored in and not on every visit. */
let lastSeen: { date: string; color?: MediaType } | undefined;

/** The outline on a day you finished something. */
const FINISHED = '0 0 0 1px var(--ink)';

/** One month of day squares: a row of the poster. */
function MonthCells({ year, m, colors, finishes }: { year: number; m: number; colors: Map<string, MediaType>; finishes: Set<string> }) {
  const todayStr = toISODate(new Date());
  const days = new Date(year, m + 1, 0).getDate();
  return (
    <div data-month={m + 1} style={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(31, minmax(0, 1fr))', gap: 2 }}>
      {Array.from({ length: 31 }, (_, d) => {
        if (d >= days) return <span key={d} />;
        const date = `${year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`;
        const t = colors.get(date);
        const isToday = date === todayStr;
        const future = date > todayStr;
        return (
          <span
            key={d}
            data-today={isToday || undefined}
            data-finish={finishes.has(date) || undefined}
            style={{
              aspectRatio: '1 / 1',
              borderRadius: 2,
              background: t ? TYPE_META[t].color : isToday ? 'var(--card)' : future ? 'var(--cell-future)' : 'var(--cell)',
              boxShadow: [finishes.has(date) && FINISHED, isToday && '0 0 0 2.5px var(--bg)'].filter(Boolean).join(', ') || undefined,
              // Today's ring stands off from the square, so it doesn't read as a finish.
              outline: isToday ? '1.5px solid var(--ink)' : undefined,
              outlineOffset: isToday ? 2 : undefined,
              position: isToday ? 'relative' : undefined,
            }}
          />
        );
      })}
    </div>
  );
}

/** Pops today's square when it's newly colored. While something covers the poster, the pop waits. */
function TodayPop({ poster, date, color }: { poster: RefObject<HTMLDivElement | null>; date: string; color?: MediaType }) {
  const covered = use(Covered);
  useLayoutEffect(() => {
    if (covered) return;
    const isNew = !!lastSeen && !!color && (lastSeen.date !== date || lastSeen.color !== color);
    lastSeen = { date, color };
    if (isNew && !reducedMotion()) {
      poster.current!.querySelector('[data-today]')?.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.15)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 500, easing: 'ease' });
    }
  }, [poster, covered, date, color]);
  return null;
}

/** `popToday`: let today's square pop when it's newly colored. */
export function YearPoster({ year, colors, finishes, markers = [], popToday = false }: { year: number; colors: Map<string, MediaType>; finishes: Set<string>; markers?: MediaType[][]; popToday?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const date = toISODate(new Date());
  return (
    <div ref={root} className="stack" style={{ gap: 3 }} role="img" aria-label={`${colors.size} active days in ${year}, ${finishes.size} with something finished`}>
      {popToday && date.startsWith(String(year)) && <TodayPop poster={root} date={date} color={colors.get(date)} />}
      {Array.from({ length: 12 }, (_, m) => {
        return (
          <div key={m} className="row" style={{ gap: 6 }}>
            <span style={{ width: 12, fontSize: 10, fontWeight: 600, color: 'var(--muted)' }}>{L[m]}</span>
            <MonthCells year={year} m={m} colors={colors} finishes={finishes} />
            {/* Finished that month, exact day unknown */}
            <span style={{ width: 22, display: 'flex', gap: 2, alignItems: 'center', flexShrink: 0 }} aria-label={markers[m]?.length ? `${markers[m].length} finished in this month, day unknown` : undefined}>
              {(markers[m] ?? []).slice(0, (markers[m]?.length ?? 0) > 2 ? 1 : 2).map((t, i) => (
                <span key={i} style={{ width: 7, height: 7, flexShrink: 0, borderRadius: 999, background: TYPE_META[t].color }} />
              ))}
              {(markers[m]?.length ?? 0) > 2 && <span style={{ fontSize: 8, fontWeight: 700, color: 'var(--muted)' }}>+{markers[m].length - 1}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const NOUN: Record<MediaType, [string, string]> = { book: ['book', 'books'], comic: ['comic', 'comics'], tv: ['season', 'seasons'], movie: ['movie', 'movies'], game: ['game', 'games'] };

/** The color key, with how many of each you finished. */
export function Legend({ counts, finishNote, monthNote }: { counts: Record<MediaType, number>; finishNote?: boolean; monthNote?: boolean }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="between">
        {MEDIA_TYPES.map((t) => (
          <div key={t}>
            <div className="display" style={{ fontSize: 30, lineHeight: 1 }}>{counts[t]}</div>
            <span className="row muted" style={{ gap: 5, fontSize: 13, marginTop: 3 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: TYPE_META[t].color }} />
              {NOUN[t][counts[t] === 1 ? 0 : 1]}
            </span>
          </div>
        ))}
      </div>
      {finishNote && (
        <span className="row muted" style={{ gap: 5, fontSize: 12 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, boxShadow: FINISHED }} />
          finished something that day
        </span>
      )}
      {monthNote && (
        <span className="row muted" style={{ gap: 5, fontSize: 12 }}>
          <span style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--muted)' }} />
          finished that month, day unknown
        </span>
      )}
    </div>
  );
}
