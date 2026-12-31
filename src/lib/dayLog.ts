import type { Joined, Library } from './stats';
import { bookMode, bookTotal, fmtHM } from './bookFormat';
import { isReading } from '../types';

export interface DayItem {
  entry: Joined;
  finished: boolean;
  /** What happened, in words: "Finished", "2 episodes", "24 pages". */
  what: string;
}

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

function amountText(e: Joined, amount: number): string {
  if (amount <= 0) return 'Progress changed';
  if (e.item.type === 'tv') return count(amount, 'episode');
  if (e.item.type === 'game') return count(Math.round(amount * 10) / 10, 'hour');
  if (!isReading(e.item.type)) return 'Watched';
  const mode = bookMode(e, e.item);
  const total = bookTotal(e, e.item);
  if (mode === 'percent' || !total) return amount < 1 ? 'Under 1%' : `${Math.round(amount)}%`;
  const n = (amount / 100) * total;
  return mode === 'time' ? `${fmtHM(n)} listened` : count(Math.max(1, Math.round(n)), 'page');
}

/** Everything logged on one day, finishes first. Matches the poster: finishes known only to the month are left out. */
export function dayLog(lib: Library, date: string): DayItem[] {
  const byEntry = new Map<number, { amount: number; finished: boolean }>();
  for (const e of lib.events) {
    if (e.date !== date || e.approx) continue;
    const d = byEntry.get(e.entryId) ?? { amount: 0, finished: false };
    if (e.kind === 'finish') d.finished = true;
    else d.amount += e.amount;
    byEntry.set(e.entryId, d);
  }
  const out: DayItem[] = [];
  for (const [id, d] of byEntry) {
    const entry = lib.entries.find((e) => e.id === id);
    const item = entry && lib.items.get(entry.itemId);
    if (!entry || !item || (!d.finished && d.amount === 0)) continue;
    const joined = { ...entry, item };
    out.push({ entry: joined, finished: d.finished, what: d.finished ? 'Finished' : amountText(joined, d.amount) });
  }
  return out.sort((a, b) => Number(b.finished) - Number(a.finished));
}
