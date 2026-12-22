import type { ReactNode } from 'react';

const ink = 'var(--ink)';
const paper = 'var(--card)';
const yellow = 'var(--book)';
const blue = 'var(--tv)';
const red = 'var(--movie)';
const green = 'var(--game)';
const lime = 'var(--lime)';

const circle = (c: string) => <circle cx="32" cy="32" r="31" fill={c} />;
const diamond = (c: string) => <rect x="10" y="10" width="44" height="44" rx="9" transform="rotate(45 32 32)" fill={c} />;
const arch = (c: string) => <path d="M4 62V30a28 28 0 0 1 56 0v32z" fill={c} />;
const hexagon = (c: string) => <path d="M32 1l28 15.5v31L32 63 4 47.5v-31z" fill={c} />;
const scallop = (c: string) => (
  <g fill={c}>
    {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={32 + 26 * Math.cos((i * Math.PI) / 6)} cy={32 + 26 * Math.sin((i * Math.PI) / 6)} r="8" />)}
    <circle cx="32" cy="32" r="26" />
  </g>
);

const flame = <path d="M33 9c3 11 14 16 14 28a15 15 0 0 1-30 0c0-8 6-11 6-19 6 3 9 8 9 14 3-6 4-14 1-23z" fill={lime} />;
const star = <path d="M32 12l6 13 14 1.5-10.5 9.5 3 14L32 43l-12.5 7 3-14L12 26.5 26 25z" fill={lime} />;
const tick = (c: string) => <path d="M18 33l10 10 19-21" fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />;
const book = (page: string, back: string) => (
  <>
    <path d="M11 24c8-4 15-3 21 2v24c-6-5-13-6-21-2z" fill={page} />
    <path d="M53 24c-8-4-15-3-21 2v24c6-5 13-6 21-2z" fill={back} />
  </>
);
const arcs = (
  <>
    <path d="M10 46a22 22 0 0 1 44 0z" fill={paper} />
    <path d="M17 46a15 15 0 0 1 30 0z" fill={red} />
    <path d="M24 46a8 8 0 0 1 16 0z" fill={lime} />
  </>
);
const beam = (
  <>
    <path d="M22 32L58 15a31 31 0 0 1 0 34z" fill={lime} />
    <circle cx="20" cy="32" r="9" fill={ink} />
  </>
);
const stairs = <path d="M14 46V36h9v-9h9v-9h9v9h9v19z" fill={lime} />;

