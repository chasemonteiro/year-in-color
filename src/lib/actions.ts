import { db, isDate, today } from '../db';
import type { Entry, Item, Status } from '../types';

export async function addItemWithEntry(item: Omit<Item, 'id' | 'createdAt'>, status: Status, extra: Partial<Entry> = {}) {
  const now = new Date().toISOString();
  return db.transaction('rw', db.items, db.entries, db.events, async () => {
    // Reuse an existing item if we already have it (e.g. a reread).
    let itemId: number | undefined;
    if (item.externalId) {
      const existing = await db.items.where('externalId').equals(item.externalId).first();
      if (existing && existing.season === item.season) itemId = existing.id;
    }
    const isRepeat = itemId !== undefined && (await db.entries.where('itemId').equals(itemId).count()) > 0;
    if (itemId === undefined) itemId = (await db.items.add({ ...item, createdAt: now })) as number;
    if (extra.startedOn !== undefined && !isDate(extra.startedOn)) extra = { ...extra, startedOn: undefined };
    const entry: Entry = {
      itemId,
      status,
      tags: [],
      progress: 0,
      createdAt: now,
      isRepeat,
      startedOn: status === 'active' || status === 'done' ? today() : undefined,
      finishedOn: status === 'done' ? today() : undefined,
      ...extra,
    };
    if (!entry.startedOn && (status === 'active' || status === 'done')) entry.startedOn = today();
    const entryId = (await db.entries.add(entry)) as number;
    if (status === 'done') {
      await db.events.add({ entryId, itemType: item.type, date: entry.finishedOn!, amount: 1, kind: 'finish' });
    }
    return { itemId, entryId };
  }).then(async (r) => {
    if (item.coverUrl) cacheCover(r.itemId, item.coverUrl);
    return r;
  });
}

export async function cacheCover(itemId: number, url: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    const blob = await res.blob();
    await db.covers.put({ itemId, blob });
  } catch {
    /* offline or CORS: fall back to the URL */
  }
}

/** Log progress. `amount` is in the item's unit (pages, episodes, hours, or percent for audiobooks). */
export async function logProgress(entryId: number, amount: number, date = today()) {
  const entry = await db.entries.get(entryId);
  if (!entry || amount === 0) return;
  const item = await db.items.get(entry.itemId);
  if (!item) return;
  await db.transaction('rw', db.entries, db.events, async () => {
    const progress = Math.max(0, entry.progress + amount);
    await db.entries.update(entryId, {
      progress,
      status: entry.status === 'want' ? 'active' : entry.status,
      startedOn: entry.startedOn ?? date,
    });
    await db.events.add({ entryId, itemType: item.type, date, amount, kind: 'progress' });
  });
}

/** Set absolute progress (e.g. "I'm on page 212") and log the difference. */
export async function setProgress(entryId: number, value: number) {
  const entry = await db.entries.get(entryId);
  if (!entry) return;
  await logProgress(entryId, value - entry.progress);
}

export async function finishEntry(entryId: number, details: Partial<Entry>) {
  const entry = await db.entries.get(entryId);
  if (!entry) return;
  const item = await db.items.get(entry.itemId);
  if (!item) return;
  // Never save a blank or broken date: it would hide the item everywhere.
  const finishedOn = isDate(details.finishedOn) ? details.finishedOn : isDate(entry.finishedOn) ? entry.finishedOn : today();
  await db.transaction('rw', db.entries, db.events, async () => {
    const total = entry.platform && /audio/i.test(entry.platform) ? 100 : item.length;
    const progress = total && entry.progress < total && item.type !== 'game' && item.type !== 'movie' ? total : entry.progress;
    // Count the pages / episodes you didn't log along the way, so goals and XP add up.
    if (progress > entry.progress && entry.status !== 'done') {
      await db.events.add({ entryId, itemType: item.type, date: finishedOn, amount: progress - entry.progress, kind: 'progress' });
    }
    if (finishedOn > today()) throw new Error('the finish date is in the future');
    let startedOn = isDate(details.startedOn) ? details.startedOn : isDate(entry.startedOn) ? entry.startedOn : finishedOn;
    if (startedOn > finishedOn) throw new Error('the finish date is before the start date');
    await db.entries.update(entryId, { ...details, status: 'done', finishedOn, progress, startedOn });
    const saved = await db.entries.get(entryId);
    if (!saved || saved.status !== 'done' || saved.finishedOn !== finishedOn) throw new Error('The save did not stick');
    await db.events.where('entryId').equals(entryId).and((e) => e.kind === 'finish').delete();
    // Back-filled or re-dated: progress logged outside the start..finish window moves to the finish date.
    await db.events
      .where('entryId')
      .equals(entryId)
      .and((e) => e.kind === 'progress' && (e.date < startedOn || e.date > finishedOn))
      .modify({ date: finishedOn });
    await db.events.add({ entryId, itemType: item.type, date: finishedOn, amount: 1, kind: 'finish' });
  });
}

export async function setStatus(entryId: number, status: Status) {
  const entry = await db.entries.get(entryId);
  if (!entry) return;
  await db.entries.update(entryId, {
    status,
    startedOn: entry.startedOn ?? (status === 'active' ? today() : undefined),
  });
}

export async function deleteEntry(entryId: number) {
  try {
    localStorage.setItem('diag', JSON.stringify([...JSON.parse(localStorage.getItem('diag') ?? '[]'), `${new Date().toISOString().slice(11, 23)} delete entry ${entryId}`].slice(-40)));
  } catch {
    /* ignore */
  }
  await db.transaction('rw', db.entries, db.events, db.items, db.covers, async () => {
    const entry = await db.entries.get(entryId);
    await db.events.where('entryId').equals(entryId).delete();
    await db.entries.delete(entryId);
    if (entry && (await db.entries.where('itemId').equals(entry.itemId).count()) === 0) {
      await db.items.delete(entry.itemId);
      await db.covers.delete(entry.itemId);
    }
  });
}
