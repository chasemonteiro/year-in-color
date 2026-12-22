import { toISODate } from '../db';
import type { Entry, Goal, Item, MediaType, ProgressEvent } from '../types';
import { MEDIA_TYPES, TYPE_META } from '../types';

export interface Library {
  items: Map<number, Item>;
  entries: Entry[];
  events: ProgressEvent[];
  goals: Goal[];
}

export type Joined = Entry & { item: Item };

export function join(lib: Library): Joined[] {
  return lib.entries.filter((e) => lib.items.has(e.itemId)).map((e) => ({ ...e, item: lib.items.get(e.itemId)! }));
}

export const yearOf = (d?: string) => (d ? Number(d.slice(0, 4)) : NaN);

export function finishedIn(lib: Library, year: number): Joined[] {
  return join(lib).filter((e) => e.status === 'done' && yearOf(e.finishedOn) === year);
}

/* ---------------- XP and levels ---------------- */

const FINISH_XP: Record<MediaType, number> = { book: 150, tv: 150, movie: 100, game: 300 };
const UNIT_XP: Record<MediaType, number> = { book: 2, tv: 25, movie: 0, game: 15 };

export function eventXP(e: ProgressEvent) {
  if (e.kind === 'finish') return FINISH_XP[e.itemType];
  if (e.amount <= 0) return 0;
  if (e.itemType === 'book') return Math.round(e.amount * 3);
  return Math.round(e.amount * UNIT_XP[e.itemType]);
}

export function xpPerUnitLabel(type: MediaType) {
  if (type === 'book') return '+3 XP per %';
  if (type === 'tv') return '+25 XP an episode';
  if (type === 'game') return '+15 XP an hour';
  return '+100 XP when finished';
}

export function totalXP(lib: Library) {
  return lib.events.reduce((sum, e) => sum + eventXP(e), 0);
}

export const isAudio = (e: Entry) => /audio/i.test(e.platform ?? '');

export const xpForLevel = (level: number) => 100 * (level - 1) * level;

export function levelInfo(xp: number) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, xp, floor, next, pct: (xp - floor) / (next - floor), toNext: next - xp };
}

/* ---------------- Days, streaks, the year poster ---------------- */

export function activeDays(lib: Library): Set<string> {
  return new Set(lib.events.filter((e) => e.amount > 0 && !e.approx).map((e) => e.date));
}

export function streak(lib: Library, now = new Date()) {
  const days = activeDays(lib);
  const d = new Date(now);
  if (!days.has(toISODate(d))) d.setDate(d.getDate() - 1);
  let current = 0;
  while (days.has(toISODate(d))) {
    current++;
    d.setDate(d.getDate() - 1);
  }
  // longest
  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const s of sorted) {
    const cur = new Date(s + 'T12:00:00');
    run = prev && Math.round((cur.getTime() - prev.getTime()) / 86400000) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = cur;
  }
  return { current, longest, todayDone: days.has(toISODate(now)) };
}

/** For each day of the year, the media type that dominated it (or null). */
export function dayColors(lib: Library, year: number): Map<string, MediaType> {
  const weights = new Map<string, Record<MediaType, number>>();
  for (const e of lib.events) {
    if (yearOf(e.date) !== year || e.amount <= 0 || e.approx) continue;
    const w = weights.get(e.date) ?? { book: 0, tv: 0, movie: 0, game: 0 };
    w[e.itemType] += e.kind === 'finish' ? 50 : eventXP(e) || 10;
    weights.set(e.date, w);
  }
  const out = new Map<string, MediaType>();
  for (const [date, w] of weights) {
    const top = MEDIA_TYPES.reduce((a, b) => (w[b] > w[a] ? b : a));
    out.set(date, top);
  }
  return out;
}

/** Things finished with only a month known, per month (0-11), for markers on the poster. */
export function monthMarkers(lib: Library, year: number): MediaType[][] {
  const out: MediaType[][] = Array.from({ length: 12 }, () => []);
  for (const e of lib.events) if (e.approx && e.kind === 'finish' && yearOf(e.date) === year) out[Number(e.date.slice(5, 7)) - 1].push(e.itemType);
  return out;
}

/* ---------------- Goals ---------------- */

