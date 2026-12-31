import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, monthOf, thisMonth, today } from '../db';
import { finishEntry } from '../lib/actions';
import { GENRES } from '../lib/genres';
import { badgeName } from '../lib/quests';
import { finishedIn, goalPace, type Library } from '../lib/stats';
import { BadgeArt } from '../components/BadgeArt';
import { Cover, Icon, Stars, TagInput, clearToast, diag, toast } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { TYPE_META, isReading, type Entry, type Item } from '../types';
import type { Nav } from '../App';

const PLATFORMS = {
  book: ['Print', 'Kindle', 'Audiobook', 'Library'],
  comic: ['Kindle', 'Marvel Unlimited', 'DC Universe', 'Hoopla', 'Libby', 'Print'],
  tv: ['Netflix', 'Max', 'Apple TV+', 'Disney+', 'Prime Video', 'Hulu'],
  movie: ['Theater', 'Netflix', 'Max', 'Apple TV+', 'Disney+', 'Prime Video', 'Rental'],
  game: ['Switch', 'PC', 'PS5', 'Xbox', 'Steam Deck', 'Phone'],
};

export function FinishSheet({ entryId, lib, nav }: { entryId: number; lib: Library; nav: Nav }) {
  const entry = lib.entries.find((e) => e.id === entryId);
  const item = entry ? lib.items.get(entry.itemId) : undefined;
  // Right after adding, the new entry can take a moment to load. Only build the form once it has,
  // so it starts from the saved start date and genres instead of blanks.
  if (!entry || !item) return null;
  return <FinishForm key={entryId} entry={entry} item={item} lib={lib} nav={nav} />;
}

