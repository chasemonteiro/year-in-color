import { useEffect, useState } from 'react';
import { convertBooksToPercent, repairDates, requestPersistence } from './db';
import { diag } from './components/ui';
import { useLibrary } from './hooks';
import { Icon, Toaster, toast } from './components/ui';
import { Home } from './screens/Home';
import { Shelf } from './screens/Shelf';
import { Quests } from './screens/Quests';
import { Insights } from './screens/Insights';
import { Add } from './screens/Add';
import { Settings } from './screens/Settings';
import { EntrySheet } from './screens/EntrySheet';
import { FinishSheet, Keepsake, type KeepsakeInfo } from './screens/Finish';

type Tab = 'year' | 'shelf' | 'quests' | 'insights';
type Overlay =
  | { kind: 'add' }
  | { kind: 'settings' }
  | { kind: 'entry'; id: number }
  | { kind: 'finish'; id: number }
  | { kind: 'keepsake'; info: KeepsakeInfo }
  | null;

export interface Nav {
  tab: (t: Tab) => void;
  add: () => void;
  settings: () => void;
  entry: (id: number) => void;
  finish: (id: number) => void;
  keepsake: (info: KeepsakeInfo) => void;
  close: () => void;
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'year', label: 'Year', icon: 'year' },
  { id: 'shelf', label: 'Shelf', icon: 'shelf' },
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

  const nav: Nav = {
    tab: (t) => {
      setOverlay(null);
      setTab(t);
    },
    add: () => setOverlay({ kind: 'add' }),
    settings: () => setOverlay({ kind: 'settings' }),
    entry: (id) => setOverlay({ kind: 'entry', id }),
    finish: (id) => setOverlay({ kind: 'finish', id }),
    keepsake: (info) => setOverlay({ kind: 'keepsake', info }),
    close: () => setOverlay(null),
  };

  if (!lib) return null;

  return (
    <div className="app">
      {tab === 'year' && <Home lib={lib} nav={nav} />}
      {tab === 'shelf' && <Shelf lib={lib} nav={nav} />}
      {tab === 'quests' && <Quests lib={lib} />}
      {tab === 'insights' && <Insights lib={lib} />}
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
      <Toaster />
    </div>
  );
}
