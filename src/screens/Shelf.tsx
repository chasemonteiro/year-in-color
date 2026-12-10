import { useState } from 'react';
import { join, yearOf, type Library } from '../lib/stats';
import { Cover } from '../components/ui';
import { MEDIA_TYPES, TYPE_META, type MediaType, type Status } from '../types';
import type { Nav } from '../App';

export function Shelf({ lib, nav }: { lib: Library; nav: Nav }) {
  const [type, setType] = useState<MediaType | 'all'>('all');
  const [status, setStatus] = useState<Status | 'all'>('done');
  const [year, setYear] = useState<number | 'all'>(new Date().getFullYear());
  const [q, setQ] = useState('');
  const all = join(lib);
  const years = [...new Set(all.filter((e) => e.finishedOn).map((e) => yearOf(e.finishedOn)))].sort((a, b) => b - a);
  const list = all
    .filter((e) => status === 'all' || e.status === status)
    .filter((e) => type === 'all' || e.item.type === type)
    .filter((e) => (status !== 'done' && status !== 'all') || year === 'all' || (e.status === 'done' ? yearOf(e.finishedOn) === year : yearOf(e.startedOn ?? e.createdAt) === year))
    .filter((e) => !q || (e.item.title + ' ' + (e.item.creator ?? '') + ' ' + e.item.genres.join(' ') + ' ' + e.tags.join(' ')).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.finishedOn ?? b.createdAt).localeCompare(a.finishedOn ?? a.createdAt));
  const label = { done: 'finished', active: 'in progress', want: 'on the want list', dropped: 'dropped', all: 'in total' }[status];

  return (
    <div className="screen">
      <h1 className="h-display" style={{ fontSize: 40 }}>Shelf</h1>
      <input className="input" style={{ marginTop: 12 }} placeholder="Search title, genre, tag" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search shelf" />
      <div className="chips scroll" style={{ marginTop: 10 }}>
        {(['all', ...MEDIA_TYPES] as const).map((t) => (
          <button key={t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{t === 'all' ? 'All' : TYPE_META[t].plural}</button>
        ))}
      </div>
      <div className="chips scroll" style={{ marginTop: 8 }}>
        {(['done', 'active', 'want', 'dropped', 'all'] as const).map((s) => (
          <button key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{{ done: 'Finished', active: 'In progress', want: 'Want', dropped: 'Dropped', all: 'Everything' }[s]}</button>
        ))}
        {(status === 'done' || status === 'all') && (
          <select className="chip" value={String(year)} onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label="Year">
            {[...new Set([new Date().getFullYear(), ...years])].map((y) => <option key={y} value={y}>{y}</option>)}
            <option value="all">All years</option>
          </select>
        )}
      </div>
      <p className="muted" style={{ fontSize: 13, margin: '14px 0 10px' }}>{list.length} {label}</p>
      {list.length === 0 ? (
        <div className="empty">Nothing here yet.</div>
      ) : (
        <div className="grid3">
          {list.map((e) => (
            <button key={e.id} onClick={() => nav.entry(e.id!)} className="stack" style={{ gap: 4, border: 0, background: 'none', padding: 0, textAlign: 'left', minWidth: 0 }}>
              <div style={{ position: 'relative', width: '100%', aspectRatio: '2 / 3' }}>
                <div style={{ position: 'absolute', inset: 0 }}>
                  <CoverFill e={e} />
                </div>
                <span style={{ position: 'absolute', left: 6, bottom: 6, fontSize: 10, fontWeight: 700, background: '#fff', color: TYPE_META[e.item.type].color, padding: '2px 6px', borderRadius: 999 }}>
                  {TYPE_META[e.item.type].label}{e.item.season ? ` S${e.item.season}` : ''}
                </span>
                {e.favorite && <span style={{ position: 'absolute', right: 6, top: 6, fontSize: 12, background: '#fff', borderRadius: 999, padding: '1px 5px', color: '#B91C1C' }} aria-label="Favorite">♥</span>}
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.item.title}</span>
              <span className="muted" style={{ fontSize: 11 }}>
                {e.rating ? `★ ${e.rating} · ` : ''}
                {e.finishedOn ? new Date(e.finishedOn + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : e.item.creator ?? ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CoverFill({ e }: { e: ReturnType<typeof join>[number] }) {
  return (
    <div style={{ width: '100%', height: '100%', borderRadius: 8, overflow: 'hidden' }}>
      <Cover item={e.item} w="100%" h="100%" />
    </div>
  );
}
