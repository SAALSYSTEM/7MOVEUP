import { describe, expect, it } from "vitest";

import {
  amountIn,
  checkPer100,
  dayBar,
  extrasOf,
  goalMacros,
  nextAmount,
  portionNutrition,
  rawWeight,
  recipeValues,
  suggestMeal,
  tapGlass,
  toPortion,
  totalOf,
  updateIngredient,
  usualAmount,
  waterGlasses,
  waterGoal,
  withFoodValues,
} from "./food";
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

  it("Umschalten zwischen Gramm und Stück behält die Menge", () => {
    const toPiece = (amount: number, weight: number) => amountIn("piece", { amount, unit: "base", piece: { kind: "portion", weight } });
    expect([toPiece(15, 30), toPiece(45, 30), toPiece(125, 250), toPiece(90, 30)]).toEqual([0.5, 1.5, 0.5, 3]);
    expect(amountIn("base", { amount: 0.5, unit: "piece", piece: { kind: "portion", weight: 31 } })).toBe(15.5);
    // hin und zurück kommt immer dieselbe Zahl heraus
    for (const weight of [0.5, 2.5, 5, 31, 31.3, 250, 1234, 5000]) {
      for (const amount of [0.5, 1, 7.75, 33, 100, 125, 999, 5000]) {
        expect(amountIn("base", { amount: toPiece(amount, weight), unit: "piece", piece: { kind: "portion", weight } })).toBe(amount);
      }
    }
  });

  it("Plus und Minus führen auf glatte Werte, auch von einer krummen Menge aus", () => {
    const walk = (unit: FoodPortion["unit"], from: number, direction: 1 | -1, steps: number) => {
      const seen = [from];
      for (let i = 0; i < steps; i += 1) seen.push(nextAmount(unit, seen[i], direction));
      return seen.slice(1);
    };
    expect(walk("piece", 1, 1, 3)).toEqual([2, 3, 4]);
    expect(walk("piece", 3, -1, 5)).toEqual([2, 1, 0.5, 0.25, 0.25]);
    expect(walk("piece", 0.16, 1, 4)).toEqual([0.25, 0.5, 1, 2]);
    expect(walk("piece", 3.225806, 1, 2)).toEqual([4, 5]);
    expect(walk("piece", 3.225806, -1, 2)).toEqual([3, 2]);
    expect(walk("piece", 3.0000001, -1, 1)).toEqual([2]);
    expect(walk("base", 8, 1, 4)).toEqual([9, 10, 15, 20]);
    expect(walk("base", 15.5, 1, 2)).toEqual([20, 25]);
    expect(walk("base", 15.5, -1, 4)).toEqual([15, 10, 5, 4]);
    expect(walk("base", 100, 1, 2)).toEqual([110, 120]);
    expect(walk("base", 2, -1, 2)).toEqual([1, 1]);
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

  it("ein neues Stückgewicht gilt auch im Rezept – außer dort wurde ein eigenes eingestellt", () => {
    const slice = (weight: number) => ({ kind: "slice" as const, weight });
    const before = food({ id: "brot", name: "Brot", piece: slice(40) });
    const weights = (piece: Food["piece"], changed: Food) => {
      const list = [{ ...toPortion(before), piece, amount: 2, unit: "piece" as const, id: "i1" }];
      return updateIngredient(food({ id: "r1", kind: "recipe", ingredients: list, ...recipeValues(list, 1) }), changed, before)?.ingredients?.[0].piece?.weight;
    };
    expect(weights(slice(40), { ...before, piece: slice(55) })).toBe(55);
    expect(weights(slice(60), { ...before, piece: slice(55) })).toBe(60);
    expect(weights(slice(60), { ...before, name: "Vollkornbrot" })).toBe(60);
  });

  it("ohne Stückgewicht bleibt die Menge in Gramm erhalten", () => {
    expect(withFoodValues({ ...nut, amount: 3 }, food({ piece: undefined }))).toMatchObject({ amount: 15, unit: "base", piece: undefined });
  });
});

