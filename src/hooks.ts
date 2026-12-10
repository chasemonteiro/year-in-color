import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from './db';
import type { Library } from './lib/stats';

export function useLibrary(): Library | undefined {
  return useLiveQuery(async () => {
    const [items, entries, events, goals] = await Promise.all([db.items.toArray(), db.entries.toArray(), db.events.toArray(), db.goals.toArray()]);
    return { items: new Map(items.map((i) => [i.id!, i])), entries, events, goals };
  });
}

/** Object URL for a cached cover, falling back to the remote URL. */
export function useCover(itemId: number | undefined, fallback?: string) {
  const cover = useLiveQuery(() => (itemId ? db.covers.get(itemId) : undefined), [itemId]);
  const [url, setUrl] = useState<string | undefined>();
  useEffect(() => {
    if (cover?.blob) {
      const u = URL.createObjectURL(cover.blob);
      setUrl(u);
      return () => URL.revokeObjectURL(u);
    }
    setUrl(fallback);
  }, [cover, fallback]);
  return url;
}
