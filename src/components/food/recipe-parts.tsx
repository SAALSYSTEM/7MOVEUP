import { useApp } from "@/app/app-context";
import { Card } from "@/components/ui/card";
import { portionNutrition } from "@/domain/food";
import type { Nutrition, RecipeIngredient } from "@/domain/types";
import { amountText, extraText, fiberSaltText, formatAmount } from "@/lib/food-format";
import { cn } from "@/lib/utils";

import { MACROS } from "./macros";

/** Kalorien groß, darunter Eiweiß, Kohlenhydrate und Fett – im Rezept und bei der KI-Schätzung gleich. */
export function NutritionCard({ nutrition, unit }: { nutrition: Nutrition; unit: string }) {
  const { t, language } = useApp();
  const number = (value: number) => formatAmount(value, language);
  const more = fiberSaltText(t, language, nutrition);
  return (
    <section className="rounded-3xl border border-white/10 bg-[#101012] px-[18px] py-4">
      <p className="tabular text-[34px] font-black leading-none tracking-[-0.03em]">
        {number(nutrition.kcal)} <span className="text-[15px] font-semibold tracking-normal text-muted">{unit}</span>
      </p>
      <dl className="mt-3.5 grid grid-cols-[minmax(0,1fr)_minmax(max-content,1fr)_minmax(0,1fr)] gap-3">
        {MACROS.map((macro) => {
          const part = macro.part && nutrition[macro.part];
          return (
            <div key={macro.key} className="flex flex-col">
              <dt className="order-2 flex items-center gap-1.5 text-[13px] text-muted">
                <span className={cn("h-2 w-2 rounded-[3px]", macro.color)} aria-hidden />
                {t(macro.labelKey)}
              </dt>
              <dd className="tabular order-1 text-lg font-black">{number(nutrition[macro.key])} g</dd>
              {macro.part && part !== undefined && <dd className="tabular order-3 text-xs text-muted">{extraText(t, language, macro.part, part)}</dd>}
            </div>
          );
        })}
      </dl>
      {more && <p className="tabular mt-3 border-t border-line pt-2.5 text-xs text-muted">{more}</p>}
    </section>
  );
}

/** Zutaten mit Menge; Antippen öffnet das Mengenfenster. */
export function IngredientList({ ingredients, onEdit }: { ingredients: RecipeIngredient[]; onEdit: (ingredient: RecipeIngredient) => void }) {
  const { t, language } = useApp();
  return (
    <Card className="divide-y divide-line overflow-hidden">
      {ingredients.map((ingredient) => {
        const nutrition = portionNutrition(ingredient);
        return (
          <button
            key={ingredient.id}
            type="button"
            onClick={() => onEdit(ingredient)}
            className="flex min-h-[58px] w-full items-center justify-between gap-3 py-1 pl-4 pr-2 text-left active:bg-white/5"
          >
            <span className="min-w-0">
              <span className="block text-[15px] font-bold leading-snug">{ingredient.name}</span>
              <span className="tabular mt-0.5 block text-[13px] text-muted">
                {formatAmount(nutrition.kcal, language)} kcal, {formatAmount(nutrition.protein, language)} g {t("food.protein")}
              </span>
            </span>
            <span className="tabular flex h-11 min-w-[84px] shrink-0 items-center justify-center rounded-xl border border-line bg-elevated px-3 text-sm font-bold">
              {amountText(t, language, ingredient)}
            </span>
          </button>
        );
      })}
    </Card>
  );
}
