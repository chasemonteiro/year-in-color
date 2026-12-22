import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from './db';
import { loadLibrary, type Library } from './lib/stats';

export function useLibrary(): Library | undefined {
  return useLiveQuery(loadLibrary);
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
