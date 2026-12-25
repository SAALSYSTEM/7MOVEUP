import { MEALS, type Food, type FoodEntry, type FoodGoal, type FoodPortion, type Macros, type Meal, type Nutrition } from "./types";

/**
 * Rechenregeln für Essen – ohne Speicher und ohne Texte.
 * Energie je Gramm: Eiweiß und Kohlenhydrate 4 kcal, Fett 9 kcal (Lebensmittel-Informationsverordnung).
 */
const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export const EMPTY_NUTRITION: Nutrition = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

function scale(n: Nutrition, factor: number): Nutrition {
  const scaled = { kcal: n.kcal * factor, protein: n.protein * factor, carbs: n.carbs * factor, fat: n.fat * factor };
  return n.sugar === undefined ? scaled : { ...scaled, sugar: n.sugar * factor };
}

/** Summe; Zucker nur, wenn er bei allen Teilen bekannt ist */
export function sumNutrition(list: Nutrition[]): Nutrition {
  const sum = list.reduce(
    (acc, n) => ({ kcal: acc.kcal + n.kcal, protein: acc.protein + n.protein, carbs: acc.carbs + n.carbs, fat: acc.fat + n.fat }),
    EMPTY_NUTRITION,
  );
  return list.some((n) => n.sugar === undefined) ? sum : { ...sum, sugar: list.reduce((acc, n) => acc + (n.sugar ?? 0), 0) };
}

/** Gewicht der Menge in g bzw. ml */
export function portionWeight(p: Pick<FoodPortion, "amount" | "unit" | "piece">): number {
  return p.unit === "piece" ? p.amount * (p.piece?.weight ?? 0) : p.amount;
}

export function portionNutrition(p: FoodPortion): Nutrition {
  return scale(p.per100, portionWeight(p) / 100);
}

/** Summe für die Anzeige: Kalorien je Zeile gerundet, damit die sichtbaren Zahlen zusammen genau die Summe ergeben. */
export function totalOf(portions: FoodPortion[]): Nutrition {
  return sumNutrition(
    portions.map((p) => {
      const n = portionNutrition(p);
      return { ...n, kcal: Math.round(n.kcal) };
    }),
  );
}

/** Zucker eines Tages. `complete: false` = bei mindestens einem Eintrag unbekannt, `grams` ist dann das Minimum. */
export function sugarOf(portions: FoodPortion[]): { grams: number; complete: boolean } {
  const known = portions.map((p) => portionNutrition(p).sugar).filter((value) => value !== undefined);
  return { grams: known.reduce((sum, value) => sum + value, 0), complete: known.length === portions.length };
}

// ------------------------------------------------------------------ Mengen

/** Vorschlag für die Menge: zuletzt benutzte, sonst 1 Stück/Portion, sonst 100 g */
export function usualAmount(food: Pick<Food, "piece" | "lastAmount">): Pick<FoodPortion, "amount" | "unit"> {
  if (food.lastAmount && (food.lastAmount.unit === "base" || food.piece)) return food.lastAmount;
  return food.piece ? { amount: 1, unit: "piece" } : { amount: 100, unit: "base" };
}

export function toPortion(food: Pick<Food, "id" | "name" | "base" | "per100" | "piece" | "lastAmount">): FoodPortion {
  return { foodId: food.id, name: food.name, base: food.base, per100: food.per100, piece: food.piece, ...usualAmount(food) };
}

/** Schrittweite der Plus-/Minus-Knöpfe */
export function amountStep(unit: FoodPortion["unit"], amount: number): number {
  if (unit === "piece") return amount < 1 ? 0.5 : 1;
  if (amount < 10) return 1;
  return amount < 100 ? 5 : 10;
}

// ------------------------------------------------------------------ Rezepte

