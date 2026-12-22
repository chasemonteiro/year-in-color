import { db, toISODate, today } from '../db';
import { MEDIA_TYPES, QUEST_SLOTS, isReading, type MediaType, type Quest, type QuestSlot } from '../types';
import { GENRES, normalizeGenres } from './genres';
import { join, loadLibrary, monthMedia, streak, yearOf, type Joined, type Library } from './stats';

/**
 * Three quests are open at a time, one per slot. Each comes from what's in the library: Up next,
 * things in progress, gaps in what you've finished. Clearing one turns it into a badge that
 * remembers what earned it, and another is dealt in its place.
 */

export const SLOT_LABEL: Record<QuestSlot, string> = { evening: 'One evening', week: 'A week or so', month: 'A month or so' };

/** A generic quest also counts things finished shortly before it was dealt, for when logging lags behind. */
const GRACE_DAYS = 7;
const STALE_DAYS = 14;
const LONG_WAIT_DAYS = 30;
const CLASSIC_YEAR = 1980;
const BIG_BOOK_PAGES = 500;

export interface QuestText {
  title: string;
  note: string;
  /** 0..1, for quests with something to count. */
  pct?: number;
  /** The title to open when the quest is tapped. */
  open?: number;
}

/** What just happened: progress was logged on an entry, or it was finished. */
interface Trigger {
  entry: Joined;
  finished: boolean;
}

interface Context {
  lib: Library;
  all: Joined[];
  done: Joined[];
  now: Date;
}

interface QuestKind {
  id: string;
  slots: QuestSlot[];
  badge: string;
  /** Titles it can be about, best first. `[undefined]` means it isn't about one title; `[]` means don't deal it. */
  offers: (c: Context, slot: QuestSlot) => (Joined | undefined)[];
  text: (c: Context, about: Joined | undefined, q: Quest) => QuestText;
  /** The line saying what earned the badge, or undefined if the trigger doesn't clear it. */
  clears: (c: Context, t: Trigger, q: Quest) => string | undefined;
}

const DAY = 86400000;
const noon = (d: string) => new Date(d.slice(0, 10) + 'T12:00:00').getTime();
const daysSince = (d: string, now: Date) => Math.max(0, Math.round((noon(toISODate(now)) - noon(d)) / DAY));
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const localDay = (iso: string) => toISODate(new Date(iso));

