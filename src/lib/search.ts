import { getSetting } from '../db';
import type { Item, MediaType } from '../types';
import { normalizeGenres } from './genres';

export type SearchResult = Omit<Item, 'id' | 'createdAt'> & { meta: string; seasons?: { number: number; episodes: number }[] };

const TMDB_GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family',
  14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Science Fiction',
  53: 'Thriller', 10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10764: 'Reality',
  10765: 'Sci-Fi & Fantasy', 10768: 'War & Politics',
};

async function getJSON(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

interface OLDoc {
  key: string;
  title: string;
  subtitle?: string;
  author_name?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  cover_i?: number;
  subject?: string[];
  editions?: { docs?: { title?: string; subtitle?: string }[] };
}

/** Subject headings that mean the book itself is a comic. */
const COMIC_SUBJECT = /^(([\w-]+ )*comic books, strips(, etc\.?)?|comics( ?(&|and) graphic novels)?(, .*)?|graphic novels?|manga|nyt:.*graphic[-_]books.*)$/i;
/** ...and ones that mean it's prose about them, like a novel with a comic book artist in it. */
const ABOUT_COMICS = /comic.*(in fiction|authorship)/i;

/**
 * A novel with a graphic adaptation picks up a few comics headings among many others, so they have to be
 * a fair share of the list. The cutoffs come from checking about 50 well-known novels and comics.
 */
function labeledComic({ subject = [] }: OLDoc) {
  const share = (re: RegExp) => subject.filter((s) => re.test(s.trim())).length / subject.length;
  return subject.length > 0 && share(COMIC_SUBJECT) >= 0.08 && share(/comic|graphic|manga|superhero|cartoon/i) >= 0.13 && !subject.some((s) => ABOUT_COMICS.test(s));
}

const firstWord = (title: string) => title.toLowerCase().replace(/^(the|an?) /, '').match(/[\p{L}\p{N}]+/u)?.[0];

/** The keys of the results that are comics. Later volumes often have no subjects, so they go by a labeled one in the same series. */
function comicKeys(docs: OLDoc[]): Set<string> {
  const labeled = docs.filter(labeledComic);
  const series = (d: OLDoc) => (d.author_name?.[0] && firstWord(d.title) ? `${d.author_name[0]}|${firstWord(d.title)}` : d.key);
  const known = new Set(labeled.map(series));
  return new Set(docs.filter((d) => known.has(series(d))).map((d) => d.key));
}

/** Volumes of a comic are often all listed under the series name, with "Volume Two" only in the subtitle. */
function comicTitle(d: OLDoc) {
  const ed = d.editions?.docs?.[0];
  const sub = d.subtitle ?? (ed?.title?.toLowerCase() === d.title.toLowerCase() ? ed.subtitle : undefined);
  return sub && sub.length <= 60 ? `${d.title}: ${sub[0].toUpperCase()}${sub.slice(1)}` : d.title;
}

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** "saga vol 2" as the series and a test for that number, written either way. */
function volumeQuery(q: string) {
  const m = q.match(/^(.+?)[\s,:]+(?:vol(?:ume)?\.?|book|#)\s*(\w+)$/i);
  if (!m) return undefined;
  const n = /^\d+$/.test(m[2]) ? Number(m[2]) : NUMBERS.indexOf(m[2].toLowerCase());
  if (n < 1) return undefined;
  const number = new RegExp(`\\b(0*${n}${NUMBERS[n] ? `|${NUMBERS[n]}` : ''})\\b`, 'i');
  const series = m[1].toLowerCase();
  return { series, matches: (title: string) => title.toLowerCase().startsWith(series) && number.test(title.slice(series.length)) };
}

async function openLibrary(q: string): Promise<OLDoc[]> {
  const fields = 'key,title,subtitle,author_name,first_publish_year,number_of_pages_median,cover_i,subject,editions,editions.title,editions.subtitle';
  return (await getJSON(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=20&fields=${fields}`)).docs ?? [];
}

/** Open Library has books and collected comics together. `as` says which you're after; without it, the subjects decide. */
export async function searchBooks(q: string, as?: 'book' | 'comic'): Promise<SearchResult[]> {
  const volume = as === 'comic' ? volumeQuery(q) : undefined;
  const [found, series] = await Promise.all([openLibrary(q), volume ? openLibrary(`${volume.series} subject:(comic OR comics OR graphic)`).catch(() => []) : []]);
  let docs = [...new Map([...found, ...series].map((d) => [d.key, d])).values()];
  const comics = comicKeys(docs);
  if (as === 'comic') {
    // Not every comic is labeled as one, so the rest still follow the ones that are.
    const rank = (d: OLDoc) => (volume?.matches(comicTitle(d)) ? 2 : 0) + (comics.has(d.key) ? 1 : 0);
    docs = docs.sort((a, b) => rank(b) - rank(a));
  }
  return docs.slice(0, 8).map((d): SearchResult => {
    const type = as ?? (comics.has(d.key) ? 'comic' : 'book');
    return {
      type,
      title: type === 'comic' ? comicTitle(d) : d.title,
      creator: d.author_name?.[0],
      year: d.first_publish_year,
      length: d.number_of_pages_median,
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
      genres: normalizeGenres(d.subject ?? []),
      source: 'openlibrary',
      externalId: `ol:${d.key}`,
      meta: [d.author_name?.[0], d.first_publish_year, d.number_of_pages_median && `${d.number_of_pages_median} pages`].filter(Boolean).join(' · '),
    };
  });
}

export async function searchScreen(q: string, kind: 'movie' | 'tv' | 'multi'): Promise<SearchResult[]> {
  const key = await getSetting('tmdbKey');
  if (!key) throw new Error('NO_KEY_TMDB');
  const data = await getJSON(`https://api.themoviedb.org/3/search/${kind}?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}`);
  return (data.results ?? [])
    .filter((r: any) => (kind === 'multi' ? r.media_type === 'movie' || r.media_type === 'tv' : true))
    .slice(0, 8)
    .map((r: any): SearchResult => {
      const isTv = kind === 'tv' || r.media_type === 'tv';
      const date = isTv ? r.first_air_date : r.release_date;
      return {
        type: isTv ? 'tv' : 'movie',
        title: isTv ? r.name : r.title,
        year: date ? Number(date.slice(0, 4)) : undefined,
        coverUrl: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : undefined,
        genres: normalizeGenres((r.genre_ids ?? []).map((id: number) => TMDB_GENRES[id] ?? '')),
        source: 'tmdb',
        externalId: `tmdb:${isTv ? 'tv' : 'movie'}:${r.id}`,
        meta: [isTv ? 'TV' : 'Movie', date?.slice(0, 4)].filter(Boolean).join(' · '),
      };
    });
}

/** Fetch runtime / seasons / director once the user picks a result. */
export async function enrichScreen(r: SearchResult): Promise<SearchResult> {
  const key = await getSetting('tmdbKey');
  if (!key || !r.externalId) return r;
  const [, kind, id] = r.externalId.split(':');
  try {
    const d = await getJSON(`https://api.themoviedb.org/3/${kind}/${id}?api_key=${encodeURIComponent(key)}${kind === 'movie' ? '&append_to_response=credits' : ''}`);
    if (kind === 'movie') {
      const director = d.credits?.crew?.find((c: any) => c.job === 'Director')?.name;
      return { ...r, length: d.runtime || undefined, creator: director ?? r.creator };
    }
    const seasons = (d.seasons ?? []).filter((s: any) => s.season_number > 0).map((s: any) => ({ number: s.season_number, episodes: s.episode_count }));
    return { ...r, creator: d.networks?.[0]?.name ?? d.created_by?.[0]?.name, seasons, series: r.title };
  } catch {
    return r;
  }
}

export async function searchGames(q: string): Promise<SearchResult[]> {
  const key = await getSetting('rawgKey');
  if (!key) throw new Error('NO_KEY_RAWG');
  const data = await getJSON(`https://api.rawg.io/api/games?key=${encodeURIComponent(key)}&search=${encodeURIComponent(q)}&page_size=8`);
  return (data.results ?? []).map((g: any): SearchResult => ({
    type: 'game',
    title: g.name,
    year: g.released ? Number(g.released.slice(0, 4)) : undefined,
    coverUrl: g.background_image ?? undefined,
    length: g.playtime || undefined,
    genres: normalizeGenres((g.genres ?? []).map((x: any) => x.name)),
    source: 'rawg',
    externalId: `rawg:${g.id}`,
    meta: [g.released?.slice(0, 4), g.playtime && `~${g.playtime} h`, g.platforms?.slice(0, 2).map((p: any) => p.platform.name).join(', ')].filter(Boolean).join(' · '),
  }));
}

export async function searchAll(q: string, type: MediaType | 'all'): Promise<{ results: SearchResult[]; missingKeys: string[] }> {
  const missingKeys: string[] = [];
  const jobs: Promise<SearchResult[]>[] = [];
  const wrap = (p: Promise<SearchResult[]>) =>
    p.catch((e: Error) => {
      if (e.message.startsWith('NO_KEY')) missingKeys.push(e.message.slice(7));
      return [];
    });
  if (type === 'all') jobs.push(wrap(searchBooks(q)));
  if (type === 'book' || type === 'comic') jobs.push(wrap(searchBooks(q, type)));
  if (type === 'all') jobs.push(wrap(searchScreen(q, 'multi')));
  if (type === 'movie') jobs.push(wrap(searchScreen(q, 'movie')));
  if (type === 'tv') jobs.push(wrap(searchScreen(q, 'tv')));
  if (type === 'all' || type === 'game') jobs.push(wrap(searchGames(q)));
  const lists = await Promise.all(jobs);
  // interleave so every type shows near the top
  const results: SearchResult[] = [];
  for (let i = 0; i < 8; i++) for (const l of lists) if (l[i]) results.push(l[i]);
  return { results, missingKeys };
}
