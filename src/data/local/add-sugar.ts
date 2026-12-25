import { notifyDataChanged } from "@/data/events";
import { isBaseFoodId, loadBaseFoods } from "@/data/seed/base-foods";
import { recipeValues } from "@/domain/food";
import type { Food, FoodPortion, Nutrition } from "@/domain/types";

import type { MoveUpDatabase } from "./db";

/** Merker in `meta`: schon erledigt. Ein Import löscht ihn, weil die Datei noch ohne Zucker sein kann. */
export const SUGAR_ADDED_KEY = "sugarAdded";

const COMPARED = ["kcal", "protein", "carbs", "fat"] as const;

/**
 * Zucker gibt es erst seit 1.10. Alles, was vorher aus der Grunddatenbank eingetragen wurde, bekommt ihn einmalig
 * nachgetragen – in der eigenen Liste, in Rezepten und an vorhandenen Tagen. Es wird nur ergänzt, nie geändert:
 * Weichen die übrigen Werte von der Grunddatenbank ab (selbst korrigiert), bleibt der Eintrag, wie er ist.
 */
export async function addMissingSugar(db: MoveUpDatabase): Promise<void> {
  if (await db.meta.get(SUGAR_ADDED_KEY)) return;
  const fromBase = (food: Food) => isBaseFoodId(food.id) || Boolean(food.ingredients?.some((i) => isBaseFoodId(i.foodId)));
  if ((await db.foods.toArray()).some(fromBase)) {
    const known = new Map<string, Nutrition>((await loadBaseFoods("de")).map((food) => [food.id, food.per100]));
    const withSugar = <T extends { per100: Nutrition }>(item: T, id: string | undefined): T => {
      const source = id ? known.get(id) : undefined;
      if (item.per100.sugar !== undefined || source?.sugar === undefined || COMPARED.some((key) => item.per100[key] !== source[key])) return item;
      return { ...item, per100: { ...item.per100, sugar: source.sugar } };
    };
    await db.transaction("rw", db.foods, db.foodEntries, async () => {
      const next = (await db.foods.toArray()).map((food): Food => {
        if (!food.ingredients) return withSugar(food, food.id);
        const ingredients = food.ingredients.map((ingredient) => withSugar(ingredient, ingredient.foodId));
        return { ...food, ingredients, ...recipeValues(ingredients, food.portions ?? 1) };
      });
      await db.foods.bulkPut(next);
      // eingetragene Rezepte: gleiche Werte wie das Rezept → auch dessen Zucker
      for (const food of next) known.set(food.id, food.per100);
      await db.foodEntries.toCollection().modify((entry: FoodPortion) => {
        entry.per100 = withSugar(entry, entry.foodId).per100;
      });
    });
    notifyDataChanged();
  }
  await db.meta.put({ key: SUGAR_ADDED_KEY, value: "1" });
}