function FinishForm({ entry, item, lib, nav }: { entry: Entry; item: Item; lib: Library; nav: Nav }) {
  const entryId = entry.id!;
  const allTags = [...new Set(lib.entries.flatMap((e) => e.tags))];
  const [rating, setRating] = useState<number | undefined>(entry?.rating);
  const [date, setDate] = useState(entry?.finishedOn ?? today());
  const [started, setStarted] = useState(entry?.startedOn ?? '');
  const [startUnknown, setStartUnknown] = useState(!!entry.startUnknown);
  const [monthOnly, setMonthOnly] = useState(entry.finishPrecision === 'month');
  const [genres, setGenres] = useState<string[]>(item?.genres ?? []);
  const [tags, setTags] = useState<string[]>(entry?.tags ?? []);
  const [platform, setPlatform] = useState(entry?.platform ?? '');
  const [favorite, setFavorite] = useState(!!entry?.favorite);
  const [note, setNote] = useState(entry?.note ?? '');
  const [saving, setSaving] = useState(false);
  const wasDone = entry.status === 'done';
  // iPhone's date picker ignores min/max, so check the dates ourselves.
  const nice = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const niceMonth = (d: string) => new Date(d.slice(0, 7) + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const start = startUnknown ? '' : started;
  const dateError = monthOnly
    ? monthOf(date) > thisMonth() ? `${niceMonth(date)} is in the future.`
      : start && start > today() ? `The start date (${nice(start)}) is in the future.`
      : start && monthOf(start) > monthOf(date) ? `It can't finish in ${niceMonth(date)} before it started (${nice(start)}).`
      : ''
    : date > today() ? `The finish date (${nice(date)}) is in the future.`
      : start && start > today() ? `The start date (${nice(start)}) is in the future.`
      : start && start > date ? `It can't finish (${nice(date)}) before it started (${nice(start)}).`
      : '';
  const nowYear = new Date().getFullYear();
  const years = Array.from({ length: 10 }, (_, i) => nowYear - i);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const save = async () => {
    if (saving || dateError) return;
    setSaving(true);
    diag(`finish save entry ${entryId} start=${startUnknown ? '?' : started} end=${date}${monthOnly ? '(month)' : ''} genres=${genres.join('|')}`);
    try {
      await db.items.update(item.id!, { genres });
      await finishEntry(entryId, { rating, finishedOn: monthOnly ? `${monthOf(date)}-01` : date, finishPrecision: monthOnly ? 'month' : 'day', startUnknown, startedOn: startUnknown ? undefined : started || undefined, tags, platform: platform || undefined, favorite, note: note.trim() || undefined });
    } catch (err) {
      setSaving(false);
      diag(`finish save FAILED ${(err as Error).message}`);
      toast(`Couldn't save: ${(err as Error).message}. Nothing was lost, try again.`);
      return;
    }
    if (wasDone) {
      toast('Saved');
      nav.close();
    }
    else {
      // An Undo still showing would be for progress this finish has already counted.
      clearToast();
      nav.keepsake({ entryId });
    }
  };

  return (
    <Sheet onClose={nav.close} label={`Finish ${item.title}`} dismissable={false}>
      <div className="row" style={{ gap: 14 }}>
        <Cover item={item} w={52} h={74} />
        <div className="stack" style={{ gap: 2 }}>
          <span className="eyebrow">
            {TYPE_META[item.type].label}
            {item.season ? ` · Season ${item.season}` : ''}
          </span>
          <h2 className="display" style={{ fontSize: 21, lineHeight: 1 }}>{item.title}</h2>
          
        </div>
      </div>
      <div className="stack" style={{ gap: 16, marginTop: 16 }}>
        <div className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: 14, gap: 8 }}>
          <div className="between">
            <span style={{ fontWeight: 600 }}>Started on</span>
            {!startUnknown && <input type="date" className="chip" value={started} max={date} onChange={(e) => e.target.value && setStarted(e.target.value)} aria-label="Started on" />}
          </div>
          <button type="button" className={`chip ${startUnknown ? 'on' : ''}`} style={{ alignSelf: 'flex-end' }} aria-pressed={startUnknown} onClick={() => setStartUnknown(!startUnknown)}>
            Don't remember
          </button>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <div className="between">
            <span style={{ fontWeight: 600 }}>Finished</span>
            <div className="chips">
              <button type="button" className={`chip ${!monthOnly ? 'on' : ''}`} aria-pressed={!monthOnly} onClick={() => setMonthOnly(false)}>Exact day</button>
              <button type="button" className={`chip ${monthOnly ? 'on' : ''}`} aria-pressed={monthOnly} onClick={() => { setMonthOnly(true); setDate(`${monthOf(date)}-01`); }}>Just the month</button>
            </div>
          </div>
          {monthOnly ? (
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <select className="chip" aria-label="Finished month" value={Number(date.slice(5, 7)) - 1} onChange={(e) => setDate(`${date.slice(0, 4)}-${String(Number(e.target.value) + 1).padStart(2, '0')}-01`)}>
                {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
              </select>
              <select className="chip" aria-label="Finished year" value={Number(date.slice(0, 4))} onChange={(e) => setDate(`${e.target.value}-${date.slice(5, 7)}-01`)}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          ) : (
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <input type="date" className="chip" value={date} min={started || undefined} max={today()} onChange={(e) => { const v = e.target.value; if (v) setDate(v); }} aria-label="Finished on" />
            </div>
          )}
          {monthOnly && <span className="muted" style={{ fontSize: 12 }}>Shows as a dot on that month's row of your poster. Counts for goals and stats, not streaks.</span>}
        </div>
        {dateError && <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>{dateError}</p>}
        <div className="between">
          <span style={{ fontWeight: 600 }}>Grade{rating ? <span className="muted" style={{ marginLeft: 8, fontVariantNumeric: 'tabular-nums' }}>{rating}</span> : null}</span>
          <Stars value={rating} onChange={setRating} />
        </div>
        <label className="field">
          <span>Genres <span className="muted" style={{ fontWeight: 400 }}>tap to remove</span></span>
          <TagInput values={genres} onChange={setGenres} suggestions={GENRES} placeholder="+ genre" />
        </label>
        <label className="field">
          Your tags
          <TagInput values={tags} onChange={setTags} suggestions={allTags} placeholder="+ tag" />
        </label>
        <label className="field">
          {item.type === 'book' ? 'Format' : item.type === 'comic' ? 'Read on' : item.type === 'game' ? 'Platform' : 'Where'}
          <div className="chips scroll">
            {PLATFORMS[item.type].map((p) => (
              <button key={p} type="button" className={`chip ${platform === p ? 'on' : ''}`} onClick={() => setPlatform(platform === p ? '' : p)}>{p}</button>
            ))}
          </div>
        </label>
        <button type="button" className={`chip ${favorite ? 'on' : ''}`} style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => setFavorite(!favorite)} aria-pressed={favorite}>
          <Icon name="heart" size={16} /> All-time favorite
        </button>
        <label className="field">
          Note
          <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="One line you'll want to remember" />
        </label>
        <button className="btn solid block" onClick={save} disabled={saving || !!dateError}>{wasDone ? 'Save' : 'Mark finished'}</button>
      </div>
    </Sheet>
  );
}

