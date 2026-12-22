import { db, setSetting, today } from '../db';
import { cacheCover } from './actions';

const VERSION = 1;

export async function exportJSON() {
  const data = {
    app: 'media-tracker',
    version: VERSION,
    exportedAt: new Date().toISOString(),
    items: await db.items.toArray(),
    entries: await db.entries.toArray(),
    events: await db.events.toArray(),
    goals: await db.goals.toArray(),
    reflections: await db.reflections.toArray(),
    quests: await db.quests.toArray(),
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  await saveFile(blob, `media-tracker-backup-${today()}.json`);
  await setSetting('lastBackup', new Date().toISOString());
}

export async function importJSON(file: File) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'media-tracker') throw new Error('This file is not a Media Tracker backup.');
  await db.transaction('rw', [db.items, db.entries, db.events, db.goals, db.covers, db.reflections, db.quests, db.settings], async () => {
    await Promise.all([db.items.clear(), db.entries.clear(), db.events.clear(), db.goals.clear(), db.covers.clear()]);
    await db.items.bulkAdd(data.items);
    await db.entries.bulkAdd(data.entries);
    await db.events.bulkAdd(data.events);
    await db.goals.bulkAdd(data.goals);
    // Backups from before reflections existed don't mention them, so leave any on the phone alone.
    if (data.reflections) {
      await db.reflections.clear();
      await db.reflections.bulkAdd(data.reflections);
    }
    // Quests point at entries, so the ones on the phone can't outlive them. A backup from before
    // the quest board starts one fresh, with badges worked out from its history.
    await db.quests.clear();
    if (data.quests) await db.quests.bulkAdd(data.quests);
    else await db.settings.delete('questsStarted');
  });
  // Re-download covers in the background.
  for (const it of data.items) if (it.coverUrl) cacheCover(it.id, it.coverUrl);
  return { items: data.items.length, entries: data.entries.length };
}

export async function exportCSV() {
  const items = new Map((await db.items.toArray()).map((i) => [i.id, i]));
  const rows = [['type', 'title', 'creator', 'year', 'season', 'status', 'started', 'finished', 'rating', 'favorite', 'platform', 'genres', 'tags', 'note', 'finish precision']];
  for (const e of await db.entries.toArray()) {
    const i = items.get(e.itemId);
    if (!i) continue;
    rows.push([i.type, i.title, i.creator ?? '', String(i.year ?? ''), String(i.season ?? ''), e.status, e.startedOn ?? '', e.finishedOn ?? '', String(e.rating ?? ''), e.favorite ? 'yes' : '', e.platform ?? '', i.genres.join('; '), e.tags.join('; '), e.note ?? '', e.finishPrecision ?? 'day']);
  }
  const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  await saveFile(new Blob([csv], { type: 'text/csv' }), `media-tracker-${today()}.csv`);
}

async function saveFile(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  // iOS: the share sheet lets you "Save to Files" or iCloud Drive.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