describe("Gewicht nach dem Kochen", () => {
  /** 2,5 kg Fleisch, 500 g Gemüse, 1 l Brühe: 4 kg Zutaten mit zusammen 4.800 kcal, fertig gekocht 3,2 kg */
  const roast = [
    { id: "i1", name: "Rindfleisch", base: "g" as const, per100: { kcal: 180, protein: 22, carbs: 0, fat: 10 }, amount: 2500, unit: "base" as const },
    { id: "i2", name: "Gemüse", base: "g" as const, per100: { kcal: 40, protein: 1, carbs: 8, fat: 0.2 }, amount: 500, unit: "base" as const },
    { id: "i3", name: "Brühe", base: "ml" as const, per100: { kcal: 10, protein: 0.5, carbs: 0.5, fat: 0.6 }, amount: 1000, unit: "base" as const },
  ];
  const plate = (cookedWeight?: number) => food({ kind: "recipe", ingredients: roast, ...recipeValues(roast, 4, cookedWeight) });
  const kcal = (recipe: Food, amount: number, unit: FoodPortion["unit"]) => portionNutrition({ ...recipe, amount, unit }).kcal;

  it("verteilt dieselben Kalorien auf das fertige Gewicht", () => {
    expect(rawWeight(roast)).toBe(4000);
    expect(plate().per100.kcal).toBeCloseTo(120);
    expect(plate(3200).per100.kcal).toBeCloseTo(150);
    expect([kcal(plate(), 500, "base"), kcal(plate(3200), 500, "base")].map(Math.round)).toEqual([600, 750]);
    // Nudeln und Reis werden schwerer
    expect(plate(8000).per100.kcal).toBeCloseTo(60);
  });

  it("eine Portion hat mit und ohne Angabe gleich viel, nur ihr Gewicht ändert sich", () => {
    expect([plate(), plate(3200)].map((recipe) => Math.round(kcal(recipe, 1, "piece")))).toEqual([1200, 1200]);
    expect([plate(), plate(3200)].map((recipe) => recipe.piece?.weight)).toEqual([1000, 800]);
  });

  it("bleibt erhalten, wenn sich eine Zutat ändert", () => {
    const recipe = food({ ...plate(3200), ingredients: roast.map((i) => ({ ...i, foodId: i.id })) });
    const updated = updateIngredient(recipe, food({ id: "i2", per100: { kcal: 200, protein: 1, carbs: 8, fat: 0.2 } }));
    expect(updated).toMatchObject({ cookedWeight: 3200, piece: { kind: "portion", weight: 800 } });
    expect(updated?.per100.kcal).toBeCloseTo((4500 + 1000 + 100) / 32);
  });
});

describe("Zucker, gesättigte Fettsäuren, Ballaststoffe, Salz", () => {
  const berries: FoodPortion = { name: "Heidelbeeren", base: "g", per100: { kcal: 61, protein: 0.7, carbs: 9.7, fat: 0.6, sugar: 9.7 }, amount: 200, unit: "base" };
  const own: FoodPortion = { name: "Ohne Angabe", base: "g", per100: { kcal: 100, protein: 5, carbs: 10, fat: 4 }, amount: 100, unit: "base" };

  it("rechnet mit der Menge mit und ändert Kalorien und Makros nicht", () => {
    expect(portionNutrition(berries).sugar).toBeCloseTo(19.4);
    expect(portionNutrition(own)).not.toHaveProperty("sugar");
    const { sugar, ...rest } = totalOf([berries]);
    expect(sugar).toBeCloseTo(19.4);
    expect(rest).toEqual({ kcal: 122, protein: 1.4, carbs: 19.4, fat: 1.2 });
  });

  it("Unbekanntes wird nie als 0 ausgegeben", () => {
    const list = (portions: FoodPortion[]) => recipeValues(portions.map((p, i) => ({ ...p, id: `i${i}` })), 1).per100;
    expect(list([berries, own])).not.toHaveProperty("sugar");
    expect(list([berries, berries]).sugar).toBeCloseTo(9.7);
    expect(extrasOf([berries, own]).sugar).toEqual({ grams: 19.4, complete: false });
    expect(extrasOf([berries]).sugar).toEqual({ grams: 19.4, complete: true });
    expect(extrasOf([]).sugar).toEqual({ grams: 0, complete: true });
  });

  it("jede Angabe zählt für sich", () => {
    const bread: FoodPortion = { name: "Vollkornbrot", base: "g", per100: { kcal: 210, protein: 7.2, carbs: 38, fat: 1, sugar: 0.8, saturated: 0.1, fiber: 10, salt: 1.2 }, amount: 50, unit: "base" };
    expect(portionNutrition(bread)).toMatchObject({ saturated: 0.05, fiber: 5, salt: 0.6 });
    const day = extrasOf([bread, berries]);
    expect(day).toMatchObject({ fiber: { grams: 5, complete: false }, salt: { grams: 0.6, complete: false }, saturated: { grams: 0.05, complete: false } });
    expect(day.sugar.complete).toBe(true);
    expect(day.sugar.grams).toBeCloseTo(19.8);
    const { per100 } = recipeValues([bread, berries], 1);
    expect(per100.sugar).toBeCloseTo((0.4 + 19.4) / 2.5);
    for (const key of ["saturated", "fiber", "salt"]) expect(per100).not.toHaveProperty(key);
  });
});