export interface KeepsakeInfo {
  entryId: number;
}

export function Keepsake({ info, lib, nav }: { info: KeepsakeInfo; lib: Library; nav: Nav }) {
  const entry = lib.entries.find((e) => e.id === info.entryId);
  const item = entry ? lib.items.get(entry.itemId) : undefined;
  const number = useLiveQuery(() => db.entries.where('status').equals('done').count(), []);
  if (!entry || !item) return null;
  const cleared = lib.quests.filter((q) => q.status === 'cleared' && q.seen === 0 && q.earnedBy === entry.id);
  const year = Number((entry.finishedOn ?? today()).slice(0, 4));
  const goal = lib.goals.find((g) => g.year === year && g.metric === 'count' && g.mediaType === item.type) ?? lib.goals.find((g) => g.year === year && g.metric === 'count' && g.mediaType === 'all');
  const pace = goal && goalPace(lib, goal);
  const color = TYPE_META[item.type].color;
  const monthOnly = entry.finishPrecision === 'month';
  const stub = (d?: string) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', monthOnly ? { month: 'short', year: 'numeric' } : { month: 'short', day: '2-digit' }).toUpperCase() : '');
  const days = entry.startedOn && entry.finishedOn && !monthOnly && !entry.startUnknown ? Math.max(1, Math.round((new Date(entry.finishedOn).getTime() - new Date(entry.startedOn).getTime()) / 86400000) + 1) : undefined;
  const sub = [
    item.season ? `SEASON ${item.season}` : item.year,
    item.type === 'tv' && item.length ? `${item.length} EPS` : item.type === 'book' && entry.audioMinutes && /audio/i.test(entry.platform ?? '') ? `${Math.floor(entry.audioMinutes / 60)}H ${entry.audioMinutes % 60}M` : isReading(item.type) && item.length ? `${item.length} PP` : item.type === 'movie' && item.length ? `${item.length} MIN` : item.type === 'game' ? `${entry.progress} H` : '',
    days ? `${days} DAY${days > 1 ? 'S' : ''}` : '',
  ].filter(Boolean).join(' · ');
  const mono = "'Courier Prime', ui-monospace, monospace";
  const headline = { book: 'Book', comic: 'Comic', tv: 'Season', movie: 'Movie', game: 'Game' }[item.type];

  return (
    <div className="full dark" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 'calc(var(--safe-top) + 40px) 20px calc(var(--safe-bottom) + 24px)' }}>
      <p className="eyebrow" style={{ color: 'var(--blockmuted)', margin: 0 }}>Keepsake No. {String(number ?? '').padStart(3, '0')}</p>
      <h1 className="display" style={{ fontSize: 30, marginTop: 4 }}>
        {headline} complete.
      </h1>
      <div style={{ marginTop: 22, width: 300, background: color, color: TYPE_META[item.type].on, borderRadius: 12, boxShadow: '6px 6px 0 var(--dark2)', position: 'relative', animation: 'print .7s cubic-bezier(.2,.9,.3,1) both', transform: 'rotate(-3deg)' }}>
        <div style={{ padding: '16px 20px 14px', display: 'flex', flexDirection: 'column', gap: 6, borderBottom: '2px dashed rgba(255,255,255,.45)' }}>
          <div className="between" style={{ fontFamily: mono, fontSize: 12, opacity: 0.8 }}>
            <span>ADMIT ONE · {TYPE_META[item.type].label.toUpperCase()}</span>
            <span>No. {String(number ?? '').padStart(3, '0')}</span>
          </div>
          <span className="display" style={{ fontSize: item.title.length > 18 ? 23 : 30, lineHeight: 1, paddingRight: entry.favorite ? 64 : 0 }}>{item.title}</span>
          <span style={{ fontFamily: mono, fontSize: 13 }}>{sub}</span>
        </div>
        <div style={{ padding: '12px 20px 16px', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontFamily: mono, fontSize: 11 }}>
          <div className="stack" style={{ gap: 2 }}><span style={{ opacity: 0.7 }}>DATE</span><span style={{ fontSize: 14 }}>{stub(entry.finishedOn)}</span></div>
          <div className="stack" style={{ gap: 2 }}><span style={{ opacity: 0.7 }}>GENRE</span><span style={{ fontSize: 14 }}>{(item.genres[0] ?? '—').toUpperCase()}</span></div>
          <div className="stack" style={{ gap: 2 }}><span style={{ opacity: 0.7 }}>GRADE</span><span style={{ fontSize: 14 }}>{entry.rating ? '★'.repeat(Math.floor(entry.rating)) + (entry.rating % 1 ? '½' : '') : '—'}</span></div>
        </div>
        <span style={{ position: 'absolute', left: -10, top: 'calc(50% + 6px)', width: 20, height: 20, borderRadius: 999, background: 'var(--block)' }} />
        <span style={{ position: 'absolute', right: -10, top: 'calc(50% + 6px)', width: 20, height: 20, borderRadius: 999, background: 'var(--block)' }} />
        {entry.favorite && (
          <span style={{ position: 'absolute', right: 12, top: 34, width: 62, height: 62, borderRadius: 999, border: '3px solid currentColor', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: 'rotate(14deg)', fontFamily: mono, fontSize: 10, textAlign: 'center', lineHeight: 1.1, opacity: 0.85 }}>
            ALL-TIME<br />FAVE
          </span>
        )}
      </div>

      <div className="stack" style={{ marginTop: 30, width: '100%', maxWidth: 360, gap: 10 }}>
        {cleared.map((q) => (
          <div key={q.id} className="row" style={{ gap: 12, padding: '10px 14px', borderRadius: 14, background: 'var(--lime)', color: 'var(--ink)' }}>
            <span style={{ animation: 'pop .5s .4s both' }}><BadgeArt kind={q.kind} size={44} /></span>
            <div className="stack" style={{ gap: 1 }}>
              <span style={{ fontSize: 12 }}>Quest cleared</span>
              <span style={{ fontWeight: 700, fontSize: 16 }}>{badgeName(q.kind)}</span>
            </div>
          </div>
        ))}
        <div className="grid2">
          <div className="stack" style={{ padding: '12px 14px', borderRadius: 14, background: 'var(--dark2)', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--blockmuted)' }}>{monthOnly ? `Dot on ${new Date(entry.finishedOn + 'T12:00:00').toLocaleDateString('en-US', { month: 'long' })}'s row` : entry.finishedOn === today() ? "Today's square" : `Square for ${stub(entry.finishedOn)}`}</span>
            <div className="row"><span style={{ width: 22, height: 22, borderRadius: 4, background: color, animation: 'pop .5s .6s both' }} /><span style={{ fontWeight: 600, fontSize: 14 }}>{monthOnly ? 'Added' : 'Colored in'}</span></div>
          </div>
          <div className="stack" style={{ padding: '12px 14px', borderRadius: 14, background: 'var(--dark2)', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--blockmuted)' }}>{goal ? goal.title : `Finished in ${year}`}</span>
            <span style={{ fontWeight: 700, fontSize: 14 }}>{goal && pace ? `${pace.value} of ${goal.target}` : finishedIn(lib, year).length}</span>
            {pace && <div className="bar" style={{ background: 'var(--blockline)', height: 6 }}><span style={{ width: `${pace.pct * 100}%`, background: 'var(--lime)' }} /></div>}
          </div>
        </div>
      </div>
      <button className="btn block" style={{ marginTop: 'auto', maxWidth: 360, background: 'var(--bg)', color: 'var(--ink)', border: 0 }} onClick={nav.close}>
        Add to my log
      </button>
    </div>
  );
}
