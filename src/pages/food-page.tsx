import { addDays, subDays } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { useApp } from "@/app/app-context";
import { AddFoodSheet } from "@/components/food/add-food-sheet";
import { AmountSheet } from "@/components/food/amount-sheet";
import { DaySummary } from "@/components/food/day-summary";
import { FoodTabs } from "@/components/food/food-tabs";
import { MealCard } from "@/components/food/meal-card";
import { WaterCard } from "@/components/food/water-card";
import { AppHeader, PageTitle } from "@/components/layout/app-header";
import { Page } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { foodRepository } from "@/data";
import { packOf } from "@/domain/barcode";
import { extrasOf, suggestMeal, totalOf, withFoodValues } from "@/domain/food";
import { MEALS, type FoodEntry, type FoodPortion, type Meal } from "@/domain/types";
import { useData } from "@/hooks/use-data";
import { useToday } from "@/hooks/use-today";
import { localDateKey, parseDateKey } from "@/lib/dates";
import { likeDayText, shortDate } from "@/lib/food-format";

/** So weit zurück wird für „Wie gestern“ geschaut. */
const LOOKBACK_DAYS = 14;

/** Essen · Heute: Tagesübersicht, eine Zeile je Mahlzeit und das Wasser. */
export function FoodPage() {
  const { t, language } = useApp();
  const toast = useToast();
  const today = localDateKey(useToday());
  // leer = heute, damit die Seite über Mitternacht von selbst weiterläuft
  const [selected, setSelected] = useState<string>();
  const date = selected ?? today;
  const [adding, setAdding] = useState<{ meal: Meal; open: boolean }>({ meal: "breakfast", open: false });
  const [editing, setEditing] = useState<{ entry: FoodEntry; open: boolean }>();

  const { data } = useData(async () => {
    const [entries, foods, goal, water] = await Promise.all([
      foodRepository.getEntries(localDateKey(subDays(parseDateKey(date), LOOKBACK_DAYS)), date),
      foodRepository.getFoods(),
      foodRepository.getGoal(),
      foodRepository.getWater(date),
    ]);
    return { date, entries, foods: new Map(foods.map((food) => [food.id, food])), goal, water };
  }, [date]);

  const step = (days: number) => {
    const next = localDateKey(addDays(parseDateKey(date), days));
    setSelected(next === today ? undefined : next);
  };
  const relative = [
    { key: today, label: t("food.today") },
    { key: localDateKey(subDays(parseDateKey(today), 1)), label: t("food.yesterday") },
    { key: localDateKey(addDays(parseDateKey(today), 1)), label: t("food.tomorrow") },
  ].find((day) => day.key === date)?.label;

  const add = async (meal: Meal, portions: FoodPortion[], label: string) => {
    const entries = await foodRepository.addEntries(date, meal, portions);
    toast(t("food.entered", { name: label }), {
      label: t("common.undo"),
      onClick: () => void foodRepository.deleteEntries(entries.map((entry) => entry.id)),
    });
  };
  const remove = async (entry: FoodEntry) => {
    setEditing({ entry, open: false });
    await foodRepository.deleteEntries([entry.id]);
    toast(t("food.entryDeleted", { name: entry.name }), {
      label: t("common.undo"),
      onClick: () => void foodRepository.addEntries(entry.date, entry.meal, [entry]),
    });
  };

  /** Lebensmittel zum Eintrag, der gerade geändert wird – fehlt, wenn es nicht mehr in der Liste steht */
  const editedFood = data?.foods.get(editing?.entry.foodId ?? "");
  const editedPack = editedFood && packOf(editedFood);
  const dayEntries = data?.entries.filter((entry) => entry.date === data.date) ?? [];
  const suggested = data && suggestMeal(data.date, data.entries);
  // gleiche Menge wie damals, aber mit den heutigen Werten des Lebensmittels
  const suggestedPortions = suggested?.entries.map((entry) => {
    const food = entry.foodId ? data?.foods.get(entry.foodId) : undefined;
    return food ? withFoodValues(entry, food) : entry;
  });

  return (
    <Page>
      <AppHeader left={<PageTitle>{t("food.title")}</PageTitle>} className="mb-2.5" />
      <FoodTabs value="day" />

      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" onClick={() => step(-1)} aria-label={t("food.prevDay")}>
          <ChevronLeft size={20} aria-hidden />
        </Button>
        <div className="flex items-center gap-2">
          <p className="text-[15px]" aria-live="polite">
            {relative && <span className="mr-1 font-extrabold">{relative}</span>}
            <span className={relative ? "text-muted" : "font-extrabold"}>{shortDate(date, language)}</span>
          </p>
          {date !== today && (
            <button type="button" onClick={() => setSelected(undefined)} aria-label={t("food.toToday")} className="h-9 rounded-full border border-line bg-card px-3 text-xs font-bold text-accent-light">
              {t("food.today")}
            </button>
          )}
        </div>
        <Button variant="ghost" size="icon" onClick={() => step(1)} aria-label={t("food.nextDay")}>
          <ChevronRight size={20} aria-hidden />
        </Button>
      </div>

      {data && (
        <div className="space-y-2.5">
          <DaySummary total={totalOf(dayEntries)} extras={extrasOf(dayEntries)} goal={data.goal} />
          {MEALS.map((meal) => (
            <MealCard
              // je Tag neu: aufgeklappt bleibt nichts vom vorigen Tag
              key={`${data.date}-${meal}`}
              meal={meal}
              entries={dayEntries.filter((entry) => entry.meal === meal)}
              onAdd={() => setAdding({ meal, open: true })}
              onEdit={(entry) => setEditing({ entry, open: true })}
              suggestion={
                suggested?.meal === meal && suggestedPortions
                  ? {
                      title: suggestedPortions.map((portion) => portion.name).join(" · "),
                      detail: likeDayText(t, language, suggested.date, today, totalOf(suggestedPortions).kcal),
                      onUse: () => void add(meal, suggestedPortions, t(`food.meal.${meal}`)),
                    }
                  : undefined
              }
            />
          ))}
          <WaterCard ml={data.water} goal={data.goal} onChange={(ml) => void foodRepository.setWater(data.date, ml)} />
        </div>
      )}

      <AddFoodSheet
        open={adding.open}
        onClose={() => setAdding((prev) => ({ ...prev, open: false }))}
        title={t(`food.meal.${adding.meal}`)}
        description={t("food.whatEaten")}
        submitLabel={t(`food.addTo.${adding.meal}`)}
        onAdd={(portion) => void add(adding.meal, [portion], portion.name)}
      />
      <AmountSheet
        open={Boolean(editing?.open)}
        onClose={() => setEditing((prev) => prev && { ...prev, open: false })}
        portion={editing?.entry}
        pack={editedPack?.packWeight ? editedPack : undefined}
        fixedPiece={editedFood?.kind === "recipe"}
        submitLabel={t("common.save")}
        onSubmit={({ amount, unit, piece }) => {
          if (!editing) return;
          setEditing({ ...editing, open: false });
          void foodRepository.updateEntry(editing.entry.id, { amount, unit, piece });
        }}
        onDelete={() => editing && void remove(editing.entry)}
        deleteLabel={t("food.deleteEntry")}
      />
    </Page>
  );
}
