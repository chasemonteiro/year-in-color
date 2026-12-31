import { useState } from 'react';
import { db } from '../db';
import { logWithUndo, setWithUndo } from '../lib/actions';
import { bookMode, bookProgressLabel, bookTotal, fmtHM, parseHM, unitsToPct, type BookMode } from '../lib/bookFormat';
import type { Undoable } from '../lib/undo';
import { toast } from './ui';
import { TYPE_META, type Entry, type Item } from '../types';

const FORMATS: { label: string; mode: BookMode }[] = [
  { label: 'Print', mode: 'pages' },
  { label: 'Kindle', mode: 'percent' },
  { label: 'Audiobook', mode: 'time' },
];

const COMIC_UNITS: { label: string; mode: 'percent' | 'pages' }[] = [
  { label: 'Percent', mode: 'percent' },
  { label: 'Page number', mode: 'pages' },
];

/** Progress card for books (pages for print, percent for Kindle, time for audiobooks) and comics (percent or pages). */
export function BookProgress({ entry, item, onDone, onUndone }: { entry: Entry; item: Item; onDone: () => void; onUndone: () => void }) {
  const mode = bookMode(entry, item);
  const total = bookTotal(entry, item);
  const [value, setValue] = useState('');
  const [totalText, setTotalText] = useState('');
  const [editTotal, setEditTotal] = useState(false);
  // Audible shows time left, so audiobooks take time left by default.
  const [fromEnd, setFromEnd] = useState(true);
  const leftMode = mode === 'time' && fromEnd;
  const color = TYPE_META[item.type].color;

  const read = (s: string) => (mode === 'time' ? parseHM(s) : Number(s.replace('%', '').trim()));
  const unitWord = (n: number) => (mode === 'pages' ? `${n} pages` : mode === 'percent' ? `${n}%` : `${n} min`);
  const quick = mode === 'pages' ? [10, 25, 50] : mode === 'percent' ? [5, 10, 25] : [15, 30, 60];

  const saved = ({ entry: now, undo }: Undoable, msg: string) => {
    toast(msg, undo && (() => undo().then(onUndone)));
    if (now && now.progress >= 99.95) onDone();
  };
  const log = async (n: number) => {
    const pct = unitsToPct(n, entry, item);
    if (pct === undefined) return;
    saved(await logWithUndo(entry.id!, pct), `Logged ${unitWord(n)}`);
  };
  const setAbs = async () => {
    const n = read(value);
    if (n === undefined || !Number.isFinite(n) || n < 0) { toast(mode === 'time' ? 'Type a time like 3:15' : 'Type a number'); return; }
    if (leftMode && n > total!) { toast(`That's more than the whole book (${fmtHM(total!)})`); return; }
    const pct = unitsToPct(leftMode ? total! - n : n, entry, item);
    if (pct === undefined) return;
    const r = await setWithUndo(entry.id!, pct);
    setValue('');
    saved(r, 'Progress saved');
  };
  const saveTotal = async () => {
    const n = mode === 'time' ? parseHM(totalText) : Number(totalText);
    if (!n || !Number.isFinite(n) || n <= 0) { toast(mode === 'time' ? 'Type a length like 10:30' : 'Type the number of pages'); return; }
    if (mode === 'time') await db.entries.update(entry.id!, { audioMinutes: Math.round(n) });
    else await db.items.update(item.id!, { length: Math.round(n) });
    setTotalText('');
    setEditTotal(false);
  };
  const setFormat = (label: string) => db.entries.update(entry.id!, { platform: label });

  const needTotal = !total || editTotal;
  return (
    <div className="card stack" style={{ marginTop: 16, gap: 12 }}>
      <div className="chips" role="group" aria-label={item.type === 'comic' ? 'Track by' : 'Format'}>
        {item.type === 'comic' && COMIC_UNITS.map((u) => (
          <button key={u.mode} type="button" className={`chip ${mode === u.mode ? 'on' : ''}`} aria-pressed={mode === u.mode} onClick={() => { setValue(''); db.entries.update(entry.id!, { comicUnit: u.mode }); }}>{u.label}</button>
        ))}
        {item.type === 'book' && FORMATS.map((f) => (
          <button key={f.label} type="button" className={`chip ${mode === f.mode ? 'on' : ''}`} aria-pressed={mode === f.mode} onClick={() => setFormat(f.label)}>{f.label}</button>
        ))}
      </div>
      <div className="between">
        <span style={{ fontWeight: 600 }}>Progress</span>
        <span className="muted" style={{ fontSize: 13 }}>{bookProgressLabel(entry, item)}</span>
      </div>
      <div className="bar"><span style={{ width: `${Math.min(100, entry.progress)}%`, background: color }} /></div>
      {needTotal ? (
        <div className="stack" style={{ gap: 6 }}>
          <span className="muted" style={{ fontSize: 13 }}>
            {mode === 'time' ? 'How long is the audiobook? (hours:minutes)' : 'How many pages does it have?'}
          </span>
          <div className="row">
            <input className="input" style={{ height: 40 }} inputMode={mode === 'time' ? 'text' : 'numeric'} placeholder={mode === 'time' ? 'e.g. 10:30' : 'e.g. 320'} value={totalText} onChange={(e) => setTotalText(e.target.value)} aria-label={mode === 'time' ? 'Total length' : 'Total pages'} />
            <button className="btn small solid" onClick={saveTotal} disabled={!totalText}>Save</button>
          </div>
        </div>
      ) : (
        <>
          <div className="row">
            {quick.map((n) => (
              <button key={n} className="btn small" style={{ flex: 1 }} onClick={() => log(n)}>+{unitWord(n)}</button>
            ))}
          </div>
          <div className="row">
            <input
              className="input"
              style={{ height: 40 }}
              inputMode={mode === 'time' ? 'text' : 'decimal'}
              placeholder={mode === 'pages' ? "I'm on page __" : mode === 'percent' ? "I'm at __ %" : leftMode ? 'Time left, h:mm' : "I've listened h:mm"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-label="Where you are"
            />
            <button className="btn small solid" onClick={setAbs} disabled={!value}>Set</button>
          </div>
          {mode === 'time' && (
            <div className="chips" role="group" aria-label="What you're entering">
              <button type="button" className={`chip ${fromEnd ? 'on' : ''}`} aria-pressed={fromEnd} onClick={() => setFromEnd(true)}>Time left</button>
              <button type="button" className={`chip ${!fromEnd ? 'on' : ''}`} aria-pressed={!fromEnd} onClick={() => setFromEnd(false)}>Time listened</button>
            </div>
          )}
          {mode !== 'percent' && (
            <button className="muted" style={{ border: 0, background: 'none', fontSize: 12, alignSelf: 'flex-start', padding: 0, textDecoration: 'underline' }} onClick={() => setEditTotal(true)}>
              {mode === 'time' ? `Length: ${fmtHM(total!)} · ${fmtHM(total! - (entry.progress / 100) * total!)} left · change` : `${total} pages · change`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
