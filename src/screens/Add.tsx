import { useEffect, useRef, useState } from 'react';
import { addItemWithEntry } from '../lib/actions';
import { db, today } from '../db';
import { GENRES } from '../lib/genres';
import { enrichScreen, searchAll, type SearchResult } from '../lib/search';
import { Cover, Icon, TagInput, diag, toast } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { MEDIA_TYPES, TYPE_META, isReading, type MediaType, type Status } from '../types';
import type { Nav } from '../App';

const STATUS_LABEL: Record<MediaType, Record<'want' | 'active' | 'done', string>> = {
  book: { want: 'Want to read', active: 'Reading', done: 'Finished' },
  comic: { want: 'Want to read', active: 'Reading', done: 'Finished' },
  tv: { want: 'Want to watch', active: 'Watching', done: 'Finished' },
  movie: { want: 'Want to watch', active: 'Watching', done: 'Watched' },
  game: { want: 'Want to play', active: 'Playing', done: 'Finished' },
};

/** How many results to show before "Show more". */
const PAGE = 15;

export function Add({ nav }: { nav: Nav }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState<MediaType | 'all'>('all');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<SearchResult | null>(null);
  const [manual, setManual] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const seq = useRef(0);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        if (!navigator.onLine) throw new Error('offline');
        const r = await searchAll(q.trim(), type);
        if (id === seq.current) {
          setResults(r.results);
          setShown(PAGE);
          setMissing(r.missingKeys);
        }
      } catch {
        if (id === seq.current) setError("Can't search right now (offline?). You can still add it by hand.");
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q, type]);

  return (
    <div className="full paper">
      <div className="screen" style={{ minHeight: '100%' }}>
        <div className="between">
          <h1 className="h2" style={{ fontSize: 28 }}>Add</h1>
          <button className="btn small" style={{ border: 0 }} onClick={nav.close}>Cancel</button>
        </div>
        <div className="row card" style={{ marginTop: 12, padding: '0 12px', border: '1px solid var(--line)' }}>
          <Icon name="search" size={18} />
          <input autoFocus aria-label="Search" placeholder="Title, author or series" value={q} onChange={(e) => setQ(e.target.value)} style={{ border: 0, outline: 0, flex: 1, height: 48, fontSize: 16, background: 'transparent' }} />
        </div>
        <div className="chips scroll" style={{ marginTop: 10 }}>
          {(['all', ...MEDIA_TYPES] as const).map((t) => (
            <button key={t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>
              {t === 'all' ? 'All' : TYPE_META[t].plural}
            </button>
          ))}
        </div>

        {missing.length > 0 && (
          <button className="card" onClick={nav.settings} style={{ marginTop: 12, width: '100%', textAlign: 'left', border: 0, fontSize: 13 }}>
            {missing.includes('TMDB') && 'Movies and TV need a free TMDB key. '}
            {missing.includes('RAWG') && 'Games need a free RAWG key. '}
            <b>Add keys in Settings →</b>
          </button>
        )}
        {error && <p className="muted" style={{ fontSize: 13 }}>{error}</p>}
        {loading && <p className="muted" style={{ fontSize: 13 }}>Searching…</p>}

        <div className="stack" style={{ marginTop: 12 }}>
          {results.slice(0, type === 'all' ? undefined : shown).map((r) => (
            <button key={r.externalId} className="list-item" onClick={() => setPicked(r)}>
              <Cover item={{ ...r, createdAt: '' }} w={40} h={58} />
              <span className="stack" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{r.title}</span>
                <span className="muted" style={{ fontSize: 12 }}>{r.meta}</span>
                <span style={{ fontSize: 11, fontWeight: 700 }}>{TYPE_META[r.type].label}</span>
              </span>
              <Icon name="plus" size={20} />
            </button>
          ))}
          {type !== 'all' && results.length > shown && <button className="btn block" onClick={() => setShown(shown + PAGE)}>Show more</button>}
        </div>

        <div className="between" style={{ marginTop: 14, padding: '12px 14px', border: '1.5px dashed var(--ink)', borderRadius: 14 }}>
          <span className="muted" style={{ fontSize: 13 }}>Not listed, or offline?</span>
          <button className="btn small" onClick={() => setManual(true)}>Enter manually</button>
        </div>
      </div>
      {picked && <Confirm result={picked} nav={nav} onClose={() => setPicked(null)} />}
      {manual && <Manual initialTitle={q} initialType={type === 'all' ? 'book' : type} onClose={() => setManual(false)} onDone={(r) => { setManual(false); setPicked(r); }} />}
    </div>
  );
}

