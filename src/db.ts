import Dexie, { type EntityTable } from 'dexie';
import type { Item, Entry, ProgressEvent, Goal, Cover, Setting } from './types';

export const db = new Dexie('media-tracker') as Dexie & {
  items: EntityTable<Item, 'id'>;
  entries: EntityTable<Entry, 'id'>;
  events: EntityTable<ProgressEvent, 'id'>;
  goals: EntityTable<Goal, 'id'>;
  covers: EntityTable<Cover, 'itemId'>;
  settings: EntityTable<Setting, 'key'>;
};

db.version(1).stores({
  items: '++id, type, title, externalId',
  entries: '++id, itemId, status, finishedOn, startedOn',
  events: '++id, entryId, date, itemType',
  goals: '++id, year',
  covers: 'itemId',
  settings: 'key',
});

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
