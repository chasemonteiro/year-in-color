import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { join, yearOf, type Library } from '../lib/stats';
import { bookProgressLabel } from '../lib/bookFormat';
import { Cover, Icon } from '../components/ui';
import { MEDIA_TYPES, MONTHS, TYPE_META, isReading, type MediaType } from '../types';
import type { Nav } from '../App';

type Joined = ReturnType<typeof join>[number];

/** How the Log was left, kept while the app is open. A new year starts fresh. */
const fresh = () => ({ in: new Date().getFullYear(), type: 'all' as MediaType | 'all', year: new Date().getFullYear(), searching: false, q: '', scroll: 0 });
let left = fresh();

/** The Log: an Up next strip for the want list, then a month-by-month diary of finishes. */
export function Shelf({ lib, nav }: { lib: Library; nav: Nav }) {
  const [type, setType] = useState(() => {
    if (left.in !== new Date().getFullYear()) left = fresh();
    return left.type;
  });
  const [year, setYear] = useState(left.year);
  const [searching, setSearching] = useState(left.searching);
  const [q, setQ] = useState(left.q);
  const screen = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    screen.current!.scrollTop = left.scroll;
  }, []);
  useEffect(() => {
    left = { ...left, type, year, searching, q };
  }, [type, year, searching, q]);
  const all = join(lib).filter((e) => type === 'all' || e.item.type === type);
  const match = (e: Joined) => !q || (e.item.title + ' ' + (e.item.creator ?? '') + ' ' + e.item.genres.join(' ') + ' ' + e.tags.join(' ')).toLowerCase().includes(q.toLowerCase());
  const years = [...new Set([new Date().getFullYear(), ...join(lib).filter((e) => e.finishedOn).map((e) => yearOf(e.finishedOn))])].sort((a, b) => b - a);

  const reading = all.filter((e) => e.status === 'active' && match(e)).sort((a, b) => (b.startedOn ?? b.createdAt).localeCompare(a.startedOn ?? a.createdAt));
  const next = all.filter((e) => e.status === 'want' && match(e)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const done = all
    .filter((e) => e.status === 'done' && e.finishedOn && (q ? true : yearOf(e.finishedOn) === year) && match(e))
    // newest first; month-only finishes sit at the end of their month
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
  const dropped = all.filter((e) => e.status === 'dropped' && match(e));
  const groups: { key: string; label: string; items: Joined[] }[] = [];
  for (const e of done) {
    const key = e.finishedOn!.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      const y = Number(key.slice(0, 4));
      g = { key, label: MONTHS[Number(key.slice(5, 7)) - 1] + (q || y !== year ? ` ${y}` : ''), items: [] };
      groups.push(g);
    }
    g.items.push(e);
  }

  return (
    <div className="screen" ref={screen} onScroll={(e) => { left.scroll = e.currentTarget.scrollTop; }}>
      <div className="between">
        <h1 className="h-display" style={{ fontSize: 40 }}>Log</h1>
        <button className="btn small" onClick={() => { setSearching(!searching); setQ(''); }} aria-label={searching ? 'Close search' : 'Search'}>
          <Icon name={searching ? 'close' : 'search'} size={18} />
        </button>
      </div>
      {searching && <input className="input" style={{ marginTop: 10 }} autoFocus={!q} placeholder="Search title, genre, tag" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search log" />}
      <div className="chips scroll" style={{ marginTop: 10 }}>
        {(['all', ...MEDIA_TYPES] as const).map((t) => (
          <button key={t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{t === 'all' ? 'All' : TYPE_META[t].plural}</button>
        ))}
      </div>

      <Strip title="In progress" items={reading} nav={nav} empty="Nothing in progress. Tap + to start something." />
      <Strip title="Up next" items={next} nav={nav} empty="Nothing queued. Add something and tap Want to save it here." onPick={!q && next.length > 1 ? () => nav.pick(type) : undefined} />

      <section style={{ marginTop: 24 }}>
        <div className="between">
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>{q ? 'Finished' : `Finished in ${year}`}</h2>
          {!q && (
            <select className="chip" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          )}
        </div>
        {groups.length === 0 && <div className="empty" style={{ marginTop: 10 }}>{q ? 'No matches.' : 'Nothing finished yet.'}</div>}
        {groups.map((g) => (
          <div key={g.key} style={{ marginTop: 16 }}>
            <div className="between" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 4, marginBottom: 2 }}>
              <span className="h-display" style={{ fontSize: 24 }}>{g.label}</span>
              <span className="muted" style={{ fontSize: 12 }}>{g.items.length}</span>
            </div>
            {g.items.map((e) => <Row key={e.id} e={e} onOpen={() => nav.entry(e.id!)} />)}
          </div>
        ))}
      </section>

      {dropped.length > 0 && (
        <details style={{ marginTop: 24 }}>
          <summary className="muted" style={{ fontSize: 13 }}>Dropped · {dropped.length}</summary>
          {dropped.map((e) => <Row key={e.id} e={e} onOpen={() => nav.entry(e.id!)} />)}
        </details>
      )}
    </div>
  );
}

