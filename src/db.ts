import Dexie, { type EntityTable } from 'dexie';
import type { Item, Entry, ProgressEvent, Goal, Cover, Setting, Reflection, Quest } from './types';

export const db = new Dexie('media-tracker') as Dexie & {
  items: EntityTable<Item, 'id'>;
  entries: EntityTable<Entry, 'id'>;
  events: EntityTable<ProgressEvent, 'id'>;
  goals: EntityTable<Goal, 'id'>;
  covers: EntityTable<Cover, 'itemId'>;
  settings: EntityTable<Setting, 'key'>;
  reflections: EntityTable<Reflection, 'year'>;
  quests: EntityTable<Quest, 'id'>;
};

db.version(1).stores({
  items: '++id, type, title, externalId',
  entries: '++id, itemId, status, finishedOn, startedOn',
  events: '++id, entryId, date, itemType',
  goals: '++id, year',
  covers: 'itemId',
  settings: 'key',
});
db.version(2).stores({ reflections: 'year' });
db.version(3).stores({ quests: '++id, status' });

export async function getSetting(key: string): Promise<string | undefined> {
  return (await db.settings.get(key))?.value;
}
export async function setSetting(key: string, value: string) {
  await db.settings.put({ key, value });
}

export const today = () => toISODate(new Date());
export function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Ask the browser not to evict our storage (important on iOS). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    /* ignore */
  }
}

export const isDate = (s?: string): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s + 'T12:00:00').getTime());

/**
 * Repair entries saved with an empty date (an iPhone date picker can be cleared to blank).
 * Those were invisible on the poster, shelf and stats. Returns how many were fixed.
 */
export async function repairDates(): Promise<number> {
  let fixed = 0;
  await db.transaction('rw', db.entries, db.events, async () => {
    for (const e of await db.entries.toArray()) {
      const patch: Partial<typeof e> = {};
      const created = isDate(e.createdAt?.slice(0, 10)) ? e.createdAt.slice(0, 10) : today();
      if (e.startedOn !== undefined && !isDate(e.startedOn)) patch.startedOn = undefined;
      if (e.status === 'done' && !isDate(e.finishedOn)) patch.finishedOn = isDate(e.startedOn) ? e.startedOn : created;
      if (Object.keys(patch).length || ('startedOn' in patch)) {
        await db.entries.update(e.id!, patch);
        fixed++;
      }
      const fallback = patch.finishedOn ?? (isDate(e.finishedOn) ? e.finishedOn : created);
      await db.events.where('entryId').equals(e.id!).and((ev) => !isDate(ev.date)).modify({ date: fallback });
    }
  });
  return fixed;
}

export const monthOf = (d: string) => d.slice(0, 7);
export const thisMonth = () => today().slice(0, 7);
export function fmtFinish(d?: string, precision?: 'day' | 'month') {
  if (!d) return '';
  const dt = new Date(d + 'T12:00:00');
  return precision === 'month'
    ? dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Books track progress as a percent. Converts book entries saved in pages
 * (and their logged progress) to percent of the book's page count.
 * Safe to run every launch: converted entries are marked with `pct`.
 */
export async function convertBooksToPercent(): Promise<{ converted: number; reset: number }> {
  let converted = 0;
  let reset = 0;
  await db.transaction('rw', db.items, db.entries, db.events, async () => {
    const entries = await db.entries.filter((e) => !e.pct).toArray();
    for (const e of entries) {
      const item = await db.items.get(e.itemId);
      if (!item || item.type !== 'book') continue;
      const audio = /audio/i.test(e.platform ?? '');
      let factor = 1;
      if (!audio) {
        if (item.length && item.length > 0) factor = 100 / item.length;
        else if (e.status === 'done' && e.progress > 0) factor = 100 / e.progress;
        else factor = 0;
        if (factor === 0 && e.progress > 0) reset++;
        await db.events
          .where('entryId')
          .equals(e.id!)
          .and((ev) => ev.kind === 'progress')
          .modify((ev) => { ev.amount = Math.round(ev.amount * factor * 10) / 10; });
      }
      const progress = Math.min(100, Math.round(e.progress * factor));
      await db.entries.update(e.id!, { progress: e.status === 'done' ? 100 : progress, pct: true });
      converted++;
    }
  });
  return { converted, reset };
}
