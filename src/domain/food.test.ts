import { describe, expect, it } from "vitest";

import { checkPer100, dayBar, goalMacros, portionNutrition, recipeValues, suggestMeal, toPortion, totalOf, updateIngredient, usualAmount, withFoodValues } from "./food";
import type { Food, FoodEntry, FoodPortion, Meal } from "./types";

const skyr: FoodPortion = { foodId: "bls-M710100", name: "Skyr", base: "g", per100: { kcal: 64, protein: 10.4, carbs: 3.7, fat: 0.2 }, amount: 250, unit: "base" };
const oats: FoodPortion = { name: "Haferflocken", base: "g", per100: { kcal: 348, protein: 13.2, carbs: 53.3, fat: 6.7 }, amount: 40, unit: "base" };
const nut: FoodPortion = { name: "Paranuss", base: "g", per100: { kcal: 704, protein: 17, carbs: 2.8, fat: 68.1 }, piece: { kind: "piece", weight: 5 }, amount: 1, unit: "piece" };

const food = (patch: Partial<Food>): Food => ({
  id: "f1",
  profileId: "p",
  kind: "food",
  source: "own",
  name: "Test",
  base: "g",
  per100: { kcal: 100, protein: 10, carbs: 10, fat: 2 },
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...patch,
});

describe("Mengen", () => {
  it("rechnet Gramm und Stück um", () => {
    expect(portionNutrition(skyr).kcal).toBe(160);
    // eine Paranuss ≈ 5 g
    expect(portionNutrition(nut).kcal).toBeCloseTo(35.2);
    expect(portionNutrition({ ...nut, amount: 0.5 }).fat).toBeCloseTo(1.7025);
  });

  it("Summe passt zu den gerundeten Zeilen", () => {
    const three = [nut, nut, nut];
    expect(totalOf(three).kcal).toBe(3 * 35);
  });

  it("schlägt die letzte Menge vor, sonst 1 Stück, sonst 100 g", () => {
    expect(usualAmount({})).toEqual({ amount: 100, unit: "base" });
    expect(usualAmount({ piece: nut.piece })).toEqual({ amount: 1, unit: "piece" });
    expect(usualAmount({ piece: nut.piece, lastAmount: { amount: 3, unit: "piece" } })).toEqual({ amount: 3, unit: "piece" });
    // Stückgewicht inzwischen entfernt → „3 Stück“ geht nicht mehr
    expect(usualAmount({ lastAmount: { amount: 3, unit: "piece" } })).toEqual({ amount: 100, unit: "base" });
  });
});

describe("Rezepte", () => {
  const ingredients = [skyr, oats, nut].map((portion, i) => ({ ...portion, id: `i${i}` }));

  it("eine Portion ist genau die Summe der Zutaten, geteilt durch die Portionen", () => {
    const total = 160 + 139.2 + 35.2;
    const one = food({ kind: "recipe", ingredients, ...recipeValues(ingredients, 1) });
    expect(one.piece).toEqual({ kind: "portion", weight: 295 });
    expect(portionNutrition(toPortion(one)).kcal).toBeCloseTo(total);
    const four = food({ kind: "recipe", ingredients, ...recipeValues(ingredients, 4) });
    expect(portionNutrition(toPortion(four)).kcal).toBeCloseTo(total / 4);
  });

  it("übernimmt geänderte Werte einer Zutat, andere Rezepte bleiben unberührt", () => {
    const recipe = food({ id: "r1", kind: "recipe", ingredients, ...recipeValues(ingredients, 1) });
    const corrected = food({ id: "bls-M710100", name: "Skyr Vanille", per100: { kcal: 80, protein: 9, carbs: 9, fat: 0.2 } });
    const updated = updateIngredient(recipe, corrected);
    expect(updated?.ingredients?.[0]).toMatchObject({ name: "Skyr Vanille", amount: 250, unit: "base" });
    expect(portionNutrition(toPortion(updated!)).kcal).toBeCloseTo(200 + 139.2 + 35.2);
    expect(updateIngredient(recipe, food({ id: "anderes" }))).toBeUndefined();
  });

  it("ohne Stückgewicht bleibt die Menge in Gramm erhalten", () => {
    expect(withFoodValues({ ...nut, amount: 3 }, food({ piece: undefined }))).toMatchObject({ amount: 15, unit: "base", piece: undefined });
  });
});

