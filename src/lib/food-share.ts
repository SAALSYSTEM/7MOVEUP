import { z } from "zod";

import { nutritionSchema, pieceSchema } from "@/data/backup";
import type { FoodInput } from "@/data/repositories";
import { foodLabel, portionNutrition, recipeValues, totalOf } from "@/domain/food";
import type { Food, FoodPortion, Language, Piece } from "@/domain/types";
import { PIECE_KINDS } from "@/domain/types";
import type { Translate } from "@/i18n";
import { createId } from "@/lib/id";

import { amountText, formatAmount } from "./food-format";

/**
 * Rezepte und Lebensmittel als normale Nachricht teilen (WhatsApp, Mail …): oben lesbar für alle, unten ein kurzer
 * Code zum Übernehmen in 7MOVEUP. Alles steckt in der Nachricht selbst – kein Server, kein Konto.
 */
const CODE = /\[7MU1:([A-Za-z0-9+/=\s]+)\]/;

// Kurzform, damit der Code in der Nachricht klein bleibt
const compactItem = z.tuple([
  z.string().trim().min(1).max(200),
  z.enum(["g", "ml"]),
  // kcal, Eiweiß, Kohlenhydrate, Fett je 100 g/ml – und Zucker, wenn bekannt
  z.tuple([z.number(), z.number(), z.number(), z.number(), z.number().optional()]),
  // Zähleinheit und Gewicht
  z.tuple([z.enum(PIECE_KINDS), z.number()]).nullable(),
]);
/** gesättigte Fettsäuren, Ballaststoffe, Salz je 100 g/ml; null = nicht bekannt */
const compactExtras = z.tuple([z.number().nullable(), z.number().nullable(), z.number().nullable()]);
const compactFood = z.object({
  i: compactItem,
  /** Rezept: Portionen und Zutaten mit Menge (Einheit p = Stück, b = g/ml) */
  r: z.tuple([z.number().positive(), z.array(z.tuple([compactItem, z.number().nonnegative(), z.enum(["p", "b"])])).min(1)]).optional(),
  // eigene Schlüssel statt weiterer Stellen oben: 1.10.0 überliest sie und kann die Nachricht trotzdem übernehmen
  /** erst das Lebensmittel bzw. Rezept selbst, dann die Zutaten der Reihe nach */
  x: z.array(compactExtras).optional(),
  /** Rezept: Gewicht nach dem Kochen in g */
  w: z.number().positive().optional(),
  /** Lebensmittel: Marke, Barcodes mit Packungsgröße, 1 = Nährwerte von Open Food Facts */
  b: z.string().trim().min(1).max(80).optional(),
  c: z.array(z.tuple([z.string().regex(/^(\d{8}|\d{13})$/), z.number().positive().nullable()])).max(20).optional(),
  o: z.literal(1).optional(),
});
type CompactItem = z.infer<typeof compactItem>;
type CompactExtras = z.infer<typeof compactExtras>;

const round = (n: number, decimals = 1) => Math.round(n * 10 ** decimals) / 10 ** decimals;

function pack(f: Pick<FoodPortion, "name" | "base" | "per100" | "piece">): CompactItem {
  const { kcal, protein, carbs, fat, sugar } = f.per100;
  const values: CompactItem[2] = [round(kcal), round(protein), round(carbs), round(fat)];
  if (sugar !== undefined) values.push(round(sugar));
  return [f.name, f.base, values, f.piece ? [f.piece.kind, round(f.piece.weight)] : null];
}

function packExtras({ per100: { saturated, fiber, salt } }: Pick<FoodPortion, "per100">): CompactExtras {
  const value = (n: number | undefined, decimals: number) => (n === undefined ? null : round(n, decimals));
  return [value(saturated, 1), value(fiber, 1), value(salt, 2)];
}

function unpack([name, base, [kcal, protein, carbs, fat, sugar], piece]: CompactItem, [saturated, fiber, salt]: CompactExtras = [null, null, null]) {
  const extras = Object.entries({ sugar, saturated, fiber, salt }).filter(([, value]) => typeof value === "number");
  return {
    name,
    base,
    per100: nutritionSchema.parse({ kcal, protein, carbs, fat, ...Object.fromEntries(extras) }),
    piece: piece ? (pieceSchema.parse({ kind: piece[0], weight: piece[1] }) as Piece) : undefined,
  };
}

function encode(food: Food): string {
  const data: z.infer<typeof compactFood> = { i: pack(food), x: [packExtras(food)] };
  if (food.kind === "recipe" && food.ingredients) {
    data.r = [food.portions ?? 1, food.ingredients.map((i) => [pack(i), i.amount, i.unit === "piece" ? "p" : "b"])];
    data.x = [packExtras(food), ...food.ingredients.map(packExtras)];
    data.w = food.cookedWeight;
  } else {
    data.b = food.brand;
    data.c = food.barcodes?.map(({ code, packWeight }) => [code, packWeight ?? null]);
    data.o = food.origin && 1;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return `[7MU1:${btoa(String.fromCharCode(...bytes))}]`;
}

/** Liest ein Rezept oder Lebensmittel aus einer Nachricht. `undefined` = nichts Brauchbares gefunden. */
export function readShared(text: string): FoodInput | undefined {
  const code = CODE.exec(text)?.[1].replace(/\s/g, "");
  if (!code) return undefined;
  try {
    const bytes = Uint8Array.from(atob(code), (c) => c.charCodeAt(0));
    const data = compactFood.parse(JSON.parse(new TextDecoder().decode(bytes)));
    const item = unpack(data.i, data.x?.[0]);
    if (!data.r) {
      const barcodes = data.c?.map(([code, packWeight]) => ({ code, packWeight: packWeight ?? undefined }));
      return { ...item, kind: "food", source: "own", brand: data.b, barcodes, origin: data.o && "openfoodfacts" };
    }
    const [portions, list] = data.r;
    const ingredients = list.map(([i, amount, unit], index) => {
      const values = unpack(i, data.x?.[index + 1]);
      return { ...values, id: createId(), amount, unit: unit === "p" && values.piece ? ("piece" as const) : ("base" as const) };
    });
    return { kind: "recipe", source: "own", name: item.name, ingredients, ...recipeValues(ingredients, portions, data.w) };
  } catch {
    return undefined;
  }
}

/** Die Nachricht zum Verschicken */
export function shareMessage(food: Food, t: Translate, language: Language): string {
  const recipe = food.kind === "recipe" && food.ingredients;
  const values = recipe ? totalOf([{ ...food, amount: 1, unit: "piece" }]) : portionNutrition({ ...food, amount: 100, unit: "base" });
  const macros = [
    `${formatAmount(values.kcal, language)} kcal`,
    `${formatAmount(values.protein, language)} g ${t("food.protein")}`,
    `${formatAmount(values.carbs, language)} g ${t("food.carbs")}${values.sugar === undefined ? "" : ` (${t("food.sugarOfCarbs", { value: formatAmount(values.sugar, language) })})`}`,
    `${formatAmount(values.fat, language)} g ${t("food.fat")}`,
  ].join(", ");
  const per = recipe ? `1 ${t("food.piece.portion.one")}` : `100 ${food.base}`;
  const lines = recipe ? ["", ...recipe.map((i) => `${amountText(t, language, i)} ${i.name}`)] : [];
  const portions = food.portions ?? 1;
  if (recipe && portions !== 1) lines.push("", t("food.yields.other", { count: formatAmount(portions, language, 1) }));
  return [foodLabel(food), `${per}: ${macros}`, ...lines, "", t("food.shareHow"), encode(food)].join("\n");
}