/** Aus den Zutaten berechnet: Werte je 100 g und Gewicht einer Portion. Nur mit mindestens einer Zutat aufrufen. */
export function recipeValues(ingredients: FoodPortion[], portions: number): Pick<Food, "base" | "per100" | "piece" | "portions"> {
  const weight = ingredients.reduce((sum, i) => sum + portionWeight(i), 0);
  const total = sumNutrition(ingredients.map(portionNutrition));
  return {
    base: "g",
    per100: weight > 0 ? scale(total, 100 / weight) : EMPTY_NUTRITION,
    piece: { kind: "portion", weight: weight / portions },
    portions,
  };
}

/** Gleiche Menge, aktuelle Werte des Lebensmittels. Gibt es kein Stückgewicht mehr, bleibt das Gewicht gleich. */
export function withFoodValues<T extends FoodPortion>(portion: T, food: Food): T {
  const next = { ...portion, name: food.name, base: food.base, per100: food.per100, piece: food.piece };
  return portion.unit === "piece" && !food.piece ? { ...next, amount: portionWeight(portion), unit: "base" } : next;
}

/** Übernimmt geänderte Werte eines Lebensmittels in ein Rezept. `undefined` = Zutat kommt nicht vor. */
export function updateIngredient(recipe: Food, food: Food): Food | undefined {
  if (!recipe.ingredients?.some((i) => i.foodId === food.id)) return undefined;
  const ingredients = recipe.ingredients.map((i) => (i.foodId === food.id ? withFoodValues(i, food) : i));
  return { ...recipe, ingredients, ...recipeValues(ingredients, recipe.portions ?? 1) };
}

// ------------------------------------------------------------------ Ziel

export const GOAL_LIMITS = {
  kcal: { min: 1200, max: 5000, step: 50 },
  proteinG: { min: 40, max: 300, step: 5 },
  fatPercent: { min: 20, max: 50, step: 1 },
} as const;

export const DEFAULT_GOAL: Pick<FoodGoal, "kcal" | "proteinG" | "fatPercent"> = { kcal: 2000, proteinG: 100, fatPercent: 30 };

export type GoalMacros = {
  /** Gramm pro Tag */
  grams: Macros;
  /** Anteile an den Kalorien, ergeben zusammen immer 100 */
  percent: Macros;
  /** false: Eiweiß und Fett brauchen zusammen schon mehr als alle Kalorien */
  possible: boolean;
};

/** Eiweiß und Fett sind vorgegeben, die Kohlenhydrate füllen den Rest auf. */
export function goalMacros(goal: Pick<FoodGoal, "kcal" | "proteinG" | "fatPercent">): GoalMacros {
  const fatKcal = (goal.kcal * goal.fatPercent) / 100;
  const rest = goal.kcal - goal.proteinG * KCAL_PER_G.protein - fatKcal;
  const proteinPercent = Math.round(((goal.proteinG * KCAL_PER_G.protein) / goal.kcal) * 100);
  return {
    grams: { protein: goal.proteinG, carbs: Math.max(0, Math.round(rest / KCAL_PER_G.carbs)), fat: Math.round(fatKcal / KCAL_PER_G.fat) },
    percent: { protein: proteinPercent, carbs: Math.max(0, 100 - proteinPercent - goal.fatPercent), fat: goal.fatPercent },
    possible: rest >= 0,
  };
}

/** Breiten des Tagesbalkens in Prozent des Kalorienziels: so voll wie gegessen, aufgeteilt nach Herkunft der Energie. */
export function dayBar(total: Nutrition, goalKcal: number): Macros {
  const energy = { protein: total.protein * KCAL_PER_G.protein, carbs: total.carbs * KCAL_PER_G.carbs, fat: total.fat * KCAL_PER_G.fat };
  const sum = energy.protein + energy.carbs + energy.fat;
  if (sum <= 0) return { protein: 0, carbs: 0, fat: 0 };
  const filled = Math.min(100, (total.kcal / goalKcal) * 100);
  return { protein: (energy.protein / sum) * filled, carbs: (energy.carbs / sum) * filled, fat: (energy.fat / sum) * filled };
}

