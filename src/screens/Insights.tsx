import { useState } from 'react';
import { YearPicker } from '../components/YearPicker';
import type { Nav } from '../App';
import { monthName, recapMonths } from '../lib/recap';
import { reviewAvailable, yearsWithData, finishedIn, insightCards, monthlyFinished, persona, topGenres, type Library } from '../lib/stats';
import { MEDIA_TYPES, TYPE_META } from '../types';

export function Insights({ lib, nav }: { lib: Library; nav: Nav }) {
  const now = new Date();
  const years = yearsWithData(lib);
  // Early in a new year, show last year until the new one has a few finishes.
  const [year, setYear] = useState(() => (now.getMonth() === 0 && finishedIn(lib, now.getFullYear()).length < 3 && years.includes(now.getFullYear() - 1) ? now.getFullYear() - 1 : now.getFullYear()));
  const done = finishedIn(lib, year);
  const p = persona(done);
  const months = monthlyFinished(lib, year);
  const max = Math.max(1, ...months.map((m) => MEDIA_TYPES.reduce((s, t) => s + m[t], 0)));
  const cards = insightCards(lib, year);
  const genres = topGenres(lib, year);
  const gMax = Math.max(1, ...genres.map((g) => g.count));
  const recaps = recapMonths(lib, year);
  const counts = MEDIA_TYPES.map((t) => [t, done.filter((e) => e.item.type === t).length] as const);

  return (
    <div className="screen">
      <div className="between">
        <span className="eyebrow">What your {year} says</span>
        <YearPicker years={years} value={year} onChange={setYear} />
      </div>
      {reviewAvailable(year) && (
        <button className="btn solid block" style={{ marginTop: 12 }} onClick={() => nav.review(year)}>Play your {year} in review</button>
      )}
      <div style={{ marginTop: 12, padding: 18, borderRadius: 20, background: 'var(--tv)', color: 'var(--on)' }} className="stack">
        <span className="eyebrow" style={{ color: 'inherit' }}>Your {year} persona</span>
        <h1 className="display" style={{ fontSize: 29, lineHeight: 1 }}>{p.title}</h1>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: 'inherit' }}>{p.text}</p>
        <div className="row" style={{ alignItems: 'flex-end', gap: 4, height: 60, marginTop: 6 }} role="img" aria-label="Finished per month">
          {months.map((m, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column-reverse', gap: 1, height: '100%' }}>
              {MEDIA_TYPES.map((t) => m[t] > 0 && <span key={t} style={{ height: `${(m[t] / max) * 100}%`, background: t === 'tv' ? 'var(--on)' : TYPE_META[t].color, borderRadius: 2 }} />)}
            </div>
          ))}
        </div>
        <div className="row" style={{ gap: 4 }}>{'JFMAMJJASOND'.split('').map((l, i) => <span key={i} style={{ flex: 1, textAlign: 'center', fontSize: 10, color: 'inherit' }}>{l}</span>)}</div>
      </div>

      {recaps.length > 0 && (
        <div className="card stack" style={{ marginTop: 12, gap: 10 }}>
          <span style={{ fontWeight: 600 }}>Monthly recaps</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
            {recaps.map((m) => (
              <button key={m} className="chip" style={{ height: 44, padding: 0 }} onClick={() => nav.recap(m)} aria-label={`Play your ${monthName(m)} recap`}>{monthName(m).slice(0, 3)}</button>
            ))}
          </div>
        </div>
      )}

      <div className="grid2" style={{ marginTop: 12, gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
        {counts.map(([t, n]) => (
          <div key={t} className="card stack" style={{ gap: 0, padding: '10px 2px', alignItems: 'center' }}>
            <span className="display" style={{ fontSize: 26 }}>{n}</span>
            <span style={{ width: 22, height: 4, borderRadius: 2, background: TYPE_META[t].color, margin: '3px 0' }} />
            <span className="muted" style={{ fontSize: 11 }}>{t === 'tv' ? 'seasons' : TYPE_META[t].plural.toLowerCase()}</span>
          </div>
        ))}
      </div>

      {cards.length > 0 ? (
        <div className="grid2" style={{ marginTop: 12 }}>
          {cards.map((c, i) => (
            <div key={i} className="stack" style={{ padding: 14, borderRadius: 18, background: c.color, color: c.color === 'var(--card)' ? 'var(--ink)' : c.dark ? 'var(--on)' : 'var(--onbook)', gap: 6 }}>
              <span className="display" style={{ fontSize: 29, lineHeight: 1 }}>{c.big}</span>
              <span style={{ fontSize: 12, lineHeight: 1.35 }}>{c.text}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty" style={{ marginTop: 12 }}>Finish and grade a few more things and insights about your habits will start showing up here.</div>
      )}

      {genres.length > 0 && (
        <div className="card stack" style={{ marginTop: 12, gap: 10 }}>
          <div className="between">
            <span style={{ fontWeight: 600 }}>Top genres</span>
            <span className="muted" style={{ fontSize: 11 }}>count · avg grade</span>
          </div>
          {genres.map((g) => (
            <div key={g.genre} className="row" style={{ gap: 10 }}>
              <span style={{ width: 84, fontSize: 13, flexShrink: 0 }}>{g.genre}</span>
              <div style={{ flex: 1, height: 14, background: 'var(--line)', borderRadius: 4 }}><div style={{ height: 14, borderRadius: 4, background: 'var(--ink)', width: `${(g.count / gMax) * 100}%` }} /></div>
              <span style={{ width: 22, fontSize: 12, fontWeight: 600, textAlign: 'right' }}>{g.count}</span>
              <span className="muted" style={{ width: 34, fontSize: 12, textAlign: 'right' }}>{g.avg ? `★${g.avg.toFixed(1)}` : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