function sortKey(e: Joined) {
  const d = e.finishedOn!;
  return e.finishPrecision === 'month' ? d.slice(0, 7) + '-00' : d;
}

function Row({ e, onOpen }: { e: Joined; onOpen: () => void }) {
  const m = TYPE_META[e.item.type];
  const when = e.status !== 'done' ? '' : e.finishPrecision === 'month' ? 'sometime' : new Date(e.finishedOn + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <button onClick={onOpen} className="row" style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: 'none', padding: '11px 0', textAlign: 'left', gap: 12 }}>
      <span style={{ width: 10, height: 10, borderRadius: 999, background: m.color, flex: '0 0 10px' }} aria-label={m.label} />
      <span className="stack" style={{ gap: 1, flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {e.item.title}{e.item.season ? ` S${e.item.season}` : ''}{e.favorite ? <span style={{ color: 'var(--danger)' }}> ♥</span> : null}
        </span>
        {e.item.creator && <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.item.creator}</span>}
      </span>
      {e.rating ? <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>★ {e.rating}</span> : null}
      <span className="muted" style={{ fontSize: 12, width: 64, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{when}</span>
    </button>
  );
}

function Strip({ title, items, nav, empty, onPick }: { title: string; items: Joined[]; nav: Nav; empty: string; onPick?: () => void }) {
  return (
    <section style={{ marginTop: 20 }}>
      <div className="between">
        <h2 style={{ fontSize: 17, fontWeight: 700 }}>{title}</h2>
        <span className="row" style={{ gap: 10 }}>
          <span className="muted" style={{ fontSize: 12 }}>{items.length || ''}</span>
          {onPick && <button className="btn small" onClick={onPick}>Pick for me</button>}
        </span>
      </div>
      {items.length === 0 ? (
        <button className="muted" onClick={nav.add} style={{ marginTop: 8, fontSize: 13, border: '1px dashed var(--line)', borderRadius: 12, padding: '12px 14px', background: 'none', width: '100%', textAlign: 'left' }}>
          {empty}
        </button>
      ) : (
        <div className="chips scroll" style={{ marginTop: 8, gap: 10 }}>
          {items.map((e) => (
            <button key={e.id} onClick={() => nav.entry(e.id!)} className="stack" style={{ gap: 4, border: 0, background: 'none', padding: 0, width: 72, flex: '0 0 72px', textAlign: 'left' }}>
              <Cover item={e.item} w={72} h={104} />
              <span style={{ fontSize: 11, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.item.title}</span>
              {e.status === 'active' && <span className="muted" style={{ fontSize: 10 }}>{progressLabel(e)}</span>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function progressLabel(e: Joined) {
  if (isReading(e.item.type)) return bookProgressLabel(e, e.item);
  if (e.item.type === 'tv') return `Ep ${e.progress}${e.item.length ? ` of ${e.item.length}` : ''}`;
  if (e.item.type === 'game') return `${e.progress} h`;
  return 'Not watched yet';
}
