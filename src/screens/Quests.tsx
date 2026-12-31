import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, fmtFinish } from '../db';
import { YearPicker } from '../components/YearPicker';
import { badgeName, earnedBadges, openQuests, SLOT_LABEL, type QuestText } from '../lib/quests';
import { yearsWithData, goalPace, type Library } from '../lib/stats';
import { goalTitle } from '../lib/goals';
import { BadgeArt } from '../components/BadgeArt';
import { swapWithUndo } from '../lib/actions';
import { Icon, toast } from '../components/ui';
import { Sheet } from '../components/Sheet';
import type { Nav } from '../App';
import { MEDIA_TYPES, MONTHS, TYPE_META, type Goal, type GoalMetric, type MediaType, type Quest } from '../types';

export function Quests({ lib, nav }: { lib: Library; nav: Nav }) {
  const [all, setAll] = useState(false);
  return all ? <AllBadges lib={lib} nav={nav} onBack={() => setAll(false)} /> : <Board lib={lib} nav={nav} onBadges={() => setAll(true)} />;
}

function Board({ lib, nav, onBadges }: { lib: Library; nav: Nav; onBadges: () => void }) {
  const quests = openQuests(lib);
  const earned = earnedBadges(lib);
  return (
    <div className="screen">
      <h1 className="display offset" style={{ fontSize: 34, lineHeight: 1 }}>Three to chase</h1>
      <div className="stack" style={{ marginTop: 16, gap: 10 }}>
        {quests.map(({ quest, text, canSwap }) => <QuestCard key={quest.id} quest={quest} text={text} canSwap={canSwap} nav={nav} />)}
      </div>
      <Goals lib={lib} />
      <div className="between" style={{ marginTop: 26 }}>
        <h2 className="h2">Badges</h2>
        {earned.length > 0 && <button className="plain" style={{ minHeight: 44, fontSize: 13, fontWeight: 700, textDecoration: 'underline' }} onClick={onBadges}>See all {earned.length}</button>}
      </div>
      {earned.length === 0 && <p className="muted" style={{ fontSize: 14, margin: '6px 0 0' }}>Clear a quest and its badge lands here.</p>}
      {earned.length > 0 && (
        <button className="plain row" aria-label="See all badges" onClick={onBadges} style={{ width: '100%', gap: 10, marginTop: 4 }}>
          {earned.slice(0, 5).map((q) => <BadgeArt key={q.id} kind={q.kind} size={58} />)}
        </button>
      )}
    </div>
  );
}

function QuestCard({ quest, text, canSwap, nav }: { quest: Quest; text: QuestText; canSwap: boolean; nav: Nav }) {
  const swap = async () => {
    const { undo } = await swapWithUndo(quest.id!);
    if (undo) toast('Quest swapped', undo);
  };
  const body = (
    <>
      <BadgeArt kind={quest.kind} />
      <span className="stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
        <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>{SLOT_LABEL[quest.slot!]}</span>
        <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.2 }}>{text.title}</span>
        <span className="muted" style={{ fontSize: 13 }}>{text.note}</span>
        {text.pct !== undefined && <span className="bar" style={{ marginTop: 6 }}><span style={{ width: `${Math.min(1, text.pct) * 100}%`, background: 'var(--ink)' }} /></span>}
      </span>
    </>
  );
  const inner = { flex: 1, minWidth: 0, gap: 12, padding: '14px 0 14px 14px', textAlign: 'left', alignItems: 'flex-start' } as const;
  return (
    <div className="card row" style={{ padding: 0, gap: 0, alignItems: 'flex-start' }}>
      {text.open === undefined ? <div className="row" style={inner}>{body}</div> : <button className="plain row" style={inner} onClick={() => nav.entry(text.open!)}>{body}</button>}
      <span style={{ width: 48, flexShrink: 0, padding: 2 }}>
        {canSwap && <button className="plain" aria-label={`Swap quest: ${text.title}`} onClick={swap} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon name="swap" size={20} /></button>}
      </span>
    </div>
  );
}

