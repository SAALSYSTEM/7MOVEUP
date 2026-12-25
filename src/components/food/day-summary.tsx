import { SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { dayBar, goalMacros, type DayExtras } from "@/domain/food";
import type { ExtraNutrient, FoodGoal, Nutrition } from "@/domain/types";
import { extraText, formatAmount } from "@/lib/food-format";
import { cn } from "@/lib/utils";

import { MACROS } from "./macros";

type DaySummaryProps = {
  total: Nutrition;
  /** Zucker & Co.: bei einem Eintrag unbekannt → angezeigt wird „min.“ */
  extras: DayExtras;
  goal?: FoodGoal;
};

/** Oben auf „Heute“: was noch übrig ist und wie die drei Bausteine stehen. Ohne Ziel nur, was gegessen wurde. */
export function DaySummary({ total, extras, goal }: DaySummaryProps) {
  const { t, language } = useApp();
  const number = (value: number) => formatAmount(value, language);
  const extra = (key: ExtraNutrient) => extraText(t, language, key, extras[key].grams, { atLeast: !extras[key].complete });
  const rest = goal ? goal.kcal - total.kcal : 0;
  const target = goal && goalMacros(goal).grams;
  const bar = goal && dayBar(total, goal.kcal);

  return (
    <section className="rounded-[28px] border border-white/10 bg-[#101012] px-5 pb-[18px] pt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1 text-[13px] font-semibold text-muted">{t(!goal ? "food.eaten" : rest < 0 ? "food.over" : "food.left")}</p>
          <p className="tabular whitespace-nowrap text-5xl font-black leading-none tracking-[-0.04em]">
            {number(goal ? Math.abs(rest) : total.kcal)} <span className="text-[17px] font-bold tracking-normal text-muted">kcal</span>
          </p>
        </div>
        <Link
          to="/food/goal"
          aria-label={goal ? undefined : t("food.setGoal")}
          className={cn(
            "flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] border px-3.5 text-sm font-bold active:scale-[0.98]",
            goal ? "border-line bg-elevated" : "border-accent/60 bg-accent/15 text-accent-light",
          )}
        >
          <SlidersHorizontal size={16} aria-hidden /> {t("food.goal")}
        </Link>
      </div>

      {goal && bar ? (
        <>
          <div className="mb-[7px] mt-3.5 flex h-2.5 gap-0.5 overflow-hidden rounded-[5px] bg-line" aria-hidden>
            {MACROS.map((macro) => (
              <div key={macro.key} className={cn("transition-[width] duration-300", macro.color)} style={{ width: `${bar[macro.key]}%` }} />
            ))}
          </div>
          <p className="tabular text-[13px] text-muted">{t("food.eatenOf", { eaten: number(total.kcal), goal: number(goal.kcal) })}</p>
        </>
      ) : (
        <p className="mt-3 text-[13px] text-muted">{t("food.noGoalHint")}</p>
      )}

      <dl
        // „Kohlenhydrate“ braucht auch auf schmalen Handys die volle Breite
        className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(max-content,1fr)_minmax(0,1fr)] gap-3"
      >
        {MACROS.map((macro) => (
          <div key={macro.key}>
            <dt className="whitespace-nowrap text-[13px] font-semibold text-muted">{t(macro.labelKey)}</dt>
            <dd className="tabular mt-0.5 text-lg font-black">
              {number(total[macro.key])}{" "}
              <span className="whitespace-nowrap text-[13px] font-semibold text-muted">{target ? `/ ${number(target[macro.key])} g` : "g"}</span>
            </dd>
            {target && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-[3px] bg-line" aria-hidden>
                <div
                  className={cn("h-full transition-[width] duration-300", macro.color)}
                  style={{ width: `${target[macro.key] > 0 ? Math.min(100, (total[macro.key] / target[macro.key]) * 100) : 0}%` }}
                />
              </div>
            )}
            {macro.part && <dd className="tabular mt-1.5 text-xs text-muted">{extra(macro.part)}</dd>}
          </div>
        ))}
      </dl>
      <p className="tabular mt-2.5 border-t border-line pt-2 text-xs text-muted">
        {extra("fiber")} · {extra("salt")}
      </p>
    </section>
  );
}
