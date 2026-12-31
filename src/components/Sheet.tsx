import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { project, reducedMotion, rubberband, spring, type Spring } from '../lib/spring';

/** The sheet that just left the screen. A sheet opening in its place picks up from here. */
interface Leaving {
  /** How much of it was showing, in px, and how dark the page behind was. */
  visible: number;
  dim: number;
  remove?: () => void;
}
let leaving: Leaving | null = null;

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
    let y = 0;
    let dim = 1;
    let exitVelocity = 0;
    let running: Spring | undefined;
    const paint = () => {
      sheet.style.transform = y ? `translate3d(0, ${y}px, 0)` : '';
      dimEl.style.opacity = String(dim);
    };
    const follow = (v: number) => {
      y = v;
      dim = Math.min(1, Math.max(0, 1 - y / sheet.offsetHeight));
      paint();
    };

    const from = leaving;
    leaving = null;
    from?.remove?.();
    if (calm) {
      // No sliding: fade in, or swap in place.
      if (!from) el.animate([{ opacity: 0 }, { opacity: 1 }], 150);
    } else if (from) {
      // One sheet replaced another: its edge moves from the old height to the new one and the page stays dark.
      const startY = sheet.offsetHeight - from.visible;
      const startDim = from.dim;
      y = startY;
      dim = startDim;
      paint();
      body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
      const show = (v: number) => {
        y = v;
        dim = startY ? 1 - (1 - startDim) * Math.min(1, Math.max(0, v / startY)) : 1;
        paint();
      };
      running = spring({ from: startY, to: 0, onFrame: show });
    } else {
      follow(sheet.offsetHeight);
      running = spring({ from: y, to: 0, onFrame: follow });
    }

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
        running?.stop();
        drag = { fingerY: t.clientY, sheetY: y };
      }
      e.preventDefault();
      trail = [...trail.filter((p, i) => e.timeStamp - p.t < 100 || i === trail.length - 1), { y: t.clientY, t: e.timeStamp }];
      const next = drag.sheetY + t.clientY - drag.fingerY;
      if (calm) {
        y = next;
        return;
      }
      follow(next < 0 || !dismissable ? rubberband(next, dismissable ? 120 : 200) : next);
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
      if (dismissable && e.type === 'touchend' && y > 0 && y + project(v) > sheet.offsetHeight / 2) {
        exitVelocity = Math.max(0, v);
        close.current();
      } else if (calm) y = 0;
      else running = spring({ from: y, to: 0, velocity: dismissable ? v : 0, onFrame: follow });
    };
    sheet.addEventListener('touchstart', onStart, { passive: true });
    sheet.addEventListener('touchmove', onMove, { passive: false });
    sheet.addEventListener('touchend', onEnd);
    sheet.addEventListener('touchcancel', onEnd);

    return () => {
      running?.stop();
      sheet.removeEventListener('touchstart', onStart);
      sheet.removeEventListener('touchmove', onMove);
      sheet.removeEventListener('touchend', onEnd);
      sheet.removeEventListener('touchcancel', onEnd);
      const height = sheet.offsetHeight;
      const scroll = body.scrollTop;
      const mine: Leaving = { visible: height - y, dim };
      leaving = mine;
      queueMicrotask(() => {
        // Another sheet took over, or this one never really left.
        if (leaving !== mine) return;
        if (el.isConnected) {
          leaving = null;
          return;
        }
        // The app has already moved on, so taps go through. A still copy slides away on its own.
        const ghost = el.cloneNode(true) as HTMLElement;
        const [ghostDim, ghostSheet] = [...ghost.children] as HTMLElement[];
        const fields = el.querySelectorAll('textarea, select');
        ghost.querySelectorAll('textarea, select').forEach((f, i) => { (f as HTMLTextAreaElement).value = (fields[i] as HTMLTextAreaElement).value; });
        ghost.inert = true;
        ghost.style.pointerEvents = 'none';
        document.body.append(ghost);
        ghostSheet.querySelector('.sheet-body')!.scrollTop = scroll;
        let motion: Spring | undefined;
        const remove = () => {
          motion?.stop();
          ghost.remove();
          if (leaving === mine) leaving = null;
        };
        mine.remove = remove;
        if (calm) {
          ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }).onfinish = remove;
          return;
        }
        const startDim = dim;
        const startY = y;
        motion = spring({
          from: y,
          to: height + 8,
          velocity: exitVelocity,
          response: 0.3,
          onFrame: (v) => {
            ghostSheet.style.transform = `translate3d(0, ${v}px, 0)`;
            mine.visible = Math.max(0, height - v);
            mine.dim = startDim * Math.min(1, Math.max(0, (height - v) / Math.max(1, height - startY)));
            ghostDim.style.opacity = String(mine.dim);
          },
          onDone: remove,
        });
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