export function goalValue(lib: Library, g: Goal): number {
  const typeMatch = (t: MediaType) => g.mediaType === 'all' || g.mediaType === t;
  const evs = lib.events.filter((e) => yearOf(e.date) === g.year && typeMatch(e.itemType));
  switch (g.metric) {
    case 'count':
      return finishedIn(lib, g.year).filter((e) => typeMatch(e.item.type)).length;
    case 'pages':
    {
      // Books are tracked in percent, so pages read are estimated from each book's page count.
      const pagesOf = new Map(lib.entries.map((e) => [e.id, lib.items.get(e.itemId)?.length ?? 0]));
      return Math.round(evs.filter((e) => e.kind === 'progress' && e.itemType === 'book').reduce((s, e) => s + (e.amount / 100) * (pagesOf.get(e.entryId) ?? 0), 0));
    }
    case 'hours':
      return evs.filter((e) => e.kind === 'progress' && e.itemType === 'game').reduce((s, e) => s + e.amount, 0);
    case 'episodes':
      return evs.filter((e) => e.kind === 'progress' && e.itemType === 'tv').reduce((s, e) => s + e.amount, 0);
    case 'months': {
      const months = new Set(finishedIn(lib, g.year).filter((e) => typeMatch(e.item.type)).map((e) => e.finishedOn!.slice(5, 7)));
      return months.size;
    }
  }
}

export function yearFraction(year: number, now = new Date()) {
  if (now.getFullYear() > year) return 1;
  if (now.getFullYear() < year) return 0;
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  return (now.getTime() - start) / (end - start);
}

export function goalPace(lib: Library, g: Goal, now = new Date()) {
  const value = goalValue(lib, g);
  const frac = yearFraction(g.year, now);
  const expected = g.target * frac;
  const diff = value - expected;
  const done = value >= g.target;
  const projected = frac > 0.02 ? value / frac : value;
  const daysLeft = Math.max(0, Math.ceil((new Date(g.year + 1, 0, 1).getTime() - now.getTime()) / 86400000));
  let status: 'done' | 'ahead' | 'on' | 'behind';
  if (done) status = 'done';
  else if (Math.abs(diff) < Math.max(1, g.target * 0.03)) status = 'on';
  else status = diff > 0 ? 'ahead' : 'behind';
  const unit = g.metric === 'count' ? '' : ` ${g.metric}`;
  let label = '';
  if (status === 'done') label = 'Cleared';
  else if (status === 'on') label = 'On pace';
  else label = `${Math.round(Math.abs(diff)).toLocaleString()}${unit} ${status}`;
  let note = '';
  if (!done && daysLeft > 0) {
    const perWeek = ((g.target - value) / daysLeft) * 7;
    note = perWeek >= 1 ? `~${Math.ceil(perWeek)}${unit} a week to make it` : `Projected: ${Math.round(projected).toLocaleString()}`;
  }
  if (g.year > now.getFullYear()) {
    label = 'Up next';
    note = `Starts January 1, ${g.year}`;
  }
  return { value, expected, status, label, note, frac, pct: Math.min(1, value / g.target) };
}

/* ---------------- Badges ---------------- */

export interface Badge {
  id: string;
  name: string;
  short: string;
  desc: string;
  color: string;
  progress: number; // 0..1
}

