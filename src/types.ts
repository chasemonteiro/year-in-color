export type MediaType = 'book' | 'tv' | 'movie' | 'game';
export type Status = 'want' | 'active' | 'done' | 'dropped';

export interface Item {
  id?: number;
  type: MediaType;
  title: string;
  creator?: string;
  year?: number;
  coverUrl?: string;
  genres: string[];
  /** pages (book), episodes (tv season), minutes (movie), hours (game, estimate) */
  length?: number;
  season?: number;
  series?: string;
  source: 'openlibrary' | 'tmdb' | 'rawg' | 'manual';
  externalId?: string;
  createdAt: string;
}

export interface Entry {
  id?: number;
  itemId: number;
  status: Status;
  startedOn?: string; // YYYY-MM-DD
  finishedOn?: string;
  rating?: number; // 0.5 - 5
  note?: string;
  tags: string[];
  platform?: string; // Kindle, audiobook, Netflix, Switch...
  favorite?: boolean;
  progress: number; // pages / episodes / percent / hours
  isRepeat?: boolean;
  /** 'month' when only the finish month is known; finishedOn is then the 1st of that month. */
  finishPrecision?: 'day' | 'month';
  /** Start date not remembered: startedOn is left empty. */
  startUnknown?: boolean;
  /** Book progress is stored as a percent (0–100). Older book entries were in pages and get converted on launch. */
  pct?: boolean;
  /** Audiobook length in minutes (progress is still stored as a percent). */
  audioMinutes?: number;
  createdAt: string;
}

export interface ProgressEvent {
  id?: number;
  entryId: number;
  itemType: MediaType;
  date: string; // YYYY-MM-DD
  amount: number;
  kind: 'progress' | 'finish';
  /** Dated only to the month: shown as a month marker, ignored for streaks and day-based stats. */
  approx?: boolean;
}

export type GoalMetric = 'count' | 'pages' | 'hours' | 'episodes' | 'months';

export interface Goal {
  id?: number;
  year: number;
  mediaType: MediaType | 'all';
  metric: GoalMetric;
  target: number;
  title: string;
}

/** Roughly how long a quest takes. One of each is open at a time. */
export type QuestSlot = 'evening' | 'week' | 'month';
export const QUEST_SLOTS: QuestSlot[] = ['evening', 'week', 'month'];

/** An open quest, or a badge once it's cleared. */
export interface Quest {
  id?: number;
  /** Which quest it is, from lib/quests.ts. Also decides the badge's name and art. */
  kind: string;
  /** Missing on badges carried over from before the quest board. */
  slot?: QuestSlot;
  status: 'open' | 'cleared' | 'skipped';
  /** The entry it asks you to do something with, if it's about one title. */
  entryId?: number;
  dealtAt?: string;
  clearedOn?: string; // YYYY-MM-DD
  /** What earned the badge, in words. Written once so it survives later edits. */
  earned?: string;
  earnedBy?: number;
  /** 0 until the cleared screen has been shown. */
  seen?: 0 | 1;
}

/** What you wrote at the end of a year. */
export interface Reflection {
  year: number;
  /** What you'll remember from `year`. */
  highlight: string;
  /** What you want more of in the year after. */
  intention: string;
}

export interface Cover {
  itemId: number;
  blob: Blob;
}

export interface Setting {
  key: string;
  value: string;
}

export const TYPE_META: Record<MediaType, { label: string; plural: string; color: string; unit: string; unitPlural: string; bump: string }> = {
  book: { label: 'Book', plural: 'Books', color: 'var(--book)', unit: 'percent', unitPlural: 'percent', bump: 'Update' },
  tv: { label: 'TV', plural: 'TV', color: 'var(--tv)', unit: 'episode', unitPlural: 'episodes', bump: '+1 ep' },
  movie: { label: 'Movie', plural: 'Movies', color: 'var(--movie)', unit: 'minute', unitPlural: 'minutes', bump: 'Finish' },
  game: { label: 'Game', plural: 'Games', color: 'var(--game)', unit: 'hour', unitPlural: 'hours', bump: '+ hours' },
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const MEDIA_TYPES: MediaType[] = ['book', 'tv', 'movie', 'game'];
