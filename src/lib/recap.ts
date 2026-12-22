import { toISODate } from '../db';
import { MONTHS, type Goal, type MediaType } from '../types';
import { badgesIn } from './quests';
import { activeDays, dayColors, finishedIn, goalPace, goalValue, timeSpent, type Library } from './stats';

/** Months are written "YYYY-MM", the start of every date in them. */
const key = (y: number, m: number) => toISODate(new Date(y, m, 1)).slice(0, 7);
const parts = (month: string) => [Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1] as const;
export const monthName = (month: string) => MONTHS[parts(month)[1]];
export function shiftMonth(month: string, by: number) {
  const [y, m] = parts(month);
  return key(y, m + by);
}

/**
 * The month whose recap is offered today: last month, during the first week of this one.
 * Never in January, when the year in review takes its place.
 */
export function dueRecap(now = new Date()): string | undefined {
  return now.getMonth() > 0 && now.getDate() <= 7 ? key(now.getFullYear(), now.getMonth() - 1) : undefined;
}

const finishedInMonth = (lib: Library, month: string) => finishedIn(lib, parts(month)[0]).filter((e) => e.finishedOn!.startsWith(month));
const wasActive = (lib: Library, month: string) => lib.events.some((e) => e.date.startsWith(month) && e.amount > 0) || finishedInMonth(lib, month).length > 0;

/** Worth opening: something happened that month, or there are goals to catch up on. */
export const hasRecap = (lib: Library, month: string) => wasActive(lib, month) || lib.goals.some((g) => g.year === parts(month)[0]);

/** Every month of a year that's over and had something in it. */
export function recapMonths(lib: Library, year: number, now = new Date()): string[] {
  const current = key(now.getFullYear(), now.getMonth());
  return MONTHS.map((_, m) => key(year, m)).filter((m) => m < current && wasActive(lib, m));
}

/** The library as it stood at the end of a month, so an old recap shows the pace you had back then. */
function asOf(lib: Library, month: string): Library {
  const end = `${month}-31`;
  return {
    ...lib,
    // Finished later: still counted as under way, so its page count and progress stay available.
    entries: lib.entries.map((e) => (e.status === 'done' && (e.finishedOn ?? '') > end ? { ...e, status: 'active' as const } : e)),
    events: lib.events.filter((e) => e.date <= end),
  };
}

function pacing(then: Library, before: Library, g: Goal, month: string) {
  const [y, m] = parts(month);
  const pace = goalPace(then, g, new Date(y, m + 1, 1));
  const monthsLeft = 11 - m;
  if (g.metric === 'months') {
    const missed = m + 1 - pace.value;
    return { goal: g, ...pace, status: pace.status === 'done' ? pace.status : missed > 0 ? ('behind' as const) : ('on' as const), label: pace.status === 'done' ? 'Done' : missed > 0 ? `Missed ${missed}` : 'On pace', gained: 0, note: '' };
  }
  const off = Math.max(1, Math.round(Math.abs(pace.value - pace.expected))).toLocaleString();
  const label = pace.status === 'done' ? 'Done' : !monthsLeft ? `${Math.ceil(g.target - pace.value).toLocaleString()} short` : pace.status === 'on' ? 'On pace' : `${off} ${pace.status}`;
  return {
    goal: g,
    ...pace,
    label,
    gained: Math.round(pace.value - goalValue(before, g)),
    note: pace.status === 'done' || !monthsLeft ? '' : `needs ${Math.ceil((g.target - pace.value) / monthsLeft).toLocaleString()} ${monthsLeft === 1 ? 'in December' : 'a month'}`,
  };
}

export function monthRecap(lib: Library, month: string) {
  const [year, m] = parts(month);
  const done = finishedInMonth(lib, month).sort((a, b) => (b.rating ?? 0) + (b.favorite ? 0.25 : 0) - ((a.rating ?? 0) + (a.favorite ? 0.25 : 0)) || a.finishedOn!.localeCompare(b.finishedOn!));
  const counts: Record<MediaType, number> = { book: 0, tv: 0, movie: 0, game: 0 };
  for (const e of done) counts[e.item.type]++;
  const then = asOf(lib, month);
  const before = asOf(lib, shiftMonth(month, -1));
  return {
    year,
    month: m,
    name: MONTHS[m],
    done,
    counts,
    previous: finishedInMonth(lib, shiftMonth(month, -1)).length,
    activeDays: [...activeDays(lib)].filter((d) => d.startsWith(month)).length,
    colors: dayColors(lib, year),
    time: timeSpent(lib, month),
    badges: badgesIn(lib, month),
    goals: lib.goals.filter((g) => g.year === year).map((g) => pacing(then, before, g, month)),
  };
}
