import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { GOAL_STEP, addGoal, goalIdeas, goalTitle, sameKind, stepGoal } from '../lib/goals';
import type { Library } from '../lib/stats';
import type { Goal, Reflection } from '../types';

/** Review slide: a couple of lines about the year that was. Saves as you type. */
export function LookingBack({ year, favorite }: { year: number; favorite?: string }) {
  const [r, setR] = useState<Reflection | null>(null);
  const before = useLiveQuery(() => db.reflections.get(year - 1), [year]);
  useEffect(() => {
    let live = true;
    db.reflections.get(year).then((saved) => live && setR(saved ?? { year, highlight: '', intention: '' }));
    return () => { live = false; };
  }, [year]);
  const change = (patch: Partial<Reflection>) => {
    if (!r) return;
    const next = { ...r, ...patch };
    setR(next);
    if (next.highlight.trim() || next.intention.trim()) db.reflections.put(next);
    else db.reflections.delete(year);
  };
  return (
    <>
      <span className="eyebrow" style={{ color: 'inherit' }}>Looking back</span>
      <h2 className="display" style={{ fontSize: 33, lineHeight: 0.95, marginTop: 6 }}>Before you go…</h2>
      {before?.intention && <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.4, opacity: 0.85 }}>A year ago you wanted: <i>{before.intention}</i></p>}
      {r && (
        <div className="stack" style={{ gap: 18, marginTop: 20 }}>
          <label className="field" style={{ fontSize: 16 }}>
            What will you remember from {year}?
            <textarea className="input" rows={3} maxLength={400} style={{ color: 'var(--block)', fontWeight: 400 }} placeholder={favorite ? `Maybe ${favorite}?` : 'A favorite, a surprise, a late night…'} value={r.highlight} onChange={(e) => change({ highlight: e.target.value })} />
          </label>
          <label className="field" style={{ fontSize: 16 }}>
            What do you want more of in {year + 1}?
            <textarea className="input" rows={2} maxLength={200} style={{ color: 'var(--block)', fontWeight: 400 }} placeholder="Longer books, fewer half-watched shows…" value={r.intention} onChange={(e) => change({ intention: e.target.value })} />
          </label>
        </div>
      )}
      <p style={{ margin: '14px 0 0', fontSize: 13, opacity: 0.75 }}>Optional. Saved on your phone as you type.</p>
    </>
  );
}

/** Review slide: pick next year's goals. They are ordinary yearly goals, saved the moment you tap. */
export function LookingAhead({ lib, year, onCustom }: { lib: Library; year: number; onCustom: () => void }) {
  const next = year + 1;
  const goals = lib.goals.filter((g) => g.year === next);
  const ideas = goalIdeas(lib, year);
  const used = new Set<number>();
  const rows = ideas.map((idea) => {
    const goal = goals.find((g) => sameKind(g, idea));
    if (goal) used.add(goal.id!);
    return { key: `${idea.metric}-${idea.mediaType}`, goal, idea };
  });
  const extras = goals.filter((g) => !used.has(g.id!));
  return (
    <>
      <span className="eyebrow" style={{ color: 'var(--lime)' }}>Looking ahead</span>
      <h2 className="display" style={{ fontSize: 33, lineHeight: 0.95, marginTop: 6 }}>Goals for {next}</h2>
      <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.4, opacity: 0.8 }}>Tap the ones you want. You can change them any time.</p>
      <div className="stack" style={{ gap: 8, marginTop: 18 }}>
        {rows.map(({ key, goal, idea }) => (
          <GoalRow
            key={key}
            goal={goal}
            title={goal?.title ?? goalTitle(idea.metric, idea.mediaType, idea.target)}
            note={idea.metric === 'months' ? `${idea.actual} of 12 months in ${year}` : `${idea.actual.toLocaleString()} in ${year}`}
            onToggle={() => (goal ? db.goals.delete(goal.id!) : addGoal(next, idea))}
          />
        ))}
        {extras.map((g) => <GoalRow key={g.id} goal={g} title={g.title} onToggle={() => db.goals.delete(g.id!)} />)}
        <button onClick={onCustom} style={{ minHeight: 48, borderRadius: 14, border: '1.5px dashed var(--blockline)', background: 'none', color: 'inherit', fontSize: 14, fontWeight: 600 }}>+ Something else</button>
      </div>
    </>
  );
}

function GoalRow({ goal, title, note, onToggle }: { goal?: Goal; title: string; note?: string; onToggle: () => void }) {
  const step = goal ? GOAL_STEP[goal.metric] : 0;
  const stepper = { width: 40, height: 44, border: 0, background: 'none', color: 'var(--lime)', fontSize: 24, lineHeight: 1 } as const;
  return (
    <div className="row" style={{ gap: 0, minHeight: 60, borderRadius: 14, background: 'var(--dark2)', border: `1.5px solid ${goal ? 'var(--lime)' : 'transparent'}` }}>
      <button onClick={onToggle} aria-pressed={!!goal} className="row" style={{ flex: 1, minWidth: 0, minHeight: 56, gap: 12, padding: '8px 4px 8px 12px', border: 0, background: 'none', color: 'inherit', textAlign: 'left' }}>
        <span aria-hidden style={{ width: 24, height: 24, flexShrink: 0, borderRadius: 999, background: goal ? 'var(--lime)' : 'none', border: goal ? 0 : '1.5px solid var(--blockmuted)', color: 'var(--block)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 800 }}>{goal ? '✓' : ''}</span>
        <span className="stack" style={{ gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{title}</span>
          {note && <span style={{ fontSize: 12, color: 'var(--blockmuted)' }}>{note}</span>}
        </span>
      </button>
      {goal && step > 0 && (
        <span className="row" style={{ gap: 0, paddingRight: 4 }}>
          <button style={{ ...stepper, opacity: goal.target <= step ? 0.35 : 1 }} disabled={goal.target <= step} aria-label={`Lower target: ${title}`} onClick={() => stepGoal(goal.id!, -1)}>−</button>
          <button style={stepper} aria-label={`Raise target: ${title}`} onClick={() => stepGoal(goal.id!, 1)}>+</button>
        </span>
      )}
    </div>
  );
}
