import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { project, reducedMotion, rubberband, spring } from '../lib/spring';

/** The sheet that just left the screen. A sheet opening in its place picks up from here. */
interface Leaving {
  /** How much of it is showing, in px, and how dark the page behind is. */
  now: () => { visible: number; dim: number };
  remove?: () => void;
}
let leaving: Leaving | null = null;

interface Glide {
  now: () => { y: number; dim: number };
  stop: () => void;
}

/**
 * Slide a sheet along a spring. The path is worked out up front and handed to the browser,
 * so it stays smooth even while the app is busy drawing the screen behind it.
 */
function glide(sheet: HTMLElement, dimEl: HTMLElement, { from, to, velocity, response, dimOf, onDone }: { from: number; to: number; velocity?: number; response?: number; dimOf: (y: number) => number; onDone?: () => void }): Glide {
  const s = spring({ from, to, velocity, response });
  const path = s.path();
  const timing = { duration: Math.max(1, s.duration), fill: onDone ? 'forwards' : 'none' } as const;
  const move = sheet.animate(path.map((y) => ({ transform: `translate3d(0, ${y}px, 0)` })), timing);
  const fade = dimEl.animate(path.map((y) => ({ opacity: dimOf(y) })), timing);
  if (onDone) move.onfinish = onDone;
  return {
    now: () => {
      const t = Number(move.currentTime ?? 0);
      const y = move.playState === 'finished' || t >= s.duration ? to : s.at(t);
      return { y, dim: dimOf(y) };
    },
    stop: () => {
      move.cancel();
      fade.cancel();
    },
  };
}

