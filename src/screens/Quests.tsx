import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { YearPicker } from '../components/YearPicker';
import { yearsWithData, badges, finishedIn, goalPace, levelInfo, persona, totalXP, type Library } from '../lib/stats';
import { goalTitle } from '../lib/goals';
import { Sheet } from '../components/ui';
import { MEDIA_TYPES, TYPE_META, type Goal, type GoalMetric, type MediaType } from '../types';

const STATUS_STYLE = {
  ahead: { background: 'var(--line)', color: 'var(--ink)' },
  on: { background: 'var(--line)', color: 'var(--ink)' },
  behind: { background: 'var(--warn)', color: 'var(--ink)' },
  done: { background: 'var(--block)', color: 'var(--lime)' },
};

export function Quests({ lib }: { lib: Library }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  // Next year shows up here once it has goals (set at the end of the year in review).
  const upcoming = [...new Set(lib.goals.map((g) => g.year))].filter((y) => y > thisYear).sort((a, b) => b - a);
  const years = [...upcoming, ...yearsWithData(lib)];
  const intention = useLiveQuery(() => db.reflections.get(year - 1), [year])?.intention;
  const lastYearGoals = lib.goals.filter((g) => g.year === year - 1);
  const lvl = levelInfo(totalXP(lib));
  const p = persona(finishedIn(lib, year));
  const goals = lib.goals.filter((g) => g.year === year);
  const bs = badges(lib);
  const earned = bs.filter((b) => b.progress >= 1);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);

  return (
    <div className="screen">
      <div className="dark row" style={{ padding: 16, borderRadius: 20, gap: 14 }}>
        <div style={{ width: 60, height: 60, borderRadius: 999, border: '4px solid var(--lime)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800, flexShrink: 0 }}>{lvl.level}</div>
        <div className="stack" style={{ flex: 1, gap: 4 }}>
          <span className="eyebrow" style={{ color: 'var(--blockmuted)' }}>Level {lvl.level} · your title</span>
          <h1 className="display" style={{ fontSize: 20, lineHeight: 1 }}>{p.title}</h1>
          <div className="bar" style={{ background: 'var(--blockline)' }}><span style={{ width: `${lvl.pct * 100}%`, background: 'var(--lime)' }} /></div>
          <span style={{ fontSize: 11, color: 'var(--blockmuted)' }}>{lvl.xp.toLocaleString()} XP · {lvl.toNext.toLocaleString()} to level {lvl.level + 1}</span>
        </div>
      </div>

      <div className="between" style={{ marginTop: 20, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 8, flexShrink: 0 }}>
          <h2 className="h2">{year} quests</h2>
          <YearPicker years={years} value={year} onChange={setYear} />
        </div>
        {year >= thisYear && <button className="btn small" onClick={() => setAdding(true)}>+ New quest</button>}
      </div>
      {intention && <p className="display italic" style={{ fontSize: 14, lineHeight: 1.25, margin: '6px 0 0' }}>More of: {intention}</p>}
      <div className="stack" style={{ marginTop: 10 }}>
        {goals.length === 0 && year === thisYear && lastYearGoals.length > 0 && (
          <button className="btn solid block" onClick={() => db.goals.bulkAdd(lastYearGoals.map(({ id: _id, ...g }) => ({ ...g, year })))}>
            Bring back your {year - 1} quests ({lastYearGoals.length})
          </button>
        )}
        {goals.length === 0 && year < thisYear && <div className="empty">No quests were set in {year}.</div>}
        {goals.length === 0 && year >= thisYear && <button className="empty" style={{ background: 'none' }} onClick={() => setAdding(true)}>Set a goal for the year, like 24 books or 50 movies.</button>}
        {goals.map((g) => {
          const pace = goalPace(lib, g);
          const color = g.mediaType === 'all' ? 'var(--ink)' : TYPE_META[g.mediaType].color;
          const cells = Math.min(g.target, 30);
          const filled = Math.round(pace.pct * cells);
          return (
            <button key={g.id} className="card stack" style={{ gap: 8, border: 0, textAlign: 'left' }} onClick={() => setEditing(g)}>
              <div className="between">
                <span style={{ fontSize: 15, fontWeight: 600 }}>{g.title}</span>
                <span className="pill" style={{ ...STATUS_STYLE[pace.status], fontSize: 11, padding: '3px 9px' }}>{pace.label}</span>
              </div>
              <div style={{ display: 'flex', gap: 2, position: 'relative' }}>
                {Array.from({ length: cells }, (_, i) => <span key={i} style={{ flex: 1, height: 14, borderRadius: 999, background: i < filled ? color : 'var(--line)' }} />)}
                {pace.status !== 'done' && <span style={{ position: 'absolute', top: -4, left: `${pace.frac * 100}%`, width: 2, height: 22, background: 'var(--ink)' }} />}
              </div>
              <div className="between muted" style={{ fontSize: 11 }}>
                <span>{Math.round(pace.value).toLocaleString()} of {g.target.toLocaleString()}</span>
                <span>{pace.note}</span>
              </div>
            </button>
          );
        })}
        {goals.length > 0 && <p className="muted row" style={{ fontSize: 11, margin: 0 }}><span style={{ width: 2, height: 12, background: 'var(--ink)' }} /> where an even pace puts you today</p>}
      </div>

      <div className="between" style={{ marginTop: 22 }}>
        <h2 className="h2">Badges</h2>
        <span className="muted" style={{ fontSize: 12 }}>{earned.length} of {bs.length}</span>
      </div>
      <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '22px 10px' }}>
        {[...bs].sort((a, b) => b.progress - a.progress).map((b) => {
          const on = b.progress >= 1;
          return (
            <div key={b.id} className="stack" style={{ alignItems: 'center', gap: 12, opacity: on ? 1 : 0.55 }}>
              <div className="badge" style={{ background: on ? b.color : 'var(--line)' }}>
                <span style={{ color: on ? (b.color === 'var(--book)' ? 'var(--onbook)' : b.color === 'var(--block)' ? 'var(--lime)' : 'var(--on)') : 'var(--muted)' }}>{b.short}</span>
              </div>
              <div className="stack" style={{ gap: 1, alignItems: 'center' }}>
                <span style={{ fontSize: 10, fontWeight: 700, textAlign: 'center', lineHeight: 1.15 }}>{b.name}</span>
                <span className="muted" style={{ fontSize: 9, textAlign: 'center', lineHeight: 1.2 }}>{on ? b.desc : `${Math.round(b.progress * 100)}% · ${b.desc}`}</span>
              </div>
            </div>
          );
        })}
      </div>
      {(adding || editing) && <GoalForm goal={editing} year={year} onClose={() => { setAdding(false); setEditing(null); }} />}
    </div>
  );
}

