import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toISODate } from '../db';
import { dayLog } from '../lib/dayLog';
import { nameOf } from '../lib/quests';
import type { Library } from '../lib/stats';
import { TYPE_META, type MediaType } from '../types';

interface Spot {
  m: number;
  d: number;
  /** The square's center, and its size, within the grid. */
  x: number;
  y: number;
  size: number;
}

const HOLD = 180;
const WIDTH = 236;

/**
 * Makes the year grid touchable. Slide sideways (or hold, then move any way) to read each day, or tap one.
 * A quick up or down swipe still scrolls the page. The day stays up after you let go, so you can open what's in it.
 */
export function DayScrubber({ lib, year, colors, onOpen, children }: { lib: Library; year: number; colors: Map<string, MediaType>; onOpen: (entryId: number) => void; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [sliding, setSliding] = useState(false);

  /** The square nearest a point on the screen. */
  const find = (x: number, y: number): Spot | null => {
    const box = root.current!.getBoundingClientRect();
    const rows = [...root.current!.querySelectorAll<HTMLElement>('[data-month]')].map((r) => r.getBoundingClientRect());
    if (!rows.length) return null;
    let m = 0;
    rows.forEach((r, i) => { if (Math.abs(y - (r.top + r.height / 2)) < Math.abs(y - (rows[m].top + rows[m].height / 2))) m = i; });
    const r = rows[m];
    const step = r.width / 31;
    const d = Math.min(new Date(year, m + 1, 0).getDate(), Math.max(1, Math.ceil((x - r.left) / step)));
    return { m, d, x: r.left - box.left + (d - 0.5) * step, y: r.top - box.top + r.height / 2, size: r.height };
  };
  const show = (x: number, y: number) => {
    const s = find(x, y);
    setSpot((old) => (old && s && old.m === s.m && old.d === s.d ? old : s));
  };
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });

  useEffect(() => {
    const el = root.current!;
    let start: { id: number; x: number; y: number } | null = null;
    let at = { x: 0, y: 0 };
    let active = false;
    let hold: ReturnType<typeof setTimeout> | undefined;
    const begin = () => {
      active = true;
      clearTimeout(hold);
      setSliding(true);
      showRef.current(at.x, at.y);
    };
    const reset = () => {
      clearTimeout(hold);
      start = null;
      active = false;
      setSliding(false);
    };
    const finger = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === start?.id);
    const onStart = (e: TouchEvent) => {
      if (start || e.touches.length > 1 || (e.target as Element).closest('.day-card')) return;
      const t = e.changedTouches[0];
      start = { id: t.identifier, x: t.clientX, y: t.clientY };
      at = { x: t.clientX, y: t.clientY };
      hold = setTimeout(begin, HOLD);
    };
    const onMove = (e: TouchEvent) => {
      const t = finger(e);
      if (!t || !start) return;
      at = { x: t.clientX, y: t.clientY };
      if (!active) {
        const dx = Math.abs(at.x - start.x);
        const dy = Math.abs(at.y - start.y);
        if (Math.max(dx, dy) < 4) return;
        // Up or down first: that's a scroll.
        if (dy > dx || !e.cancelable) {
          reset();
          return;
        }
        begin();
      }
      if (e.cancelable) e.preventDefault();
      showRef.current(at.x, at.y);
    };
    const onEnd = (e: TouchEvent) => {
      if (!finger(e)) return;
      // A slide isn't a tap as well.
      if (active && e.cancelable) e.preventDefault();
      reset();
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, { passive: false });
    el.addEventListener('touchcancel', onEnd);
    return () => {
      clearTimeout(hold);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  // Touching anywhere else puts the day away.
  const open = !!spot;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setSpot(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const tap = (e: React.MouseEvent) => {
    if ((e.target as Element).closest('.day-card')) return;
    const s = find(e.clientX, e.clientY);
    setSpot(s && spot && s.m === spot.m && s.d === spot.d ? null : s);
  };

  let card: ReactNode = null;
  if (spot) {
    const date = `${year}-${String(spot.m + 1).padStart(2, '0')}-${String(spot.d).padStart(2, '0')}`;
    const today = toISODate(new Date());
    const items = dayLog(lib, date);
    // The top rows have less space above them.
    const max = spot.m < 3 ? 2 : 3;
    const more = items.length - max;
    const color = colors.get(date);
    const width = root.current?.offsetWidth ?? 350;
    const left = Math.min(width - WIDTH, Math.max(0, spot.x - WIDTH / 2));
    const big = spot.size * 2.1;
    card = (
      <>
        <span aria-hidden="true" style={{ position: 'absolute', zIndex: 2, pointerEvents: 'none', left: spot.x - big / 2, top: spot.y - big / 2, width: big, height: big, borderRadius: 5, border: '2px solid var(--ink)', background: color ? TYPE_META[color].color : 'var(--card)' }} />
        <div className="day-card" aria-live="polite" style={{ width: WIDTH, left, bottom: `calc(100% - ${spot.y - 34}px)`, pointerEvents: sliding ? 'none' : 'auto' }}>
          <span className="day-date">
            {new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </span>
          {items.length === 0 && <span className="day-none">{date > today ? 'Still to come' : date === today ? 'Nothing logged yet' : 'Nothing logged'}</span>}
          {items.slice(0, max).map(({ entry, what }) => (
            <button key={entry.id} type="button" onClick={() => { setSpot(null); onOpen(entry.id!); }}>
              <span aria-hidden="true" style={{ width: 11, height: 11, flexShrink: 0, borderRadius: 3, background: TYPE_META[entry.item.type].color }} />
              <span className="day-title">{nameOf(entry)}</span>
              <span className="day-what">{what}</span>
            </button>
          ))}
          {more > 0 && <span className="day-none">and {more} more</span>}
        </div>
      </>
    );
  }

  return (
    <div ref={root} onClick={tap} style={{ position: 'relative' }}>
      {children}
      {card}
    </div>
  );
}
