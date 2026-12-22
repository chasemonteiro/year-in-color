import { useEffect } from 'react';
import { BadgeList, Big, Line, PickRow, Story, TimeSpent, type Slide } from '../components/Story';
import { Legend } from '../components/YearPoster';
import { setSetting } from '../db';
import { monthName, monthRecap, shiftMonth } from '../lib/recap';
import { hasTime, type Library } from '../lib/stats';
import { TYPE_META, type MediaType } from '../types';

const LISTED = 5;

/** A short, tap-through look at one month ("YYYY-MM"), ending with how the yearly goals are pacing. */
export function Recap({ lib, month, onClose }: { lib: Library; month: string; onClose: () => void }) {
  useEffect(() => {
    setSetting(`recapSeen-${month}`, new Date().toISOString());
  }, [month]);
  const r = monthRecap(lib, month);
  const total = r.done.length;
  const diff = total - r.previous;
  const slides: Slide[] = [
    {
      bg: 'var(--bg)',
      fg: 'var(--block)',
      body: (
        <>
          <h2 className="h-display offset">Your {r.name},<br />in color.</h2>
          <Line>
            {total ? <>You finished <b>{total}</b> {total === 1 ? 'thing' : 'things'}</> : 'Nothing crossed the finish line'}
            {total > 0 && r.previous > 0 && diff !== 0 ? `, ${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than ${monthName(shiftMonth(month, -1))}` : ''}
            {r.activeDays ? <>{total ? ', and' : ', but you'} showed up on <b>{r.activeDays}</b> {r.activeDays === 1 ? 'day' : 'days'}</> : ''}.
          </Line>
          <Calendar year={r.year} m={r.month} colors={r.colors} />
          <Legend counts={r.counts} />
        </>
      ),
    },
  ];
  if (total)
    slides.push({
      bg: 'var(--movie)',
      body: (
        <>
          <span className="eyebrow" style={{ color: 'inherit' }}>What you finished</span>
          <div className="stack" style={{ gap: 10, marginTop: 14 }}>
            {r.done.slice(0, LISTED).map((e) => <PickRow key={e.id} e={e} />)}
          </div>
          {total > LISTED && <Line>and {total - LISTED} more.</Line>}
        </>
      ),
    });
  if (hasTime(r.time)) slides.push({ bg: 'var(--tv)', body: <TimeSpent time={r.time} /> });
  if (r.badges.length)
    slides.push({
      bg: 'var(--bg)',
      fg: 'var(--block)',
      interactive: r.badges.length > 6,
      body: <BadgeList title="Badges earned" badges={r.badges} />,
    });
  if (r.goals.length) {
    const good = r.goals.filter((q) => q.status !== 'behind').length;
    const over = r.month === 11;
    slides.push({
      bg: 'var(--block)',
      // A long list scrolls.
      interactive: r.goals.length > 4,
      body: (
        <>
          <span className="eyebrow" style={{ color: 'var(--lime)' }}>Goals at the end of {r.name}</span>
          <Big size={64}>{over ? r.goals.filter((q) => q.status === 'done').length : good} of {r.goals.length}</Big>
          <Line>{over ? 'complete.' : good === r.goals.length ? 'on track. Keep it up.' : `on track. There's still time to catch up.`}</Line>
          <div className="stack" style={{ gap: 18, marginTop: 22 }}>
            {r.goals.map((q) => (
              <div key={q.goal.id} className="stack" style={{ gap: 7 }}>
                <div className="between">
                  <span style={{ fontSize: 16, fontWeight: 600 }}>{q.goal.title}</span>
                  <span className="pill" style={{ fontSize: 11, padding: '3px 9px', whiteSpace: 'nowrap', color: 'var(--block)', background: q.status === 'done' ? 'var(--lime)' : q.status === 'behind' ? 'var(--warn)' : 'var(--bg)' }}>{q.label}</span>
                </div>
                <div style={{ position: 'relative', height: 10, borderRadius: 999, background: 'var(--blockline)' }}>
                  <span style={{ display: 'block', height: 10, borderRadius: 999, width: `${q.pct * 100}%`, background: 'var(--lime)' }} />
                  {q.status !== 'done' && !over && <span style={{ position: 'absolute', top: -4, left: `${q.frac * 100}%`, width: 2, height: 18, background: 'var(--bg)' }} />}
                </div>
                <div className="between" style={{ fontSize: 12, color: 'var(--blockmuted)' }}>
                  <span>{Math.round(q.value).toLocaleString()} of {q.goal.target.toLocaleString()}{q.goal.metric === 'months' ? ' months' : ''}{q.gained > 0 ? `, ${q.gained.toLocaleString()} in ${r.name}` : ''}</span>
                  <span>{q.note}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }
  return <Story title={`${r.name} recap`} slides={slides} doneLabel={`Onward to ${monthName(shiftMonth(month, 1))}`} onClose={onClose} />;
}

/** The month as a wall calendar, each day in the ink of what you did most. */
function Calendar({ year, m, colors }: { year: number; m: number; colors: Map<string, MediaType> }) {
  const lead = new Date(year, m, 1).getDay();
  const days = new Date(year, m + 1, 0).getDate();
  return (
    <div aria-hidden style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, maxWidth: 290, margin: '20px 0 22px' }}>
      {Array.from({ length: days }, (_, i) => {
        const t = colors.get(`${year}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
        return (
          <span key={i} style={{ gridColumnStart: i === 0 ? lead + 1 : undefined, aspectRatio: '1 / 1', borderRadius: 6, padding: '3px 5px', fontSize: 11, fontWeight: 700, background: t ? TYPE_META[t].color : 'var(--cell)', color: !t ? 'var(--muted)' : t === 'book' ? 'var(--onbook)' : 'var(--on)' }}>
            {i + 1}
          </span>
        );
      })}
    </div>
  );
}