describe("Ziel", () => {
  it("1800 kcal, 150 g Eiweiß, 30 % Fett → Kohlenhydrate ergeben sich", () => {
    const { grams, percent, possible } = goalMacros({ kcal: 1800, proteinG: 150, fatPercent: 30 });
    expect(grams).toEqual({ protein: 150, carbs: 165, fat: 60 });
    expect(percent).toEqual({ protein: 33, carbs: 37, fat: 30 });
    expect(possible).toBe(true);
  });

  it("Anteile ergeben immer 100 %, unmögliche Ziele werden erkannt", () => {
    for (const proteinG of [60, 95, 130, 185]) {
      const { percent } = goalMacros({ kcal: 2150, proteinG, fatPercent: 27 });
      expect(percent.protein + percent.carbs + percent.fat).toBe(100);
    }
    expect(goalMacros({ kcal: 1200, proteinG: 250, fatPercent: 30 })).toMatchObject({ possible: false, grams: { carbs: 0 } });
  });

  it("Balken ist so voll wie gegessen, höchstens ganz voll", () => {
    const sum = (b: ReturnType<typeof dayBar>) => b.protein + b.carbs + b.fat;
    expect(sum(dayBar({ kcal: 900, protein: 50, carbs: 100, fat: 30 }, 1800))).toBeCloseTo(50);
    expect(sum(dayBar({ kcal: 2500, protein: 50, carbs: 100, fat: 30 }, 1800))).toBeCloseTo(100);
    expect(sum(dayBar({ kcal: 0, protein: 0, carbs: 0, fat: 0 }, 1800))).toBe(0);
  });
});

describe("Eigene Werte prüfen", () => {
  it("erkennt kJ, zu viele Makros und unpassende Kalorien", () => {
    expect(checkPer100({ kcal: 392, protein: 78, carbs: 6.5, fat: 6 })).toBeUndefined();
    expect(checkPer100({ kcal: 1640, protein: 78, carbs: 6.5, fat: 6 })).toBe("kcal_too_high");
    expect(checkPer100({ kcal: 392, protein: 78, carbs: 65, fat: 6 })).toBe("macros_too_high");
    expect(checkPer100({ kcal: 250, protein: 78, carbs: 6.5, fat: 6 })).toBe("kcal_mismatch");
    // reines Öl und kalorienfreie Getränke sind in Ordnung
    expect(checkPer100({ kcal: 900, protein: 0, carbs: 0, fat: 100 })).toBeUndefined();
    expect(checkPer100({ kcal: 0, protein: 0, carbs: 0, fat: 0 })).toBeUndefined();
  });
});

describe("Wie gestern", () => {
  const entry = (date: string, meal: Meal, name = "Skyr"): FoodEntry => ({ ...skyr, name, id: `${date}-${meal}-${name}`, profileId: "p", date, meal, createdAt: `${date}T08:00:00.000Z`, updatedAt: `${date}T08:00:00.000Z` });

  it("schlägt das Frühstück des letzten Tages vor, an dem es eins gab", () => {
    const entries = [entry("2026-12-20", "breakfast", "Alt"), entry("2026-12-23", "breakfast"), entry("2026-12-23", "breakfast", "Beeren"), entry("2026-12-24", "lunch")];
    const suggestion = suggestMeal("2026-12-25", entries);
    expect(suggestion).toMatchObject({ meal: "breakfast", date: "2026-12-23" });
    expect(suggestion?.entries.map((e) => e.name)).toEqual(["Skyr", "Beeren"]);
  });

  it("folgt dem Tag: nach dem Mittagessen kommt das Abendessen, auch ohne Frühstück", () => {
    const earlier = [entry("2026-12-24", "breakfast"), entry("2026-12-24", "lunch"), entry("2026-12-24", "dinner")];
    expect(suggestMeal("2026-12-25", [...earlier, entry("2026-12-25", "breakfast")])?.meal).toBe("lunch");
    expect(suggestMeal("2026-12-25", [...earlier, entry("2026-12-25", "lunch")])?.meal).toBe("dinner");
    expect(suggestMeal("2026-12-25", [...earlier, entry("2026-12-25", "dinner")])).toBeUndefined();
    // Snacks zählen nicht als Mahlzeit im Ablauf
    expect(suggestMeal("2026-12-25", [...earlier, entry("2026-12-25", "snacks")])?.meal).toBe("breakfast");
    expect(suggestMeal("2026-12-25", [])).toBeUndefined();
  });
});
