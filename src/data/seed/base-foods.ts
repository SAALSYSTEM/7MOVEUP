import type { Food, Language, PieceKind } from "@/domain/types";
import { searchText, type Searchable } from "@/domain/food-search";

/**
 * Grunddatenbank: 7.140 Lebensmittel aus dem Bundeslebensmittelschlüssel (BLS) 4.0, liegt der App bei (offline).
 * Quelle: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank.
 * Karlsruhe. DOI 10.25826/Data20251217-134202-0, Lizenz CC BY 4.0. Änderungen: Auszug (kcal, Eiweiß, Kohlenhydrate,
 * Fett, Zucker, gesättigte Fettsäuren, Ballaststoffe, Salz = Natrium × 2,5), Werte gerundet, Alltagsnamen und
 * Stückgewichte ergänzt. Bei 19 Alltagslebensmitteln fehlte ein Wert (13 × Ballaststoffe, z. B. Käse; 6 × Salz, z. B.
 * Walnuss); er stammt aus USDA SR Legacy (gemeinfrei) und ist überall 0 oder fast 0.
 *
 * `base-foods.tsv`, je Zeile: Code, deutsch, englisch, kcal, Eiweiß, Kohlenhydrate, Fett, Zucker, gesättigte Fettsäuren,
 * Ballaststoffe, Salz je 100 g (die letzten vier leer = nicht bekannt); "ml" = Getränk (1 g wird als 1 ml gerechnet).
 */
export type BaseFood = Pick<Food, "id" | "name" | "base" | "per100" | "piece"> & Searchable;

/** Kennung in der eigenen Liste, sobald ein Lebensmittel aus der Grunddatenbank eingetragen wurde */
export const baseFoodId = (code: string) => `bls-${code}`;
export const isBaseFoodId = (id: string | undefined): id is string => Boolean(id?.startsWith("bls-"));

/** Wird erst bei der ersten Suche geladen, damit der Start der App schnell bleibt. */
async function readRows() {
  const [{ default: tsv }, { EVERYDAY_FOODS }] = await Promise.all([import("./base-foods.tsv?raw"), import("./everyday-foods")]);
  const everyday = new Map(EVERYDAY_FOODS.map((row) => [row[0], row]));
  return tsv
    .trimEnd()
    .split("\n")
    .map((line) => {
      const [code, de, en, kcal, protein, carbs, fat, sugar, saturated, fiber, salt, unit] = line.split("\t");
      const known = Object.entries({ sugar, saturated, fiber, salt }).filter(([, value]) => value !== "");
      const row = everyday.get(code);
      const [kind, weight] = row?.[3] ? row[3].split(" ") : [];
      return {
        id: baseFoodId(code),
        base: unit === "ml" ? ("ml" as const) : ("g" as const),
        per100: { kcal: Number(kcal), protein: Number(protein), carbs: Number(carbs), fat: Number(fat), ...Object.fromEntries(known.map(([key, value]) => [key, Number(value)])) },
        piece: kind ? { kind: kind as PieceKind, weight: Number(weight) } : undefined,
        // Alltagsliste: eigener Name (deutsch mit Suchwörtern), Name der Quelle nur noch zum Suchen
        names: row ? { de: row[1], en: row[2] } : { de, en },
        words: row?.[4] ?? "",
        source: row ? { de, en } : undefined,
      };
    });
}

const cache = new Map<Language, Promise<BaseFood[]>>();

export function loadBaseFoods(language: Language): Promise<BaseFood[]> {
  let list = cache.get(language);
  if (!list) {
    list = readRows()
      .then((rows) =>
        rows.map((r) => ({
          id: r.id,
          name: r.names[language],
          base: r.base,
          per100: r.per100,
          piece: r.piece,
          search: searchText(r.names[language], language === "de" ? r.words : ""),
          source: r.source && searchText(r.source[language]),
          // alles andere hinter die Alltagslebensmittel
          penalty: r.source ? 0 : 3.5,
        })),
      )
      .catch((error: unknown) => {
        cache.delete(language);
        throw error;
      });
    cache.set(language, list);
  }
  return list;
}
