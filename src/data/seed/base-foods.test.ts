import { describe, expect, it } from "vitest";

import { searchFoods } from "@/domain/food-search";
import { EXTRA_NUTRIENTS } from "@/domain/types";

import { loadBaseFoods } from "./base-foods";
import { EVERYDAY_FOODS } from "./everyday-foods";

const de = await loadBaseFoods("de");
const en = await loadBaseFoods("en");
const first = (query: string, count = 1) => searchFoods(de, query).slice(0, count).map((f) => f.name);

describe("Grunddatenbank", () => {
  it("ist vollständig und lesbar", () => {
    expect(de).toHaveLength(7140);
    expect(new Set(de.map((f) => f.id)).size).toBe(7140);
    for (const list of [de, en]) {
      expect(list.filter((f) => !f.name.trim() || Object.values(f.per100).some((v) => !Number.isFinite(v) || v < 0) || f.per100.kcal > 900)).toEqual([]);
    }
  });

  it("jeder Alltagsname gehört zu einem Eintrag und kommt nur einmal vor", () => {
    const ids = new Set(de.map((f) => f.id));
    expect(EVERYDAY_FOODS.filter(([code]) => !ids.has(`bls-${code}`))).toEqual([]);
    expect(new Set(EVERYDAY_FOODS.map(([code]) => code)).size).toBe(EVERYDAY_FOODS.length);
    for (const index of [1, 2] as const) expect(new Set(EVERYDAY_FOODS.map((row) => row[index])).size).toBe(EVERYDAY_FOODS.length);
    expect(de.filter((f) => f.piece && !(f.piece.weight > 0))).toEqual([]);
  });

  it("Zucker, gesättigte Fettsäuren, Ballaststoffe und Salz: möglich und bei allen Alltagslebensmitteln bekannt", () => {
    const more = (part: number | undefined, whole: number) => part !== undefined && part > whole;
    expect(de.filter(({ per100: n }) => more(n.sugar, n.carbs) || more(n.saturated, n.fat) || more(n.fiber, 100) || more(n.salt, 100))).toEqual([]);
    const everyday = new Set(EVERYDAY_FOODS.map(([code]) => `bls-${code}`));
    expect(de.filter((f) => everyday.has(f.id) && EXTRA_NUTRIENTS.some((key) => f.per100[key] === undefined))).toEqual([]);
    expect(EXTRA_NUTRIENTS.map((key) => de.filter((f) => f.per100[key] === undefined).length)).toEqual([32, 55, 72, 69]);
    const values = (name: string) => de.find((f) => f.name === name)?.per100;
    expect(values("Zucker")).toMatchObject({ carbs: 100, sugar: 100 });
    expect(values("Haferflocken")).toMatchObject({ saturated: 1.3, fiber: 11, salt: 0 });
    expect(values("Skyr")).toMatchObject({ saturated: 0.5, fiber: 0.2, salt: 0.08 });
    expect(values("Milch 1,5 %")).toMatchObject({ saturated: 1, fiber: 0 });
  });

  it("Getränke zählen in Millilitern, der Rest in Gramm", () => {
    const base = (name: string) => de.find((f) => f.name === name)?.base;
    expect(["Milch 1,5 %", "Kaffee, schwarz", "Orangensaft", "Bier (Pils)", "Haferdrink, ungesüßt"].map(base)).toEqual(["ml", "ml", "ml", "ml", "ml"]);
    expect(["Skyr", "Haferflocken", "Olivenöl", "Instantkaffeepulver"].map(base)).toEqual(["g", "g", "g", "g"]);
  });
});

describe("Suche", () => {
  it("findet Alltagslebensmittel zuerst", () => {
    for (const [query, name] of [
      ["skyr", "Skyr"],
      ["haferflocken", "Haferflocken"],
      ["Bananen", "Banane"],
      ["Äpfel", "Apfel"],
      ["paranüsse", "Paranuss"],
      ["magerquark", "Magerquark"],
      ["milch 3,5", "Milch 3,5 %"],
      ["reis roh", "Reis, roh"],
      ["roher Lachs", "Lachs, roh"],
      ["gekochte Eier", "Ei, gekocht"],
      ["olivenöl", "Olivenöl"],
      ["Tomaten", "Tomate"],
    ]) {
      expect(first(query), query).toEqual([name]);
    }
  });

  it("kennt andere Wörter und Schreibweisen", () => {
    expect(first("Nudeln", 2).sort()).toEqual(["Nudeln, gekocht", "Nudeln, roh"]);
    expect(first("Spaghetti")[0]).toMatch(/^Nudeln/);
    expect(first("Hüttenkäse")[0]).toMatch(/^Körniger Frischkäse/);
    expect(first("Brokkoli")[0]).toMatch(/^Brokkoli/);
    // die Quelle schreibt „Hähnchen Brustfilet“
    expect(searchFoods(de, "hähnchenbrustfilet").some((f) => f.name === "Hähnchen Brustfilet, gegrillt")).toBe(true);
    expect(searchFoods(en, "eggs")[0].name).toBe("Egg, raw");
  });

  it("liefert nichts bei Unbekanntem und alles ohne Eingabe", () => {
    expect(first("xyzabc")).toEqual([]);
    expect(searchFoods(de, "  ")).toHaveLength(7140);
  });
});
