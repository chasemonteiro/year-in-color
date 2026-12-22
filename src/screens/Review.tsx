import { useEffect, useState, type ReactNode } from 'react';
import { dayColors, monthMarkers, yearReview, type Library } from '../lib/stats';
import { Cover, Icon, Stars } from '../components/ui';
import { YearPoster } from '../components/YearPoster';
import { LookingAhead, LookingBack } from './YearAhead';
import { GoalForm } from './Quests';
import { MEDIA_TYPES, TYPE_META } from '../types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const n = (x: number) => x.toLocaleString();

interface Slide {
  bg: string;
  fg?: string;
  body: ReactNode;
  /** Has fields or buttons: scrolls, and taps don't turn the page. */
  interactive?: boolean;
}

/** Full-screen, tap-through story of a year. Tap right to go on, left to go back. */
export function Review({ lib, year, onClose }: { lib: Library; year: number; onClose: () => void }) {
  const r = yearReview(lib, year);
  const [i, setI] = useState(0);
  const [addingGoal, setAddingGoal] = useState(false);
  const slides = buildSlides(lib, r, () => setAddingGoal(true));
  const last = slides.length - 1;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (addingGoal || (e.target instanceof Element && e.target.closest('input, textarea'))) return;
      if (e.key === 'ArrowRight') setI((v) => Math.min(last, v + 1));
      if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1));
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last, onClose, addingGoal]);
  const s = slides[i];
  const tap = (e: React.MouseEvent) => {
    const x = e.clientX / window.innerWidth;
    if (x < 0.3) setI(Math.max(0, i - 1));
    else if (i < last) setI(i + 1);
  };

  return (
    <div role="dialog" aria-label={`${year} in review`} style={{ position: 'fixed', inset: 0, zIndex: 60, background: s.bg, color: s.fg ?? '#fff', transition: 'background .4s', display: 'flex', flexDirection: 'column', paddingTop: 'max(14px, env(safe-area-inset-top))', paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}>
      <div className="row" style={{ gap: 4, padding: '0 14px' }}>
        {slides.map((_, k) => (
          <span key={k} style={{ flex: 1, height: 3, borderRadius: 2, background: k <= i ? 'currentColor' : 'rgba(127,127,127,.35)', opacity: k <= i ? 0.9 : 1 }} />
        ))}
      </div>
      <div className="between" style={{ padding: '10px 14px 0' }}>
        <span className="eyebrow" style={{ color: 'inherit', opacity: 0.75 }}>{year} in review</span>
        <button onClick={onClose} aria-label="Close review" style={{ border: 0, background: 'none', color: 'inherit', padding: 6 }}>
          <Icon name="close" />
        </button>
      </div>
      <div key={i} onClick={s.interactive ? undefined : tap} style={{ flex: 1, minHeight: 0, animation: 'rise .45s ease both', ...(s.interactive ? { padding: '22px 22px 16px', overflowY: 'auto', overscrollBehavior: 'contain' } : { padding: '10px 26px', display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }) }}>
        {s.body}
      </div>
      <div className="between" style={{ padding: '0 22px' }}>
        <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="Back" style={{ border: 0, background: 'none', color: 'inherit', opacity: i === 0 ? 0 : 0.7, fontSize: 14, padding: 8 }}>‹ Back</button>
        {i < last ? (
          <button onClick={() => setI(i + 1)} aria-label="Next" style={{ border: 0, background: 'none', color: 'inherit', fontSize: 14, fontWeight: 700, padding: 8 }}>Next ›</button>
        ) : (
          <button onClick={onClose} className="btn" style={{ background: 'var(--lime)', color: 'var(--block)', border: 0 }}>Onward to {year + 1}</button>
        )}
      </div>
      {addingGoal && <GoalForm goal={null} year={year + 1} onClose={() => setAddingGoal(false)} />}
    </div>
  );
}

const Big = ({ children, size = 96 }: { children: ReactNode; size?: number }) => <div className="display" style={{ fontSize: Math.round(size * 0.68), lineHeight: 0.98 }}>{children}</div>;
const Line = ({ children, o = 0.85 }: { children: ReactNode; o?: number }) => <p style={{ fontSize: 17, lineHeight: 1.4, margin: '14px 0 0', opacity: o }}>{children}</p>;

