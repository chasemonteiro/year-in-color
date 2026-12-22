import type { MediaType } from '../types';
import { normalizeGenres } from './genres';
import { isAudio, join, type Joined, type Library } from './stats';

/** "Pick for me": ranks the want list by time available, mood, and the genres you rate highest. */
export type PickTime = 'hour' | 'evening' | 'weekend' | 'weeks';
export type PickMood = 'light' | 'tense' | 'thoughtful' | 'escape';

export const PICK_TIMES: { id: PickTime; label: string }[] = [
  { id: 'hour', label: 'An hour' },
  { id: 'evening', label: 'Evening' },
  { id: 'weekend', label: 'Weekend' },
  { id: 'weeks', label: 'Weeks' },
];

/** Genres are the shared list in genres.ts. */
export const PICK_MOODS: { id: PickMood; label: string; genres: string[] }[] = [
  { id: 'light', label: 'Light', genres: ['Comedy', 'Family', 'Animation', 'Romance', 'Music', 'Reality', 'Platformer', 'Puzzle', 'Sports'] },
  { id: 'tense', label: 'Tense', genres: ['Thriller', 'Mystery', 'Crime', 'Horror', 'Action', 'War', 'Shooter', 'Fighting'] },
  { id: 'thoughtful', label: 'Thoughtful', genres: ['Literary', 'Drama', 'Non-fiction', 'Documentary', 'Biography', 'History'] },
  { id: 'escape', label: 'Escape', genres: ['Sci-fi', 'Fantasy', 'Adventure', 'RPG', 'Superhero', 'Western', 'Simulation', 'Strategy'] },
];

export interface Pick {
  entry: Joined;
  /** Why it was picked, best reason first. Can be empty. */
  reasons: string[];
  moodMatch: boolean;
}

const PAGES_PER_HOUR = 40;
const COMIC_PAGES_PER_HOUR = 100;
const HOURS_PER_EPISODE = 0.8;
const MOVIE_HOURS = 11 / 6;
const EVENING_HOURS = 3.5;
const WEEKEND_HOURS = 10;

/** Rough hours to get through it, or undefined when the length isn't known. */
function hoursFor(e: Joined): number | undefined {
  if (e.item.type === 'book' && isAudio(e)) return e.audioMinutes ? e.audioMinutes / 60 : undefined;
  const n = e.item.length;
  if (!n) return undefined;
  return { book: n / PAGES_PER_HOUR, comic: n / COMIC_PAGES_PER_HOUR, tv: n * HOURS_PER_EPISODE, movie: n / 60, game: n }[e.item.type];
}

const runtime = (min: number) => [min >= 60 && `${Math.floor(min / 60)}h`, min % 60 > 0 && `${min % 60}m`].filter(Boolean).join(' ');

/** 0 = doesn't fit the time, 1 = fine, 2 = a great fit. */
function timeFit(e: Joined, time: PickTime): { fit: 0 | 1 | 2; why?: string } {
  const type = e.item.type;
  const hours = hoursFor(e);
  const about = hours === undefined ? '' : `About ${Math.max(1, Math.round(hours))} ${Math.round(hours) > 1 ? 'hours' : 'hour'}`;
  if (type === 'movie') {
    const h = hours ?? MOVIE_HOURS;
    const runs = hours === undefined ? 'Most movies run about 2 hours' : `Runs ${runtime(e.item.length!)}`;
    if (time === 'weeks') return { fit: 0, why: `${runs}, so it won't last you weeks` };
    if (time === 'weekend') return { fit: 1, why: runs };
    return h <= (time === 'hour' ? 1.1 : EVENING_HOURS) ? { fit: 2, why: runs } : { fit: 0, why: `${runs}, longer than you have` };
  }
  if (time === 'hour') {
    if (type === 'tv') return { fit: 2, why: 'Time for an episode' };
    if (type === 'comic') return { fit: 2, why: hours !== undefined && hours <= 1.1 ? `${about}, start to finish` : 'Time for a few issues of it' };
    return type === 'book' ? { fit: 2, why: 'Time for a chapter or two' } : { fit: 1, why: 'Time for a short session' };
  }
  if (time === 'evening') {
    if (type === 'tv') return { fit: 2, why: 'Time for a few episodes' };
    return hours !== undefined && hours <= EVENING_HOURS ? { fit: 2, why: `${about}, start to finish` } : { fit: 1, why: 'Time to make a good start' };
  }
  if (hours === undefined) return { fit: 1 };
  if (time === 'weekend') return hours <= WEEKEND_HOURS ? { fit: 2, why: `${about}, so a weekend could cover it` } : { fit: 1, why: `${about}, so this is a start` };
  return hours > WEEKEND_HOURS ? { fit: 2, why: `${about} to settle into` } : { fit: 1, why: about };
}

