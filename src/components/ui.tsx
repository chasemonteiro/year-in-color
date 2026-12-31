import React, { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useCover } from '../hooks';
import type { Item, MediaType } from '../types';
import { TYPE_META } from '../types';

export function Icon({ name, size = 22, stroke = 2 }: { name: string; size?: number; stroke?: number }) {
  const paths: Record<string, ReactNode> = {
    year: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></>,
    shelf: <path d="M5 4h4v16H5zM10 4h4v16h-4zM15 5l4 1-3 14-4-1z" />,
    quests: <path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z" />,
    insights: <path d="M12 3a6 6 0 0 0-3 11v3h6v-3a6 6 0 0 0-3-11zM10 21h4" />,
    plus: <path d="M12 5v14M5 12h14" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
    gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
    swap: <path d="M4 9h13l-3-3M20 15H7l3 3" />,
    back: <path d="M15 5l-7 7 7 7" />,
    close: <path d="M6 6l12 12M18 6L6 18" />,
    heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function Flame({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="var(--flame)" aria-hidden="true">
      <path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-5 0-9z" />
    </svg>
  );
}

export function Cover({ item, w = 44, h = 64 }: { item: Item; w?: number | string; h?: number | string }) {
  const url = useCover(item.id, item.coverUrl);
  const color = TYPE_META[item.type].color;
  if (url) return <img className="cover" src={url} alt="" style={{ width: w, height: h }} />;
  // No cover art: draw one, picked by the title so it stays the same everywhere.
  const h0 = [...item.title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const v = h0 % 3;
  const big = typeof w !== 'number' || w >= 64;
  const alt = `var(--${(['tv', 'movie', 'book', 'game'] as const).filter((t) => t !== item.type)[h0 % 3]})`;
  const art = {
    book: v === 0 ? <><circle cx="50" cy="96" r="34" fill={alt} /><path d="M0 104h100v40H0z" fill="rgba(0,0,0,.22)" /></> : v === 1 ? <><path d="M0 144L62 60l38 50v34z" fill="rgba(0,0,0,.24)" /><circle cx="72" cy="62" r="13" fill={alt} /></> : <><path d="M14 144V96a36 36 0 0 1 72 0v48z" fill="rgba(0,0,0,.24)" /><path d="M32 144V98a18 18 0 0 1 36 0v46z" fill={alt} /></>,
    comic: <><path d="M8 60h48v34H8zM62 60h30v34H62z" fill="rgba(0,0,0,.2)" /><path d="M8 100h84v36H8z" fill={alt} /><path d="M20 136l14-22 12 13 16-20 20 29z" fill="rgba(255,255,255,.75)" /></>,
    tv: <><circle cx="50" cy="144" r="74" fill="rgba(255,255,255,.18)" /><circle cx="50" cy="144" r="52" fill="rgba(255,255,255,.22)" /><circle cx="50" cy="144" r="30" fill={alt} /></>,
    movie: v ? <><path d="M100 50L0 104v40h100z" fill="rgba(0,0,0,.24)" /><circle cx="28" cy="76" r="16" fill={alt} /></> : <><path d="M50 54L-10 144h120z" fill="rgba(255,255,255,.22)" /><path d="M50 80L16 144h68z" fill={alt} /></>,
    game: <><path d="M0 114h25V90h25v24h25V66h25v78H0z" fill="rgba(0,0,0,.24)" /><path d="M50 66h25v24H50z" fill={alt} /></>,
  }[item.type];
  return (
    <div className="cover made" style={{ width: w, height: h, background: color, color: TYPE_META[item.type].on }} aria-hidden="true">
      <svg viewBox="0 0 100 144" preserveAspectRatio="xMidYMax slice">{art}</svg>
      {big && <span>{item.title}</span>}
    </div>
  );
}

export function TypeDot({ type, size = 9 }: { type: MediaType; size?: number }) {
  return <span style={{ width: size, height: size, borderRadius: 2, background: TYPE_META[type].color, display: 'inline-block', flexShrink: 0 }} />;
}

export function Stars({ value, onChange, size = 30 }: { value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  const v = value ?? 0;
  const slide = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null);
  const slid = useRef(false);
  // Slide across to rate in halves. Sliding off the left end clears it. Tapping still works.
  const slideProps = onChange && {
    onPointerDown: (e: React.PointerEvent) => {
      slide.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
      slid.current = false;
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const s = slide.current;
      if (!s || s.id !== e.pointerId) return;
      if (!s.on) {
        const dx = Math.abs(e.clientX - s.x);
        if (dx < 6 || dx < Math.abs(e.clientY - s.y)) return;
        s.on = true;
        slid.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const box = e.currentTarget.getBoundingClientRect();
      const at = Math.min(5, Math.max(0, Math.ceil(((e.clientX - box.left) / box.width) * 10) / 2));
      if (at !== v) onChange(at || undefined);
    },
    onPointerUp: () => { slide.current = null; },
    onPointerCancel: () => { slide.current = null; },
    onClickCapture: (e: React.MouseEvent) => {
      if (slid.current) e.stopPropagation();
      slid.current = false;
    },
  };
  return (
    <div className="row" {...slideProps} style={{ gap: 2, touchAction: onChange ? 'pan-y' : undefined }} role={onChange ? undefined : 'img'} aria-label={`${v} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = v >= n ? 1 : v >= n - 0.5 ? 0.5 : 0;
        const star = (
          <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <defs>
              <linearGradient id={`half${n}`}>
                <stop offset="50%" stopColor="var(--star)" />
                <stop offset="50%" stopColor="transparent" />
              </linearGradient>
            </defs>
            <path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill={fill === 1 ? 'var(--star)' : fill === 0.5 ? `url(#half${n})` : 'transparent'} stroke="currentColor" strokeWidth="1.5" />
          </svg>
        );
        if (!onChange) return <span key={n}>{star}</span>;
        // tap once = full star, tap the same full star again = half star, again = clear
        const next = v === n ? n - 0.5 : v === n - 0.5 ? (n === 1 ? undefined : n - 1) : n;
        return (
          <button key={n} type="button" className="star" aria-label={`${n} stars`} onClick={() => onChange(next)}>
            {star}
          </button>
        );
      })}
    </div>
  );
}

/** Tiny on-device diagnostics log (last 40 events), shown in Settings. */
export function diag(msg: string) {
  try {
    const log: string[] = JSON.parse(localStorage.getItem('diag') ?? '[]');
    log.push(`${new Date().toISOString().slice(11, 23)} ${msg}`);
    localStorage.setItem('diag', JSON.stringify(log.slice(-40)));
  } catch {
    /* ignore */
  }
}

interface Toast {
  id: number;
  msg: string;
  undo?: () => Promise<void>;
}
let toastSetter: ((t: Toast | null) => void) | null = null;
let toastId = 0;
/** Show a short message. Pass `undo` to offer an Undo button, which keeps it up a little longer. */
export function toast(msg: string, undo?: () => Promise<void>) {
  // A new id each time, so the same words twice in a row still show as a new message.
  toastSetter?.({ id: ++toastId, msg, undo });
}
export function clearToast() {
  toastSetter?.(null);
}
export function Toaster() {
  const [t, setT] = useState<Toast | null>(null);
  const el = useRef<HTMLDivElement>(null);
  // Over an open sheet, show at the top so it doesn't cover the sheet's buttons.
  useLayoutEffect(() => {
    el.current?.classList.toggle('high', !!document.querySelector('.sheet-backdrop:not([inert])'));
  }, [t]);
  useEffect(() => {
    toastSetter = setT;
    return () => {
      toastSetter = null;
    };
  }, []);
  useEffect(() => {
    if (!t) return;
    const timer = setTimeout(() => setT(null), t.undo ? 5000 : 2200);
    return () => clearTimeout(timer);
  }, [t]);
  if (!t) return null;
  const undo = () => {
    clearToast();
    t.undo!().then(() => toast('Undone'), (err: Error) => toast(`Couldn't undo: ${err.message}`));
  };
  return (
    <div key={t.id} ref={el} className={`toast ${t.undo ? 'has-undo' : ''}`} role="status">
      {t.msg}
      {t.undo && <button type="button" onClick={undo}>Undo</button>}
    </div>
  );
}

export function TagInput({ values, onChange, suggestions = [], placeholder }: { values: string[]; onChange: (v: string[]) => void; suggestions?: string[]; placeholder: string }) {
  const [text, setText] = useState('');
  // Refs so a blur and a tap that land in the same moment both see the latest state.
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const textRef = useRef(text);
  textRef.current = text;
  const picking = useRef(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Use the list's spelling when the typed word matches one ("fantasy" -> "Fantasy"). */
  const canonical = (t: string) => suggestions.find((s) => s.toLowerCase() === t.toLowerCase()) ?? t;
  const add = (t: string) => {
    const v = canonical(t.trim());
    const cur = valuesRef.current;
    if (v && !cur.some((x) => x.toLowerCase() === v.toLowerCase())) {
      const next = [...cur, v];
      diag(`genres now ${next.join(', ')}`);
      valuesRef.current = next;
      onChange(next);
    }
    textRef.current = '';
    setText('');
  };
  const lastPick = useRef(0);
  const down = useRef<{ x: number; y: number } | null>(null);
  const pick = (s: string, how: string) => {
    // A tap can arrive as pointerup and then click; only take the first.
    if (Date.now() - lastPick.current < 600) return;
    lastPick.current = Date.now();
    clearTimeout(blurTimer.current);
    picking.current = false;
    diag(`genre pick "${s}" via ${how}`);
    add(s);
  };
  // Handlers for a tappable suggestion: adds on finger-up (if it wasn't a scroll), with click as a fallback.
  const tapProps = (get: () => string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      picking.current = true;
      down.current = { x: e.clientX, y: e.clientY };
      diag(`pointerdown ${e.pointerType}`);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const d = down.current;
      down.current = null;
      if (d && Math.abs(e.clientX - d.x) < 10 && Math.abs(e.clientY - d.y) < 10) pick(get(), 'pointerup');
    },
    onPointerCancel: () => {
      picking.current = false;
      down.current = null;
      diag('pointercancel');
    },
    onClick: () => pick(get(), 'click'),
  });
  const q = text.trim().toLowerCase();
  const extra = suggestions.filter((s) => !values.includes(s) && (!q || s.toLowerCase().includes(q))).slice(0, 10);
  return (
    <div className="stack">
      <div className="chips">
        {values.map((v) => (
          <button key={v} type="button" className="chip on" onClick={() => onChange(valuesRef.current.filter((x) => x !== v))} aria-label={`Remove ${v}`}>
            {v} ×
          </button>
        ))}
        <input
          className="chip"
          style={{ width: 130, outline: 'none' }}
          value={text}
          placeholder={placeholder}
          enterKeyHint="done"
          autoCapitalize="words"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(textRef.current);
            }
          }}
          onFocus={() => clearTimeout(blurTimer.current)}
          onBlur={() => {
            // Wait a beat: on iPhone the keyboard closes (blur) before a tapped suggestion
            // gets its click. Saving here first would reshuffle the list under your finger.
            clearTimeout(blurTimer.current);
            diag(`blur text="${textRef.current}" picking=${picking.current}`);
            blurTimer.current = setTimeout(() => {
              if (!picking.current && textRef.current.trim()) add(textRef.current);
              picking.current = false;
            }, 400);
          }}
        />
        {text.trim() && (
          <button
            type="button"
            className="chip on"
            {...tapProps(() => textRef.current)}
          >
            Add “{canonical(text.trim())}”
          </button>
        )}
      </div>
      {extra.length > 0 && (
        <div className="chips scroll">
          {extra.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              style={{ borderStyle: 'dashed' }}
              {...tapProps(() => s)}
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
