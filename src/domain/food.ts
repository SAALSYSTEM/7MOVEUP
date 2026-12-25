import {
  EXTRA_NUTRIENTS,
  MEALS,
  type ExtraNutrient,
  type Food,
  type FoodEntry,
  type FoodGoal,
  type FoodPortion,
  type Macros,
  type Meal,
  type Nutrition,
  type Piece,
  type RecipeIngredient,
} from "./types";

/**
 * Rechenregeln für Essen – ohne Speicher und ohne Texte.
 * Energie je Gramm: Eiweiß und Kohlenhydrate 4 kcal, Fett 9 kcal, Ballaststoffe 2 kcal (Lebensmittel-Informationsverordnung).
 */
const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9, fiber: 2 } as const;

export const EMPTY_NUTRITION: Nutrition = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

function scale(n: Nutrition, factor: number): Nutrition {
  const scaled: Nutrition = { kcal: n.kcal * factor, protein: n.protein * factor, carbs: n.carbs * factor, fat: n.fat * factor };
  for (const key of EXTRA_NUTRIENTS) {
    const value = n[key];
    if (value !== undefined) scaled[key] = value * factor;
  }
  return scaled;
}

/** Summe; Zucker, Ballaststoffe & Co. nur, wenn sie bei allen Teilen bekannt sind */
export function sumNutrition(list: Nutrition[]): Nutrition {
  const add = (key: keyof Nutrition) => list.reduce((sum, n) => sum + (n[key] ?? 0), 0);
  const sum: Nutrition = { kcal: add("kcal"), protein: add("protein"), carbs: add("carbs"), fat: add("fat") };
  for (const key of EXTRA_NUTRIENTS) if (list.every((n) => n[key] !== undefined)) sum[key] = add(key);
  return sum;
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

/** `complete: false` = bei mindestens einem Eintrag unbekannt, `grams` ist dann das Minimum. */
export type DayExtras = Record<ExtraNutrient, { grams: number; complete: boolean }>;

/** Zucker, gesättigte Fettsäuren, Ballaststoffe und Salz eines Tages */
export function extrasOf(portions: FoodPortion[]): DayExtras {
  const list = portions.map(portionNutrition);
  const of = (key: ExtraNutrient) => {
    const known = list.map((n) => n[key]).filter((value) => value !== undefined);
    return { grams: known.reduce((sum, value) => sum + value, 0), complete: known.length === list.length };
  };
  return { sugar: of("sugar"), saturated: of("saturated"), fiber: of("fiber"), salt: of("salt") };
}

/** „Skyr Natur, ja!“ – die Marke fehlt, wenn sie schon im Namen steckt */
export function foodLabel({ name, brand }: Pick<Food, "name" | "brand">): string {
  return brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name}, ${brand}` : name;
}

// ------------------------------------------------------------------ Mengen

/** Vorschlag für die Menge: zuletzt benutzte, sonst 1 Stück/Portion, sonst 100 g */
export function usualAmount(food: Pick<Food, "piece" | "lastAmount">): Pick<FoodPortion, "amount" | "unit"> {
  if (food.lastAmount && (food.lastAmount.unit === "base" || food.piece)) return food.lastAmount;
  return food.piece ? { amount: 1, unit: "piece" } : { amount: 100, unit: "base" };
}

export function toPortion(food: Pick<Food, "id" | "name" | "brand" | "base" | "per100" | "piece" | "lastAmount">): FoodPortion {
  return { foodId: food.id, name: foodLabel(food), base: food.base, per100: food.per100, piece: food.piece, ...usualAmount(food) };
}

/** Dieselbe Menge in der anderen Einheit: 15 g sind bei 30 g je Portion eine halbe. Gerundet wird nur, was niemand sieht. */
export function amountIn(unit: FoodPortion["unit"], p: Pick<FoodPortion, "amount" | "unit" | "piece">): number {
  const weight = portionWeight(p);
  return unit === "piece" && p.piece ? Math.round((weight / p.piece.weight) * 1e6) / 1e6 : Math.round(weight * 100) / 100;
}

/**
 * Nächster glatter Wert für die Plus-/Minus-Knöpfe, auch wenn die Menge gerade krumm ist:
 * Stücke ¼ · ½ · 1 · 2 · 3 …, Gramm je nach Menge in 1er-, 5er- oder 10er-Schritten.
 */
export function nextAmount(unit: FoodPortion["unit"], current: number, direction: 1 | -1): number {
  const amount = Math.round(current * 100) / 100;
  const up = direction > 0;
  if (unit === "piece") {
    if (up) return amount < 0.25 ? 0.25 : amount < 0.5 ? 0.5 : Math.floor(amount) + 1;
    return amount > 1 ? Math.ceil(amount) - 1 : amount > 0.5 ? 0.5 : 0.25;
  }
  const step = amount < 10 ? 1 : amount < 100 ? 5 : 10;
  return up ? (Math.floor(amount / step) + 1) * step : Math.max(1, (Math.ceil(amount / step) - 1) * step);
}

export function samePiece(a?: Piece, b?: Piece): boolean {
  return a?.kind === b?.kind && a?.weight === b?.weight;
}

// ------------------------------------------------------------------ Rezepte

/** Gewicht aller Zutaten zusammen in g (Flüssiges zählt 1 ml = 1 g) */
export function rawWeight(ingredients: FoodPortion[]): number {
  return ingredients.reduce((sum, i) => sum + portionWeight(i), 0);
}

/**
 * Aus den Zutaten berechnet: Werte je 100 g und Gewicht einer Portion. Nur mit mindestens einer Zutat aufrufen.
 * Beim Kochen geht Wasser verloren (Braten) oder kommt dazu (Nudeln), die Nährwerte bleiben: `cookedWeight` ändert
 * deshalb nur, worauf sie sich verteilen. Eine Portion hat mit und ohne Angabe dieselben Kalorien.
 */
export function recipeValues(
  ingredients: FoodPortion[],
  portions: number,
  cookedWeight?: number,
): Pick<Food, "base" | "per100" | "piece" | "portions" | "cookedWeight"> {
  const weight = cookedWeight ?? rawWeight(ingredients);
  const total = sumNutrition(ingredients.map(portionNutrition));
  return {
    base: "g",
    per100: weight > 0 ? scale(total, 100 / weight) : EMPTY_NUTRITION,
    piece: { kind: "portion", weight: weight / portions },
    portions,
    cookedWeight,
  };
}

/** Rezept mit anderen Zutaten, die Werte neu berechnet */
export function withIngredients(recipe: Food, ingredients: RecipeIngredient[]): Food {
  return { ...recipe, ingredients, ...recipeValues(ingredients, recipe.portions ?? 1, recipe.cookedWeight) };
}

/** Gleiche Menge, aktuelle Werte des Lebensmittels. Gibt es kein Stückgewicht mehr, bleibt das Gewicht gleich. */
export function withFoodValues<T extends FoodPortion>(portion: T, food: Food): T {
  const next = { ...portion, name: foodLabel(food), base: food.base, per100: food.per100, piece: food.piece };
  return portion.unit === "piece" && !food.piece ? { ...next, amount: portionWeight(portion), unit: "base" } : next;
}

/**
 * Übernimmt geänderte Werte eines Lebensmittels in ein Rezept. `undefined` = Zutat kommt nicht vor.
 * `before` = das Lebensmittel bisher: Weicht das Stückgewicht im Rezept davon ab, wurde es dort angepasst und bleibt.
 */
export function updateIngredient(recipe: Food, food: Food, before?: Food): Food | undefined {
  if (!recipe.ingredients?.some((i) => i.foodId === food.id)) return undefined;
  return withIngredients(
    recipe,
    recipe.ingredients.map((i) => {
      if (i.foodId !== food.id) return i;
      const adjusted = i.piece && !samePiece(i.piece, before?.piece);
      return withFoodValues(i, adjusted ? { ...food, piece: i.piece } : food);
    }),
  );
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

/** So viele Gläser zeigt die App höchstens, auch wenn in einer Backup-Datei unmöglich viel Wasser steht */
const MAX_GLASSES = 100;

/** Trinkziel und Glasgröße; ohne eigene Angabe 2 Liter und 250 ml. Es gelten dieselben Grenzen wie beim Einstellen. */
export function waterGoal(goal?: Pick<FoodGoal, "waterMl" | "glassMl">): { waterMl: number; glassMl: number } {
  const within = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));
  return { waterMl: within(goal?.waterMl ?? 2000, WATER_LIMITS.waterMl), glassMl: within(goal?.glassMl ?? 250, WATER_LIMITS.glassMl) };
}

/**
 * Füllstand je Glas (0 bis 1). Es sind so viele Gläser, wie das Ziel braucht; ist es erreicht, steht immer noch
 * ein leeres bereit. Gespeichert werden ml – nach einem Wechsel der Glasgröße kann ein Glas deshalb halb voll sein.
 */
export function waterGlasses(ml: number, { waterMl, glassMl }: { waterMl: number; glassMl: number }): number[] {
  const count = Math.min(MAX_GLASSES, Math.max(Math.ceil(waterMl / glassMl), Math.floor(ml / glassMl) + 1));
  return Array.from({ length: count }, (_, index) => Math.min(1, Math.max(0, ml / glassMl - index)));
}

/** Antippen füllt bis zu diesem Glas; ein volles Glas wird geleert, ebenso alle danach. */
export function tapGlass(ml: number, index: number, glassMl: number): number {
  const full = ml >= (index + 1) * glassMl;
  return full ? index * glassMl : (index + 1) * glassMl;
}

// ------------------------------------------------------------------ Eingaben prüfen

export type FoodValueProblem = "kcal_too_high" | "macros_too_high" | "sugar_too_high" | "saturated_too_high" | "over_100" | "kcal_mismatch";

/**
 * Tippfehler bei selbst eingetragenen Werten erkennen. Unmögliches wird abgelehnt (reines Fett hat 900 kcal, Zucker ist
 * ein Teil der Kohlenhydrate), `kcal_mismatch` ist nur ein Hinweis: Alkohol darf abweichen.
 */
export function checkPer100(n: Nutrition): FoodValueProblem | undefined {
  if (n.kcal > 900) return "kcal_too_high";
  // etwas Luft: Angaben auf Packungen sind einzeln gerundet
  if (n.protein + n.carbs + n.fat > 101) return "macros_too_high";
  if (n.sugar !== undefined && n.sugar > n.carbs) return "sugar_too_high";
  if (n.saturated !== undefined && n.saturated > n.fat) return "saturated_too_high";
  if (Math.max(n.fiber ?? 0, n.salt ?? 0) > 100) return "over_100";
  const expected = kcalFromMacros(n);
  return Math.abs(n.kcal - expected) > Math.max(25, expected * 0.2) ? "kcal_mismatch" : undefined;
}

export function kcalFromMacros(n: Macros & Pick<Nutrition, "fiber">): number {
  return Math.round(n.protein * KCAL_PER_G.protein + n.carbs * KCAL_PER_G.carbs + n.fat * KCAL_PER_G.fat + (n.fiber ?? 0) * KCAL_PER_G.fiber);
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