/** A panel that slides up from the bottom. Drag it down to close. Forms (`dismissable={false}`) give a little and spring back. */
export function Sheet({ onClose, children, label, dismissable = true }: { onClose: () => void; children: ReactNode; label: string; dismissable?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useLayoutEffect(() => {
    const el = root.current!;
    const [dimEl, sheet] = [...el.children] as HTMLElement[];
    const body = sheet.querySelector<HTMLElement>('.sheet-body')!;
    const calm = reducedMotion();
    // Where the sheet is, and how dark the page behind is. While it glides, ask `now()`.
    let y = 0;
    let dim = 1;
    let height = sheet.offsetHeight;
    let exitVelocity = 0;
    let gliding: Glide | null = null;
    const dimAt = (v: number) => Math.min(1, Math.max(0, 1 - v / height));
    const paint = () => {
      sheet.style.transform = y ? `translate3d(0, ${y}px, 0)` : '';
      dimEl.style.opacity = String(dim);
    };
    const halt = () => {
      if (!gliding) return;
      ({ y, dim } = gliding.now());
      gliding.stop();
      gliding = null;
    };
    const settle = (from: number, velocity = 0, dimOf = dimAt) => {
      gliding = glide(sheet, dimEl, { from, to: 0, velocity, dimOf });
      y = 0;
      dim = 1;
      paint();
    };

    const from = leaving;
    leaving = null;
    const was = from?.now();
    from?.remove?.();
    if (calm) {
      // No sliding: fade in, or swap in place.
      if (!from) el.animate([{ opacity: 0 }, { opacity: 1 }], 150);
    } else if (was) {
      // One sheet replaced another: its edge moves from the old height to the new one and the page stays dark.
      const startY = height - was.visible;
      sheet.style.setProperty('--below', `${Math.max(120, Math.ceil(-startY) + 8)}px`);
      body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      settle(startY, 0, (v) => (startY ? 1 - (1 - was.dim) * Math.min(1, Math.max(0, v / startY)) : 1));
    } else settle(height);

    // Dragging. Touch events, because they can take over from scrolling partway down a sheet.
    let start: { id: number; x: number; y: number; fromTop: boolean } | null = null;
    let drag: { fingerY: number; sheetY: number } | null = null;
    let trail: { y: number; t: number }[] = [];
    const finger = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === start?.id);
    const onStart = (e: TouchEvent) => {
      if (start || e.touches.length > 1) return;
      const t = e.changedTouches[0];
      const target = e.target as Element;
      // Leave a field you're typing in alone, so its cursor and text can be dragged.
      if (target === document.activeElement && target.matches('input, textarea')) return;
      start = { id: t.identifier, x: t.clientX, y: t.clientY, fromTop: !body.contains(target) || body.scrollTop <= 0 };
      trail = [{ y: t.clientY, t: e.timeStamp }];
    };
    const onMove = (e: TouchEvent) => {
      const t = finger(e);
      if (!t || !start) return;
      if (!drag) {
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
        // Only a downward pull from the top moves the sheet. Anything else is a scroll.
        if (!start.fromTop || dy < Math.abs(dx) || !e.cancelable) {
          start = null;
          return;
        }
        halt();
        height = sheet.offsetHeight;
        drag = { fingerY: t.clientY, sheetY: y };
      }
      e.preventDefault();
      trail = [...trail.filter((p, i) => e.timeStamp - p.t < 100 || i === trail.length - 1), { y: t.clientY, t: e.timeStamp }];
      const next = drag.sheetY + t.clientY - drag.fingerY;
      y = next < 0 || !dismissable ? rubberband(next, dismissable ? 120 : 200) : next;
      if (calm) return;
      dim = dimAt(y);
      paint();
    };
    const onEnd = (e: TouchEvent) => {
      if (!finger(e)) return;
      start = null;
      if (!drag) return;
      drag = null;
      // How fast the finger was going. Holding still before letting go counts as stopped.
      const first = trail[0];
      const last = trail[trail.length - 1];
      const v = e.timeStamp - last.t < 80 && last.t > first.t ? ((last.y - first.y) / (last.t - first.t)) * 1000 : 0;
      if (dismissable && e.type === 'touchend' && y > 0 && y + project(v) > height / 2) {
        exitVelocity = Math.max(0, v);
        close.current();
      } else if (calm) y = 0;
      else settle(y, dismissable ? v : 0);
    };
    sheet.addEventListener('touchstart', onStart, { passive: true });
    sheet.addEventListener('touchmove', onMove, { passive: false });
    sheet.addEventListener('touchend', onEnd);
    sheet.addEventListener('touchcancel', onEnd);

    return () => {
      halt();
      sheet.removeEventListener('touchstart', onStart);
      sheet.removeEventListener('touchmove', onMove);
      sheet.removeEventListener('touchend', onEnd);
      sheet.removeEventListener('touchcancel', onEnd);
      height = sheet.offsetHeight;
      const scroll = body.scrollTop;
      const start = { visible: height - y, dim };
      const mine: Leaving = { now: () => start };
      leaving = mine;
      queueMicrotask(() => {
        // Another sheet took over, or this one never really left.
        if (leaving !== mine) return;
        if (el.isConnected) {
          leaving = null;
          return;
        }
        // React is done with this sheet and the app has moved on, so taps go through.
        // Put it back just to slide away on its own.
        el.inert = true;
        el.style.pointerEvents = 'none';
        document.body.append(el);
        body.scrollTop = scroll;
        let motion: Glide | undefined;
        mine.remove = () => {
          motion?.stop();
          el.remove();
          if (leaving === mine) leaving = null;
        };
        if (calm) {
          el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }).onfinish = mine.remove;
          return;
        }
        const span = Math.max(1, height - y);
        const leave = glide(sheet, dimEl, {
          from: y,
          to: height + 8,
          velocity: exitVelocity,
          response: 0.3,
          dimOf: (v) => start.dim * Math.min(1, Math.max(0, (height - v) / span)),
          onDone: mine.remove,
        });
        motion = leave;
        mine.now = () => {
          const n = leave.now();
          return { visible: Math.max(0, height - n.y), dim: n.dim };
        };
      });
    };
    // dismissable never changes while a sheet is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rendered at the top of the page: inside a scrolling screen, iPhone Safari keeps a sheet
  // within that screen, so the tab bar covers its bottom.
  return createPortal(
    <div className="sheet-backdrop" ref={root} onClick={dismissable ? onClose : undefined}>
      <div className="sheet-dim" />
      <div className="sheet" role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-top">
          {dismissable ? (
            <div className="grab" />
          ) : (
            // Forms only close on purpose, so a stray tap (e.g. closing the date picker) can't throw away your input.
            <button type="button" className="btn small" style={{ border: 0, marginRight: -10 }} onClick={onClose}>Cancel</button>
          )}
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
