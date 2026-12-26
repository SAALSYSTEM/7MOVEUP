import type { Estimate } from "@/domain/estimate";

/** Beispielantwort für Vorschau-Versionen: Dort gibt es keinen Google-Schlüssel (siehe `KI_TEST` in wrangler.jsonc). */
export const SAMPLE: Estimate = {
  name: "Rinderbraten mit Kartoffeln und Rotkohl",
  ingredients: [
    { name: "Rinderbraten", grams: 200, per100: { kcal: 190, protein: 29, carbs: 0, fat: 8, saturated: 3.2, sugar: 0, fiber: 0, salt: 0.6 } },
    { name: "Kartoffeln, gekocht", grams: 180, per100: { kcal: 73, protein: 2, carbs: 14.8, fat: 0.1, sugar: 0.8, saturated: 0, fiber: 1.7, salt: 0.01 } },
    { name: "Rotkohl mit Apfel", grams: 120, per100: { kcal: 62, protein: 1.2, carbs: 9.6, fat: 1.6, sugar: 8.4, saturated: 0.5, fiber: 2.3, salt: 0.7 } },
    { name: "Bratensoße", grams: 60, per100: { kcal: 58, protein: 1.7, carbs: 4.5, fat: 3.6, sugar: 1.2, saturated: 1.5, fiber: 0.3, salt: 1.1 } },
    { name: "Butter", grams: 10, per100: { kcal: 741, protein: 0.7, carbs: 0.6, fat: 82, saturated: 53, sugar: 0.6, fiber: 0, salt: 0.02 } },
  ],
};