function Confirm({ result, nav, onClose }: { result: SearchResult; nav: Nav; onClose: () => void }) {
  const [r, setR] = useState(result);
  const [season, setSeason] = useState<number | undefined>();
  const [platform, setPlatform] = useState<string>('');
  const [started, setStarted] = useState(today());
  const [startUnknown, setStartUnknown] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (result.source === 'tmdb') enrichScreen(result).then((x) => {
      setR(x);
      if (x.seasons?.length) setSeason(x.seasons[x.seasons.length - 1].number);
    });
  }, [result]);
  const labels = STATUS_LABEL[r.type];

  const add = async (status: Status) => {
    if (status !== 'want' && !startUnknown && started > today()) return;
    setBusy(true);
    const s = r.seasons?.find((x) => x.number === season);
    const { seasons: _s, meta: _m, ...item } = r;
    let entryId: number;
    try {
      ({ entryId } = await addItemWithEntry(
        { ...item, season: s?.number ?? item.season, length: s ? s.episodes : item.length },
        status === 'done' ? 'active' : status,
        { platform: platform || undefined, ...(status === 'want' ? {} : startUnknown ? { startUnknown: true, startedOn: undefined } : { startedOn: started || today() }) },
      ));
      if (!(await db.entries.get(entryId))) throw new Error('The save did not stick');
      diag(`added entry ${entryId} "${item.title}" as ${status}`);
    } catch (err) {
      setBusy(false);
      diag(`add FAILED ${(err as Error).message}`);
      toast(`Couldn't save: ${(err as Error).message}. Try again.`);
      return;
    }
    onClose();
    if (status === 'done') nav.finish(entryId);
    else {
      toast(status === 'want' ? 'Added to your want list' : 'Added to In progress');
      nav.close();
    }
  };

  return (
    <Sheet onClose={onClose} label={`Add ${r.title}`} dismissable={false}>
      <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
        <Cover item={{ ...r, createdAt: '' }} w={64} h={92} />
        <div className="stack" style={{ gap: 4 }}>
          <span className="eyebrow">{TYPE_META[r.type].label}</span>
          <span className="display" style={{ fontSize: 20, lineHeight: 1.05 }}>{r.title}</span>
          <span className="muted" style={{ fontSize: 12 }}>
            {[r.creator, r.year, r.type === 'movie' && r.length && `${Math.floor(r.length / 60)}h ${r.length % 60}m`, isReading(r.type) && r.length && `${r.length} pages`].filter(Boolean).join(' · ')}
          </span>
          {r.genres.length > 0 && <span className="muted" style={{ fontSize: 12 }}>{r.genres.join(', ')}</span>}
        </div>
      </div>
      {r.seasons && r.seasons.length > 0 && (
        <label className="field" style={{ marginTop: 16 }}>
          Season
          <div className="chips scroll">
            {r.seasons.map((s) => (
              <button key={s.number} className={`chip ${season === s.number ? 'on' : ''}`} onClick={() => setSeason(s.number)}>
                S{s.number} · {s.episodes} eps
              </button>
            ))}
          </div>
        </label>
      )}
      {r.source === 'openlibrary' && (
        <div className="field" style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>
          Add it as
          <div className="chips">
            {(['book', 'comic'] as const).map((t) => (
              <button key={t} type="button" className={`chip ${r.type === t ? 'on' : ''}`} aria-pressed={r.type === t} onClick={() => { setR({ ...r, type: t }); setPlatform(''); }}>{TYPE_META[t].label}</button>
            ))}
          </div>
        </div>
      )}
      {r.type === 'book' && (
        <label className="field" style={{ marginTop: 16 }}>
          Format
          <div className="chips">
            {['Print', 'Kindle', 'Audiobook'].map((p) => (
              <button key={p} className={`chip ${platform === p ? 'on' : ''}`} onClick={() => setPlatform(platform === p ? '' : p)}>{p}</button>
            ))}
          </div>
        </label>
      )}
      <div className="between" style={{ marginTop: 16 }}>
        <span style={{ fontWeight: 600, fontSize: 14 }}>Started on</span>
        <div className="row">
          {!startUnknown && <input type="date" className="chip" value={started} max={today()} onChange={(e) => e.target.value && setStarted(e.target.value)} aria-label="Started on" />}
          <button type="button" className={`chip ${startUnknown ? 'on' : ''}`} aria-pressed={startUnknown} onClick={() => setStartUnknown(!startUnknown)}>Don't remember</button>
        </div>
      </div>
      {!startUnknown && started > today() && <p role="alert" style={{ margin: '4px 0 0', color: 'var(--danger)', fontSize: 13, fontWeight: 600 }}>That start date is in the future.</p>}
      <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>Adding something from earlier? Set when you started, or tap Don't remember. You'll pick the finish date (or just the month) next.</p>
      <div className="grid2" style={{ marginTop: 16, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <button className="btn" disabled={busy} onClick={() => add('want')}>{labels.want.split(' ')[0]}</button>
        <button className="btn solid" disabled={busy} onClick={() => add('active')}>{labels.active}</button>
        <button className="btn" disabled={busy} onClick={() => add('done')}>{labels.done}</button>
      </div>
      <p className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 10 }}>{labels.want} · {labels.active} now · Already {labels.done.toLowerCase()}</p>
    </Sheet>
  );
}

