import { useState } from 'react';
import { deleteEntry, dropWithUndo, logWithUndo, setReadingType, setStatus, setWithUndo } from '../lib/actions';
import { db, fmtFinish, today } from '../db';
import { isAudio, type Library } from '../lib/stats';
import { Cover, Stars, toast } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { TYPE_META, isReading } from '../types';
import type { Undoable } from '../lib/undo';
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

  const quick = item.type === 'tv' ? [1, 2, 3] : item.type === 'game' ? [0.5, 1, 2] : [];
  const unit = item.type === 'tv' ? 'ep' : 'h';
  const total = item.length;
  const saved = ({ entry: now, undo }: Undoable, msg: string) => {
    toast(msg, undo && (() => undo().then(() => nav.unfinish(entryId))));
    if (now && total && item.type !== 'game' && now.progress >= total) nav.finish(entryId);
  };
  const log = async (n: number) => {
    saved(await logWithUndo(entry.id!, n), `Logged ${n} ${unit}`);
  };
  const setAbs = async () => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return;
    const r = await setWithUndo(entry.id!, n);
    setValue('');
    saved(r, 'Progress saved');
  };
  const drop = async () => {
    const { undo } = await dropWithUndo(entry.id!);
    toast(`Dropped ${item.title}`, undo);
    nav.close();
  };

  // Comics logged as books before the app had comics, or found that way by search.
  const other = item.type === 'comic' ? 'book' : item.type === 'book' && !isAudio(entry) ? 'comic' : undefined;

  return (
    <Sheet onClose={nav.close} label={item.title}>
      <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
        <Cover item={item} w={72} h={104} />
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <span className="eyebrow">
            {m.label}
            {item.season ? ` · Season ${item.season}` : ''} · {{ want: 'Want', active: 'In progress', done: 'Finished', dropped: 'Dropped' }[entry.status]}
          </span>
          <h2 className="display" style={{ fontSize: 21, lineHeight: 1.05 }}>{item.title}</h2>
          <span className="muted" style={{ fontSize: 12 }}>{[item.creator, item.year, entry.platform].filter(Boolean).join(' · ')}</span>
          {item.genres.length > 0 && <span className="muted" style={{ fontSize: 12 }}>{item.genres.join(', ')}</span>}
          {entry.status === 'done' && <Stars value={entry.rating} size={20} />}
        </div>
      </div>

      {entry.status === 'done' && (
        <div className="stack" style={{ marginTop: 14, fontSize: 14 }}>
          <span>Finished {entry.finishPrecision === 'month' ? `in ${fmtFinish(entry.finishedOn, 'month')}` : fmtFinish(entry.finishedOn) + ' ' + entry.finishedOn?.slice(0, 4)}{entry.startedOn ? ` · started ${fmtFinish(entry.startedOn)} ${entry.startedOn.slice(0, 4)}` : entry.startUnknown ? ' · start date unknown' : ''}{entry.isRepeat ? ' · repeat' : ''}</span>
          {entry.note && <span className="display italic" style={{ fontSize: 14 }}>"{entry.note}"</span>}
          {entry.tags.length > 0 && <div className="chips">{entry.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>}
        </div>
      )}

      {entry.status === 'active' && (
        <div className="between" style={{ marginTop: 14 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Started on</span>
          <input type="date" className="chip" value={entry.startedOn ?? ''} max={today()} onChange={(e) => { const v = e.target.value; if (!v) return; if (v > today()) { toast('The start date is in the future'); return; } db.entries.update(entry.id!, { startedOn: v }); }} aria-label="Started on" />
        </div>
      )}

      {(entry.status === 'active' || entry.status === 'want') && isReading(item.type) && <BookProgress entry={entry} item={item} onDone={() => nav.finish(entry.id!)} onUndone={() => nav.unfinish(entry.id!)} />}
      {(entry.status === 'active' || entry.status === 'want') && item.type !== 'movie' && !isReading(item.type) && (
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
          {entry.status === 'active' && <button className="btn" style={{ flex: 1 }} onClick={drop}>Drop it</button>}
          {entry.status === 'dropped' && <button className="btn" style={{ flex: 1 }} onClick={() => setStatus(entry.id!, 'active').then(nav.close)}>Pick back up</button>}
          {confirmDelete ? (
            <button className="btn" style={{ flex: 1, borderColor: 'var(--danger)', color: 'var(--danger)' }} onClick={() => Date.now() - confirmDelete > 700 && deleteEntry(entry.id!).then(nav.close)}>Really delete?</button>
          ) : (
            <button className="btn" style={{ flex: 1, border: 0 }} onClick={() => setConfirmDelete(Date.now())}>Delete</button>
          )}
        </div>
        {other && (
          <button className="plain muted" style={{ fontSize: 13, minHeight: 44, textDecoration: 'underline' }} onClick={() => setReadingType(item.id!, other).then(() => toast(`Moved to ${TYPE_META[other].plural.toLowerCase()}`))}>
            Count this as a {other} instead
          </button>
        )}
        {history.length > 0 && <p className="muted" style={{ fontSize: 12 }}>Also finished: {history.map((h) => h.finishedOn).join(', ')}</p>}
      </div>
    </Sheet>
  );
}
