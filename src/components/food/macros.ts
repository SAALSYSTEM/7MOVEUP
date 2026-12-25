/** Die drei Bausteine überall in derselben Reihenfolge und Farbe. `part` = Anteil, der darunter steht („davon …“) */
export const MACROS = [
  { key: "protein", labelKey: "food.protein", color: "bg-accent", part: undefined, partKey: undefined },
  { key: "carbs", labelKey: "food.carbs", color: "bg-cardio", part: "sugar", partKey: "food.sugarOfCarbs" },
  { key: "fat", labelKey: "food.fat", color: "bg-zinc-300", part: "saturated", partKey: "food.saturatedOfFat" },
] as const;
