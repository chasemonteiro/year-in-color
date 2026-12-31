/** Motion that starts from wherever things are now, at whatever speed they're already moving. */
export interface Spring {
  stop: () => void;
}

/** Critically damped by default, so it settles without a bounce. `response` is roughly how long it takes, in seconds. */
export function spring({ from, to, velocity = 0, response = 0.35, damping = 1, onFrame, onDone }: { from: number; to: number; velocity?: number; response?: number; damping?: number; onFrame: (v: number) => void; onDone?: () => void }): Spring {
  const w = (2 * Math.PI) / response;
  let x = from;
  let v = velocity;
  let last = performance.now();
  let raf = requestAnimationFrame(function tick(t) {
    let dt = Math.min(0.064, Math.max(0, (t - last) / 1000));
    last = t;
    // Small fixed steps keep it stable when frames are slow.
    for (; dt > 0; dt -= 0.004) {
      const h = Math.min(dt, 0.004);
      v += (-w * w * (x - to) - 2 * damping * w * v) * h;
      x += v * h;
    }
    if (Math.abs(x - to) < 0.5 && Math.abs(v) < 20) {
      onFrame(to);
      onDone?.();
      return;
    }
    onFrame(x);
    raf = requestAnimationFrame(tick);
  });
  return { stop: () => cancelAnimationFrame(raf) };
}

/** How much further something thrown at this speed (px/s) would coast before it stopped. */
export const project = (velocity: number, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate);

/** Past a limit, follow the finger less and less. */
export const rubberband = (over: number, size: number) => (over * size * 0.55) / (size + 0.55 * Math.abs(over));

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
