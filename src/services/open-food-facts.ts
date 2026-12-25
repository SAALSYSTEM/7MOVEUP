import { checkPer100 } from "@/domain/food";
import type { Food, FoodDraft, Language, Nutrition } from "@/domain/types";

/**
 * Open Food Facts: freie Produktdatenbank, gepflegt von Freiwilligen, Lizenz ODbL – die Quelle steht deshalb in der App.
 * Gefragt wird nur nach Barcodes, die auf diesem Gerät noch unbekannt sind, und geschickt wird nur die Nummer. Eigene
 * Eingaben und Korrekturen gehen nie dorthin. Bitte der Betreiber: App nennen, höchstens 15 Abfragen pro Minute.
 *
 * Schnittstelle v2, obwohl es v3 gibt: Ihr Aufbau ist eingefroren, v3 ändert sich noch.
 */
const API_URL = "https://world.openfoodfacts.org/api/v2/product/";
const APP = `7MOVEUP/${__APP_VERSION__} (https://github.com/SAALSYSTEM/7moveup)`;
const TIMEOUT_MS = 8000;
const KJ_PER_KCAL = 4.184;

type RawProduct = Record<string, unknown> & { nutriments?: Record<string, unknown> };

/** Vollständig genug zum Übernehmen */
export type Product = FoodDraft & Required<Pick<Food, "name" | "base" | "per100" | "barcodes">>;

export type Lookup =
  /** `doubtful` = Kalorien und Nährwerte passen nicht zusammen */
  | { status: "found"; product: Product; doubtful: boolean }
  /** bekannt, aber ohne Namen oder ohne alle Pflichtwerte */
  | { status: "incomplete"; product: FoodDraft }
  | { status: "unknown" }
  /** kein Internet, Zeitüberschreitung oder Server überlastet */
  | { status: "unreachable" };

function toNumber(value: unknown): number | undefined {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) && number >= 0 ? number : undefined;
}

const ENTITIES: Record<string, string> = { "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">", "&amp;": "&" };

function toText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const plain = value.replace(/&(quot|#39|lt|gt|amp);/g, (entity) => ENTITIES[entity]);
  return plain.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/** Übersetzt eine Antwort. Was fehlt, bleibt unbekannt und wird nie zu 0. */
export function readProduct(raw: RawProduct, code: string, language: Language): Lookup {
  // „_100g“ = je 100 g bzw. 100 ml der gekauften Ware (Werte für Zubereitetes stehen in eigenen Feldern)
  const per100 = (key: string, decimals = 2) => {
    const value = toNumber(raw.nutriments?.[`${key}_100g`]);
    return value === undefined ? undefined : Math.round(value * 10 ** decimals) / 10 ** decimals;
  };
  const kj = per100("energy-kj") ?? per100("energy");
  const known = Object.entries({
    kcal: per100("energy-kcal", 0) ?? (kj === undefined ? undefined : Math.round(kj / KJ_PER_KCAL)),
    protein: per100("proteins"),
    carbs: per100("carbohydrates"),
    fat: per100("fat"),
    sugar: per100("sugars"),
    saturated: per100("saturated-fat"),
    fiber: per100("fiber"),
    salt: per100("salt"),
  }).filter(([, value]) => value !== undefined);
  const nutrition: Partial<Nutrition> = Object.fromEntries(known);

  const packWeight = toNumber(raw.product_quantity) || undefined;
  const unit = raw.product_quantity_unit ?? (/\d\s*(ml|cl|dl|l)\b/i.test(toText(raw.quantity, 40)) ? "ml" : "g");
  const serving = toNumber(raw.serving_quantity);
  const product: FoodDraft = {
    origin: "openfoodfacts",
    name: toText(raw[`product_name_${language}`], 80) || toText(raw.product_name, 80),
    brand: toText(raw.brands, 80).split(",")[0].trim() || undefined,
    barcodes: [{ code, packWeight }],
    base: unit === "ml" || raw.nutrition_data_per === "100ml" ? "ml" : "g",
    per100: nutrition,
    // „100 g“ wäre keine Hilfe, eine ganze Packung steht schon beim Barcode
    piece: serving && serving !== 100 && serving < (packWeight ?? 1000) ? { kind: "portion", weight: serving } : undefined,
  };

  if (!product.name && known.length === 0) return { status: "unknown" };
  const { kcal, protein, carbs, fat } = nutrition;
  if (!product.name || kcal === undefined || protein === undefined || carbs === undefined || fat === undefined) return { status: "incomplete", product };
  // kJ und kcal stehen beide auf der Packung – weichen sie voneinander ab, hat sich jemand vertippt
  const energyFits = kj === undefined || Math.abs(kcal * KJ_PER_KCAL - kj) <= Math.max(20, kj * 0.05);
  return { status: "found", product: product as Product, doubtful: !energyFits || checkPer100(nutrition as Nutrition) !== undefined };
}

export async function lookUpProduct(code: string, language: Language): Promise<Lookup> {
  const fields = `product_name,product_name_${language},brands,quantity,product_quantity,product_quantity_unit,serving_quantity,nutrition_data_per,nutriments`;
  const url = `${API_URL}${code}.json?fields=${fields}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const { signal } = controller;
    // Browser dürfen keinen „User-Agent“ setzen, dafür gibt es dort dieses Feld. Scheitert es daran, dann einmal ohne.
    const response = await fetch(url, { headers: { "X-User-Agent": APP }, signal }).catch(() => fetch(url, { signal }));
    const body = (await response.json()) as { status?: unknown; product?: RawProduct };
    if (body.status === 1 && body.product) return readProduct(body.product, code, language);
    return { status: body.status === 0 ? "unknown" : "unreachable" };
  } catch {
    return { status: "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}