/** Average rating per genre across every year, and overall. */
function taste(all: Joined[]) {
  const rated = all.filter((e) => e.status === 'done' && e.rating);
  const mean = rated.length ? rated.reduce((s, e) => s + e.rating!, 0) / rated.length : 0;
  const byGenre = new Map<string, { sum: number; n: number }>();
  for (const e of rated) for (const g of new Set(e.item.genres)) {
    const v = byGenre.get(g) ?? { sum: 0, n: 0 };
    byGenre.set(g, { sum: v.sum + e.rating!, n: v.n + 1 });
  }
  /** Stars above or below your average. Genres with few ratings are pulled toward 0. */
  const lift = (g: string) => {
    const v = byGenre.get(g);
    return v ? (v.sum - mean * v.n) / (v.n + 2) : 0;
  };
  return { byGenre, lift };
}

/** Everything on the want list, best pick first. */
export function rankPicks(lib: Library, opts: { type?: MediaType | 'all'; time?: PickTime; mood?: PickMood }, now = new Date()): Pick[] {
  const all = join(lib);
  const { byGenre, lift } = taste(all);
  const mood = PICK_MOODS.find((m) => m.id === opts.mood);
  return all
    .filter((e) => e.status === 'want' && (!opts.type || opts.type === 'all' || e.item.type === opts.type))
    .map((entry) => {
      const genres = entry.item.genres;
      const reasons: string[] = [];
      let score = 0;

      const moodGenre = mood && genres.find((g) => mood.genres.includes(g) || normalizeGenres([g]).some((n) => mood.genres.includes(n)));
      if (mood && moodGenre) {
        score += 3;
        reasons.push(`${moodGenre} for a ${mood.id === 'escape' ? 'bit of escape' : `${mood.label.toLowerCase()} mood`}`);
      }
      if (opts.time) {
        const t = timeFit(entry, opts.time);
        // Not fitting the time outweighs everything else.
        score += t.fit === 0 ? -10 : t.fit * 2;
        if (t.why) reasons.push(t.why);
      }
      const lifts = genres.map(lift);
      if (lifts.length) score += (lifts.reduce((a, b) => a + b, 0) / lifts.length) * 3;
      const loved = genres.filter((g) => (byGenre.get(g)?.n ?? 0) >= 3 && lift(g) > 0).sort((a, b) => lift(b) - lift(a))[0];
      if (loved) {
        const { sum, n } = byGenre.get(loved)!;
        reasons.push(`You give ${loved.toLowerCase()} ★${(sum / n).toFixed(1)} on average`);
      }
      const queued = new Date(entry.createdAt);
      if (now.getTime() - queued.getTime() > 30 * 86400000) {
        reasons.push(`Waiting since ${queued.toLocaleDateString('en-US', { month: 'long', ...(queued.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })}`);
      }
      return { entry, reasons, moodMatch: !!moodGenre, score };
    })
    // Ties go to whatever has waited longest.
    .sort((a, b) => b.score - a.score || a.entry.createdAt.localeCompare(b.entry.createdAt))
    .map(({ entry, reasons, moodMatch }) => ({ entry, reasons, moodMatch }));
}
