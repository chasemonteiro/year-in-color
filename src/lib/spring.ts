/**
 * A spring that settles without a bounce, starting from wherever things are now and however fast they're moving.
 * `response` is roughly how long it takes, in seconds. Positions are px, speeds are px/s, times are ms.
 */
export function spring({ from, to, velocity = 0, response = 0.35 }: { from: number; to: number; velocity?: number; response?: number }) {
  const w = (2 * Math.PI) / response;
  const a = from - to;
  const b = velocity + w * a;
  const at = (ms: number) => to + (a + (b * ms) / 1000) * Math.exp((-w * ms) / 1000);
  const speed = (ms: number) => (b - w * (a + (b * ms) / 1000)) * Math.exp((-w * ms) / 1000);
  let duration = 0;
  while (duration < 2000 && (Math.abs(at(duration) - to) > 0.4 || Math.abs(speed(duration)) > 15)) duration += 1000 / 60;
  /** The whole path, one position per frame, for handing to the browser as keyframes. */
  const path = () => {
    const n = Math.max(1, Math.round(duration / (1000 / 60)));
    return Array.from({ length: n + 1 }, (_, i) => (i === n ? to : at((duration * i) / n)));
  };
  return { at, duration, path };
}

/** How much further something thrown at this speed (px/s) would coast before it stopped. */
export const project = (velocity: number, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate);

/** Past a limit, follow the finger less and less. */
export const rubberband = (over: number, size: number) => (over * size * 0.55) / (size + 0.55 * Math.abs(over));

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
