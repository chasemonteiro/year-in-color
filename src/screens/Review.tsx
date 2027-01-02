import { useState } from 'react';
import { dayColors, finishDays, hasTime, monthMarkers, yearReview, type Library } from '../lib/stats';
import { BadgeList, Big, Line, PickRow, Story, TimeSpent, type Slide } from '../components/Story';
import { badgesIn } from '../lib/quests';
import { YearPoster } from '../components/YearPoster';
import { LookingAhead, LookingBack } from './YearAhead';
import { GoalForm } from './Quests';
import { MEDIA_TYPES, MONTHS, TYPE_META } from '../types';

const n = (x: number) => x.toLocaleString();

/** Tap-through story of a year, ending with a look back and next year's goals. */
export function Review({ lib, year, onClose }: { lib: Library; year: number; onClose: () => void }) {
  const [addingGoal, setAddingGoal] = useState(false);
  const slides = buildSlides(lib, yearReview(lib, year), () => setAddingGoal(true));
  return (
    <Story title={`${year} in review`} slides={slides} doneLabel={`Onward to ${year + 1}`} keysOff={addingGoal} onClose={onClose}>
      {addingGoal && <GoalForm goal={null} year={year + 1} onClose={() => setAddingGoal(false)} />}
    </Story>
  );
}

function buildSlides(lib: Library, r: ReturnType<typeof yearReview>, onCustomGoal: () => void): Slide[] {
  const out: Slide[] = [];
  const badges = badgesIn(lib, String(r.year));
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
  if (hasTime(r.time)) out.push({ bg: 'var(--tv)', body: <TimeSpent time={r.time} /> });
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
            {r.picks.map((e, k) => <PickRow key={e.id} e={e} rank={k + 1} />)}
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
  if (badges.length)
    out.push({
      bg: 'var(--bg)',
      fg: 'var(--block)',
      interactive: badges.length > 6,
      body: <BadgeList title="Your badges" badges={badges} />,
    });
  if (r.goals.length) {
    const hit = r.goals.filter((q) => q.hit).length;
    out.push({
      bg: 'var(--block)',
      body: (
        <>
          <span className="eyebrow" style={{ color: 'var(--lime)' }}>Goals</span>
          <Big size={72}>{hit} of {r.goals.length}</Big>
          <Line>{hit === r.goals.length ? 'Every goal met. Clean sweep.' : hit ? 'goals met.' : 'goals met. There’s always next year.'}</Line>
          <div className="stack" style={{ gap: 10, marginTop: 18 }}>
            {r.goals.map((q) => (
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
          <YearPoster year={r.year} colors={dayColors(lib, r.year)} finishes={finishDays(lib, r.year)} markers={monthMarkers(lib, r.year)} />
        </div>
        <Line>{n(r.total)} finished. {r.year + 1}'s poster is blank and waiting.</Line>
      </>
    ),
  });
  out.push({ bg: 'var(--tv)', interactive: true, body: <LookingBack year={r.year} favorite={r.picks[0]?.item.title} /> });
  return [...out, ...ahead];
}