function buildSlides(lib: Library, r: ReturnType<typeof yearReview>, onCustomGoal: () => void): Slide[] {
  const out: Slide[] = [];
  // Goals only make sense while the following year is still ahead or under way.
  const ahead: Slide[] = r.year + 1 >= new Date().getFullYear() ? [{ bg: 'var(--block)', interactive: true, body: <LookingAhead lib={lib} year={r.year} onCustom={onCustomGoal} /> }] : [];
  if (r.total === 0) {
    out.push({ bg: 'var(--block)', body: <><Big size={64}>{r.year}</Big><Line>Nothing finished this year, so there's not much to review. A fresh poster starts now.</Line></> });
    return [...out, ...ahead];
  }
  out.push({
    bg: 'var(--block)',
    body: (
      <>
        <span className="eyebrow" style={{ color: 'var(--lime)' }}>Your year, in color</span>
        <Big size={120}>{r.year}</Big>
        <Line>You finished <b>{n(r.total)}</b> {r.total === 1 ? 'thing' : 'things'}{r.first ? <>, starting with <i>{r.first.item.title}</i></> : null}. Here's how it went.</Line>
        <Line o={0.6}>Tap to keep going.</Line>
      </>
    ),
  });
  out.push({
    bg: 'var(--bg)',
    fg: 'var(--block)',
    body: (
      <>
        <span className="eyebrow">What you finished</span>
        <div className="stack" style={{ gap: 10, marginTop: 14 }}>
          {MEDIA_TYPES.map((t) => (
            <div key={t} className="row" style={{ gap: 14 }}>
              <span className="display" style={{ fontSize: 48, lineHeight: 1, width: 96 }}><span style={{ borderBottom: `7px solid ${TYPE_META[t].color}` }}>{r.counts[t]}</span></span>
              <span style={{ fontSize: 18 }}>{t === 'tv' ? (r.counts[t] === 1 ? 'TV season' : 'TV seasons') : r.counts[t] === 1 ? TYPE_META[t].label.toLowerCase() : TYPE_META[t].plural.toLowerCase()}</span>
            </div>
          ))}
        </div>
      </>
    ),
  });
  const time: [string, string][] = [];
  if (r.pages) time.push([n(r.pages), 'pages read']);
  if (r.listenHours) time.push([n(r.listenHours), 'hours of audiobooks']);
  if (r.episodes) time.push([n(r.episodes), r.episodes === 1 ? 'episode' : 'episodes']);
  if (r.movieHours) time.push([n(r.movieHours), 'hours of movies']);
  if (r.gameHours) time.push([n(r.gameHours), 'hours played']);
  if (time.length)
    out.push({
      bg: 'var(--tv)',
      body: (
        <>
          <span className="eyebrow" style={{ color: 'inherit' }}>Where the time went</span>
          <div className="stack" style={{ gap: 18, marginTop: 16 }}>
            {time.map(([v, l]) => (
              <div key={l}>
                <Big size={72}>{v}</Big>
                <span style={{ fontSize: 17, opacity: 0.85 }}>{l}</span>
              </div>
            ))}
          </div>
        </>
      ),
    });
  const maxM = Math.max(1, ...r.months);
  out.push({
    bg: 'var(--book)',
    fg: 'var(--block)',
    body: (
      <>
        <span className="eyebrow" style={{ color: 'inherit' }}>Your rhythm</span>
        {r.busiest !== undefined && <><Big size={72}>{MONTHS[r.busiest]}</Big><Line>was your biggest month, with {r.months[r.busiest]} finished.</Line></>}
        <div className="row" style={{ alignItems: 'flex-end', gap: 4, height: 90, marginTop: 18 }} aria-hidden>
          {r.months.map((m, k) => <span key={k} style={{ flex: 1, height: `${Math.max(4, (m / maxM) * 100)}%`, background: k === r.busiest ? 'var(--block)' : 'rgba(38,48,127,.35)', borderRadius: 3 }} />)}
        </div>
        <div className="row" style={{ gap: 4, marginTop: 4 }}>{'JFMAMJJASOND'.split('').map((l, k) => <span key={k} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: 700 }}>{l}</span>)}</div>
        <Line>
          You showed up on <b>{n(r.activeDays)}</b> {r.activeDays === 1 ? 'day' : 'days'}
          {r.longest > 1 ? <>, with a longest streak of <b>{r.longest} days</b></> : null}.{r.weekday ? <> {r.weekday} were your busiest day.</> : null}
        </Line>
      </>
    ),
  });
  if (r.picks.length)
    out.push({
      bg: 'var(--movie)',
      body: (
        <>
          <span className="eyebrow" style={{ color: 'inherit' }}>Your top picks</span>
          <div className="stack" style={{ gap: 10, marginTop: 14 }}>
            {r.picks.map((e, k) => (
              <div key={e.id} className="row" style={{ gap: 12 }}>
                <span className="display" style={{ fontSize: 21, width: 20 }}>{k + 1}</span>
                <span style={{ borderRadius: 6, boxShadow: "0 0 0 2px rgba(255,255,255,.85)", display: "flex" }}><Cover item={e.item} w={40} h={58} /></span>
                <span className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
                  <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.item.title}{e.favorite ? ' ♥' : ''}</span>
                  <span style={{ fontSize: 12, opacity: 0.8 }}>{TYPE_META[e.item.type].label}{e.item.creator ? ` · ${e.item.creator}` : ''}</span>
                </span>
                {e.rating ? <Stars value={e.rating} size={14} /> : null}
              </div>
            ))}
          </div>
        </>
      ),
    });
  if (r.genres.length) {
    const gMax = Math.max(1, ...r.genres.map((g) => g.count));
    out.push({
      bg: 'var(--game)',
      body: (
        <>
          <span className="eyebrow" style={{ color: 'inherit' }}>Your genres</span>
          <Big size={64}>{r.genres[0].genre}</Big>
          <Line>led the way, with {r.genres[0].count} finished.</Line>
          <div className="stack" style={{ gap: 8, marginTop: 18 }}>
            {r.genres.map((g) => (
              <div key={g.genre} className="row" style={{ gap: 10 }}>
                <span style={{ width: 96, fontSize: 14 }}>{g.genre}</span>
                <span style={{ flex: 1, height: 12, borderRadius: 4, background: 'rgba(255,255,255,.2)' }}><span style={{ display: 'block', height: 12, borderRadius: 4, background: '#fff', width: `${(g.count / gMax) * 100}%` }} /></span>
                <span style={{ width: 22, textAlign: 'right', fontSize: 13, fontWeight: 700 }}>{g.count}</span>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }
  if (r.quests.length) {
    const hit = r.quests.filter((q) => q.hit).length;
    out.push({
      bg: 'var(--block)',
      body: (
        <>
          <span className="eyebrow" style={{ color: 'var(--lime)' }}>Quests</span>
          <Big size={72}>{hit} of {r.quests.length}</Big>
          <Line>{hit === r.quests.length ? 'Every quest complete. Clean sweep.' : hit ? 'quests complete.' : 'quests complete. There’s always next year.'}</Line>
          <div className="stack" style={{ gap: 10, marginTop: 18 }}>
            {r.quests.map((q) => (
              <div key={q.goal.id} className="row" style={{ gap: 10 }}>
                <span style={{ width: 22, height: 22, borderRadius: 999, background: q.hit ? 'var(--lime)' : 'var(--blockline)', color: 'var(--block)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>{q.hit ? '✓' : ''}</span>
                <span style={{ flex: 1, fontSize: 15 }}>{q.goal.title}</span>
                <span style={{ fontSize: 13, opacity: 0.7 }}>{n(Math.round(q.value))} / {n(q.goal.target)}</span>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }
  out.push({
    bg: 'var(--block)',
    body: (
      <>
        <span className="eyebrow" style={{ color: 'var(--blockmuted)' }}>Your {r.year} persona</span>
        <Big size={58}>{r.persona.title}</Big>
        <Line>{r.persona.text}</Line>
        <div className="row" style={{ gap: 10, marginTop: 22 }}>
          <span className="pill" style={{ background: 'var(--lime)', color: 'var(--block)', fontWeight: 700 }}>+{n(r.xp)} XP this year</span>
        </div>
      </>
    ),
  });
  out.push({
    bg: 'var(--bg)',
    fg: 'var(--block)',
    body: (
      <>
        <h2 className="h-display offset">Your {r.year},<br />in color.</h2>
        <div style={{ marginTop: 16 }}>
          <YearPoster year={r.year} colors={dayColors(lib, r.year)} markers={monthMarkers(lib, r.year)} />
        </div>
        <Line>{n(r.total)} finished. {r.year + 1}'s poster is blank and waiting.</Line>
      </>
    ),
  });
  out.push({ bg: 'var(--tv)', interactive: true, body: <LookingBack year={r.year} favorite={r.picks[0]?.item.title} /> });
  return [...out, ...ahead];
}
