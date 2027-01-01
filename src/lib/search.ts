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
  language?: string[];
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
const toNumber = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUMBERS.indexOf(w.toLowerCase()));
const VOLUME = new RegExp(`\\b(?:vol(?:ume)?\\.?|book|compendium|tome|part)\\s*(\\d+|${NUMBERS.slice(1).join('|')})\\b(?!\\s*[-–&]\\s*\\d)`, 'i');
const volumeOf = (title: string) => {
  const m = title.match(VOLUME);
  return m ? toNumber(m[1]) : undefined;
};

/** The big collected editions, which one series can have hundreds of smaller books around. */
const COLLECTED = ['omnibus', 'compendium', 'deluxe', 'absolute', 'complete', 'library', 'epic'];
const isBig = (title: string) => /omnibus|compendium/i.test(title);
/** Words people add that aren't in the listing. */
const FILLER = new Set(['the', 'a', 'an', 'of', 'and', 'by', 'in', 'on', 'for', 'run', 'comic', 'comics', 'series', 'vol', 'volume', 'book']);
const SPELLINGS: [RegExp, string][] = [[/\bx ?men\b/gi, 'x-men'], [/\bspider ?man\b/gi, 'spider-man'], [/\bbat man\b/gi, 'batman'], [/['’]s\b/g, '']];

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function openLibrary(q: string, limit = 20): Promise<OLDoc[]> {
  const fields = 'key,title,subtitle,author_name,first_publish_year,number_of_pages_median,cover_i,language,edition_count,subject,editions,editions.title,editions.subtitle';
  return (await getJSON(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=${fields}`)).docs ?? [];
}

function toResult(d: OLDoc, type: 'book' | 'comic'): SearchResult {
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
}

/** Open Library has books and collected comics together, so the subjects decide which each one is. */
export async function searchBooks(q: string, as?: 'book'): Promise<SearchResult[]> {
  const docs = await openLibrary(q);
  const comics = comicKeys(docs);
  return docs.slice(0, 8).map((d) => toResult(d, as ?? (comics.has(d.key) ? 'comic' : 'book')));
}

/**
 * Collected comics. Open Library's plain search wants a name and a title to sit in the same field, so
 * "claremont x-men" misses books called "Uncanny X-Men Omnibus" that are by Claremont. This looks for each
 * word in either place, and asks separately for the omnibuses so smaller books don't crowd them out.
 */
export async function searchComics(raw: string): Promise<SearchResult[]> {
  const q = SPELLINGS.reduce((s, [re, to]) => s.replace(re, to), raw).trim();
  const wanted = volumeOf(q) ?? (/\s#?\d{1,2}$/.test(q) ? Number(q.match(/\d+$/)![0]) : undefined);
  const name = (wanted === undefined ? q : q.replace(VOLUME, (m) => (/compendium/i.test(m) ? 'compendium' : ' ')).replace(/\s#?\d{1,2}$/, ' ')).trim();
  const tokens = name.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}-]/gu, '').replace(/^-+|-+$/g, '')).filter(Boolean);
  const words = tokens.filter((w) => !FILLER.has(w.toLowerCase()));
  const anywhere = (words.length ? words : tokens).map((w) => `(title:${w} OR subtitle:${w} OR author:${w})`).join(' ');
  const attempts = await Promise.allSettled([
    openLibrary(q),
    ...(anywhere ? [openLibrary(anywhere, 60), openLibrary(`${anywhere} title:(${COLLECTED.join(' OR ')})`, 60)] : []),
  ]);
  const found = attempts.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!found.length) throw (attempts[0] as PromiseRejectedResult).reason;
  const docs = [...new Map(found.flat().map((d) => [d.key, d])).values()];
  const comics = comicKeys(docs);

  // How well each one fits. Ties keep Open Library's order.
  const terms = words.map(plain);
  const score = (d: OLDoc) => {
    const title = comicTitle(d);
    const text = ` ${plain(title)} ${plain((d.author_name ?? []).join(' '))} `;
    return (
      (terms.every((t) => text.includes(t)) ? 8 : 0) +
      (wanted !== undefined && volumeOf(title) === wanted ? 6 : 0) +
      (isBig(title) ? 3 : 0) +
      (plain(title).replace(/^the /, '').startsWith(plain(name).replace(/^the /, '')) ? 3 : 0) +
      (comics.has(d.key) ? 4 : d.subject?.length ? -3 : 0) +
      (d.language && !d.language.includes('eng') ? -6 : 0) +
      // Single issues
      (/#\d/.test(title) ? -6 : 0)
    );
  };

  // Reprints are listed separately. Keep the most complete one, and fill its gaps from the others.
  const printings = new Map<string, { doc: OLDoc; score: number; listings: number }>();
  for (const d of docs) {
    const title = comicTitle(d);
    const volume = volumeOf(title);
    const series = plain(title.replace(VOLUME, (m) => (/compendium/i.test(m) ? 'compendium' : ' ')).replace(/[[(].*?[\])]|\b(hc|tpb?|hardcover)\b/gi, ' ')).replace(/^the /, '');
    // Without a volume number, a shared title isn't enough: "Batman" is many different books.
    const key = volume === undefined ? d.key : `${series}|${volume}`;
    const had = printings.get(key);
    const s = score(d);
    if (!had) {
      printings.set(key, { doc: d, score: s, listings: 1 });
      continue;
    }
    const full = (x: OLDoc) => (x.cover_i ? 2 : 0) + (x.number_of_pages_median ? 1 : 0);
    const [best, other] = full(d) > full(had.doc) ? [d, had.doc] : [had.doc, d];
    printings.set(key, {
      doc: { ...best, cover_i: best.cover_i ?? other.cover_i, number_of_pages_median: best.number_of_pages_median ?? other.number_of_pages_median, subject: best.subject ?? other.subject },
      score: Math.max(had.score, s),
      listings: had.listings + 1,
    });
  }

  // Volumes of one series sit together in order, placed by the best of them.
  const groups = new Map<string, { doc: OLDoc; score: number; listings: number; volume: number }[]>();
  for (const [key, p] of printings) {
    const title = comicTitle(p.doc);
    const volume = volumeOf(title);
    // "Monstress, Vol. 2: The Blood" goes by what's before the number, by writer, since runs restart
    // at 1, and by kind, so "Vol. 2" and "Compendium Two" aren't side by side.
    const group = volume === undefined || wanted !== undefined ? key : `${plain(title.split(VOLUME)[0]).replace(/^the /, '')}|${plain(p.doc.author_name?.[0] ?? '').split(' ').at(-1)}|${title.match(VOLUME)![0][0].toLowerCase()}`;
    groups.set(group, [...(groups.get(group) ?? []), { ...p, volume: volume ?? 0 }]);
  }
  // A series printed over and over is likelier to be the one you mean.
  const best = (g: { score: number; listings: number }[]) => Math.max(...g.map((p) => p.score)) + Math.min(2, g.reduce((n, p) => n + p.listings, 0) / 5);
  return [...groups.values()]
    .sort((x, y) => best(y) - best(x))
    .flatMap((g) => g.sort((x, y) => x.volume - y.volume))
    .map((p) => toResult(p.doc, 'comic'));
}

/** For "All": plain book results, with a proper comic search alongside when comics turn up. */
async function searchReading(q: string): Promise<SearchResult[][]> {
  const found = await searchBooks(q);
  if (!found.some((r) => r.type === 'comic')) return [found];
  const comics = await searchComics(q).catch(() => found.filter((r) => r.type === 'comic'));
  const books = found.filter((r) => r.type === 'book');
  const isBook = new Set(books.map((r) => r.externalId));
  return [comics.filter((r) => !isBook.has(r.externalId)), books];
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
  const reading = type === 'all' ? searchReading(q).catch(() => []) : undefined;
  if (type === 'book') jobs.push(wrap(searchBooks(q, type)));
  if (type === 'comic') jobs.push(wrap(searchComics(q)));
  if (type === 'all') jobs.push(wrap(searchScreen(q, 'multi')));
  if (type === 'movie') jobs.push(wrap(searchScreen(q, 'movie')));
  if (type === 'tv') jobs.push(wrap(searchScreen(q, 'tv')));
  if (type === 'all' || type === 'game') jobs.push(wrap(searchGames(q)));
  const lists = [...((await reading) ?? []), ...(await Promise.all(jobs))];
  // interleave so every type shows near the top
  const results: SearchResult[] = [];
  for (let i = 0; i < (type === 'comic' ? 60 : 8); i++) for (const l of lists) if (l[i]) results.push(l[i]);
  return { results, missingKeys };
}