const ART: Record<string, ReactNode> = {
  'home-stretch': <>{circle(green)}<path d="M20 14v38" stroke={paper} strokeWidth="5" strokeLinecap="round" /><path d="M23 14h25l-7 9 7 9H23z" fill={lime} /></>,
  'long-wait': <>{scallop(red)}<path d="M22.5 16.5h24L34.5 33.5zM34.5 33.5l12 17h-24z" fill={ink} /><path d="M20 15h24L32 32zM32 32l12 17H20z" fill={lime} /></>,
  'dusted-off': <>{circle(yellow)}<path d="M32 52V30" stroke={ink} strokeWidth="5" strokeLinecap="round" /><path d="M32 34C20 34 14 27 14 17c11 0 18 6 18 17z" fill={green} /><path d="M32 30c0-10 6-15 17-15 0 10-6 15-17 15z" fill={red} /></>,
  'one-more': <>{circle(blue)}{arcs}</>,
  'off-the-list': <>{diamond(red)}{tick(lime)}</>,
  'movie-night': <>{circle(red)}{beam}</>,
  'saw-through': <>{arch(blue)}<path d="M20 62V32a12 12 0 0 1 24 0v30z" fill={lime} /><path d="M20 62V32a12 12 0 0 1 12-12v42z" fill={ink} /></>,
  'last-chapter': <>{hexagon(blue)}{book(paper, lime)}</>,
  'double-feature': <>{diamond(red)}<path d="M14 42l13-23 13 23z" fill={lime} /><path d="M24 46l13-23 13 23z" fill={ink} /></>,
  'hot-streak': <>{circle('var(--flame)')}{flame}</>,
  'one-down': <>{scallop(green)}{tick(lime)}</>,
  'lights-off': <>{arch(red)}<path d="M16 62V34a16 16 0 0 1 32 0v28l-8-7-8 7-8-7z" fill={paper} /><circle cx="26" cy="35" r="3.5" fill={ink} /><circle cx="38" cy="35" r="3.5" fill={ink} /></>,
  'before-your-time': <>{hexagon(green)}<circle cx="32" cy="32" r="17" fill={paper} /><path d="M32 21v11l8 6" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></>,
  'new-territory': <>{diamond(green)}<path d="M8 32h48L32 56z" fill={blue} /><circle cx="32" cy="24" r="8" fill={yellow} /></>,
  'all-four': <>{diamond(blue)}<path d="M26 14h12v12h12v12H38v12H26V38H14V26h12z" fill={yellow} /><rect x="26" y="26" width="12" height="12" fill={red} /></>,
  'big-one': <>{hexagon(yellow)}<path d="M8 49.8L28 22l12 15 6-7 14 17.5L32 63z" fill={ink} /><circle cx="45" cy="19" r="6" fill={red} /></>,
  'same-story': <>{circle(green)}<circle cx="25" cy="32" r="14" fill={yellow} /><circle cx="39" cy="32" r="14" fill={paper} /><path d="M32 19.9a14 14 0 0 1 0 24.2a14 14 0 0 1 0-24.2z" fill={red} /></>,
  'new-face': <>{arch(yellow)}<circle cx="32" cy="29" r="11" fill={red} /><path d="M12 62a20 20 0 0 1 40 0z" fill={ink} /></>,
  'comfort-zone': <>{hexagon(red)}<path d="M45 26a15 15 0 1 0 2 9" fill="none" stroke={lime} strokeWidth="6" strokeLinecap="round" /><path d="M48 14v14H34z" fill={lime} /></>,
  'full-marks': <>{scallop(red)}{star}</>,
  'on-fire': <>{scallop('var(--flame)')}{flame}</>,
  // Carried over from before the quest board
  first: <>{scallop(yellow)}<circle cx="32" cy="32" r="16" fill={red} /><path d="M27 26l6-4v21" fill="none" stroke={paper} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></>,
  book1: <>{circle(yellow)}{book(paper, red)}</>,
  book2: <>{hexagon(yellow)}{book(paper, blue)}</>,
  book3: <>{scallop(yellow)}{book(paper, green)}</>,
  binge: <>{scallop(blue)}{arcs}</>,
  cinephile: <>{hexagon(red)}<path d="M22 32L58 15.5v33z" fill={lime} /><circle cx="20" cy="32" r="9" fill={ink} /></>,
  marathon: <>{circle(green)}{stairs}</>,
  completionist: <>{hexagon(green)}{stairs}</>,
  hopper: <>{circle(red)}<circle cx="22" cy="24" r="8" fill={yellow} /><circle cx="42" cy="24" r="8" fill={blue} /><circle cx="22" cy="43" r="8" fill={paper} /><circle cx="42" cy="43" r="8" fill={green} /></>,
  streak100: <>{hexagon('var(--flame)')}{flame}</>,
  critic: <>{circle(blue)}{star}</>,
  fullyear: <>{circle(green)}{Array.from({ length: 12 }, (_, i) => <circle key={i} cx={32 + 21 * Math.sin((i * Math.PI) / 6)} cy={32 - 21 * Math.cos((i * Math.PI) / 6)} r="4" fill={i % 3 ? paper : lime} />)}</>,
};

/** Each kind of quest has its own shape, printed in two or three inks. The name always sits beside it. */
export function BadgeArt({ kind, size = 56 }: { kind: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-3 -3 70 70" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      {ART[kind] ?? <>{circle(blue)}{star}</>}
    </svg>
  );
}
