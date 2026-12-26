import { checkPer100, kcalFromMacros, recipeValues } from "@/domain/food";
import type { FoodPortion, Nutrition, RecipeIngredient } from "@/domain/types";

/**
 * „Mit KI schätzen“: Die KI nennt nur Zutaten mit Gramm und Nährwerten je 100 g. Die Summe rechnet immer die App, mit
 * derselben Logik wie bei Rezepten. Diese Datei benutzen App und Server (`worker/`).
 */
export type EstimatedIngredient = { name: string; grams: number; per100: Nutrition };
export type Estimate = { name: string; ingredients: EstimatedIngredient[] };

export const ESTIMATE_PATH = "/api/estimate";
/** höchstens so viele Zeichen Beschreibung bzw. Foto (JPEG als Base64, rund 1,1 MB) */
export const ESTIMATE_LIMITS = { text: 1000, photo: 1_500_000 };

/**
 * off = nicht eingerichtet · code = Freischaltcode falsch · limit = Tagesgrenze erreicht · credit = Guthaben bei Google
 * leer oder Bezahlung nicht eingerichtet · key = Google lehnt den Schlüssel ab · no_food = kein Essen erkannt ·
 * busy = Google gerade nicht erreichbar · rejected = Google lehnt die Anfrage selbst ab · unclear = Antwort nicht brauchbar ·
 * invalid = Anfrage leer oder zu groß
 */
export type EstimateFailure = "off" | "code" | "limit" | "credit" | "key" | "no_food" | "busy" | "rejected" | "unclear" | "invalid";
/** `detail` = genaue Meldung von Google, damit sich ein Fehler ohne Blick ins Protokoll klären lässt */
export type EstimateAnswer = { estimate: Estimate; left: number } | { error: EstimateFailure; detail?: string };
export type EstimateStatus = { left: number; limit: number } | { error: EstimateFailure };

const MAX_INGREDIENTS = 20;
const MAX_GRAMS = 5000;
const KCAL_PER_G_ALCOHOL = 7;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const amount = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined);
const text = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 80) : "");
const round = (value: number) => Math.round(value * 10) / 10;

/** Nährwerte einer Zutat prüfen. Unbekanntes bleibt weg und wird nie zu 0; Unmögliches → `undefined`. */
function readPer100(raw: Record<string, unknown>): Nutrition | undefined {
  const kcal = amount(raw.kcal_per_100g);
  const protein = amount(raw.protein_per_100g);
  const carbs = amount(raw.carbs_per_100g);
  const fat = amount(raw.fat_per_100g);
  if (kcal === undefined || protein === undefined || carbs === undefined || fat === undefined) return undefined;
  const per100: Nutrition = { kcal: Math.round(kcal), protein: round(protein), carbs: round(carbs), fat: round(fat) };
  // Teilmengen, die nicht passen, gelten als nicht bekannt
  const part = (value: unknown, max: number) => {
    const grams = amount(value);
    return grams === undefined || grams > max ? undefined : grams;
  };
  const sugar = part(raw.sugar_per_100g, carbs);
  const saturated = part(raw.saturated_per_100g, fat);
  const fiber = part(raw.fiber_per_100g, 100);
  const salt = part(raw.salt_per_100g, 100);
  if (sugar !== undefined) per100.sugar = Math.min(round(sugar), per100.carbs);
  if (saturated !== undefined) per100.saturated = Math.min(round(saturated), per100.fat);
  if (fiber !== undefined) per100.fiber = round(fiber);
  if (salt !== undefined) per100.salt = Math.round(salt * 100) / 100;

  const problem = checkPer100(per100);
  if (problem === "kcal_too_high" || problem === "macros_too_high") return undefined;
  // Kalorien, die nicht zu den Nährwerten passen (oft für die ganze Menge statt je 100 g), rechnet die App selbst aus
  const expected = kcalFromMacros(per100) + Math.round((part(raw.alcohol_per_100g, 100) ?? 0) * KCAL_PER_G_ALCOHOL);
  if (Math.abs(per100.kcal - expected) > Math.max(25, expected * 0.2)) per100.kcal = expected;
  return per100;
}

/** Antwort der KI prüfen. `undefined` = unbrauchbar, leere Zutatenliste = kein Essen erkannt. */
export function readEstimate(raw: unknown): Estimate | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.ingredients)) return undefined;
  const ingredients: EstimatedIngredient[] = [];
  for (const item of raw.ingredients.slice(0, MAX_INGREDIENTS)) {
    if (!isRecord(item)) return undefined;
    const name = text(item.name);
    const grams = amount(item.grams);
    // 0 g heißt: nicht dabei
    if (grams === 0) continue;
    const per100 = readPer100(item);
    if (!name || grams === undefined || grams > MAX_GRAMS || !per100) return undefined;
    ingredients.push({ name, grams: Math.max(1, Math.round(grams)), per100 });
  }
  return { name: text(raw.name) || text(ingredients.map((i) => i.name).join(", ")), ingredients };
}

/** Geschätzte Zutaten als Rezeptzutaten: Damit gelten dieselben Fenster und dieselbe Rechnung wie im Rezept. */
export function toIngredients(estimate: Estimate, createId: () => string): RecipeIngredient[] {
  return estimate.ingredients.map(({ name, grams, per100 }) => ({ id: createId(), name, base: "g", per100, amount: grams, unit: "base" }));
}

/** Das ganze Gericht ist eine Portion; `share` = wie viel davon gegessen wurde (½ = 0,5). */
export function estimatedPortion(name: string, ingredients: RecipeIngredient[], share: number, foodId?: string): FoodPortion {
  const { base, per100, piece } = recipeValues(ingredients, 1);
  return { ...(foodId ? { foodId } : {}), name, base, per100, piece, amount: share, unit: "piece", estimated: true };
}