export function badges(lib: Library): Badge[] {
  const all = join(lib);
  const done = all.filter((e) => e.status === 'done');
  const count = (t: MediaType) => done.filter((e) => e.item.type === t).length;
  const genres = new Set(done.flatMap((e) => e.item.genres));
  const st = streak(lib);
  const byDay = (t: MediaType, kind: 'progress' | 'finish') => {
    const m = new Map<string, number>();
    for (const e of lib.events) if (e.itemType === t && e.kind === kind && !e.approx) m.set(e.date, (m.get(e.date) ?? 0) + e.amount);
    return Math.max(0, ...m.values());
  };
  const monthsAllFour = (() => {
    const m = new Map<string, Set<MediaType>>();
    for (const e of done) {
      const k = e.finishedOn!.slice(0, 7);
      m.set(k, (m.get(k) ?? new Set()).add(e.item.type));
    }
    return Math.max(0, ...[...m.values()].map((s) => s.size));
  })();
  // best single year: months with a finish
  const monthsByYear = new Map<number, Set<string>>();
  for (const e of done) {
    const y = yearOf(e.finishedOn);
    monthsByYear.set(y, (monthsByYear.get(y) ?? new Set()).add(e.finishedOn!.slice(5, 7)));
  }
  const monthsThisYear = Math.max(0, ...[...monthsByYear.values()].map((m) => m.size));
  const p = (v: number, n: number) => Math.min(1, v / n);
  const B = (id: string, name: string, short: string, desc: string, color: string, progress: number): Badge => ({ id, name, short, desc, color, progress });
  return [
    B('first', 'First Keepsake', '1', 'Finish anything', 'var(--block)', p(done.length, 1)),
    B('book1', 'Bookworm I', 'B1', 'Finish 5 books', 'var(--book)', p(count('book'), 5)),
    B('book2', 'Bookworm II', 'B2', 'Finish 15 books', 'var(--book)', p(count('book'), 15)),
    B('book3', 'Bookworm III', 'B3', 'Finish 40 books', 'var(--book)', p(count('book'), 40)),
    B('binge', 'Binge Lord', 'BL', 'Watch 4 episodes in one day', 'var(--tv)', p(byDay('tv', 'progress'), 4)),
    B('double', 'Double Feature', '2X', 'Two movies in one day', 'var(--movie)', p(byDay('movie', 'finish'), 2)),
    B('cinephile', 'Cinephile', 'CI', 'Finish 25 movies', 'var(--movie)', p(count('movie'), 25)),
    B('marathon', 'Marathon', 'MA', 'Play 6 hours in one day', 'var(--game)', p(byDay('game', 'progress'), 6)),
    B('completionist', 'Completionist', '100', 'Finish 5 games', 'var(--game)', p(count('game'), 5)),
    B('hopper', 'Genre Hopper', 'GH', 'Finish things in 10 genres', 'var(--movie)', p(genres.size, 10)),
    B('polymath', 'Polymath', 'PM', 'All four media types in one month', 'var(--block)', p(monthsAllFour, 4)),
    B('streak7', 'Hot Streak', '7', 'Log something 7 days in a row', 'var(--flame)', p(st.longest, 7)),
    B('streak30', 'On Fire', '30', '30-day streak', 'var(--flame)', p(st.longest, 30)),
    B('streak100', 'Unstoppable', '100', '100-day streak', 'var(--flame)', p(st.longest, 100)),
    B('classic', 'Classic Era', 'CE', 'Finish something from before 1980', 'var(--muted)', p(done.filter((e) => (e.item.year ?? 9999) < 1980).length, 1)),
    B('repeat', 'Comfort Zone', 'RW', 'Finish a reread or rewatch', 'var(--tv)', p(done.filter((e) => e.isRepeat).length, 1)),
    B('critic', 'Critic', 'CR', 'Rate 25 things', 'var(--block)', p(done.filter((e) => e.rating).length, 25)),
    B('fullyear', 'Every Month', '12', 'Finish something in every month of a year', 'var(--game)', p(monthsThisYear, 12)),
  ];
}

/* ---------------- Insights ---------------- */

const SEASONS = [
  { name: 'Winter', months: [11, 0, 1] },
  { name: 'Spring', months: [2, 3, 4] },
  { name: 'Summer', months: [5, 6, 7] },
  { name: 'Fall', months: [8, 9, 10] },
];
const NOUN: Record<MediaType, string> = { book: 'Bookworm', tv: 'Binger', movie: 'Cinephile', game: 'Gamer' };

