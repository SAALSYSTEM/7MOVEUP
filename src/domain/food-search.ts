/**
 * Lebensmittelsuche. Die Grunddatenbank schreibt manches auseinander („Hafer Flocken“), Menschen tippen Mehrzahl
 * („Bananen“) und andere Wörter („Nudeln“). Deshalb: Umlaute egal, Leerzeichen im Namen egal, Mehrzahl egal.
 */

export type SearchText = {
  /** " hafer flocken " – Wörter mit Leerzeichen am Rand */
  spaced: string;
  /** "haferflocken" und die Stellen, an denen dort ein Wort beginnt */
  joined: string;
  starts: number[];
};

const ALIASES: Record<string, string> = {
  brokkoli: "broccoli",
  nudel: "teigwaren",
  nudeln: "teigwaren",
  pasta: "teigwaren",
  putenbrust: "pute brust",
  hahnchenbrust: "hahnchen brust",
  huttenkase: "korniger frischkase",
  eier: "huhnerei",
  eggs: "egg",
};

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function searchText(...texts: string[]): SearchText {
  const list = words(texts.join(" "));
  let position = 0;
  const starts = list.map((word) => {
    const start = position;
    position += word.length;
    return start;
  });
  return { spaced: ` ${list.join(" ")} `, joined: list.join(""), starts };
}

/**
 * Wie gut passt ein Wort? Kleiner ist besser: der Name beginnt mit genau diesem Wort, das Wort kommt einzeln vor,
 * der Name beginnt so, ein Wort beginnt so, ein Wort endet so (Vollkorn-brot), irgendwo; undefined = kein Treffer.
 */
function matchWord(text: SearchText, word: string): number | undefined {
  if (text.spaced.startsWith(` ${word} `)) return -1;
  if (text.spaced.includes(` ${word} `)) return -0.5;
  if (text.joined.startsWith(word)) return 0;
  if (text.spaced.includes(` ${word}`)) return 1;
  if (text.spaced.includes(`${word} `)) return 2;
  if (text.spaced.includes(word)) return 3;
  return text.starts.some((start) => text.joined.startsWith(word, start)) ? 1 : undefined;
}

/** Mehrzahl und Beugung: „Bananen“ → „Banane“, „Kiwis“ → „Kiwi“, „roher“ → „roh“, „gekochtes“ → „gekocht“ */
function variants(word: string): string[] {
  if (word.length < 5) return [];
  return [/[ens]$/.test(word) ? word.slice(0, -1) : "", /e[nrsm]$/.test(word) ? word.slice(0, -2) : ""].filter(Boolean);
}

/** Trefferqualität der ganzen Eingabe; jedes Wort muss vorkommen */
function matchAll(text: SearchText, query: string[]): number | undefined {
  let score = 0;
  for (const word of query) {
    let best = matchWord(text, word) ?? Infinity;
    // so getippt gefundene Wörter gehen vor
    for (const variant of variants(word)) best = Math.min(best, (matchWord(text, variant) ?? Infinity) + 0.25);
    if (best === Infinity) return undefined;
    score += best;
  }
  return score / query.length;
}

export type Searchable = {
  name: string;
  search: SearchText;
  /** weiterer Name (z. B. Original der Grunddatenbank): Treffer nur dort zählen weniger */
  source?: SearchText;
  /** weniger gebräuchlich → weiter hinten */
  penalty?: number;
};

const SOURCE_PENALTY = 2;

/** Sucht in einer Liste. Bei gleicher Trefferqualität gewinnt der kürzere Name. */
export function searchFoods<T extends Searchable>(items: T[], query: string): T[] {
  const typed = words(query);
  if (typed.length === 0) return items;
  const aliased = typed.flatMap((word) => (ALIASES[word] ? words(ALIASES[word]) : [word]));
  const queries = aliased.join(" ") === typed.join(" ") ? [typed] : [typed, aliased];
  const hits: { item: T; score: number }[] = [];
  for (const item of items) {
    let best = Infinity;
    for (const q of queries) {
      best = Math.min(best, matchAll(item.search, q) ?? Infinity);
      if (item.source) best = Math.min(best, (matchAll(item.source, q) ?? Infinity) + SOURCE_PENALTY);
    }
    if (best < Infinity) hits.push({ item, score: best + (item.penalty ?? 0) });
  }
  return hits.sort((a, b) => a.score - b.score || a.item.name.length - b.item.name.length).map((hit) => hit.item);
}
