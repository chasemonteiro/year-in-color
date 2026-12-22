import { useEffect, useState, type ReactNode } from 'react';
import type { Joined, Time } from '../lib/stats';
import { TYPE_META, type Quest } from '../types';
import { badgeName } from '../lib/quests';
import { BadgeArt } from './BadgeArt';
import { Cover, Icon, Stars } from './ui';

export interface Slide {
  bg: string;
  fg?: string;
  body: ReactNode;
  /** Has fields or buttons: scrolls, and taps don't turn the page. */
  interactive?: boolean;
}

/** Full-screen, tap-through story. Tap right to go on, left to go back. */
export function Story({ title, slides, doneLabel, keysOff, onClose, children }: { title: string; slides: Slide[]; doneLabel: string; keysOff?: boolean; onClose: () => void; children?: ReactNode }) {
  const [i, setI] = useState(0);
  const last = slides.length - 1;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (keysOff || (e.target instanceof Element && e.target.closest('input, textarea'))) return;
      if (e.key === 'ArrowRight') setI((v) => Math.min(last, v + 1));
      if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1));
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last, onClose, keysOff]);
  const s = slides[i];
  const tap = (e: React.MouseEvent) => {
    const x = e.clientX / window.innerWidth;
    if (x < 0.3) setI(Math.max(0, i - 1));
    else if (i < last) setI(i + 1);
  };

  return (
    <div role="dialog" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 60, background: s.bg, color: s.fg ?? '#fff', transition: 'background .4s', display: 'flex', flexDirection: 'column', paddingTop: 'max(14px, env(safe-area-inset-top))', paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}>
      <div className="row" style={{ gap: 4, padding: '0 14px' }}>
        {slides.map((_, k) => (
          <span key={k} style={{ flex: 1, height: 3, borderRadius: 2, background: k <= i ? 'currentColor' : 'rgba(127,127,127,.35)', opacity: k <= i ? 0.9 : 1 }} />
        ))}
      </div>
      <div className="between" style={{ padding: '10px 14px 0' }}>
        <span className="eyebrow" style={{ color: 'inherit', opacity: 0.75 }}>{title}</span>
        <button onClick={onClose} aria-label="Close" style={{ border: 0, background: 'none', color: 'inherit', padding: 6 }}>
          <Icon name="close" />
        </button>
      </div>
      <div key={i} onClick={s.interactive ? undefined : tap} style={{ flex: 1, minHeight: 0, animation: 'rise .45s ease both', ...(s.interactive ? { padding: '22px 22px 16px', overflowY: 'auto', overscrollBehavior: 'contain' } : { padding: '10px 26px', display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }) }}>
        {s.body}
      </div>
      <div className="between" style={{ padding: '0 22px' }}>
        <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} aria-label="Back" style={{ border: 0, background: 'none', color: 'inherit', opacity: i === 0 ? 0 : 0.7, fontSize: 14, padding: 8 }}>‹ Back</button>
        {i < last ? (
          <button onClick={() => setI(i + 1)} aria-label="Next" style={{ border: 0, background: 'none', color: 'inherit', fontSize: 14, fontWeight: 700, padding: 8 }}>Next ›</button>
        ) : (
          <button onClick={onClose} className="btn" style={{ background: 'var(--lime)', color: 'var(--block)', border: 0 }}>{doneLabel}</button>
        )}
      </div>
      {children}
    </div>
  );
}

export const Big = ({ children, size = 96 }: { children: ReactNode; size?: number }) => <div className="display" style={{ fontSize: Math.round(size * 0.68), lineHeight: 0.98 }}>{children}</div>;
export const Line = ({ children, o = 0.85 }: { children: ReactNode; o?: number }) => <p style={{ fontSize: 17, lineHeight: 1.4, margin: '14px 0 0', opacity: o }}>{children}</p>;

export function TimeSpent({ time }: { time: Time }) {
  const rows: [number, string][] = [
    [time.pages, 'pages read'],
    [time.listenHours, time.listenHours === 1 ? 'hour of audiobooks' : 'hours of audiobooks'],
    [time.episodes, time.episodes === 1 ? 'episode' : 'episodes'],
    [time.movieHours, time.movieHours === 1 ? 'hour of movies' : 'hours of movies'],
    [time.gameHours, time.gameHours === 1 ? 'hour played' : 'hours played'],
  ];
  return (
    <>
      <span className="eyebrow" style={{ color: 'inherit' }}>Where the time went</span>
      <div className="stack" style={{ gap: 18, marginTop: 16 }}>
        {rows.filter(([v]) => v > 0).map(([v, l]) => (
          <div key={l}>
            <Big size={72}>{v.toLocaleString()}</Big>
            <span style={{ fontSize: 17, opacity: 0.85 }}>{l}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** One finished thing: cover, title and stars. */
export function PickRow({ e, rank }: { e: Joined; rank?: number }) {
  return (
    <div className="row" style={{ gap: 12 }}>
        {rank && <span className="display" style={{ fontSize: 21, width: 20 }}>{rank}</span>}
        <span style={{ borderRadius: 6, boxShadow: '0 0 0 2px rgba(255,255,255,.85)', display: 'flex' }}><Cover item={e.item} w={40} h={58} /></span>
        <span className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.item.title}{e.favorite ? ' ♥' : ''}</span>
          <span style={{ fontSize: 12, opacity: 0.8 }}>{TYPE_META[e.item.type].label}{e.item.creator ? ` · ${e.item.creator}` : ''}</span>
        </span>
        {e.rating ? <Stars value={e.rating} size={14} /> : null}
      </div>
  );
}

export function BadgeList({ title, badges }: { title: string; badges: Quest[] }) {
  return (
    <>
      <span className="eyebrow">{title}</span>
      <Big size={64}>{badges.length}</Big>
      <div className="stack" style={{ gap: 12, marginTop: 18 }}>
        {badges.map((b) => (
          <div key={b.id} className="row" style={{ gap: 12 }}>
            <BadgeArt kind={b.kind} size={46} />
            <span className="stack" style={{ gap: 1 }}>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{badgeName(b.kind)}</span>
              <span style={{ fontSize: 13, lineHeight: 1.3 }}>{b.earned}</span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
