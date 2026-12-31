import { memo, useEffect, useMemo, useState } from 'react';
import { convertBooksToPercent, repairDates, requestPersistence } from './db';
import { diag } from './components/ui';
import { useLibrary } from './hooks';
import { Covered } from './lib/covered';
import { Icon, Toaster, toast } from './components/ui';
import { Home as HomeScreen } from './screens/Home';
import { Shelf as ShelfScreen } from './screens/Shelf';
import { Quests as QuestsScreen } from './screens/Quests';
import { Insights as InsightsScreen } from './screens/Insights';
import { Add } from './screens/Add';
import { Settings } from './screens/Settings';
import { EntrySheet } from './screens/EntrySheet';
import { Review } from './screens/Review';
import { Recap } from './screens/Recap';
import { Cleared } from './screens/Cleared';
import { PickSheet } from './screens/PickSheet';
import type { MediaType } from './types';
import { finishedIn } from './lib/stats';
import { dealQuests, needsDealing } from './lib/quests';
import { dueRecap, hasRecap } from './lib/recap';
import { getSetting, setSetting, today } from './db';
import { FinishSheet, Keepsake, type KeepsakeInfo } from './screens/Finish';

// Opening something on top doesn't change these, so they shouldn't be drawn again for it.
const Home = memo(HomeScreen);
const Shelf = memo(ShelfScreen);
const Quests = memo(QuestsScreen);
const Insights = memo(InsightsScreen);

type Tab = 'year' | 'shelf' | 'quests' | 'insights';
type Overlay =
  | { kind: 'add' }
  | { kind: 'settings' }
  | { kind: 'entry'; id: number }
  | { kind: 'finish'; id: number }
  | { kind: 'keepsake'; info: KeepsakeInfo }
  | { kind: 'cleared'; id: number }
  | { kind: 'review'; year: number }
  | { kind: 'recap'; month: string }
  | { kind: 'pick'; type: MediaType | 'all' }
  | null;

export interface Nav {
  tab: (t: Tab) => void;
  add: () => void;
  settings: () => void;
  entry: (id: number) => void;
  finish: (id: number) => void;
  /** Close the finish form if it's open for this entry (its last episode was logged by mistake). */
  unfinish: (id: number) => void;
  keepsake: (info: KeepsakeInfo) => void;
  review: (year: number) => void;
  recap: (month: string) => void;
  pick: (type: MediaType | 'all') => void;
  close: () => void;
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'year', label: 'Year', icon: 'year' },
  { id: 'shelf', label: 'Log', icon: 'shelf' },
  { id: 'quests', label: 'Quests', icon: 'quests' },
  { id: 'insights', label: 'Insights', icon: 'insights' },
];

