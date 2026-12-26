import { describe, expect, it } from "vitest";

import { estimatedPortion, readEstimate, toIngredients } from "./estimate";
import { portionNutrition, sumNutrition } from "./food";

const item = (patch: Record<string, unknown> = {}) => ({
  name: "Rinderbraten",
  grams: 200,
  kcal_per_100g: 190,
  protein_per_100g: 29,
  carbs_per_100g: 0,
  fat_per_100g: 8,
  ...patch,
});
const read = (...ingredients: unknown[]) => readEstimate({ name: "Braten", ingredients });

describe("Antwort der KI prüfen", () => {
  it("übernimmt vollständige Zutaten; Unbekanntes bleibt weg und wird nie zu 0", () => {
    const result = read(item({ sugar_per_100g: null, salt_per_100g: 0.6 }));
    expect(result).toEqual({ name: "Braten", ingredients: [{ name: "Rinderbraten", grams: 200, per100: { kcal: 190, protein: 29, carbs: 0, fat: 8, salt: 0.6 } }] });
  });

  it("rechnet Kalorien nach, die nicht zu den Nährwerten passen (z. B. für die ganze Menge statt je 100 g)", () => {
    expect(read(item({ kcal_per_100g: 380 }))?.ingredients[0].per100.kcal).toBe(188);
    expect(read(item({ kcal_per_100g: 20 }))?.ingredients[0].per100.kcal).toBe(188);
    // Alkohol hat eigene Kalorien
    const beer = item({ name: "Bier", kcal_per_100g: 43, protein_per_100g: 0.5, carbs_per_100g: 3.1, fat_per_100g: 0, alcohol_per_100g: 4 });
    expect(read(beer)?.ingredients[0].per100.kcal).toBe(43);
  });

  it("streicht Teilmengen, die nicht stimmen können", () => {
    const [{ per100 }] = read(item({ carbs_per_100g: 5, sugar_per_100g: 9, saturated_per_100g: 12, fiber_per_100g: 1.5 }))!.ingredients;
    expect(per100).toEqual({ kcal: 190, protein: 29, carbs: 5, fat: 8, fiber: 1.5 });
  });

  it("lehnt Unmögliches und Unvollständiges ab", () => {
    expect(read(item({ fat_per_100g: 95 }))).toBeUndefined();
    expect(read(item({ protein_per_100g: undefined }))).toBeUndefined();
    expect(read(item({ kcal_per_100g: "190" }))).toBeUndefined();
    expect(read(item({ grams: -5 }))).toBeUndefined();
    expect(read(item({ grams: 90_000 }))).toBeUndefined();
    expect(read(item({ name: "  " }))).toBeUndefined();
    expect(readEstimate(null)).toBeUndefined();
    expect(readEstimate({ name: "x" })).toBeUndefined();
    expect(readEstimate("Rinderbraten")).toBeUndefined();
  });

  it("leere Liste = kein Essen erkannt; 0 g zählt nicht mit", () => {
    expect(read()?.ingredients).toEqual([]);
    expect(read(item({ grams: 0 }))?.ingredients).toEqual([]);
  });

  it("ohne Namen heißt das Gericht nach seinen Zutaten", () => {
    expect(readEstimate({ ingredients: [item(), item({ name: "Soße", grams: 50 })] })?.name).toBe("Rinderbraten, Soße");
  });
});

describe("Schätzung eintragen", () => {
  const estimate = read(item(), item({ name: "Butter", grams: 10, kcal_per_100g: 741, protein_per_100g: 0.7, carbs_per_100g: 0.6, fat_per_100g: 82 }))!;
  let next = 0;
  const ingredients = toIngredients(estimate, () => `i${(next += 1)}`);

  it("die Summe kommt aus den Zutaten, mit derselben Rechnung wie beim Rezept", () => {
    const whole = estimatedPortion("Braten", ingredients, 1);
    const sum = sumNutrition(ingredients.map(portionNutrition));
    expect(portionNutrition(whole).kcal).toBeCloseTo(sum.kcal, 6);
    expect(sum.kcal).toBeCloseTo(454.1, 6);
    expect(whole.piece).toEqual({ kind: "portion", weight: 210 });
    expect(whole.estimated).toBe(true);
    expect("foodId" in whole).toBe(false);
  });

  it("½ gegessen = halbe Werte", () => {
    expect(portionNutrition(estimatedPortion("Braten", ingredients, 0.5)).kcal).toBeCloseTo(227.05, 6);
  });
});
