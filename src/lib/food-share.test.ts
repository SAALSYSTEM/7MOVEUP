import { describe, expect, it } from "vitest";

import { recipeValues } from "@/domain/food";
import type { Food, FoodPortion } from "@/domain/types";
import { createTranslator } from "@/i18n";

import { readShared, shareMessage } from "./food-share";

const t = createTranslator("de");
const stamp = "2026-12-25T08:00:00.000Z";
const portions: FoodPortion[] = [
  { foodId: "bls-M710100", name: "Skyr", base: "g", per100: { kcal: 64, protein: 10.3, carbs: 3.2, fat: 0.8, sugar: 3.1 }, amount: 250, unit: "base" },
  { foodId: "bls-H180100", name: "Paranuss", base: "g", per100: { kcal: 704, protein: 17, carbs: 2.8, fat: 68.1, sugar: 2.4 }, piece: { kind: "piece", weight: 5 }, amount: 1, unit: "piece" },
];
const ingredients = portions.map((p, i) => ({ ...p, id: `i${i}` }));
const recipe: Food = { id: "r", profileId: "p", kind: "recipe", source: "own", name: "Mein Frühstück", ingredients, ...recipeValues(ingredients, 1), createdAt: stamp, updatedAt: stamp };
const whey: Food = { id: "w", profileId: "p", kind: "food", source: "own", name: "Whey „Süß & cremig“ 🍦", base: "g", per100: { kcal: 392, protein: 78, carbs: 6.5, fat: 6 }, piece: { kind: "portion", weight: 30 }, createdAt: stamp, updatedAt: stamp };

const withCode = (data: unknown) => `Hallo [7MU1:${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))))}]`;

describe("Teilen per Nachricht", () => {
  it("ist auch ohne App lesbar", () => {
    const message = shareMessage(recipe, t, "de");
    expect(message).toContain("Mein Frühstück\n1 Portion: 195 kcal, 27 g Eiweiß, 8 g Kohlenhydrate (davon Zucker 8 g), 5 g Fett");
    expect(message).toContain("250 g Skyr\n1 Stück Paranuss");
    expect(message).toContain("Geteiltes übernehmen");
  });

  it("Rezept kommt mit gleichen Werten an, ohne fremde Kennungen", () => {
    const shared = readShared(shareMessage(recipe, t, "de"));
    expect(shared).toMatchObject({ kind: "recipe", source: "own", name: "Mein Frühstück", portions: 1, piece: recipe.piece });
    expect(shared?.per100.kcal).toBeCloseTo(recipe.per100.kcal);
    expect(shared?.per100.sugar).toBeCloseTo(recipe.per100.sugar!);
    expect(shared?.ingredients?.map(({ name, amount, unit, piece }) => ({ name, amount, unit, piece }))).toEqual(portions.map(({ name, amount, unit, piece }) => ({ name, amount, unit, piece })));
    expect(shared?.ingredients?.some((i) => i.foodId)).toBe(false);
  });

  it("Lebensmittel mit Umlauten, Anführungszeichen und Emoji", () => {
    const shared = readShared(`Schau mal:\n${shareMessage(whey, t, "de")}\nGesendet von meinem iPhone`);
    expect(shared).toEqual({ kind: "food", source: "own", name: whey.name, base: "g", per100: whey.per100, piece: whey.piece });
  });

  it("ohne Zuckerangabe steht auch keine in der Nachricht", () => {
    const message = shareMessage(whey, t, "de");
    expect(message).toContain("7 g Kohlenhydrate, 6 g Fett");
    expect(readShared(message)?.per100).not.toHaveProperty("sugar");
  });

  it("gesättigte Fettsäuren, Ballaststoffe, Salz und das Gewicht nach dem Kochen kommen mit", () => {
    const full = portions.map((p, i) => ({ ...p, id: `i${i}`, per100: { ...p.per100, saturated: 0.5 + i, fiber: 0.2, ...(i === 0 ? { salt: 0.08 } : {}) } }));
    const stew: Food = { ...recipe, ingredients: full, ...recipeValues(full, 2, 200) };
    const shared = readShared(shareMessage(stew, t, "de"));
    expect(shared).toMatchObject({ cookedWeight: 200, portions: 2, piece: { kind: "portion", weight: 100 } });
    expect(shared?.ingredients?.map((i) => i.per100)).toEqual(full.map((i) => i.per100));
    expect(shared?.per100.fiber).toBeCloseTo(stew.per100.fiber!);
    expect(shared?.per100).not.toHaveProperty("salt"); // bei einer Zutat unbekannt
    const bar = { ...whey, per100: { ...whey.per100, saturated: 3.9, fiber: 1.5, salt: 0.55 } };
    expect(readShared(shareMessage(bar, t, "de"))?.per100).toEqual(bar.per100);
  });

  it("Marke, Barcodes mit Packungsgröße und Quelle kommen mit", () => {
    const scanned = { brand: "ja!", barcodes: [{ code: "4388860260373", packWeight: 500 }, { code: "20005825" }], origin: "openfoodfacts" as const };
    const message = shareMessage({ ...whey, name: "Skyr Natur", ...scanned }, t, "de");
    expect(message).toMatch(/^Skyr Natur, ja!\n100 g: /);
    expect(readShared(message)).toEqual({ kind: "food", source: "own", name: "Skyr Natur", base: "g", per100: whey.per100, piece: whey.piece, ...scanned });
    expect(readShared(withCode({ i: ["Test", "g", [100, 1, 2, 3], null], c: [["keine Nummer", 500]] }))).toBeUndefined();
  });

  it("Nachrichten aus 1.10.0 (ohne diese Angaben) bleiben lesbar", () => {
    const old = { i: ["Alt", "g", [120, 10, 12, 3, 5], ["portion", 250]], r: [1, [[["Skyr", "g", [64, 10.3, 3.2, 0.8, 3.1], null], 250, "b"]]] };
    const shared = readShared(withCode(old));
    expect(shared?.ingredients?.[0].per100).toEqual({ kcal: 64, protein: 10.3, carbs: 3.2, fat: 0.8, sugar: 3.1 });
    expect(shared?.cookedWeight).toBeUndefined();
  });

  it("verträgt umbrochene Nachrichten", () => {
    const broken = shareMessage(whey, t, "de").replace(/([A-Za-z0-9+/]{40})/g, "$1\n");
    expect(readShared(broken)?.name).toBe(whey.name);
  });

  it("lehnt Unbrauchbares ab, statt falsche Werte zu speichern", () => {
    for (const text of ["", "Hallo", "[7MU1:]", "[7MU1:abc]", shareMessage(whey, t, "de").slice(0, -20)]) expect(readShared(text), text).toBeUndefined();
    const item = ["Test", "g", [100, 1, 2, 3], null];
    expect(readShared(withCode({ i: item }))?.name).toBe("Test");
    for (const data of [
      { i: ["Test", "g", [-5, 1, 2, 3], null] },
      { i: ["", "g", [100, 1, 2, 3], null] },
      { i: ["Test", "kg", [100, 1, 2, 3], null] },
      { i: ["Test", "g", [100, 1, 2, 3], ["piece", 0]] },
      { i: ["Test", "g", ["100", 1, 2, 3], null] },
      { i: item, r: [0, [[item, 1, "b"]]] },
      { i: item, r: [1, []] },
      { i: item, r: [1, [[item, -1, "b"]]] },
    ]) {
      expect(readShared(withCode(data)), JSON.stringify(data)).toBeUndefined();
    }
  });
});