export default function App() {
  const lib = useLibrary();
  const [tab, setTab] = useState<Tab>('year');
  const [overlay, setOverlay] = useState<Overlay>(null);
  useEffect(() => {
    requestPersistence();
    const last = localStorage.getItem('build');
    if (last && last !== __BUILD__) setTimeout(() => toast(`Updated to version ${__BUILD__.split(' · ')[0]}`), 600);
    localStorage.setItem('build', __BUILD__);
    convertBooksToPercent().then((r) => {
      if (!r.converted) return;
      diag(`converted ${r.converted} book entries to percent (${r.reset} reset, no page count)`);
      toast(r.reset ? `Books now track in percent. ${r.reset} in progress had no page count, so they start at 0%.` : 'Books now track in percent');
    });
    repairDates().then((n) => n && toast(`Recovered ${n} ${n === 1 ? 'item' : 'items'} saved without a date`));
    const onErr = (e: PromiseRejectionEvent) => toast(`Something went wrong: ${e.reason?.message ?? e.reason}`);
    window.addEventListener('unhandledrejection', onErr);
    return () => window.removeEventListener('unhandledrejection', onErr);
  }, []);

  const nav = useMemo<Nav>(() => ({
    tab: (t) => {
      setOverlay(null);
      setTab(t);
    },
    add: () => setOverlay({ kind: 'add' }),
    settings: () => setOverlay({ kind: 'settings' }),
    entry: (id) => setOverlay({ kind: 'entry', id }),
    finish: (id) => setOverlay({ kind: 'finish', id }),
    unfinish: (id) => setOverlay((o) => (o?.kind === 'finish' && o.id === id ? null : o)),
    keepsake: (info) => setOverlay({ kind: 'keepsake', info }),
    review: (year) => setOverlay({ kind: 'review', year }),
    recap: (month) => setOverlay({ kind: 'recap', month }),
    pick: (type) => setOverlay({ kind: 'pick', type }),
    close: () => setOverlay(null),
  }), []);

  // Re-render when the date changes (the app can stay open past midnight, or across New Year).
  const [day, setDay] = useState(today());
  useEffect(() => {
    const check = () => setDay(today());
    const t = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, []);

  // The year in review opens by itself once: on Dec 31, or in January if it was missed.
  const loaded = !!lib;
  useEffect(() => {
    if (!lib) return;
    const now = new Date();
    const y = now.getMonth() === 11 && now.getDate() === 31 ? now.getFullYear() : now.getMonth() === 0 ? now.getFullYear() - 1 : undefined;
    if (y === undefined || finishedIn(lib, y).length === 0) return;
    getSetting(`reviewSeen-${y}`).then((seen) => {
      if (!seen) {
        setSetting(`reviewSeen-${y}`, new Date().toISOString());
        setOverlay((o) => o ?? { kind: 'review', year: y });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, day]);

  // The monthly recap opens by itself once, in the first week of the next month.
  useEffect(() => {
    const month = dueRecap();
    if (!lib || !month || !hasRecap(lib, month)) return;
    getSetting(`recapSeen-${month}`).then((seen) => {
      if (!seen) setOverlay((o) => o ?? { kind: 'recap', month });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, day]);

  // Keep three quests open, including after a title they were about is dropped or deleted.
  const dealing = !!lib && needsDealing(lib);
  useEffect(() => {
    if (dealing) dealQuests();
  }, [dealing, day]);

  // A cleared quest gets its own screen, once whatever cleared it is out of the way.
  const unseen = lib?.quests.find((q) => q.status === 'cleared' && q.seen === 0)?.id;
  useEffect(() => {
    if (unseen !== undefined && !overlay) setOverlay({ kind: 'cleared', id: unseen });
  }, [unseen, overlay]);
  // Undoing what cleared it takes the screen away again.
  const unearned = overlay?.kind === 'cleared' && lib?.quests.find((q) => q.id === overlay.id)?.status !== 'cleared';
  useEffect(() => {
    if (unearned) setOverlay(null);
  }, [unearned]);

  if (!lib) return null;

  return (
    <div className="app">
      {tab === 'year' && <Covered value={!!overlay}><Home key={day} lib={lib} nav={nav} /></Covered>}
      {tab === 'shelf' && <Shelf key={day} lib={lib} nav={nav} />}
      {tab === 'quests' && <Quests key={day} lib={lib} nav={nav} />}
      {tab === 'insights' && <Insights key={day} lib={lib} nav={nav} />}
      <nav className="tabbar">
        {TABS.slice(0, 2).map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => nav.tab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
        <button className="fab" onClick={nav.add} aria-label="Add something">
          <Icon name="plus" stroke={2.5} />
        </button>
        {TABS.slice(2).map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => nav.tab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
      </nav>
      {overlay?.kind === 'add' && <Add nav={nav} />}
      {overlay?.kind === 'settings' && <Settings nav={nav} />}
      {overlay?.kind === 'entry' && <EntrySheet key={overlay.id} entryId={overlay.id} lib={lib} nav={nav} />}
      {overlay?.kind === 'finish' && <FinishSheet key={overlay.id} entryId={overlay.id} lib={lib} nav={nav} />}
      {overlay?.kind === 'keepsake' && <Keepsake info={overlay.info} lib={lib} nav={nav} />}
      {overlay?.kind === 'cleared' && <Cleared key={overlay.id} id={overlay.id} lib={lib} onClose={nav.close} />}
      {overlay?.kind === 'review' && <Review lib={lib} year={overlay.year} onClose={nav.close} />}
      {overlay?.kind === 'recap' && <Recap key={overlay.month} lib={lib} month={overlay.month} onClose={nav.close} />}
      {overlay?.kind === 'pick' && <PickSheet lib={lib} type={overlay.type} nav={nav} />}
      <Toaster />
    </div>
  );
}