function Manual({ initialTitle, initialType, onClose, onDone }: { initialTitle: string; initialType: MediaType; onClose: () => void; onDone: (r: SearchResult) => void }) {
  const [type, setType] = useState<MediaType>(initialType);
  const [title, setTitle] = useState(initialTitle);
  const [creator, setCreator] = useState('');
  const [year, setYear] = useState('');
  const [length, setLength] = useState('');
  const [season, setSeason] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const lengthLabel = { book: 'Pages (optional, for page goals)', comic: 'Pages (optional, for page goals)', tv: 'Episodes this season', movie: 'Runtime (minutes)', game: 'Hours to beat (estimate)' }[type];
  return (
    <Sheet onClose={onClose} label="Add manually" dismissable={false}>
      <h2 className="h2">Add by hand</h2>
      <div className="stack" style={{ gap: 12, marginTop: 12 }}>
        <div className="chips">
          {MEDIA_TYPES.map((t) => (
            <button key={t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{TYPE_META[t].label}</button>
          ))}
        </div>
        <label className="field">Title<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field">{{ book: 'Author', comic: 'Writer', tv: 'Network or creator', movie: 'Director', game: 'Studio' }[type]}<input className="input" value={creator} onChange={(e) => setCreator(e.target.value)} /></label>
        <div className="grid2">
          <label className="field">Year<input className="input" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} /></label>
          {type === 'tv' && <label className="field">Season<input className="input" inputMode="numeric" value={season} onChange={(e) => setSeason(e.target.value)} /></label>}
        </div>
        <label className="field">{lengthLabel}<input className="input" inputMode="numeric" value={length} onChange={(e) => setLength(e.target.value)} /></label>
        <label className="field">Genres<TagInput values={genres} onChange={setGenres} suggestions={GENRES} placeholder="Add genre" /></label>
        <button
          className="btn solid block"
          disabled={!title.trim()}
          onClick={() =>
            onDone({
              type,
              title: title.trim(),
              creator: creator.trim() || undefined,
              year: Number(year) || undefined,
              length: Number(length) || undefined,
              season: Number(season) || undefined,
              genres,
              source: 'manual',
              meta: '',
            })
          }
        >
          Next
        </button>
      </div>
    </Sheet>
  );
}
