import { useState } from 'react';
import { Cover, toast } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { setStatus } from '../lib/actions';
import { PICK_MOODS, PICK_TIMES, rankPicks, type PickMood, type PickTime } from '../lib/pick';
import type { Library } from '../lib/stats';
import { TYPE_META, type MediaType } from '../types';
import type { Nav } from '../App';

export function PickSheet({ lib, type, nav }: { lib: Library; type: MediaType | 'all'; nav: Nav }) {
  const [time, setTime] = useState<PickTime>();
  const [mood, setMood] = useState<PickMood>();
  const [skipped, setSkipped] = useState(0);
  const picks = rankPicks(lib, { type, time, mood });
  const pick = picks[skipped % picks.length];
  if (!pick) return null;
  const { entry, reasons } = pick;
  const item = entry.item;
  // Say so when the best pick misses the mood, rather than passing it off as a match.
  const miss = !mood || picks[0].moodMatch ? '' : picks.some((p) => p.moodMatch) ? "Nothing fits both. Here's the closest." : "Nothing fits that mood. Here's the closest.";

  const start = async () => {
    await setStatus(entry.id!, 'active');
    toast('Added to In progress');
    nav.close();
  };

  return (
    <Sheet onClose={nav.close} label="Pick for me">
      <h2 className="h2" style={{ fontSize: 24 }}>Pick for me</h2>
      <p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>From the {picks.length} {type === 'all' ? 'things' : { book: 'books', comic: 'comics', tv: 'shows', movie: 'movies', game: 'games' }[type]} in Up next</p>

      <Choice label="Time you have" options={PICK_TIMES} value={time} onChange={(v) => { setTime(v); setSkipped(0); }} />
      <Choice label="Mood" options={PICK_MOODS} value={mood} onChange={(v) => { setMood(v); setSkipped(0); }} />

      {miss && <p className="muted" style={{ fontSize: 13, margin: '14px 0 0' }}>{miss}</p>}
      <button className="card row" onClick={() => nav.entry(entry.id!)} aria-label={`Open ${item.title}`} style={{ marginTop: miss ? 8 : 18, width: '100%', minHeight: 172, textAlign: 'left', gap: 14, alignItems: 'flex-start' }}>
        <Cover item={item} w={100} h={144} />
        <span className="stack" aria-live="polite" style={{ gap: 4, minWidth: 0, flex: 1 }}>
          <span className="eyebrow">{TYPE_META[item.type].label}{item.season ? ` · Season ${item.season}` : ''}</span>
          <span className="display" style={{ fontSize: 20, lineHeight: 1.05, overflowWrap: 'anywhere' }}>{item.title}</span>
          {item.creator && <span className="muted" style={{ fontSize: 13 }}>{item.creator}</span>}
          <span className="stack" style={{ gap: 3, marginTop: 6, fontSize: 13, lineHeight: 1.3 }}>
            {reasons.slice(0, 3).map((r) => <span key={r}>{r}</span>)}
          </span>
        </span>
      </button>

      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" style={{ flex: 1, height: 52 }} disabled={picks.length < 2} onClick={() => setSkipped(skipped + 1)}>Something else</button>
        <button className="btn solid" style={{ flex: 1, height: 52 }} onClick={start}>Start now</button>
      </div>
    </Sheet>
  );
}

/** One row of chips. Tapping the chosen one again clears it. */
function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value?: T; onChange: (v?: T) => void }) {
  return (
    <div role="group" aria-label={label} style={{ marginTop: 16 }}>
      <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
      <div className="chips" style={{ marginTop: 6 }}>
        {options.map((o) => (
          <button key={o.id} className={`chip ${value === o.id ? 'on' : ''}`} style={{ height: 40 }} aria-pressed={value === o.id} onClick={() => onChange(value === o.id ? undefined : o.id)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}
