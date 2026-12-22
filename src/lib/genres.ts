/** A shared genre list so a sci-fi book and a sci-fi movie count together. */
const RULES: [RegExp, string][] = [
  [/super-?\s?hero/i, 'Superhero'],
  [/science fiction|sci-?fi|space opera|cyberpunk|dystopia/i, 'Sci-fi'],
  [/fantasy|magic|dragons/i, 'Fantasy'],
  [/thriller|suspense/i, 'Thriller'],
  [/mystery|detective/i, 'Mystery'],
  [/crime/i, 'Crime'],
  [/horror|ghost|supernatural/i, 'Horror'],
  [/romance|love stor/i, 'Romance'],
  [/comedy|humor|humour|sitcom/i, 'Comedy'],
  [/documentary/i, 'Documentary'],
  [/animation|anime/i, 'Animation'],
  [/biography|memoir|autobiography/i, 'Biography'],
  [/history|historical/i, 'History'],
  [/war\b|military/i, 'War'],
  [/western/i, 'Western'],
  [/family|children|kids|juvenile/i, 'Family'],
  [/music/i, 'Music'],
  [/reality/i, 'Reality'],
  [/self-help|psychology|science\b|business|economics|politics|philosophy|nonfiction|non-fiction/i, 'Non-fiction'],
  [/literary|literature|classics/i, 'Literary'],
  [/drama/i, 'Drama'],
  [/action/i, 'Action'],
  [/adventure/i, 'Adventure'],
  [/role-playing|rpg/i, 'RPG'],
  [/platformer/i, 'Platformer'],
  [/puzzle/i, 'Puzzle'],
  [/strategy/i, 'Strategy'],
  [/shooter/i, 'Shooter'],
  [/simulation/i, 'Simulation'],
  [/sports|racing/i, 'Sports'],
  [/indie/i, 'Indie'],
  [/fighting/i, 'Fighting'],
];

export const GENRES = [...new Set(RULES.map((r) => r[1]))].sort();

export function normalizeGenres(raw: string[], max = 4): string[] {
  const out: string[] = [];
  for (const r of raw) {
    for (const [re, g] of RULES) {
      if (re.test(r) && !out.includes(g)) {
        out.push(g);
        break;
      }
    }
    if (out.length >= max) break;
  }
  return out;
}