const top = <T,>(m: Map<T, number>): [T, number] | undefined => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
const tally = <T,>(xs: T[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());

export function persona(done: Joined[]) {
  if (done.length < 3) return { title: 'The Fresh Start', text: 'Finish a few more things and your persona will show up here.', season: undefined as string | undefined };
  const topType = top(tally(done.map((e) => e.item.type)))![0];
  const topGenre = top(tally(done.flatMap((e) => e.item.genres)));
  let season: string | undefined;
  for (const s of SEASONS) {
    const n = done.filter((e) => s.months.includes(Number(e.finishedOn!.slice(5, 7)) - 1)).length;
    if (n / done.length > 0.4) season = s.name;
  }
  const title = ['The', season, topGenre?.[0], NOUN[topType]].filter(Boolean).join(' ');
  const share = topGenre ? Math.round((topGenre[1] / done.length) * 100) : 0;
  const text = topGenre
    ? `${share}% of what you finished this year was ${topGenre[0].toLowerCase()}, and ${TYPE_META[topType].plural.toLowerCase()} lead the way.${season ? ` ${season} is when you go hardest.` : ''}`
    : `${TYPE_META[topType].plural} lead the way this year.`;
  return { title, text, season };
}

export interface InsightCard {
  big: string;
  text: string;
  color: string;
  dark?: boolean;
}

const avgDays = (es: Joined[]) => {
  const ds = es.filter((e) => e.startedOn && e.finishedOn && !e.startUnknown && e.finishPrecision !== 'month').map((e) => (new Date(e.finishedOn!).getTime() - new Date(e.startedOn!).getTime()) / 86400000);
  return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : undefined;
};
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

export function insightCards(lib: Library, year: number): InsightCard[] {
  const done = finishedIn(lib, year);
  const cards: InsightCard[] = [];
  const gDays = avgDays(done.filter((e) => e.item.type === 'game'));
  const bDays = avgDays(done.filter((e) => e.item.type === 'book'));
  if (gDays && bDays && bDays > 0) {
    const r = gDays / bDays;
    cards.push({ big: `${r.toFixed(1)}×`, text: `${r >= 1 ? 'longer' : 'as long'} to finish a game than a book (${Math.round(gDays)} vs ${Math.round(bDays)} days).`, color: 'var(--book)' });
  } else if (bDays) {
    cards.push({ big: `${Math.round(bDays)}d`, text: 'is how long a book usually takes you, start to finish.', color: 'var(--book)' });
  }
  const loved = done.filter((e) => (e.rating ?? 0) >= 4.5 && e.finishPrecision !== 'month');
  if (loved.length >= 3) {
    const [d, n] = top(tally(loved.map((e) => new Date(e.finishedOn! + 'T12:00:00').getDay())))!;
    cards.push({ big: DAYS[d].slice(0, 3), text: `is when you finish your favorites. ${n} of ${loved.length} top-rated things this year.`, color: 'var(--card)' });
  }
  const repeats = done.filter((e) => e.isRepeat).length;
  if (repeats) cards.push({ big: String(repeats), text: `comfort ${repeats === 1 ? 'reread or rewatch' : 'rereads and rewatches'} this year.`, color: 'var(--card)' });
  const byGenre = new Map<string, number[]>();
  for (const e of done) if (e.rating) for (const g of e.item.genres) byGenre.set(g, [...(byGenre.get(g) ?? []), e.rating]);
  const rated = [...byGenre.entries()].filter(([, r]) => r.length >= 3).map(([g, r]) => [g, r.reduce((a, b) => a + b, 0) / r.length] as const);
  if (rated.length >= 2) {
    rated.sort((a, b) => b[1] - a[1]);
    cards.push({ big: `★${rated[0][1].toFixed(1)}`, text: `average for ${rated[0][0].toLowerCase()}, your best-rated genre. ${rated.at(-1)![0]} trails at ★${rated.at(-1)![1].toFixed(1)}.`, color: 'var(--movie)', dark: true });
  }
  const books = done.filter((e) => e.item.type === 'book');
  const audio = books.filter(isAudio).length;
  if (books.length >= 3 && audio) cards.push({ big: `${Math.round((audio / books.length) * 100)}%`, text: 'of your books were audiobooks.', color: 'var(--game)', dark: true });
  const hours =
    done.filter((e) => e.item.type === 'movie').reduce((s, e) => s + (e.item.length ?? 110), 0) / 60 +
    lib.events.filter((e) => yearOf(e.date) === year && e.itemType === 'tv' && e.kind === 'progress').reduce((s, e) => s + e.amount, 0) * 0.8;
  if (hours > 5) cards.push({ big: `${Math.round(hours)}h`, text: 'of movies and TV watched this year (roughly).', color: 'var(--tv)', dark: true });
  return cards;
}

export function monthlyFinished(lib: Library, year: number) {
  const out = Array.from({ length: 12 }, () => ({ book: 0, tv: 0, movie: 0, game: 0 }) as Record<MediaType, number>);
  for (const e of finishedIn(lib, year)) out[Number(e.finishedOn!.slice(5, 7)) - 1][e.item.type]++;
  return out;
}

export function topGenres(lib: Library, year: number, n = 6) {
  const done = finishedIn(lib, year);
  const m = new Map<string, { n: number; r: number[] }>();
  for (const e of done) for (const g of e.item.genres) {
    const v = m.get(g) ?? { n: 0, r: [] };
    v.n++;
    if (e.rating) v.r.push(e.rating);
    m.set(g, v);
  }
  return [...m.entries()]
    .map(([g, v]) => ({ genre: g, count: v.n, avg: v.r.length ? v.r.reduce((a, b) => a + b, 0) / v.r.length : undefined }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

/* ---------------- Years ---------------- */

/** Every year with something in it, newest first. Always includes the current year, never a future one. */
export function yearsWithData(lib: Library, now = new Date()): number[] {
  const ys = new Set<number>([now.getFullYear()]);
  for (const e of lib.entries) if (e.finishedOn) ys.add(yearOf(e.finishedOn));
  for (const e of lib.events) ys.add(yearOf(e.date));
  for (const g of lib.goals) ys.add(g.year);
  return [...ys].filter((y) => Number.isFinite(y) && y > 1900 && y <= now.getFullYear()).sort((a, b) => b - a);
}

/** The review for a year opens on its last day and stays available after. */
export function reviewAvailable(year: number, now = new Date()) {
  return now.getFullYear() > year || (now.getFullYear() === year && now.getMonth() === 11 && now.getDate() === 31);
}

/* ---------------- Year in review ---------------- */

/** Time put in during a period, given as the start of its dates: "2026" or "2026-05". */
export function timeSpent(lib: Library, period: string) {
  const evs = lib.events.filter((e) => e.date.startsWith(period) && e.kind === 'progress');
  const entryById = new Map(lib.entries.map((e) => [e.id, e]));
  let pages = 0;
  let listenMin = 0;
  for (const ev of evs.filter((e) => e.itemType === 'book')) {
    const en = entryById.get(ev.entryId);
    if (!en) continue;
    if (isAudio(en)) listenMin += (ev.amount / 100) * (en.audioMinutes ?? 0);
    else pages += (ev.amount / 100) * (lib.items.get(en.itemId)?.length ?? 0);
  }
  const gameHours = evs.filter((e) => e.itemType === 'game').reduce((s, e) => s + e.amount, 0);
  const episodes = evs.filter((e) => e.itemType === 'tv').reduce((s, e) => s + e.amount, 0);
  const movieHours = join(lib).filter((e) => e.item.type === 'movie' && e.status === 'done' && e.finishedOn?.startsWith(period)).reduce((s, e) => s + (e.item.length ?? 110), 0) / 60;
  return {
    pages: Math.round(pages),
    listenHours: Math.round(listenMin / 60),
    gameHours: Math.round(gameHours),
    episodes: Math.round(episodes),
    movieHours: Math.round(movieHours),
  };
}
export type Time = ReturnType<typeof timeSpent>;
export const hasTime = (t: Time) => Object.values(t).some((v) => v > 0);

export function yearReview(lib: Library, year: number) {
  const done = finishedIn(lib, year);
  const counts = Object.fromEntries((['book', 'tv', 'movie', 'game'] as MediaType[]).map((t) => [t, done.filter((e) => e.item.type === t).length])) as Record<MediaType, number>;
  const months = monthlyFinished(lib, year).map((m) => m.book + m.tv + m.movie + m.game);
  const busiest = months.reduce((best, n, i) => (n > months[best] ? i : best), 0);

  // activity within this year only
  const days = [...activeDays(lib)].filter((d) => yearOf(d) === year).sort();
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const t = new Date(d + 'T12:00:00').getTime();
    run = prev !== null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = t;
  }
  const wd = top(tally(days.map((d) => new Date(d + 'T12:00:00').getDay())));

  const picks = done
    .filter((e) => e.rating || e.favorite)
    .sort((a, b) => (b.rating ?? 0) + (b.favorite ? 0.25 : 0) - ((a.rating ?? 0) + (a.favorite ? 0.25 : 0)))
    .slice(0, 5);

  const quests = lib.goals.filter((g) => g.year === year).map((g) => ({ goal: g, value: goalValue(lib, g), hit: goalValue(lib, g) >= g.target }));
  const xp = lib.events.filter((e) => yearOf(e.date) === year).reduce((s, e) => s + eventXP(e), 0);
  const first = [...done].sort((a, b) => a.finishedOn!.localeCompare(b.finishedOn!))[0];

  return {
    year,
    total: done.length,
    counts,
    time: timeSpent(lib, String(year)),
    months,
    busiest: months[busiest] > 0 ? busiest : undefined,
    activeDays: days.length,
    longest,
    weekday: wd ? DAYS[wd[0]] : undefined,
    picks,
    genres: topGenres(lib, year, 5),
    quests,
    persona: persona(done),
    xp,
    first,
  };
}