// ------------------------------------------------------------------ Wasser

export const WATER_LIMITS = {
  waterMl: { min: 500, max: 5000, step: 250 },
  glassMl: { min: 100, max: 1000, step: 50 },
} as const;

/** Trinkziel und Glasgröße; ohne eigene Angabe 2 Liter und 250 ml */
export function waterGoal(goal?: Pick<FoodGoal, "waterMl" | "glassMl">): { waterMl: number; glassMl: number } {
  return { waterMl: goal?.waterMl ?? 2000, glassMl: goal?.glassMl ?? 250 };
}

/**
 * Füllstand je Glas (0 bis 1). Es sind so viele Gläser, wie das Ziel braucht; ist es erreicht, steht immer noch
 * ein leeres bereit. Gespeichert werden ml – nach einem Wechsel der Glasgröße kann ein Glas deshalb halb voll sein.
 */
export function waterGlasses(ml: number, { waterMl, glassMl }: { waterMl: number; glassMl: number }): number[] {
  const count = Math.max(Math.ceil(waterMl / glassMl), Math.floor(ml / glassMl) + 1);
  return Array.from({ length: count }, (_, index) => Math.min(1, Math.max(0, ml / glassMl - index)));
}

/** Antippen füllt bis zu diesem Glas; ein volles Glas wird geleert, ebenso alle danach. */
export function tapGlass(ml: number, index: number, glassMl: number): number {
  const full = ml >= (index + 1) * glassMl;
  return full ? index * glassMl : (index + 1) * glassMl;
}

// ------------------------------------------------------------------ Eingaben prüfen

export type FoodValueProblem = "kcal_too_high" | "macros_too_high" | "sugar_too_high" | "kcal_mismatch";

/**
 * Tippfehler bei selbst eingetragenen Werten erkennen. Die ersten drei sind unmöglich (reines Fett hat 900 kcal,
 * Zucker ist ein Teil der Kohlenhydrate), `kcal_mismatch` ist nur ein Hinweis: Alkohol und Ballaststoffe dürfen abweichen.
 */
export function checkPer100(n: Nutrition): FoodValueProblem | undefined {
  if (n.kcal > 900) return "kcal_too_high";
  // etwas Luft: Angaben auf Packungen sind einzeln gerundet
  if (n.protein + n.carbs + n.fat > 101) return "macros_too_high";
  if (n.sugar !== undefined && n.sugar > n.carbs) return "sugar_too_high";
  const expected = kcalFromMacros(n);
  return Math.abs(n.kcal - expected) > Math.max(25, expected * 0.2) ? "kcal_mismatch" : undefined;
}

export function kcalFromMacros(n: Macros): number {
  return Math.round(n.protein * KCAL_PER_G.protein + n.carbs * KCAL_PER_G.carbs + n.fat * KCAL_PER_G.fat);
}

// ------------------------------------------------------------------ „Wie gestern“

export type MealSuggestion = { meal: Meal; date: string; entries: FoodEntry[] };

/**
 * Höchstens ein Vorschlag, passend zum Tagesverlauf: die nächste offene Hauptmahlzeit nach der letzten eingetragenen,
 * mit dem, was es dort zuletzt gab. `entries` = Einträge der Tage davor und des Tages selbst.
 */
export function suggestMeal(date: string, entries: FoodEntry[]): MealSuggestion | undefined {
  const main = MEALS.filter((meal) => meal !== "snacks");
  const today = entries.filter((e) => e.date === date);
  const lastFilled = main.findLastIndex((meal) => today.some((e) => e.meal === meal));
  const meal = main[lastFilled + 1];
  if (!meal) return undefined;
  const earlier = entries.filter((e) => e.meal === meal && e.date < date);
  const lastDate = earlier.reduce((max, e) => (e.date > max ? e.date : max), "");
  return lastDate ? { meal, date: lastDate, entries: earlier.filter((e) => e.date === lastDate) } : undefined;
}
