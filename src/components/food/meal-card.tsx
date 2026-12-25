import { Plus } from "lucide-react";
import { useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { portionNutrition, totalOf } from "@/domain/food";
import type { FoodEntry, Meal } from "@/domain/types";
import { entryDetail, formatAmount } from "@/lib/food-format";

type MealCardProps = {
  meal: Meal;
  entries: FoodEntry[];
  onAdd: () => void;
  onEdit: (entry: FoodEntry) => void;
  /** „Wie gestern“ – nur bei der nächsten offenen Mahlzeit */
  suggestion?: { title: string; detail: string; onUse: () => void };
};

/** Eine Zeile je Mahlzeit: Kurzfassung und Kalorien, Antippen klappt die Einträge auf. */
export function MealCard({ meal, entries, onAdd, onEdit, suggestion }: MealCardProps) {
  const { t, language } = useApp();
  const [open, setOpen] = useState(false);
  const name = t(`food.meal.${meal}`);
  const kcal = totalOf(entries).kcal;

  return (
    <Card>
      <div className="flex items-center gap-3 py-1.5 pl-4 pr-2">
        {entries.length > 0 ? (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 text-left"
          >
            <span className="min-w-0">
              <span className="block font-extrabold">{name}</span>
              <span className="mt-0.5 block truncate text-[13px] text-muted">{entries.map((e) => e.name).join(" · ")}</span>
            </span>
            <span className="tabular shrink-0 text-sm font-bold">{formatAmount(kcal, language)} kcal</span>
          </button>
        ) : (
          <h2 className="min-w-0 flex-1 font-extrabold">{name}</h2>
        )}
        <Button variant="ghost" size="icon" className="shrink-0 bg-accent/15 text-accent-light hover:bg-accent/25 hover:text-accent-light" onClick={onAdd} aria-label={t(`food.addTo.${meal}`)}>
          <Plus size={20} strokeWidth={2.4} aria-hidden />
        </Button>
      </div>

      {open && entries.length > 0 && (
        <ul className="mx-2 mb-2 divide-y divide-line rounded-[14px] bg-elevated">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button type="button" onClick={() => onEdit(entry)} className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-1.5 text-left">
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold leading-snug">{entry.name}</span>
                  <span className="tabular block text-[13px] text-muted">{entryDetail(t, language, entry)}</span>
                </span>
                <span className="tabular shrink-0 text-sm font-bold">{formatAmount(portionNutrition(entry).kcal, language)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {entries.length === 0 && suggestion && (
        <div className="mx-2 mb-2 flex items-center justify-between gap-3 rounded-[14px] bg-elevated py-2 pl-3.5 pr-2">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold">{suggestion.title}</p>
            <p className="tabular mt-0.5 text-[13px] text-muted">{suggestion.detail}</p>
          </div>
          <Button size="sm" className="h-11 shrink-0 px-4" onClick={suggestion.onUse}>
            {t("food.enter")}
          </Button>
        </div>
      )}
    </Card>
  );
}
