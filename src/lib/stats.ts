import { db, toISODate } from '../db';
import type { Entry, Goal, Item, MediaType, ProgressEvent, Quest } from '../types';
import { MEDIA_TYPES, TYPE_META, isReading, noCounts } from '../types';

export interface Library {
  items: Map<number, Item>;
  entries: Entry[];
  events: ProgressEvent[];
  goals: Goal[];
  quests: Quest[];
}

export async function loadLibrary(): Promise<Library> {
  const [items, entries, events, goals, quests] = await Promise.all([db.items.toArray(), db.entries.toArray(), db.events.toArray(), db.goals.toArray(), db.quests.toArray()]);
  return { items: new Map(items.map((i) => [i.id!, i])), entries, events, goals, quests };
}

export type Joined = Entry & { item: Item };

export function join(lib: Library): Joined[] {
  return lib.entries.filter((e) => lib.items.has(e.itemId)).map((e) => ({ ...e, item: lib.items.get(e.itemId)! }));
}

export const yearOf = (d?: string) => (d ? Number(d.slice(0, 4)) : NaN);

export function finishedIn(lib: Library, year: number): Joined[] {
  return join(lib).filter((e) => e.status === 'done' && yearOf(e.finishedOn) === year);
}

export const isAudio = (e: Entry) => /audio/i.test(e.platform ?? '');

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
  const reachedOn = new Map<number, string>();
  for (const s of sorted) {
    const cur = new Date(s + 'T12:00:00');
    run = prev && Math.round((cur.getTime() - prev.getTime()) / 86400000) === 1 ? run + 1 : 1;
    if (run > longest) reachedOn.set(run, s);
    longest = Math.max(longest, run);
    prev = cur;
  }
  /** The day a streak first got this long. */
  const reached = (n: number) => reachedOn.get(n);
  return { current, longest, reached, todayDone: days.has(toISODate(now)) };
}

/** Roughly how much of a day one unit of progress took up, to compare a chapter with an episode. */
const UNIT_WEIGHT: Record<MediaType, number> = { book: 3, comic: 3, tv: 25, movie: 0, game: 15 };

/** For each day of the year, the media type that dominated it (or null). */
export function dayColors(lib: Library, year: number): Map<string, MediaType> {
  const weights = new Map<string, Record<MediaType, number>>();
  for (const e of lib.events) {
    if (yearOf(e.date) !== year || e.amount <= 0 || e.approx) continue;
    const w = weights.get(e.date) ?? noCounts();
    w[e.itemType] += e.kind === 'finish' ? 50 : Math.round(e.amount * UNIT_WEIGHT[e.itemType]) || 10;
    weights.set(e.date, w);
  }
  const out = new Map<string, MediaType>();
  for (const [date, w] of weights) {
    const top = MEDIA_TYPES.reduce((a, b) => (w[b] > w[a] ? b : a));
    out.set(date, top);
  }
  return out;
}

/** The days something was finished, for the outlines on the poster. */
export function finishDays(lib: Library, year: number): Set<string> {
  return new Set(lib.events.filter((e) => e.kind === 'finish' && !e.approx && yearOf(e.date) === year).map((e) => e.date));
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
      // Books and comics are tracked in percent, so pages read are estimated from the page count.
      const pagesOf = new Map(lib.entries.map((e) => [e.id, lib.items.get(e.itemId)?.length ?? 0]));
      return Math.round(evs.filter((e) => e.kind === 'progress' && isReading(e.itemType)).reduce((s, e) => s + (e.amount / 100) * (pagesOf.get(e.entryId) ?? 0), 0));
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
  if (status === 'done') label = 'Done';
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

/** The media types finished in a month, given as "YYYY-MM". */
export const monthMedia = (lib: Library, month: string) => new Set(join(lib).filter((e) => e.status === 'done' && e.finishedOn?.startsWith(month)).map((e) => e.item.type));

/* ---------------- Insights ---------------- */

const SEASONS = [
  { name: 'Winter', months: [11, 0, 1] },
  { name: 'Spring', months: [2, 3, 4] },
  { name: 'Summer', months: [5, 6, 7] },
  { name: 'Fall', months: [8, 9, 10] },
];
const NOUN: Record<MediaType, string> = { book: 'Bookworm', comic: 'Comics Buff', tv: 'Binger', movie: 'Cinephile', game: 'Gamer' };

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
  const out = Array.from({ length: 12 }, noCounts);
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
  for (const ev of evs.filter((e) => isReading(e.itemType))) {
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
  const counts = Object.fromEntries(MEDIA_TYPES.map((t) => [t, done.filter((e) => e.item.type === t).length])) as Record<MediaType, number>;
  const months = monthlyFinished(lib, year).map((m) => MEDIA_TYPES.reduce((s, t) => s + m[t], 0));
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

  const goals = lib.goals.filter((g) => g.year === year).map((g) => ({ goal: g, value: goalValue(lib, g), hit: goalValue(lib, g) >= g.target }));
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
    goals,
    persona: persona(done),
    first,
  };
}
