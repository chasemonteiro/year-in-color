import { useEffect, useState } from 'react';
import { getSetting, setSetting } from '../db';
import { logProgress } from '../lib/actions';
import { bookProgressLabel } from '../lib/bookFormat';
import { dayColors, monthMarkers, finishedIn, join, levelInfo, streak, totalXP, xpPerUnitLabel, yearsWithData, reviewAvailable, type Library } from '../lib/stats';
import { YearPicker } from '../components/YearPicker';
import { Cover, Flame, Icon, toast } from '../components/ui';
import { Legend, YearPoster } from '../components/YearPoster';
import { TYPE_META } from '../types';
import type { Nav } from '../App';

export function Home({ lib, nav }: { lib: Library; nav: Nav }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const years = yearsWithData(lib);
  const xp = levelInfo(totalXP(lib));
  const st = streak(lib);
  const active = join(lib)
    .filter((e) => e.status === 'active')
    .sort((a, b) => (b.startedOn ?? '').localeCompare(a.startedOn ?? ''));
  const finished = finishedIn(lib, year).length;
  const markers = monthMarkers(lib, year);
  const [backupDue, setBackupDue] = useState(false);
  useEffect(() => {
    // A weekly, dismissable nudge. Settings can turn it off.
    Promise.all([getSetting('lastBackup'), getSetting('backupNudgeDismissed'), getSetting('backupReminder')]).then(([last, dismissed, on]) => {
      const week = 7 * 86400000;
      const ago = (v?: string) => (v ? Date.now() - new Date(v).getTime() : Infinity);
      setBackupDue(on !== 'off' && lib.entries.length >= 5 && ago(last) > week && ago(dismissed) > week);
    });
  }, [lib.entries.length]);

  const quest = active[0];
  const bump = async (e: (typeof active)[number]) => {
    if (e.item.type === 'tv') {
      await logProgress(e.id!, 1);
      toast(`Episode ${e.progress + 1} logged · +25 XP`);
      if (e.item.length && e.progress + 1 >= e.item.length) nav.finish(e.id!);
    } else if (e.item.type === 'movie') nav.finish(e.id!);
    else nav.entry(e.id!);
  };

  return (
    <div className="screen">
      <div className="between">
        <button className="row" onClick={() => nav.tab('quests')} style={{ border: 0, padding: '4px 12px 4px 4px', borderRadius: 999, background: 'var(--ink)', color: 'var(--bg)' }} aria-label={`Level ${xp.level}`}>
          <span style={{ width: 28, height: 28, borderRadius: 999, border: '2.5px solid var(--lime)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>{xp.level}</span>
          <span className="stack" style={{ gap: 3, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 11, fontWeight: 600 }}>Level {xp.level}</span>
            <span style={{ width: 70, height: 4, borderRadius: 999, background: '#3D392F', display: 'block' }}>
              <span style={{ width: `${xp.pct * 100}%`, height: 4, borderRadius: 999, background: 'var(--lime)', display: 'block' }} />
            </span>
          </span>
        </button>
        <div className="row">
          <span className="row pill" style={{ background: '#FDE3D3', color: '#9A3412', gap: 4 }}>
            <Flame /> {st.current}-day streak
          </span>
          <button onClick={() => nav.settings()} aria-label="Settings" style={{ border: 0, background: 'none', padding: 6, color: 'var(--muted)' }}>
            <Icon name="gear" />
          </button>
        </div>
      </div>

      <div className="between" style={{ marginTop: 14, alignItems: 'flex-end' }}>
        <h1 className="h-display">
          Your {year},<br />
          <span className="italic">in color.</span>
        </h1>
        <YearPicker years={years} value={year} onChange={setYear} />
      </div>
      {reviewAvailable(year) && (
        <button className="card row" onClick={() => nav.review(year)} style={{ marginTop: 12, width: '100%', border: 0, background: 'var(--ink)', color: 'var(--bg)', textAlign: 'left' }}>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>Your {year} in review is ready</span>
          <span className="pill" style={{ background: 'var(--lime)', color: '#17150F' }}>Play</span>
        </button>
      )}

      <div style={{ marginTop: 14 }}>
        <YearPoster year={year} colors={dayColors(lib, year)} markers={markers} />
      </div>
      <div style={{ marginTop: 10 }}>
        <Legend right={`${finished} finished`} monthNote={markers.some((m) => m.length > 0)} />
      </div>

      {backupDue && (
        <div className="card row" style={{ marginTop: 14, width: '100%', border: '1.5px dashed var(--muted)', background: 'transparent', padding: '10px 8px 10px 14px' }}>
          <button onClick={() => nav.settings()} className="row" style={{ flex: 1, border: 0, background: 'none', padding: 0, textAlign: 'left', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 13 }}>Weekly reminder: save a backup to Files or iCloud.</span>
            <span className="pill dark">Back up</span>
          </button>
          <button aria-label="Dismiss backup reminder" onClick={() => { setSetting('backupNudgeDismissed', new Date().toISOString()); setBackupDue(false); }} style={{ border: 0, background: 'none', padding: 6, color: 'var(--muted)' }}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      <div className="dark" style={{ marginTop: 14, padding: '12px 14px', borderRadius: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="stack" style={{ flex: 1, gap: 3 }}>
          <span className="eyebrow" style={{ color: 'var(--lime)' }}>{st.todayDone ? "Today's square is colored in" : "Daily quest · today's square is blank"}</span>
          <span className="serif" style={{ fontSize: 19, lineHeight: 1.15 }}>
            {st.todayDone ? (
              <>Nice. Your streak is at {st.current} {st.current === 1 ? 'day' : 'days'}. Keep going tomorrow.</>
            ) : quest ? (
              <>
                Log some <span className="italic">{quest.item.title}</span> to color it in{st.current ? ' and save your streak' : ' and start a streak'}.
              </>
            ) : (
              <>Add what you're reading, watching or playing to start coloring in your year.</>
            )}
          </span>
        </div>
        {!st.todayDone && <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--lime)', whiteSpace: 'nowrap' }}>+XP</span>}
      </div>

      <div className="between" style={{ marginTop: 20 }}>
        <h2 className="h2">In progress</h2>
        <span className="muted" style={{ fontSize: 12 }}>{active.length} open</span>
      </div>
      <div className="stack" style={{ marginTop: 8 }}>
        {active.length === 0 && (
          <button className="empty" onClick={nav.add} style={{ background: 'none' }}>
            Nothing in progress. Tap to add a book, show, movie or game.
          </button>
        )}
        {active.map((e) => {
          const m = TYPE_META[e.item.type];
          const prog =
            e.item.type === 'book'
              ? bookProgressLabel(e, e.item)
              : e.item.type === 'tv'
                ? `Ep ${e.progress}${e.item.length ? ` of ${e.item.length}` : ''}`
                : e.item.type === 'game'
                  ? `${e.progress} h`
                  : 'Not watched yet';
          return (
            <div key={e.id} className="list-item">
              <button onClick={() => nav.entry(e.id!)} className="row" style={{ flex: 1, minWidth: 0, border: 0, background: 'none', padding: 0, textAlign: 'left', gap: 10 }}>
                <Cover item={e.item} w={34} h={48} />
                <span className="stack" style={{ gap: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {e.item.title}
                    {e.item.season ? ` S${e.item.season}` : ''}
                  </span>
                  <span className="muted" style={{ fontSize: 11 }}>
                    {m.label} · {prog}{e.item.type === 'book' ? '' : ` · ${xpPerUnitLabel(e.item.type)}`}
                  </span>
                </span>
              </button>
              <button className="btn small" onClick={() => bump(e)}>
                {m.bump}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
