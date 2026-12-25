import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { MACROS } from "@/components/food/macros";
import { Page } from "@/components/layout/page";
import { SubHeader } from "@/components/layout/sub-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Stepper } from "@/components/ui/stepper";
import { useToast } from "@/components/ui/toast";
import { foodRepository } from "@/data";
import { DEFAULT_GOAL, GOAL_LIMITS, goalMacros } from "@/domain/food";
import type { FoodGoal } from "@/domain/types";
import { formatAmount } from "@/lib/food-format";
import { cn } from "@/lib/utils";

const FIELDS = [
  { key: "kcal", labelKey: "food.kcal", subKey: "food.goalMax" },
  { key: "proteinG", labelKey: "food.protein", subKey: "food.goalMin" },
  { key: "fatPercent", labelKey: "food.fat", subKey: "food.goalShare" },
] as const;

/** Tagesziel: Kalorien, Eiweiß und Fett-Anteil einstellen – die Kohlenhydrate ergeben sich. */
export function FoodGoalPage() {
  const { t, language } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const [goal, setGoal] = useState<Pick<FoodGoal, "kcal" | "proteinG" | "fatPercent">>();

  useEffect(() => {
    let cancelled = false;
    void foodRepository.getGoal().then((stored) => {
      if (!cancelled) setGoal(stored ? { kcal: stored.kcal, proteinG: stored.proteinG, fatPercent: stored.fatPercent } : DEFAULT_GOAL);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!goal) return <Page withNav={false} />;
  const { grams, percent, possible } = goalMacros(goal);
  const kcal = formatAmount(goal.kcal, language);

  const save = async () => {
    await foodRepository.saveGoal(goal);
    toast(t("common.saved"));
    navigate("/food", { replace: true });
  };

  return (
    <Page withNav={false}>
      <SubHeader title={t("food.goalTitle")} fallback="/food" />
      <p className="-mt-3 mb-4 text-sm text-muted">{t("food.goalHint")}</p>

      <Card className="divide-y divide-line px-4">
        {FIELDS.map((field) => (
          <div key={field.key} className="flex min-h-[72px] items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-extrabold">{t(field.labelKey)}</p>
              <p className="text-[13px] text-muted">{t(field.subKey)}</p>
            </div>
            <Stepper
              live
              className="w-40 shrink-0"
              label={t(field.labelKey)}
              value={goal[field.key]}
              onChange={(value) => value !== undefined && setGoal({ ...goal, [field.key]: value })}
              {...GOAL_LIMITS[field.key]}
            />
          </div>
        ))}
      </Card>
      {goal.kcal === GOAL_LIMITS.kcal.min && <p className="mt-2 px-1 text-[13px] text-warning">{t("food.goalFloor", { kcal })}</p>}

      <h2 className="mb-2 mt-6 text-[13px] font-bold text-muted">{t("food.goalResult")}</h2>
      <Card className="p-4">
        <div className="mb-2 flex h-4 gap-0.5 overflow-hidden rounded-lg bg-line" aria-hidden>
          {MACROS.map((macro) => (
            <div key={macro.key} className={cn("transition-[width] duration-200", macro.color)} style={{ width: `${percent[macro.key]}%` }} />
          ))}
        </div>
        <dl className="divide-y divide-line">
          {MACROS.map((macro) => (
            <div key={macro.key} className="flex min-h-11 items-center gap-3">
              <span className={cn("h-3 w-3 shrink-0 rounded-[4px]", macro.color)} aria-hidden />
              <dt className="min-w-0 flex-1 text-[15px] font-semibold">{t(macro.labelKey)}</dt>
              <dd className="tabular text-[17px] font-black">{formatAmount(grams[macro.key], language)} g</dd>
              <dd className="tabular w-12 text-right text-[15px] text-muted">{percent[macro.key]} %</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className={cn("mt-2 px-1 text-sm leading-relaxed", possible ? "text-muted" : "text-warning")} aria-live="polite">
        {possible ? t("food.goalRest") : t("food.goalImpossible", { kcal })}
      </p>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3 backdrop-blur-xl">
        <div className="mx-auto max-w-2xl">
          <Button size="lg" className="w-full" onClick={() => void save()} disabled={!possible}>
            {t("common.save")}
          </Button>
        </div>
      </div>
    </Page>
  );
}
