import { db } from '../db';
import type { Entry, Quest } from '../types';

/** What a change left behind, and how to take it back. `undo` is missing if nothing changed. */
export interface Undoable {
  entry?: Entry;
  undo?: () => Promise<void>;
}

type Row = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Seeing the cleared screen marks a quest as seen. That shouldn't get in the way of an undo. */
const sameQuest = (a?: Quest, b?: Quest) => same({ ...a, seen: 0 }, { ...b, seen: 0 });

const snapshot = (entryId?: number) =>
  db.transaction('r', db.entries, db.events, db.quests, async () => ({
    entry: entryId === undefined ? undefined : await db.entries.get(entryId),
    events: new Set(entryId === undefined ? [] : ((await db.events.where('entryId').equals(entryId).primaryKeys()) as number[])),
    quests: new Map((await db.quests.toArray()).map((q) => [q.id!, q])),
  }));

// One at a time, so two quick taps can't mix up each other's before and after.
let queue: Promise<unknown> = Promise.resolve();

/** Runs a change to one entry, or to the quests, and works out how to reverse it, quests included. */
export function undoable(entryId: number | undefined, change: () => Promise<unknown>): Promise<Undoable> {
  const run = queue.then(async (): Promise<Undoable> => {
    const before = await snapshot(entryId);
    await change();
    const after = await snapshot(entryId);
    const was = (before.entry ?? {}) as Row;
    const now = (after.entry ?? {}) as Row;
    const fields = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((k) => !same(was[k], now[k]));
    const events = [...after.events].filter((id) => !before.events.has(id));
    const quests = [...new Set([...before.quests.keys(), ...after.quests.keys()])].filter((id) => !same(before.quests.get(id), after.quests.get(id)));
    if (!fields.length && !events.length && !quests.length) return { entry: after.entry };

    const undo = () =>
      db.transaction('rw', db.entries, db.events, db.quests, async () => {
        const current = (entryId === undefined ? {} : ((await db.entries.get(entryId)) ?? {})) as Row;
        const currentQuests = await db.quests.bulkGet(quests);
        // Something newer touched the same things: leave it be rather than overwrite it.
        if (fields.some((k) => !same(current[k], now[k])) || quests.some((id, i) => !sameQuest(currentQuests[i], after.quests.get(id)))) {
          throw new Error('It has changed since');
        }
        if (fields.length) await db.entries.update(entryId!, Object.fromEntries(fields.map((k) => [k, was[k]])) as Partial<Entry>);
        await db.events.bulkDelete(events);
        await db.quests.bulkDelete(quests.filter((id) => !before.quests.has(id)));
        await db.quests.bulkPut(quests.flatMap((id) => before.quests.get(id) ?? []));
      });
    return { entry: after.entry, undo };
  });
  queue = run.catch(() => {});
  return run;
}
