import { differenceInCalendarDays, format } from "date-fns";

import { portionNutrition, totalOf } from "@/domain/food";
import type { ExtraNutrient, Food, FoodPortion, Language, Nutrition, PieceKind } from "@/domain/types";
import type { Translate } from "@/i18n";
import { dateLocale, parseDateKey } from "@/lib/dates";

/** Zahl für die Anzeige: Tausenderpunkt, höchstens `decimals` Nachkommastellen, keine überflüssigen Nullen */
export function formatAmount(value: number, language: Language, decimals = 0): string {
  return new Intl.NumberFormat(language === "de" ? "de-DE" : "en-US", { maximumFractionDigits: decimals }).format(value);
}

export function pieceLabel(t: Translate, kind: PieceKind, count: number): string {
  return t(`food.piece.${kind}.${count === 1 ? "one" : "other"}`);
}

/** „2 Scheiben“, „250 g“, „200 ml“ */
export function amountText(t: Translate, language: Language, p: Pick<FoodPortion, "amount" | "unit" | "piece" | "base">): string {
  const label = p.unit === "piece" && p.piece ? pieceLabel(t, p.piece.kind, p.amount) : p.base;
  return `${formatAmount(p.amount, language, 2)} ${label}`;
}

/** „180 g, 55 g Eiweiß“, bei Geschätztem mit „KI-Schätzung · “ davor */
export function entryDetail(t: Translate, language: Language, p: FoodPortion): string {
  return `${p.estimated ? `${t("ai.result")} · ` : ""}${amountText(t, language, p)}, ${formatAmount(portionNutrition(p).protein, language)} g ${t("food.protein")}`;
}

/** „Zucker 18 g“ · „Salz 0,08 g“. Salz braucht eine Stelle mehr als der Rest, sonst wäre es fast überall 0. */
export function extraText(t: Translate, language: Language, key: ExtraNutrient, grams: number, { decimals = 0, atLeast = false } = {}): string {
  const value = formatAmount(grams, language, key === "salt" ? decimals + 1 : decimals);
  return t(`food.extra.${key}`, { value: atLeast ? t("food.atLeast", { value }) : value });
}

/** „Ballaststoffe 2,3 g · Salz 0,08 g“ – nur, was bekannt ist */
export function fiberSaltText(t: Translate, language: Language, n: Nutrition, decimals = 0): string {
  return (["fiber", "salt"] as const).flatMap((key) => (n[key] === undefined ? [] : [extraText(t, language, key, n[key], { decimals })])).join(" · ");
}

/** „5 Zutaten, 432 kcal, 35 g Eiweiß“ – Werte einer Portion */
export function recipeSummary(t: Translate, language: Language, recipe: Food): string {
  const count = recipe.ingredients?.length ?? 0;
  const portion = totalOf([{ ...recipe, amount: 1, unit: "piece" }]);
  return t(count === 1 ? "food.recipeSummary.one" : "food.recipeSummary.other", {
    count,
    kcal: formatAmount(portion.kcal, language),
    protein: formatAmount(portion.protein, language),
  });
}

/** „Fr, 25. Dez.“ */
export function shortDate(dateKey: string, language: Language): string {
  return format(parseDateKey(dateKey), language === "de" ? "EEEEEE, d. MMM" : "EEE, MMM d", { locale: dateLocale(language) });
}

/** „Wie gestern, 432 kcal“ · „Wie am Montag, …“ · „Wie am 12. Dezember, …“ – aus Sicht von heute, auch an anderen Tagen */
export function likeDayText(t: Translate, language: Language, from: string, today: string, kcal: number): string {
  const vars = { kcal: formatAmount(kcal, language) };
  const daysAgo = differenceInCalendarDays(parseDateKey(today), parseDateKey(from));
  if (daysAgo === 0) return t("food.likeToday", vars);
  if (daysAgo === 1) return t("food.likeYesterday", vars);
  const pattern = daysAgo > 0 && daysAgo < 7 ? "EEEE" : language === "de" ? "d. MMMM" : "MMMM d";
  return t("food.likeDay", { ...vars, day: format(parseDateKey(from), pattern, { locale: dateLocale(language) }) });
}
