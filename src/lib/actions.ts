import { db, isDate, monthOf, thisMonth, today } from '../db';
import { isReading, type Entry, type Item, type MediaType, type Status } from '../types';
import { dealQuests, settleQuests, swapQuest } from './quests';
import { undoable } from './undo';

export async function addItemWithEntry(item: Omit<Item, 'id' | 'createdAt'>, status: Status, extra: Partial<Entry> = {}) {
  const now = new Date().toISOString();
  return db.transaction('rw', db.items, db.entries, db.events, async () => {
    // Reuse an existing item if we already have it (e.g. a reread).
    let itemId: number | undefined;
    if (item.externalId) {
      const existing = await db.items.where('externalId').equals(item.externalId).first();
      if (existing && existing.season === item.season) {
        itemId = existing.id;
        // Logged as a book before, a comic now (or the reverse): it's one work, so it gets one type.
        if (existing.type !== item.type) await retype(existing.id!, item.type);
      }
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
      pct: isReading(item.type) || undefined,
      startedOn: status === 'active' || status === 'done' ? today() : undefined,
      finishedOn: status === 'done' ? today() : undefined,
      ...extra,
    };
    if (!entry.startedOn && !entry.startUnknown && (status === 'active' || status === 'done')) entry.startedOn = today();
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

/** Must run inside a transaction on items, entries and events. */
async function retype(itemId: number, type: MediaType) {
  const entryIds = (await db.entries.where('itemId').equals(itemId).primaryKeys()) as number[];
  await db.items.update(itemId, { type });
  await db.events.where('entryId').anyOf(entryIds).modify({ itemType: type });
}

/** Turn a book into a comic or back. Both store progress as a percent, so nothing logged is lost. */
export async function setReadingType(itemId: number, type: 'book' | 'comic') {
  await db.transaction('rw', db.items, db.entries, db.events, () => retype(itemId, type));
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

/** Log progress. `amount` is in the item's unit (percent for books and comics, episodes, hours). */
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
  if (amount > 0) await settleQuests(entryId, false);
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
  const rawFinish = isDate(details.finishedOn) ? details.finishedOn : isDate(entry.finishedOn) ? entry.finishedOn : today();
  const finishedOn = (details.finishPrecision ?? entry.finishPrecision) === 'month' ? `${monthOf(rawFinish)}-01` : rawFinish;
  await db.transaction('rw', db.entries, db.events, async () => {
    const total = isReading(item.type) ? 100 : item.length;
    const progress = total && entry.progress < total && item.type !== 'game' && item.type !== 'movie' ? total : entry.progress;
    const precision = details.finishPrecision ?? entry.finishPrecision ?? 'day';
    const monthOnly = precision === 'month';
    if (monthOnly ? monthOf(finishedOn) > thisMonth() : finishedOn > today()) throw new Error('the finish date is in the future');
    const startUnknown = details.startUnknown ?? entry.startUnknown ?? false;
    const startedOn = startUnknown ? undefined : isDate(details.startedOn) ? details.startedOn : isDate(entry.startedOn) ? entry.startedOn : finishedOn;
    if (startedOn && (monthOnly ? monthOf(startedOn) > monthOf(finishedOn) : startedOn > finishedOn)) throw new Error('the finish date is before the start date');
    // The last day this item could have been worked on.
    const windowEnd = monthOnly ? `${monthOf(finishedOn)}-31` : finishedOn;
    // Count the pages / episodes you didn't log along the way, so goals and stats add up.
    if (progress > entry.progress && entry.status !== 'done') {
      await db.events.add({ entryId, itemType: item.type, date: finishedOn, amount: progress - entry.progress, kind: 'progress', approx: monthOnly || undefined });
    }
    await db.entries.update(entryId, { ...details, status: 'done', finishedOn, progress, startedOn, startUnknown, finishPrecision: precision });
    const saved = await db.entries.get(entryId);
    if (!saved || saved.status !== 'done' || saved.finishedOn !== finishedOn) throw new Error('The save did not stick');
    await db.events.where('entryId').equals(entryId).and((e) => e.kind === 'finish').delete();
    // Back-filled or re-dated: progress logged outside the start..finish window moves to the finish date.
    await db.events
      .where('entryId')
      .equals(entryId)
      .and((e) => e.kind === 'progress' && ((!!startedOn && e.date < startedOn) || e.date > windowEnd || (!!e.approx && !monthOnly)))
      .modify({ date: finishedOn, approx: monthOnly || undefined });
    await db.events.add({ entryId, itemType: item.type, date: finishedOn, amount: 1, kind: 'finish', approx: monthOnly || undefined });
  });
  // Editing something already finished doesn't clear quests.
  if (entry.status !== 'done') await settleQuests(entryId, true);
}

export async function setStatus(entryId: number, status: Status) {
  const entry = await db.entries.get(entryId);
  if (!entry) return;
  await db.entries.update(entryId, {
    status,
    startedOn: entry.startedOn ?? (status === 'active' ? today() : undefined),
  });
}

/* The same changes, with a way back. */
export const logWithUndo = (entryId: number, amount: number) => undoable(entryId, () => logProgress(entryId, amount));
export const setWithUndo = (entryId: number, value: number) => undoable(entryId, () => setProgress(entryId, value));
export const swapWithUndo = (questId: number) => undoable(undefined, () => swapQuest(questId));
/** Dropping a title replaces any quest about it. Do that here, so an undo brings the quest back too. */
export const dropWithUndo = (entryId: number) =>
  undoable(entryId, async () => {
    await setStatus(entryId, 'dropped');
    await dealQuests();
  });

export async function deleteEntry(entryId: number) {
  try {
    localStorage.setItem('diag', JSON.stringify([...JSON.parse(localStorage.getItem('diag') ?? '[]'), `${new Date().toISOString().slice(11, 23)} delete entry ${entryId}`].slice(-40)));
  } catch {
    /* ignore */
  }
  await db.transaction('rw', db.entries, db.events, db.items, db.covers, db.quests, async () => {
    const entry = await db.entries.get(entryId);
    await db.events.where('entryId').equals(entryId).delete();
    await db.entries.delete(entryId);
    await db.quests.filter((q) => q.entryId === entryId || q.earnedBy === entryId).delete();
    if (entry && (await db.entries.where('itemId').equals(entry.itemId).count()) === 0) {
      await db.items.delete(entry.itemId);
      await db.covers.delete(entry.itemId);
    }
  });
}