function AllBadges({ lib, nav, onBack }: { lib: Library; nav: Nav; onBack: () => void }) {
  const earned = earnedBadges(lib);
  const months = [...new Set(earned.map((q) => q.clearedOn!.slice(0, 7)))];
  const thisYear = String(new Date().getFullYear());
  return (
    <div className="screen">
      <button className="plain row" style={{ gap: 4, minHeight: 44, marginLeft: -6, fontSize: 14, fontWeight: 600 }} onClick={onBack}><Icon name="back" size={20} />Quests</button>
      <h1 className="display offset" style={{ fontSize: 34, lineHeight: 1 }}>{earned.length} {earned.length === 1 ? 'badge' : 'badges'}</h1>
      {months.map((m) => (
        <section key={m} style={{ marginTop: 20 }}>
          <h2 className="h2">{MONTHS[Number(m.slice(5)) - 1]}{m.startsWith(thisYear) ? '' : ` ${m.slice(0, 4)}`}</h2>
          {earned.filter((q) => q.clearedOn!.startsWith(m)).map((q, i) => (
            <button key={q.id} className="plain row" disabled={!lib.entries.some((e) => e.id === q.earnedBy)} onClick={() => nav.entry(q.earnedBy!)} style={{ width: '100%', gap: 12, padding: '11px 0', textAlign: 'left', borderTop: i ? '1.5px solid var(--line)' : 0, color: 'inherit' }}>
              <BadgeArt kind={q.kind} size={54} />
              <span className="stack" style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2 }}>{badgeName(q.kind)}</span>
                <span className="muted" style={{ fontSize: 13, lineHeight: 1.35 }}>{q.earned}</span>
              </span>
              <span className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{fmtFinish(q.clearedOn)}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

function Goals({ lib }: { lib: Library }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  // Next year shows up here once it has goals (set at the end of the year in review).
  const upcoming = [...new Set(lib.goals.map((g) => g.year))].filter((y) => y > thisYear).sort((a, b) => b - a);
  const years = [...upcoming, ...yearsWithData(lib)];
  const intention = useLiveQuery(() => db.reflections.get(year - 1), [year])?.intention;
  const lastYearGoals = lib.goals.filter((g) => g.year === year - 1);
  const goals = lib.goals.filter((g) => g.year === year);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  return (
    <>
      <div className="between" style={{ marginTop: 26, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 8, flexShrink: 0 }}>
          <h2 className="h2">All year</h2>
          <YearPicker years={years} value={year} onChange={setYear} />
        </div>
        {year >= thisYear && <button className="btn small" onClick={() => setAdding(true)}>+ Goal</button>}
      </div>
      {intention && <p className="display italic" style={{ fontSize: 14, lineHeight: 1.25, margin: '6px 0 0' }}>More of: {intention}</p>}
      <div className="stack" style={{ marginTop: 8, gap: 2 }}>
        {goals.length === 0 && year === thisYear && lastYearGoals.length > 0 && (
          <button className="btn solid block" onClick={() => db.goals.bulkAdd(lastYearGoals.map(({ id: _id, ...g }) => ({ ...g, year })))}>
            Bring back your {year - 1} goals ({lastYearGoals.length})
          </button>
        )}
        {goals.length === 0 && year < thisYear && <div className="empty">No goals were set in {year}.</div>}
        {goals.length === 0 && year >= thisYear && <button className="empty" style={{ background: 'none', marginTop: 6 }} onClick={() => setAdding(true)}>Set a goal for the year, like 24 books or 50 movies.</button>}
        {goals.map((g) => {
          const pace = goalPace(lib, g);
          const color = g.mediaType === 'all' ? 'var(--ink)' : TYPE_META[g.mediaType].color;
          const started = g.year <= thisYear;
          return (
            <button key={g.id} className="plain stack" style={{ gap: 6, padding: '8px 0', textAlign: 'left' }} onClick={() => setEditing(g)}>
              <span className="between">
                <span style={{ fontSize: 15, fontWeight: 600 }}>{g.title}</span>
                <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{started ? `${Math.round(pace.value).toLocaleString()} of ${g.target.toLocaleString()}` : pace.label}</span>
              </span>
              <span style={{ display: 'block', position: 'relative' }}>
                <span className="bar" style={{ display: 'block' }}><span style={{ width: `${pace.pct * 100}%`, background: color }} /></span>
                {pace.status !== 'done' && started && <span style={{ position: 'absolute', top: -4, left: `min(${pace.frac * 100}%, calc(100% - 2px))`, width: 2, height: 16, background: 'var(--ink)' }} />}
              </span>
              <span className="between muted" style={{ fontSize: 12 }}>
                <span>{started ? pace.label : ''}</span>
                <span>{pace.note}</span>
              </span>
            </button>
          );
        })}
      </div>
      {(adding || editing) && <GoalForm goal={editing} year={year} onClose={() => { setAdding(false); setEditing(null); }} />}
    </>
  );
}

const METRICS: { m: GoalMetric; label: string; types: (MediaType | 'all')[] }[] = [
  { m: 'count', label: 'Finish', types: ['all', ...MEDIA_TYPES] },
  { m: 'pages', label: 'Pages read', types: ['book', 'comic'] },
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
    <Sheet onClose={onClose} label="Goal" dismissable={false}>
      <h2 className="h2">{goal ? 'Edit goal' : 'New goal'}</h2>
      <div className="stack" style={{ gap: 14, marginTop: 12 }}>
        <div className="chips">{METRICS.map((x) => <button key={x.m} className={`chip ${metric === x.m ? 'on' : ''}`} onClick={() => setMetric(x.m)}>{x.label}</button>)}</div>
        {allowed.length > 1 && <div className="chips">{allowed.map((x) => <button key={x} className={`chip ${t === x ? 'on' : ''}`} onClick={() => setType(x)}>{x === 'all' ? 'Anything' : TYPE_META[x].plural}</button>)}</div>}
        {metric !== 'months' && <label className="field">Target for {year}<input className="input" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} /></label>}
        <p className="display" style={{ fontSize: 17, margin: 0 }}>{title}</p>
        <button className="btn solid block" disabled={metric !== 'months' && !(n > 0)} onClick={save}>Save goal</button>
        {goal?.id && <button className="btn block" style={{ border: 0 }} onClick={() => db.goals.delete(goal.id!).then(onClose)}>Delete goal</button>}
      </div>
    </Sheet>
  );
}
