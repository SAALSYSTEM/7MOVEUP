import { CircleCheck, Plus, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { Card } from "@/components/ui/card";
import { tapGlass, waterGlasses, waterGoal } from "@/domain/food";
import type { FoodGoal } from "@/domain/types";
import { formatAmount } from "@/lib/food-format";
import { cn } from "@/lib/utils";

/** Höchstens so viele Gläser nebeneinander, damit jedes gut zu treffen ist */
const MAX_PER_ROW = 8;

type WaterCardProps = {
  /** getrunken in ml */
  ml: number;
  goal?: FoodGoal;
  onChange: (ml: number) => void;
};

/** Wasser des Tages als Gläser: Antippen füllt, noch einmal antippen leert wieder. */
export function WaterCard({ ml, goal, onChange }: WaterCardProps) {
  const { t, language } = useApp();
  const target = waterGoal(goal);
  const glasses = waterGlasses(ml, target);
  const next = glasses.findIndex((level) => level < 1);
  const rows = Math.ceil(glasses.length / MAX_PER_ROW);
  const litres = (value: number) => formatAmount(value / 1000, language, 2);

  return (
    <Card className="px-2 pb-2 pt-1.5">
      <div className="flex items-center gap-2 pl-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold">{t("food.water")}</h2>
          <p className="tabular mt-0.5 text-[13px] text-muted" aria-live="polite">
            {t("food.waterOf", { drunk: litres(ml), goal: litres(target.waterMl) })}
          </p>
        </div>
        {ml >= target.waterMl && <CircleCheck size={20} className="shrink-0 text-success" aria-hidden />}
        <Link to="/food/goal#water" aria-label={t("food.waterSettings")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-white/5">
          <SlidersHorizontal size={18} aria-hidden />
        </Link>
      </div>
      <div className="grid" style={{ gridTemplateColumns: `repeat(${Math.ceil(glasses.length / rows)}, minmax(0, 1fr))` }}>
        {glasses.map((level, index) => (
          <button
            key={index}
            type="button"
            aria-label={t(level === 1 ? "food.emptyGlass" : "food.fillGlass", { number: index + 1 })}
            onClick={() => onChange(tapGlass(ml, index, target.glassMl))}
            className="flex h-12 items-center justify-center active:scale-95"
          >
            <Glass level={level} isNext={index === next} />
          </button>
        ))}
      </div>
    </Card>
  );
}

const GLASS_PATH = "M2 1.5h22l-2.5 28a3 3 0 0 1-3 2.7h-11a3 3 0 0 1-3-2.7z";

function Glass({ level, isNext }: { level: number; isNext: boolean }) {
  return (
    <span className="relative block h-[34px] w-[26px]" aria-hidden>
      <svg viewBox="0 0 26 34" className={cn("absolute bottom-0 h-[34px] w-[26px]", isNext ? "text-cardio" : "text-zinc-600")}>
        <path d={GLASS_PATH} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
      {/* Füllung: dieselbe Form, von unten her freigelegt */}
      <span className="absolute inset-x-0 bottom-0 overflow-hidden transition-[height] duration-300" style={{ height: `${level * 100}%` }}>
        <svg viewBox="0 0 26 34" className="absolute bottom-0 h-[34px] w-[26px] text-cardio">
          <path d={GLASS_PATH} fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      </span>
      {isNext && level === 0 && <Plus size={14} strokeWidth={2.6} className="absolute left-1.5 top-[9px] text-cardio" />}
    </span>
  );
}