describe("Wasser", () => {
  const goal = { waterMl: 2000, glassMl: 250 };

  it("ohne eigene Angabe 2 Liter in Gläsern zu 250 ml", () => {
    expect(waterGoal()).toEqual(goal);
    expect(waterGoal({ glassMl: 200 })).toEqual({ waterMl: 2000, glassMl: 200 });
  });

  it("unsinnige Werte aus einer veränderten Datei legen die Anzeige nicht lahm", () => {
    expect(waterGoal({ waterMl: 1e9, glassMl: 0.01 })).toEqual({ waterMl: 5000, glassMl: 100 });
    expect(waterGoal({ waterMl: 1, glassMl: 1e9 })).toEqual({ waterMl: 500, glassMl: 1000 });
    expect(waterGlasses(0, waterGoal({ waterMl: 1e9, glassMl: 0.01 }))).toHaveLength(50);
    expect(waterGlasses(1e12, goal)).toHaveLength(100);
  });

  it("zeigt so viele Gläser, wie das Ziel braucht – danach steht immer ein leeres bereit", () => {
    expect(waterGlasses(0, goal)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(waterGlasses(500, goal)).toEqual([1, 1, 0, 0, 0, 0, 0, 0]);
    expect(waterGlasses(2000, goal)).toHaveLength(9);
    expect(waterGlasses(2500, goal)).toHaveLength(11);
    expect(waterGlasses(0, { waterMl: 2000, glassMl: 200 })).toHaveLength(10);
    // Ziel geht nicht glatt auf
    expect(waterGlasses(0, { waterMl: 2250, glassMl: 200 })).toHaveLength(12);
  });

  it("Antippen füllt bis zum Glas, ein volles Glas wird geleert", () => {
    expect(tapGlass(0, 0, 250)).toBe(250);
    expect(tapGlass(500, 2, 250)).toBe(750);
    // vier Gläser auf einmal nachtragen
    expect(tapGlass(0, 3, 250)).toBe(1000);
    expect(tapGlass(750, 2, 250)).toBe(500);
    expect(tapGlass(250, 0, 250)).toBe(0);
  });

  it("nach einem Wechsel der Glasgröße bleibt die Menge erhalten", () => {
    // drei Gläser zu 200 ml sind zwei volle und ein halb volles Glas zu 250 ml
    const glasses = waterGlasses(600, goal);
    expect(glasses.slice(0, 2)).toEqual([1, 1]);
    expect(glasses[2]).toBeCloseTo(0.4);
    expect(tapGlass(600, 2, 250)).toBe(750);
  });

  it("jede Kombination lässt sich Glas für Glas füllen und wieder leeren", () => {
    for (const waterMl of [500, 1500, 2250, 5000]) {
      for (const glassMl of [100, 150, 200, 250, 300, 350, 500, 1000]) {
        const target = { waterMl, glassMl };
        let ml = 0;
        for (let step = 1; step <= 12; step += 1) {
          const next = waterGlasses(ml, target).findIndex((level) => level < 1);
          expect(next).toBe(step - 1);
          ml = tapGlass(ml, next, glassMl);
          expect(ml).toBe(step * glassMl);
        }
        for (let step = 11; step >= 0; step -= 1) {
          ml = tapGlass(ml, waterGlasses(ml, target).findLastIndex((level) => level === 1), glassMl);
          expect(ml).toBe(step * glassMl);
        }
      }
    }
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
    expect(checkPer100({ kcal: 392, protein: 78, carbs: 6.5, fat: 6, sugar: 6.5 })).toBeUndefined();
    expect(checkPer100({ kcal: 392, protein: 78, carbs: 6.5, fat: 6, sugar: 65 })).toBe("sugar_too_high");
    expect(checkPer100({ kcal: 392, protein: 78, carbs: 6.5, fat: 6, saturated: 60 })).toBe("saturated_too_high");
    expect(checkPer100({ kcal: 392, protein: 78, carbs: 6.5, fat: 6, saturated: 3.9, fiber: 1, salt: 0.5 })).toBeUndefined();
    expect(checkPer100({ kcal: 392, protein: 78, carbs: 6.5, fat: 6, salt: 130 })).toBe("over_100");
    // Flohsamenschalen: die Energie steckt in den Ballaststoffen
    expect(checkPer100({ kcal: 200, protein: 2, carbs: 1, fat: 1 })).toBe("kcal_mismatch");
    expect(checkPer100({ kcal: 200, protein: 2, carbs: 1, fat: 1, fiber: 84 })).toBeUndefined();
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
