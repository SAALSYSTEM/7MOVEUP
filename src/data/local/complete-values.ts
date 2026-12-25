import { notifyDataChanged } from "@/data/events";
import { isBaseFoodId, loadBaseFoods } from "@/data/seed/base-foods";
import { withIngredients } from "@/domain/food";
import { EXTRA_NUTRIENTS, type Food, type FoodPortion, type Nutrition } from "@/domain/types";

import type { MoveUpDatabase } from "./db";

/**
 * Merker in `meta`, bis zu welchem Stand schon ergänzt wurde: 1 = Zucker (1.10.0), 2 = dazu Ballaststoffe, gesättigte
 * Fettsäuren und Salz. Der Name stammt aus 1.10.0. Ein Import löscht ihn, weil die Datei älter sein kann.
 */
export const VALUES_COMPLETED_KEY = "sugarAdded";
const VALUES_COMPLETED = "2";

const COMPARED = ["kcal", "protein", "carbs", "fat", ...EXTRA_NUTRIENTS] as const;
const same = (a: number | undefined, b: number | undefined) => a === undefined || (b !== undefined && Math.abs(a - b) < 1e-6);

/**
 * Alles, was vor diesen Angaben aus der Grunddatenbank eingetragen wurde, bekommt sie einmalig nachgetragen – in der
 * eigenen Liste, in Rezepten und an vorhandenen Tagen. Es wird nur ergänzt, nie geändert: Weicht ein vorhandener Wert
 * von der Grunddatenbank ab (selbst korrigiert), bleibt der Eintrag, wie er ist.
 */
export async function completeValues(db: MoveUpDatabase): Promise<void> {
  if ((await db.meta.get(VALUES_COMPLETED_KEY))?.value === VALUES_COMPLETED) return;
  const fromBase = (food: Food) => isBaseFoodId(food.id) || Boolean(food.ingredients?.some((i) => isBaseFoodId(i.foodId)));
  if ((await db.foods.toArray()).some(fromBase)) {
    const known = new Map<string, Nutrition>((await loadBaseFoods("de")).map((food) => [food.id, food.per100]));
    const complete = <T extends { per100: Nutrition }>(item: T, id: string | undefined): T => {
      const source = id ? known.get(id) : undefined;
      if (!source || !COMPARED.every((key) => same(item.per100[key], source[key]))) return item;
      const per100 = { ...item.per100 };
      for (const key of EXTRA_NUTRIENTS) if (per100[key] === undefined && source[key] !== undefined) per100[key] = source[key];
      return { ...item, per100 };
    };
    await db.transaction("rw", db.foods, db.foodEntries, async () => {
      const next = (await db.foods.toArray()).map((food): Food =>
        food.ingredients
          ? withIngredients(food, food.ingredients.map((ingredient) => complete(ingredient, ingredient.foodId)))
          : complete(food, food.id),
      );
      await db.foods.bulkPut(next);
      // eingetragene Rezepte: gleiche Werte wie das Rezept → auch dessen Angaben
      for (const food of next) known.set(food.id, food.per100);
      await db.foodEntries.toCollection().modify((entry: FoodPortion) => {
        entry.per100 = complete(entry, entry.foodId).per100;
      });
    });
    notifyDataChanged();
  }
  await db.meta.put({ key: VALUES_COMPLETED_KEY, value: VALUES_COMPLETED });
}