const METRICS: { m: GoalMetric; label: string; types: (MediaType | 'all')[] }[] = [
  { m: 'count', label: 'Finish', types: ['all', ...MEDIA_TYPES] },
  { m: 'pages', label: 'Pages read', types: ['book'] },
  { m: 'episodes', label: 'Episodes watched', types: ['tv'] },
  { m: 'hours', label: 'Hours played', types: ['game'] },
  { m: 'months', label: 'Finish one every month', types: ['all', ...MEDIA_TYPES] },
];

export function GoalForm({ goal, year, onClose }: { goal: Goal | null; year: number; onClose: () => void }) {
  const [metric, setMetric] = useState<GoalMetric>(goal?.metric ?? 'count');
  const [type, setType] = useState<MediaType | 'all'>(goal?.mediaType ?? 'book');
  const [target, setTarget] = useState(String(goal?.target ?? (metric === 'months' ? 12 : 24)));
  const allowed = METRICS.find((x) => x.m === metric)!.types;
  const t = allowed.includes(type) ? type : allowed[0];
  const n = Number(target);
  const title = goalTitle(metric, t, n);
  const save = async () => {
    const g: Goal = { year, metric, mediaType: t, target: metric === 'months' ? 12 : n, title };
    if (goal?.id) await db.goals.update(goal.id, g);
    else await db.goals.add(g);
    onClose();
  };
  return (
    <Sheet onClose={onClose} label="Quest" dismissable={false}>
      <h2 className="h2">{goal ? 'Edit quest' : 'New quest'}</h2>
      <div className="stack" style={{ gap: 14, marginTop: 12 }}>
        <div className="chips">{METRICS.map((x) => <button key={x.m} className={`chip ${metric === x.m ? 'on' : ''}`} onClick={() => setMetric(x.m)}>{x.label}</button>)}</div>
        {allowed.length > 1 && <div className="chips">{allowed.map((x) => <button key={x} className={`chip ${t === x ? 'on' : ''}`} onClick={() => setType(x)}>{x === 'all' ? 'Anything' : TYPE_META[x].plural}</button>)}</div>}
        {metric !== 'months' && <label className="field">Target for {year}<input className="input" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} /></label>}
        <p className="display" style={{ fontSize: 17, margin: 0 }}>{title}</p>
        <button className="btn solid block" disabled={metric !== 'months' && !(n > 0)} onClick={save}>Save quest</button>
        {goal?.id && <button className="btn block" style={{ border: 0 }} onClick={() => db.goals.delete(goal.id!).then(onClose)}>Delete quest</button>}
      </div>
    </Sheet>
  );
}
