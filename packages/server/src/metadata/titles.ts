/** Release-group, store and packaging tags that are noise when searching for a title. */
const NOISE =
  /\b(gog|steam|steamrip|drm[- ]?free|repack|fitgirl|dodi|elamigos|kaos|codex|plaza|skidrow|reloaded|cpy|empress|tenoke|rune|flt|razor1911|prophet|darksiders|portable|multi\d*|x64|x86|win(dows)?|setup|installer|update|patch|incl|dlcs?|all dlc|crack(ed)?|proper|iso)\b/gi;

export interface CleanTitle {
  query: string;
  year: number | null;
}

/** Turns a folder or archive name into a search query: "The.Sims.4.v1.98-GOG" -> "The Sims 4". */
export function cleanTitle(source: string): CleanTitle {
  let s = source.replace(/(\.part\d+)?\.(zip|7z|rar)(\.\d{3})?$/i, "");
  const yearMatch = s.match(/[([]((19|20)\d{2})[)\]]/) ?? s.match(/[ ._]((19|20)\d{2})(?=$|[ ._)\]])/);
  const year = yearMatch ? Number(yearMatch[1]) : null;
  s = s
    .replace(/[([{].*?[)\]}]/g, " ") // bracketed tags
    .replace(/-[A-Za-z0-9]+$/, " ") // trailing -GROUP
    .replace(/\bv(ersion)?[ ._]?\d+([._]\d+)*[a-z]?\b/gi, " ") // v1.2.3, v1_2
    .replace(/[._]+/g, " ")
    .replace(/\bbuild\s?\d+\b/gi, " ")
    .replace(NOISE, " ")
    .replace(/\b(19|20)\d{2}\b(?!\s*\w)/g, (m) => (year && Number(m) === year ? " " : m))
    .replace(/\s+/g, " ")
    .trim();
  return { query: s || source, year };
}

/**
 * A list title as an indexer query: "Halo: Campaign Evolved (2026)" -> "Halo Campaign Evolved".
 * List feeds (Watchmask) add the year in brackets, and most indexers then match nothing.
 */
export function searchQuery(title: string): string {
  const q = title
    .replace(/[([{][^)\]}]*[)\]}]/g, " ")
    .replace(/[:™®©]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return q || title.trim();
}

function normalize(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\b(the|a|an|of)\b/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => ({ ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10" })[w] ?? w);
}

/** 0..1 similarity between two titles (token overlap, order-insensitive). */
export function titleSimilarity(a: string, b: string): number {
  const ta = normalize(a);
  const tb = normalize(b);
  if (!ta.length || !tb.length) return 0;
  if (ta.join(" ") === tb.join(" ")) return 1;
  const setB = new Set(tb);
  const common = ta.filter((t) => setB.has(t)).length;
  return (2 * common) / (ta.length + tb.length);
}

/** Scores a candidate: title similarity, nudged by matching release year. */
export function matchScore(clean: CleanTitle, candidate: { name: string; year: number | null }): number {
  let score = titleSimilarity(clean.query, candidate.name);
  if (clean.year && candidate.year) score += clean.year === candidate.year ? 0.1 : -0.1;
  return Math.max(0, Math.min(1, score));
}

const ROMAN: Record<string, string> = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10", xi: "11", xii: "12" };
/** Store edition suffixes that name the same game: "Deluxe Edition", "GOTY", "Director's Cut"... */
const EDITION =
  /\s*[-:–—]?\s*\b(game of the year|goty|((digital )?deluxe|definitive|complete|ultimate|gold|premium|standard|enhanced|anniversary|special|collector'?s|legendary|launch|day one|expanded|extended|platinum|director'?s|game of the year|goty)\s+(edition|version|cut))(\s+edition)?\s*$/i;

/**
 * A forgiving key for "is this the same game": ignores case, accents, punctuation, a leading
 * "The", a bracketed year or tag, edition suffixes and Roman numerals.
 * "Garfield: Escape from Monday (2026)" and "Garfield Escape From Monday" give the same key.
 */
export function looseTitleKey(title: string): string {
  let s = title
    .replace(/[™®©]/g, "")
    .replace(/[([{][^)\]}]*[)\]}]/g, " ") // (2026), [GOG], {tags}; a bare year stays: "Cyberpunk 2077"
    .trim();
  for (let i = 0; i < 3 && EDITION.test(s); i++) s = s.replace(EDITION, "").trim();
  const words = (s || title)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) => ROMAN[w] ?? w);
  if (words[0] === "the" && words.length > 1) words.shift();
  return words.join("");
}

/**
 * Finds the library game a title (a wishlist entry, a request) refers to. Full games win over
 * updates and DLC that share a name; an exact title wins over the loose match, which also
 * tries the game's folder name with release tags removed.
 */
export function libraryMatcher(games: ReadonlyArray<{ id: string; title: string; source?: string; kind?: string }>): (title: string) => string | null {
  const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const exact = new Map<string, string>();
  const loose = new Map<string, string>();
  const sorted = [...games].sort((a, b) => Number((a.kind ?? "game") !== "game") - Number((b.kind ?? "game") !== "game"));
  for (const g of sorted) {
    const keys = [looseTitleKey(g.title)];
    if (g.source) keys.push(looseTitleKey(cleanTitle(g.source.split("/").pop()!).query));
    if (flat(g.title) && !exact.has(flat(g.title))) exact.set(flat(g.title), g.id);
    for (const k of keys) if (k && !loose.has(k)) loose.set(k, g.id);
  }
  return (title) => exact.get(flat(title)) ?? loose.get(looseTitleKey(title)) ?? null;
}
