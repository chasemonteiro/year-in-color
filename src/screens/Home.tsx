import { useEffect, useState } from 'react';
import { getSetting, setSetting } from '../db';
import { logWithUndo } from '../lib/actions';
import { bookProgressLabel } from '../lib/bookFormat';
import { dayColors, finishDays, monthMarkers, finishedIn, join, streak, yearsWithData, reviewAvailable, type Library } from '../lib/stats';
import { earnedBadges } from '../lib/quests';
import { BadgeArt } from '../components/BadgeArt';
import { dueRecap, hasRecap, monthName } from '../lib/recap';
import { YearPicker } from '../components/YearPicker';
import { Cover, Flame, Icon, toast } from '../components/ui';
import { DayScrubber } from '../components/DayScrubber';
import { Legend, YearPoster } from '../components/YearPoster';
import { TYPE_META, isReading, noCounts } from '../types';
import type { Nav } from '../App';

export function Home({ lib, nav }: { lib: Library; nav: Nav }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const years = yearsWithData(lib);
  const earned = earnedBadges(lib);
  const st = streak(lib);
  const active = join(lib)
    .filter((e) => e.status === 'active')
    .sort((a, b) => (b.startedOn ?? '').localeCompare(a.startedOn ?? ''));
  const counts = noCounts();
  for (const e of finishedIn(lib, year)) counts[e.item.type]++;
  const markers = monthMarkers(lib, year);
  const colors = dayColors(lib, year);
  const finishes = finishDays(lib, year);
  const recap = dueRecap();
  const [backupDue, setBackupDue] = useState(false);
  useEffect(() => {
    // A weekly, dismissable nudge. Settings can turn it off.
    Promise.all([getSetting('lastBackup'), getSetting('backupNudgeDismissed'), getSetting('backupReminder')]).then(([last, dismissed, on]) => {
      const week = 7 * 86400000;
      const ago = (v?: string) => (v ? Date.now() - new Date(v).getTime() : Infinity);
      setBackupDue(on !== 'off' && lib.entries.length >= 5 && ago(last) > week && ago(dismissed) > week);
    });
  }, [lib.entries.length]);

  const bump = async (e: (typeof active)[number]) => {
    if (e.item.type === 'tv') {
      const { entry, undo } = await logWithUndo(e.id!, 1);
      if (!entry) return;
      toast(`Episode ${entry.progress} logged`, undo && (() => undo().then(() => nav.unfinish(e.id!))));
      if (e.item.length && entry.progress >= e.item.length) nav.finish(e.id!);
    } else if (e.item.type === 'movie') nav.finish(e.id!);
    else nav.entry(e.id!);
  };

  return (
    <div className="screen">
      <div className="between" style={{ fontSize: 14, fontWeight: 600 }}>
        <button className="row plain" onClick={() => nav.tab('quests')} style={{ minHeight: 44 }}>
          {earned[0] ? <BadgeArt kind={earned[0].kind} size={34} /> : <Icon name="quests" />}
          {earned.length ? `${earned.length} ${earned.length === 1 ? 'badge' : 'badges'}` : 'Quests'}
        </button>
        <div className="row">
          {st.current > 0 && <span className="row" style={{ gap: 4 }}><Flame /> {st.current}-day streak</span>}
          <button className="plain" onClick={() => nav.settings()} aria-label="Settings" style={{ width: 44, height: 44, marginRight: -10, display: 'grid', placeItems: 'center' }}>
            <Icon name="gear" />
          </button>
        </div>
      </div>

      <div className="between" style={{ marginTop: 8, alignItems: 'flex-end' }}>
        <h1 className="h-display offset">
          Your {year},<br />
          in color.
        </h1>
        <YearPicker years={years} value={year} onChange={setYear} />
      </div>
      {reviewAvailable(year) && (
        <button className="card row" onClick={() => nav.review(year)} style={{ marginTop: 12, width: '100%', border: 0, background: 'var(--ink)', color: 'var(--bg)', textAlign: 'left' }}>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>Your {year} in review is ready</span>
          <span className="pill" style={{ background: 'var(--lime)', color: 'var(--ink)' }}>Play</span>
        </button>
      )}

      {year === thisYear && recap && hasRecap(lib, recap) && (
        <button className="card row" onClick={() => nav.recap(recap)} style={{ marginTop: 12, width: '100%', textAlign: 'left' }}>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>Your {monthName(recap)} recap is ready</span>
          <span className="pill dark">Play</span>
        </button>
      )}

      <div style={{ marginTop: 14 }}>
        <DayScrubber key={year} lib={lib} year={year} colors={colors} onOpen={nav.entry}>
          <YearPoster year={year} colors={colors} finishes={finishes} markers={markers} popToday />
        </DayScrubber>
      </div>
      <div style={{ marginTop: 14 }}>
        <Legend counts={counts} finishNote={finishes.size > 0} monthNote={markers.some((m) => m.length > 0)} />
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

      <div className="between" style={{ marginTop: 24 }}>
        <h2 className="h2">In progress</h2>
        {active.length > 0 && <span className="muted" style={{ fontSize: 13 }}>{st.todayDone ? 'Logged today' : st.current ? `Log today for day ${st.current + 1}` : 'Log today to start a streak'}</span>}
      </div>
      <div className="stack" style={{ marginTop: 10, gap: 10 }}>
        {active.length === 0 && (
          <button className="empty" onClick={nav.add} style={{ background: 'none' }}>
            Nothing in progress. Tap to add a book, comic, show, movie or game.
          </button>
        )}
        {active.map((e) => {
          const m = TYPE_META[e.item.type];
          const prog =
            isReading(e.item.type)
              ? bookProgressLabel(e, e.item)
              : e.item.type === 'tv'
                ? `Episode ${e.progress}${e.item.length ? ` of ${e.item.length}` : ''}`
                : e.item.type === 'game'
                  ? `${e.progress} ${e.progress === 1 ? 'hour' : 'hours'} in`
                  : 'Not watched yet';
          // Game length is only an estimate, so games don't get a bar.
          const pct = isReading(e.item.type) ? e.progress : e.item.type === 'tv' && e.item.length ? (e.progress / e.item.length) * 100 : undefined;
          return (
            <div key={e.id} className="list-item" style={{ gap: 12, padding: 10 }}>
              <button onClick={() => nav.entry(e.id!)} className="row plain" style={{ flex: 1, minWidth: 0, textAlign: 'left', gap: 12 }}>
                <Cover item={e.item} w={52} h={74} />
                <span className="stack" style={{ gap: 3, minWidth: 0, flex: 1 }}>
                  <span style={{ fontSize: 16, fontWeight: 650, lineHeight: 1.2 }}>
                    {e.item.title}
                    {e.item.season ? ` S${e.item.season}` : ''}
                  </span>
                  <span className="muted" style={{ fontSize: 13 }}>{prog}</span>
                  {pct !== undefined && <span className="bar" style={{ height: 6, marginTop: 5 }}><span style={{ width: `${Math.min(100, pct)}%`, background: m.color }} /></span>}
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