export const nameOf = (e: Joined) => `${e.item.title}${e.item.season ? ` S${e.item.season}` : ''}`;
const VERB: Record<MediaType, string> = { book: 'read', comic: 'read', tv: 'watch', movie: 'watch', game: 'play' };
/** One finished thing of each kind, as in "You've finished the show". */
const THING: Record<MediaType, string> = { book: 'book', comic: 'comic', tv: 'show', movie: 'movie', game: 'game' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const sinceLabel = (e: Joined, now: Date) => {
  const d = new Date(e.createdAt);
  return d.toLocaleDateString('en-US', { month: 'long', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
};
const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const isOpen = (e: Joined) => e.status === 'want' || e.status === 'active';
const wants = (c: Context) => c.all.filter((e) => e.status === 'want').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
const active = (c: Context) => c.all.filter((e) => e.status === 'active');
const episodesLeft = (e: Joined) => (e.item.type === 'tv' && e.item.length ? e.item.length - e.progress : undefined);
const lastLogged = (c: Context, e: Joined, before = '9999') => c.lib.events.filter((x) => x.entryId === e.id && x.amount > 0 && x.date < before).map((x) => x.date).sort().at(-1) ?? e.startedOn;
const newGenres = (done: Joined[], e: Joined) => {
  const seen = new Set(done.filter((d) => d.id !== e.id).flatMap((d) => normalizeGenres(d.item.genres)));
  return normalizeGenres(e.item.genres).filter((g) => !seen.has(g));
};
const seenCreator = (done: Joined[], e: Joined) => done.some((d) => d.id !== e.id && d.item.creator?.toLowerCase() === e.item.creator?.toLowerCase());
const otherTelling = (c: Context, e: Joined) => c.done.find((d) => d.id !== e.id && d.item.type !== e.item.type && d.item.title.trim().toLowerCase() === e.item.title.trim().toLowerCase());
/** Titles to suggest for a quest about anything, leaving out the ones another quest is already about. */
const ideas = (c: Context) => [...active(c), ...wants(c)].filter((e) => !c.lib.quests.some((q) => q.status === 'open' && q.entryId === e.id));
/** Suggest a title that would count, or say the plain version. */
const suggest = (e: Joined | undefined, otherwise: string): Pick<QuestText, 'note' | 'open'> =>
  e ? { note: `${nameOf(e)} ${e.status === 'active' ? 'would count' : 'is on your Up next'}`, open: e.id } : { note: otherwise };

const aboutOf = (c: Context, q: Quest) => c.all.find((e) => e.id === q.entryId);
/** Cleared by finishing the one title the quest is about. */
const finishesIt = (c: Context, t: Trigger, q: Quest) => t.finished && t.entry.itemId === aboutOf(c, q)?.itemId;

const KINDS: QuestKind[] = [
  {
    id: 'home-stretch', slots: ['evening'], badge: 'Home Stretch',
    offers: (c) => active(c).filter((e) => (isReading(e.item.type) && e.progress >= 85) || [1, 2].includes(episodesLeft(e) ?? 0)),
    text: (_c, e) => ({
      title: `Finish ${nameOf(e!)}`,
      note: isReading(e!.item.type) ? `Only ${Math.max(1, 100 - Math.round(e!.progress))}% left` : `${plural(episodesLeft(e!) ?? 0, 'episode')} left`,
      pct: isReading(e!.item.type) ? e!.progress / 100 : e!.progress / e!.item.length!,
      open: e!.id,
    }),
    clears: (c, t, q) => (finishesIt(c, t, q) ? `${nameOf(t.entry)}, right to the end` : undefined),
  },
  {
    id: 'long-wait', slots: ['evening', 'month'], badge: 'The Long Wait',
    offers: (c, slot) => wants(c).filter((e) => (e.item.type === 'movie') === (slot === 'evening') && daysSince(localDay(e.createdAt), c.now) >= LONG_WAIT_DAYS),
    text: (c, e) => ({ title: `Finally ${VERB[e!.item.type]} ${nameOf(e!)}`, note: `On your Up next since ${sinceLabel(e!, c.now)}`, open: e!.id }),
    clears: (c, t, q) => (finishesIt(c, t, q) ? `${nameOf(t.entry)}, after ${plural(daysSince(localDay(t.entry.createdAt), c.now), 'day')} on Up next` : undefined),
  },
  {
    id: 'dusted-off', slots: ['evening'], badge: 'Dusted Off',
    offers: (c) => active(c).filter((e) => e.item.type !== 'movie' && daysSince(lastLogged(c, e) ?? localDay(e.createdAt), c.now) >= STALE_DAYS),
    text: (c, e) => {
      const last = lastLogged(c, e!);
      return { title: `Pick ${nameOf(e!)} back up`, note: last ? `Untouched since ${shortDate(last)}` : 'It’s been a while', open: e!.id };
    },
    clears: (c, t, q) => {
      if (t.entry.id !== q.entryId) return undefined;
      const last = lastLogged(c, t.entry, today());
      return `${nameOf(t.entry)}${last ? `, after ${plural(daysSince(last, c.now), 'day')} away` : ''}`;
    },
  },
  {
    id: 'one-more', slots: ['evening'], badge: 'One More Episode',
    offers: (c) => (active(c).some((e) => (episodesLeft(e) ?? 3) >= 3 && e.item.type === 'tv') ? [undefined] : []),
    text: (c) => {
      const show = active(c).find((e) => e.item.type === 'tv' && (episodesLeft(e) ?? 3) >= 3);
      const n = episodesOn(c, today());
      return { title: 'Watch 3 episodes in one day', note: n ? `${n} so far today` : show ? `${nameOf(show)} is on the go` : 'Any show counts', pct: n / 3, open: show?.id };
    },
    clears: (c, t) => (!t.finished && t.entry.item.type === 'tv' && episodesOn(c, today()) >= 3 ? `${episodesOn(c, today())} episodes in a day, ending on ${nameOf(t.entry)}` : undefined),
  },
  {
    id: 'off-the-list', slots: ['evening'], badge: 'Off the List',
    offers: (c) => wants(c).filter((e) => e.item.type === 'movie' && daysSince(localDay(e.createdAt), c.now) < LONG_WAIT_DAYS),
    text: (_c, e) => ({ title: `Watch ${nameOf(e!)}`, note: 'From your Up next', open: e!.id }),
    clears: (c, t, q) => (finishesIt(c, t, q) ? `${nameOf(t.entry)}, off your Up next` : undefined),
  },
  {
    id: 'movie-night', slots: ['evening'], badge: 'Movie Night',
    offers: () => [undefined],
    text: () => ({ title: 'Have a movie night', note: 'Any movie counts' }),
    clears: (_c, t) => (t.finished && t.entry.item.type === 'movie' ? nameOf(t.entry) : undefined),
  },

  {
    id: 'saw-through', slots: ['week'], badge: 'Saw It Through',
    offers: (c) => active(c).filter((e) => e.progress > 0 && (episodesLeft(e) ?? 0) >= 1 && episodesLeft(e)! <= 8).sort((a, b) => episodesLeft(a)! - episodesLeft(b)!),
    text: (_c, e) => ({ title: `See ${nameOf(e!)} through`, note: `${plural(Math.max(0, episodesLeft(e!) ?? 0), 'episode')} left`, pct: e!.progress / e!.item.length!, open: e!.id }),
    clears: (c, t, q) => (finishesIt(c, t, q) ? `${nameOf(t.entry)}${t.entry.item.length ? `, all ${plural(t.entry.item.length, 'episode')}` : ''}` : undefined),
  },
  {
    id: 'last-chapter', slots: ['week'], badge: 'The Last Chapter',
    offers: (c) => active(c).filter((e) => isReading(e.item.type) && e.progress >= 40).sort((a, b) => b.progress - a.progress),
    text: (_c, e) => ({ title: `Finish ${nameOf(e!)}`, note: `${Math.round(e!.progress)}% done`, pct: e!.progress / 100, open: e!.id }),
    clears: (c, t, q) => (finishesIt(c, t, q) ? `${nameOf(t.entry)}, cover to cover` : undefined),
  },
  {
    id: 'double-feature', slots: ['week'], badge: 'Double Feature',
    offers: () => [undefined],
    text: () => ({ title: 'Watch two movies in one day', note: 'Any two count' }),
    clears: (c, t) => {
      if (!t.finished || t.entry.item.type !== 'movie' || t.entry.finishPrecision === 'month') return undefined;
      const other = c.done.find((e) => e.id !== t.entry.id && e.item.type === 'movie' && e.finishPrecision !== 'month' && e.finishedOn === t.entry.finishedOn);
      return other && `${nameOf(other)} and ${nameOf(t.entry)}`;
    },
  },
  {
    id: 'hot-streak', slots: ['week'], badge: 'Hot Streak',
    offers: (c) => (streak(c.lib, c.now).current < 7 ? [undefined] : []),
    text: (c) => streakText(c, 7),
    clears: (c) => (streak(c.lib, c.now).current >= 7 ? '7 days in a row' : undefined),
  },
  {
    id: 'one-down', slots: ['week'], badge: 'One Down',
    offers: () => [undefined],
    text: (c) => ({ title: 'Finish something', note: active(c).length ? `You have ${plural(active(c).length, 'thing')} in progress` : 'Anything counts' }),
    clears: (_c, t) => (t.finished ? nameOf(t.entry) : undefined),
  },

  {
    id: 'lights-off', slots: ['month'], badge: 'Lights Off',
    offers: (c) => (c.now.getMonth() === 9 ? [undefined] : []),
    text: (c) => ({ title: 'Finish something scary', ...suggest(ideas(c).find((e) => normalizeGenres(e.item.genres).includes('Horror')), 'Any horror counts') }),
    clears: (_c, t) => (t.finished && normalizeGenres(t.entry.item.genres).includes('Horror') ? nameOf(t.entry) : undefined),
  },
  {
    id: 'before-your-time', slots: ['month'], badge: 'Before Your Time',
    offers: () => [undefined],
    text: (c) => ({
      title: `Finish something from before ${CLASSIC_YEAR}`,
      ...suggest(ideas(c).find((e) => (e.item.year ?? 9999) < CLASSIC_YEAR), 'A book or movie, whatever you like'),
    }),
    clears: (_c, t) => (t.finished && (t.entry.item.year ?? 9999) < CLASSIC_YEAR ? `${nameOf(t.entry)}, from ${t.entry.item.year}` : undefined),
  },
  {
    id: 'new-territory', slots: ['month'], badge: 'New Territory',
    offers: (c) => (c.done.length >= 5 ? [undefined] : []),
    text: (c) => {
      const seen = new Set(c.done.flatMap((e) => normalizeGenres(e.item.genres)));
      const open = GENRES.filter((g) => !seen.has(g));
      const list = open.slice(0, 3).map((g) => (g === 'RPG' ? g : g.toLowerCase()));
      return {
        title: 'Finish a genre you’ve never logged',
        ...suggest(ideas(c).find((e) => newGenres(c.done, e).length > 0), list.length ? `${cap(list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0])}, say` : 'Something truly odd'),
      };
    },
    clears: (c, t) => (t.finished && newGenres(c.done, t.entry).length ? `${nameOf(t.entry)}, your first ${newGenres(c.done, t.entry)[0].replace(/^(?!RPG).*/, (g) => g.toLowerCase())}` : undefined),
  },
  {
    id: 'all-four', slots: ['month'], badge: 'Four Inks',
    offers: (c) => (monthMedia(c.lib, toISODate(c.now).slice(0, 7)).size < 4 ? [undefined] : []),
    text: (c) => {
      const got = monthMedia(c.lib, toISODate(c.now).slice(0, 7));
      return { title: 'Finish four different kinds of thing in one month', note: got.size ? `${got.size} of 4 so far: ${kindsIn(got)}` : 'Books, comics, shows, movies, games', pct: got.size / 4 };
    },
    clears: (c, t) => (t.finished && monthMedia(c.lib, t.entry.finishedOn!.slice(0, 7)).size >= 4 ? `A ${kindsIn(monthMedia(c.lib, t.entry.finishedOn!.slice(0, 7)))} in one month` : undefined),
  },
  {
    id: 'big-one', slots: ['month'], badge: 'The Big One',
    offers: (c) => [...active(c), ...wants(c)].filter((e) => isReading(e.item.type) && (e.item.length ?? 0) >= BIG_BOOK_PAGES),
    text: (_c, e) => ({ title: `Take on ${nameOf(e!)}`, note: `All ${e!.item.length!.toLocaleString()} pages of it`, pct: e!.progress ? e!.progress / 100 : undefined, open: e!.id }),
    clears: (c, t, q) => (finishesIt(c, t, q) ? `${nameOf(t.entry)}, ${t.entry.item.length?.toLocaleString()} pages` : undefined),
  },
  {
    id: 'same-story', slots: ['month'], badge: 'Same Story Twice',
    offers: (c) => [...active(c), ...wants(c)].filter((e) => otherTelling(c, e)),
    text: (c, e) => ({ title: `${cap(VERB[e!.item.type])} ${nameOf(e!)} too`, note: `You’ve finished the ${THING[otherTelling(c, e!)?.item.type ?? 'book']}`, open: e!.id }),
    clears: (c, t, q) => (finishesIt(c, t, q) && otherTelling(c, t.entry) ? `${nameOf(t.entry)}, told a second way` : undefined),
  },
  {
    id: 'new-face', slots: ['month'], badge: 'First Meeting',
    offers: (c) => (c.done.length >= 5 ? [undefined] : []),
    text: (c) => ({ title: 'Finish something by someone new to you', ...suggest(ideas(c).find((e) => e.item.creator && !seenCreator(c.done, e)), 'A new author, director or studio') }),
    clears: (c, t) => (t.finished && t.entry.item.creator && !seenCreator(c.done, t.entry) ? `${nameOf(t.entry)}, your first by ${t.entry.item.creator}` : undefined),
  },
  {
    id: 'comfort-zone', slots: ['month'], badge: 'Comfort Zone',
    offers: (c) => (c.done.length >= 5 ? [undefined] : []),
    text: (c) => {
      const fave = c.done.filter((e) => e.favorite || (e.rating ?? 0) >= 5).sort((a, b) => a.finishedOn!.localeCompare(b.finishedOn!))[0];
      return { title: 'Go back to an old favorite', note: fave ? `Maybe ${nameOf(fave)}?` : 'A reread, rewatch or replay' };
    },
    clears: (c, t) => (t.finished && (t.entry.isRepeat || c.done.some((d) => d.id !== t.entry.id && d.item.type === t.entry.item.type && nameOf(d) === nameOf(t.entry))) ? `${nameOf(t.entry)}, once more` : undefined),
  },
  {
    id: 'full-marks', slots: ['month'], badge: 'Full Marks',
    offers: () => [undefined],
    text: () => ({ title: 'Find a five-star', note: 'Finish something you’d grade ★5' }),
    clears: (_c, t) => (t.finished && t.entry.rating === 5 ? `${nameOf(t.entry)}, five stars` : undefined),
  },
  {
    id: 'on-fire', slots: ['month'], badge: 'On Fire',
    offers: (c) => {
      const n = streak(c.lib, c.now).current;
      return n >= 7 && n < 30 ? [undefined] : [];
    },
    text: (c) => streakText(c, 30),
    clears: (c) => (streak(c.lib, c.now).current >= 30 ? '30 days in a row' : undefined),
  },
];
const KIND = new Map(KINDS.map((k) => [k.id, k]));

function episodesOn(c: Context, date: string) {
  const watching = new Set(active(c).map((e) => e.id));
  return c.lib.events.filter((e) => e.date === date && e.itemType === 'tv' && e.kind === 'progress' && !e.approx && watching.has(e.entryId)).reduce((s, e) => s + e.amount, 0);
}
/** "book, comic and show", in the usual order. */
function kindsIn(types: Set<MediaType>) {
  const names = MEDIA_TYPES.filter((t) => types.has(t)).map((t) => THING[t]);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
}
function streakText(c: Context, goal: number): QuestText {
  const n = streak(c.lib, c.now).current;
  return { title: `Log something ${goal} days in a row`, note: n ? `${plural(n, 'day')} so far` : 'Today can be day 1', pct: n / goal };
}

/** Badges from before the quest board. They're only ever carried over, never dealt. */
const PAST_BADGES: Record<string, string> = {
  first: 'First Keepsake', book1: 'Bookworm I', book2: 'Bookworm II', book3: 'Bookworm III', binge: 'Binge Lord', cinephile: 'Cinephile', marathon: 'Marathon',
  completionist: 'Completionist', hopper: 'Genre Hopper', streak100: 'Unstoppable', critic: 'Critic', fullyear: 'Every Month',
};
export const badgeName = (kind: string) => KIND.get(kind)?.badge ?? PAST_BADGES[kind] ?? 'Badge';

const context = (lib: Library, now = new Date()): Context => {
  const all = join(lib);
  return { lib, all, done: all.filter((e) => e.status === 'done' && e.finishedOn), now };
};

/** An open quest can go stale: the title it's about was dropped, deleted or already finished. */
function stillValid(c: Context, q: Quest) {
  if (!KIND.has(q.kind)) return false;
  if (q.entryId === undefined) return true;
  const e = aboutOf(c, q);
  return !!e && isOpen(e);
}

/** The open quests, one per slot in order, with their words worked out from the library as it is now. */
export function openQuests(lib: Library): { quest: Quest; text: QuestText; canSwap: boolean }[] {
  const c = context(lib);
  return QUEST_SLOTS.flatMap((slot) => {
    const quest = lib.quests.find((q) => q.status === 'open' && q.slot === slot);
    if (!quest || !stillValid(c, quest)) return [];
    return [{ quest, text: KIND.get(quest.kind)!.text(c, aboutOf(c, quest), quest), canSwap: !!nextQuest(c, lib.quests, slot, quest) }];
  });
}

/** Whether a slot is empty or holds a quest that no longer makes sense. */
export const needsDealing = (lib: Library) => openQuests(lib).length < QUEST_SLOTS.length;

/** Earned badges, newest first. */
export const earnedBadges = (lib: Library) => lib.quests.filter((q) => q.status === 'cleared').sort((a, b) => b.clearedOn!.localeCompare(a.clearedOn!) || b.id! - a.id!);
export const badgesIn = (lib: Library, period: string) => earnedBadges(lib).filter((q) => q.clearedOn!.startsWith(period));

/** The quest to deal into a slot: whichever kind has gone longest without a turn. */
function nextQuest(c: Context, quests: Quest[], slot: QuestSlot, replacing?: Quest): Quest | undefined {
  const others = quests.filter((q) => q.status === 'open' && q.slot !== slot);
  const lastDealt = (kind: string) => quests.filter((q) => q.kind === kind).reduce((max, q) => (q.dealtAt && q.dealtAt > max ? q.dealtAt : max), '');
  const skipped = (kind: string, id?: number) => quests.some((q) => q.status === 'skipped' && q.kind === kind && q.entryId === id);
  return KINDS.filter((k) => k.slots.includes(slot) && k.id !== replacing?.kind && !others.some((q) => q.kind === k.id))
    .flatMap((k) => {
      const offers = k.offers(c, slot).filter((e) => !e || !others.some((q) => q.entryId === e.id));
      if (!offers.length) return [];
      const about = offers.find((e) => !skipped(k.id, e?.id)) ?? offers[0];
      return [{ last: lastDealt(k.id), quest: { kind: k.id, slot, entryId: about?.id, status: 'open' as const, dealtAt: new Date().toISOString() } }];
    })
    // Array.sort is stable, so kinds that haven't had a turn come up in the order they're listed.
    .sort((a, b) => a.last.localeCompare(b.last))[0]?.quest;
}

const TABLES = () => [db.items, db.entries, db.events, db.goals, db.quests, db.settings];

/** Clear out quests that no longer make sense and fill every empty slot. */
export async function dealQuests() {
  await db.transaction('rw', TABLES(), async () => {
    const lib = await loadLibrary();
    if (!(await db.settings.get('questsStarted'))) {
      const past = lib.quests.length ? [] : pastBadges(lib);
      await db.quests.bulkAdd(past);
      await db.settings.put({ key: 'questsStarted', value: new Date().toISOString() });
    }
    const c = context(lib);
    let quests = await db.quests.toArray();
    for (const slot of QUEST_SLOTS) {
      const open = quests.filter((q) => q.status === 'open' && q.slot === slot);
      const keep = open.find((q) => stillValid(c, q));
      await db.quests.bulkDelete(open.filter((q) => q !== keep).map((q) => q.id!));
      if (!keep) {
        const next = nextQuest(c, quests.filter((q) => !open.includes(q)), slot);
        if (next) await db.quests.add(next);
      }
      quests = await db.quests.toArray();
    }
  });
}

/** Trade an open quest for a different one. */
export async function swapQuest(id: number) {
  await db.transaction('rw', TABLES(), async () => {
    const quest = await db.quests.get(id);
    if (quest?.status !== 'open') return;
    const lib = await loadLibrary();
    const next = nextQuest(context(lib), lib.quests, quest.slot!, quest);
    if (!next) return;
    // One skipped row per kind and title is enough to remember it.
    await db.quests.filter((q) => q.status === 'skipped' && q.kind === quest.kind && q.entryId === quest.entryId).delete();
    await db.quests.update(id, { status: 'skipped' });
    await db.quests.add(next);
  });
}

/** Clear any open quests that this progress or finish completes, and deal their replacements. */
export async function settleQuests(entryId: number, finished: boolean) {
  try {
    await db.transaction('rw', TABLES(), async () => {
      const lib = await loadLibrary();
      const c = context(lib);
      const entry = c.all.find((e) => e.id === entryId);
      if (!entry) return;
      for (const q of lib.quests) {
        if (q.status !== 'open' || !KIND.has(q.kind)) continue;
        if (finished && q.entryId === undefined && !recentEnough(entry, q)) continue;
        const earned = KIND.get(q.kind)!.clears(c, { entry, finished }, q);
        if (earned) await db.quests.update(q.id!, { status: 'cleared', clearedOn: today(), earned, earnedBy: entryId, seen: 0 });
      }
      await dealQuests();
    });
  } catch (err) {
    // The log entry itself is already saved. A quest hiccup shouldn't look like a failed save.
    console.error('Quests could not be updated', err);
  }
}

function recentEnough(e: Joined, q: Quest) {
  const from = new Date(q.dealtAt!);
  from.setDate(from.getDate() - GRACE_DAYS);
  const since = toISODate(from);
  return e.finishPrecision === 'month' ? e.finishedOn!.slice(0, 7) >= since.slice(0, 7) : e.finishedOn! >= since;
}

/** Badges already earned when the quest board arrives, dated to the day they were earned. */
export function pastBadges(lib: Library): Quest[] {
  const { done: unsorted } = context(lib);
  const done = [...unsorted].sort((a, b) => a.finishedOn!.localeCompare(b.finishedOn!) || a.id! - b.id!);
  const out: Quest[] = [];
  const add = (kind: string, clearedOn: string | undefined, earned: string, earnedBy?: number) => {
    if (clearedOn) out.push({ kind, status: 'cleared', clearedOn, earned, earnedBy, seen: 1 });
  };
  const nth = (kind: string, list: Joined[], n: number, line: (e: Joined) => string) => {
    const e = list[n - 1];
    if (e) add(kind, e.finishedOn, line(e), e.id);
  };
  const of = (t: MediaType) => done.filter((e) => e.item.type === t);
  nth('first', done, 1, (e) => `${nameOf(e)}, where it all began`);
  nth('book1', of('book'), 5, (e) => `5 books, the fifth was ${nameOf(e)}`);
  nth('book2', of('book'), 15, (e) => `15 books, up to ${nameOf(e)}`);
  nth('book3', of('book'), 40, (e) => `40 books, up to ${nameOf(e)}`);
  nth('cinephile', of('movie'), 25, (e) => `25 movies, up to ${nameOf(e)}`);
  nth('completionist', of('game'), 5, (e) => `5 games, the fifth was ${nameOf(e)}`);
  nth('critic', done.filter((e) => e.rating), 25, () => '25 things graded');
  nth('before-your-time', done.filter((e) => (e.item.year ?? 9999) < CLASSIC_YEAR), 1, (e) => `${nameOf(e)}, from ${e.item.year}`);
  nth('comfort-zone', done.filter((e) => e.isRepeat), 1, (e) => `${nameOf(e)}, once more`);

  // The first finish that brings a running set up to size.
  const reach = (kind: string, size: number, line: string, keys: (e: Joined) => [group: string, members: string[]]) => {
    const sets = new Map<string, Set<string>>();
    for (const e of done) {
      const [group, members] = keys(e);
      const s = sets.get(group) ?? new Set();
      for (const m of members) s.add(m);
      sets.set(group, s);
      if (s.size >= size) return add(kind, e.finishedOn, line, e.id);
    }
  };
  reach('hopper', 10, 'Finished things in 10 genres', (e) => ['', e.item.genres]);
  reach('all-four', 4, 'A book, show, movie and game in one month', (e) => [e.finishedOn!.slice(0, 7), [e.item.type]]);
  reach('fullyear', 12, 'Something finished in all 12 months', (e) => [String(yearOf(e.finishedOn)), [e.finishedOn!.slice(5, 7)]]);

  const perDay = (kind: string, type: MediaType, what: 'progress' | 'finish', target: number, line: string) => {
    const days = new Map<string, number>();
    for (const e of lib.events) if (e.itemType === type && e.kind === what && !e.approx) days.set(e.date, (days.get(e.date) ?? 0) + e.amount);
    add(kind, [...days].filter(([, n]) => n >= target).map(([d]) => d).sort()[0], line);
  };
  perDay('binge', 'tv', 'progress', 4, '4 episodes in one day');
  perDay('double-feature', 'movie', 'finish', 2, 'Two movies in one day');
  perDay('marathon', 'game', 'progress', 6, '6 hours of play in one day');

  const { reached } = streak(lib);
  add('hot-streak', reached(7), '7 days in a row');
  add('on-fire', reached(30), '30 days in a row');
  add('streak100', reached(100), '100 days in a row');
  return out.sort((a, b) => a.clearedOn!.localeCompare(b.clearedOn!));
}
