import type { Entry, Item } from '../types';

/**
 * Books and comics store progress as a percent (0–100) so stats, XP and goals stay uniform.
 * What you see and type depends on the format: print shows pages, Kindle
 * shows percent, audiobooks show time listened. Comics show percent or pages, whichever you choose.
 */
export type BookMode = 'pages' | 'percent' | 'time';

export function bookMode(entry: Entry, item: Item): BookMode {
  const p = entry.platform ?? '';
  if (item.type === 'comic') return entry.comicUnit ?? (/print/i.test(p) ? 'pages' : 'percent');
  if (/audio/i.test(p)) return 'time';
  if (/kindle|ebook|e-book/i.test(p)) return 'percent';
  return 'pages';
}

/** The total in the format's unit (pages or minutes), if known. Percent is always 100. */
export function bookTotal(entry: Entry, item: Item): number | undefined {
  const mode = bookMode(entry, item);
  if (mode === 'percent') return 100;
  if (mode === 'time') return entry.audioMinutes || undefined;
  return item.length || undefined;
}

/** Convert a value in the format's unit to percent. */
export function unitsToPct(n: number, entry: Entry, item: Item): number | undefined {
  const total = bookTotal(entry, item);
  if (!total) return undefined;
  return Math.min(100, Math.max(0, (n / total) * 100));
}

/** Current position in the format's unit. */
export function pctToUnits(entry: Entry, item: Item): number | undefined {
  const total = bookTotal(entry, item);
  if (!total) return undefined;
  return (entry.progress / 100) * total;
}

/** "3:05" from 185 minutes. */
export function fmtHM(min: number) {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/** Reads "3:05", "3h 5m", "3h", "45m", or plain minutes ("185"). */
export function parseHM(s: string): number | undefined {
  const t = s.toLowerCase().replace(/\b(left|remaining|listened)\b/g, '').trim();
  if (!t) return undefined;
  let m = t.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0);
  m = t.match(/^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?)?)?)?$/);
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return undefined;
}

export function bookProgressLabel(entry: Entry, item: Item) {
  const mode = bookMode(entry, item);
  const pct = `${Math.round(entry.progress)}%`;
  if (mode === 'percent') return pct;
  const total = bookTotal(entry, item);
  if (!total) return pct;
  const at = (entry.progress / 100) * total;
  if (mode === 'time') return `${fmtHM(at)} of ${fmtHM(total)}`;
  return `p. ${Math.round(at)} of ${total}`;
}
