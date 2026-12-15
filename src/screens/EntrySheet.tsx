import { useState } from 'react';
import { deleteEntry, logProgress, setProgress, setStatus } from '../lib/actions';
import { db, fmtFinish, today } from '../db';
import { type Library } from '../lib/stats';
import { Cover, Sheet, Stars, toast } from '../components/ui';
import { TYPE_META } from '../types';
import type { Nav } from '../App';
import { BookProgress } from '../components/BookProgress';

export function EntrySheet({ entryId, lib, nav }: { entryId: number; lib: Library; nav: Nav }) {
  const entry = lib.entries.find((e) => e.id === entryId);
  const item = entry ? lib.items.get(entry.itemId) : undefined;
  const [value, setValue] = useState('');
  // time of the first Delete tap; a second tap only counts after a pause, so a double tap can't delete
  const [confirmDelete, setConfirmDelete] = useState(0);
  if (!entry || !item) return null;
  const m = TYPE_META[item.type];
  const history = lib.entries.filter((e) => e.itemId === item.id && e.id !== entry.id && e.status === 'done');

  const quick = item.type === 'book' ? [5, 10, 25] : item.type === 'tv' ? [1, 2, 3] : item.type === 'game' ? [0.5, 1, 2] : [];
  const unit = item.type === 'book' ? '%' : item.type === 'tv' ? 'ep' : 'h';
  const total = item.type === 'book' ? 100 : item.length;
  const log = async (n: number) => {
    await logProgress(entry.id!, n);
    toast(`Logged ${n} ${unit}`);
    if (total && item.type !== 'game' && entry.progress + n >= total) nav.finish(entry.id!);
  };
  const setAbs = async () => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return;
    await setProgress(entry.id!, n);
    setValue('');
    toast('Progress saved');
    if (total && item.type !== 'game' && n >= total) nav.finish(entry.id!);
  };

  return (
    <Sheet onClose={nav.close} label={item.title}>
      <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
        <Cover item={item} w={72} h={104} />
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <span className="eyebrow" style={{ color: m.color }}>
            {m.label}
            {item.season ? ` · Season ${item.season}` : ''} · {{ want: 'Want', active: 'In progress', done: 'Finished', dropped: 'Dropped' }[entry.status]}
          </span>
          <h2 className="serif" style={{ fontSize: 28, lineHeight: 1.05 }}>{item.title}</h2>
          <span className="muted" style={{ fontSize: 12 }}>{[item.creator, item.year, entry.platform].filter(Boolean).join(' · ')}</span>
          {item.genres.length > 0 && <span className="muted" style={{ fontSize: 12 }}>{item.genres.join(', ')}</span>}
          {entry.status === 'done' && <Stars value={entry.rating} size={20} />}
        </div>
      </div>

      {entry.status === 'done' && (
        <div className="stack" style={{ marginTop: 14, fontSize: 14 }}>
          <span>Finished {entry.finishPrecision === 'month' ? `in ${fmtFinish(entry.finishedOn, 'month')}` : fmtFinish(entry.finishedOn) + ' ' + entry.finishedOn?.slice(0, 4)}{entry.startedOn ? ` · started ${fmtFinish(entry.startedOn)} ${entry.startedOn.slice(0, 4)}` : entry.startUnknown ? ' · start date unknown' : ''}{entry.isRepeat ? ' · repeat' : ''}</span>
          {entry.note && <span className="serif italic" style={{ fontSize: 18 }}>"{entry.note}"</span>}
          {entry.tags.length > 0 && <div className="chips">{entry.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>}
        </div>
      )}

      {entry.status === 'active' && (
        <div className="between" style={{ marginTop: 14 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Started on</span>
          <input type="date" className="chip" value={entry.startedOn ?? ''} max={today()} onChange={(e) => { const v = e.target.value; if (!v) return; if (v > today()) { toast('The start date is in the future'); return; } db.entries.update(entry.id!, { startedOn: v }); }} aria-label="Started on" />
        </div>
      )}

      {(entry.status === 'active' || entry.status === 'want') && item.type === 'book' && <BookProgress entry={entry} item={item} onDone={() => nav.finish(entry.id!)} />}
      {(entry.status === 'active' || entry.status === 'want') && item.type !== 'movie' && item.type !== 'book' && (
        <div className="card stack" style={{ marginTop: 16, gap: 12 }}>
          <div className="between">
            <span style={{ fontWeight: 600 }}>Progress</span>
            <span className="muted" style={{ fontSize: 13 }}>
              {entry.progress}{total ? ` / ${total}` : ''} {unit}
            </span>
          </div>
          {total ? <div className="bar"><span style={{ width: `${Math.min(100, (entry.progress / total) * 100)}%`, background: m.color }} /></div> : null}
          <div className="row">
            {quick.map((n) => (
              <button key={n} className="btn small" style={{ flex: 1 }} onClick={() => log(n)}>+{n} {unit}</button>
            ))}
          </div>
          {item.type !== 'tv' && (
            <div className="row">
              <input className="input" style={{ height: 40 }} inputMode="decimal" placeholder="Total hours played" value={value} onChange={(e) => setValue(e.target.value)} />
              <button className="btn small solid" onClick={setAbs} disabled={!value}>Set</button>
            </div>
          )}
        </div>
      )}

      <div className="stack" style={{ marginTop: 16 }}>
        {entry.status !== 'done' && <button className="btn solid block" onClick={() => nav.finish(entry.id!)}>Finish it</button>}
        {entry.status === 'done' && <button className="btn block" onClick={() => nav.finish(entry.id!)}>Edit dates, grade, tags and note</button>}
        <div className="row">
          {entry.status === 'want' && <button className="btn" style={{ flex: 1 }} onClick={() => setStatus(entry.id!, 'active').then(nav.close)}>Start now</button>}
          {entry.status === 'active' && <button className="btn" style={{ flex: 1 }} onClick={() => setStatus(entry.id!, 'dropped').then(nav.close)}>Drop it</button>}
          {entry.status === 'dropped' && <button className="btn" style={{ flex: 1 }} onClick={() => setStatus(entry.id!, 'active').then(nav.close)}>Pick back up</button>}
          {confirmDelete ? (
            <button className="btn" style={{ flex: 1, borderColor: '#B91C1C', color: '#B91C1C' }} onClick={() => Date.now() - confirmDelete > 700 && deleteEntry(entry.id!).then(nav.close)}>Really delete?</button>
          ) : (
            <button className="btn" style={{ flex: 1, border: 0 }} onClick={() => setConfirmDelete(Date.now())}>Delete</button>
          )}
        </div>
        {history.length > 0 && <p className="muted" style={{ fontSize: 12 }}>Also finished: {history.map((h) => h.finishedOn).join(', ')}</p>}
      </div>
    </Sheet>
  );
}
