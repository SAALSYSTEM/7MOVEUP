import { useNavigate } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { Segmented } from "@/components/ui/segmented";

type FoodTab = "day" | "items";

/** Unterbereiche von Essen: Heute · Lebensmittel */
export function FoodTabs({ value }: { value: FoodTab }) {
  const { t } = useApp();
  const navigate = useNavigate();
  return (
    <Segmented<FoodTab>
      ariaLabel={t("food.tabs")}
      layoutId="food-tabs"
      value={value}
      onChange={(next) => {
        if (next !== value) navigate(next === "day" ? "/food" : "/food/items");
      }}
      options={[
        { value: "day", label: t("food.tabDay") },
        { value: "items", label: t("food.tabItems") },
      ]}
      className="mb-2"
    />
  );
}
