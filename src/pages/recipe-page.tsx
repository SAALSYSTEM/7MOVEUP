import { Plus, Share2, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { AddFoodSheet } from "@/components/food/add-food-sheet";
import { AmountSheet } from "@/components/food/amount-sheet";
import { MACROS } from "@/components/food/macros";
import { EmptyState, Page } from "@/components/layout/page";
import { SubHeader } from "@/components/layout/sub-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, Label } from "@/components/ui/label";
import { NumberField } from "@/components/ui/number-field";
import { Stepper } from "@/components/ui/stepper";
import { useToast } from "@/components/ui/toast";
import { foodRepository } from "@/data";
import { checkPer100, portionNutrition, rawWeight, recipeValues, totalOf } from "@/domain/food";
import type { Food, FoodPortion, RecipeIngredient } from "@/domain/types";
import { useData } from "@/hooks/use-data";
import { useShareFood } from "@/hooks/use-share-food";
import { amountText, extraText, fiberSaltText, formatAmount } from "@/lib/food-format";
import { createId } from "@/lib/id";
import { cn } from "@/lib/utils";

const LIST_PATH = "/food/items";

/** Dasselbe Lebensmittel heißt im ganzen Rezept gleich, auch wenn es im Mengenfenster gerade umbenannt wurde. */
function withName(ingredients: RecipeIngredient[], { foodId, name }: FoodPortion): RecipeIngredient[] {
  return ingredients.map((i) => (foodId && i.foodId === foodId ? { ...i, name } : i));
}

/** Rezept anlegen oder ändern: Zutaten mit Menge, Werte pro Portion laufen mit. */
export function RecipePage() {
  const { recipeId = "new" } = useParams();
  const isNew = recipeId === "new";
  const { t, language } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const share = useShareFood();
  const nameId = useId();
  const cookedRef = useRef<HTMLDivElement>(null);

  /** gespeicherter Stand (zum Teilen); fehlt bei einem neuen Rezept */
  const [stored, setStored] = useState<Food>();
  const [ready, setReady] = useState(isNew);
  const [name, setName] = useState("");
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  const [portions, setPortions] = useState(1);
  const [cookedWeight, setCookedWeight] = useState<number>();
  const [submitted, setSubmitted] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ ingredient: RecipeIngredient; open: boolean }>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { data: foods } = useData(() => foodRepository.getFoods());

  useEffect(() => {
    if (isNew) return;
    let cancelled = false;
    void foodRepository.getFood(recipeId).then((food) => {
      if (cancelled) return;
      if (!food?.ingredients) {
        navigate(LIST_PATH, { replace: true });
        return;
      }
      setStored(food);
      setName(food.name);
      setIngredients(food.ingredients);
      setPortions(food.portions ?? 1);
      setCookedWeight(food.cookedWeight);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [recipeId, isNew, navigate]);

  if (!ready) return <Page withNav={false} />;

  const number = (value: number) => formatAmount(value, language);
  const values = recipeValues(ingredients, portions, cookedWeight || undefined);
  const perPortion = totalOf([{ name, amount: 1, unit: "piece", ...values }]);
  const more = fiberSaltText(t, language, perPortion);
  // leichter als das, was an Nährstoffen drinsteckt, kann das fertige Essen nicht sein
  const tooLight = Boolean(values.cookedWeight) && ["kcal_too_high", "macros_too_high"].includes(checkPer100(values.per100) ?? "");

  const save = async () => {
    setSubmitted(true);
    if (!name.trim() || ingredients.length === 0) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (tooLight) {
      cookedRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    await foodRepository.saveFood({ id: stored?.id, kind: "recipe", source: "own", name: name.trim(), ingredients, ...values });
    toast(t("common.saved"));
    navigate(LIST_PATH, { replace: true });
  };

  return (
    <Page withNav={false}>
      <SubHeader
        title={t(isNew ? "food.recipeNew" : "food.recipeEdit")}
        fallback={LIST_PATH}
        action={
          stored && (
            <Button variant="ghost" size="icon" onClick={() => void share(stored)} aria-label={t("food.share")}>
              <Share2 size={19} aria-hidden />
            </Button>
          )
        }
      />

      <div className="space-y-5">
        <div>
          <Label htmlFor={nameId}>{t("food.name")}</Label>
          <Input id={nameId} value={name} maxLength={80} placeholder={t("food.recipeNamePlaceholder")} aria-invalid={submitted && !name.trim()} onChange={(e) => setName(e.target.value)} />
          <FieldError>{submitted && !name.trim() && t("food.nameRequired")}</FieldError>
        </div>

        <section className="rounded-3xl border border-white/10 bg-[#101012] px-[18px] py-4">
          <p className="tabular text-[34px] font-black leading-none tracking-[-0.03em]">
            {number(perPortion.kcal)} <span className="text-[15px] font-semibold tracking-normal text-muted">{t("food.kcalPerPortion")}</span>
          </p>
          <dl className="mt-3.5 grid grid-cols-[minmax(0,1fr)_minmax(max-content,1fr)_minmax(0,1fr)] gap-3">
            {MACROS.map((macro) => {
              const part = macro.part && perPortion[macro.part];
              return (
                <div key={macro.key} className="flex flex-col">
                  <dt className="order-2 flex items-center gap-1.5 text-[13px] text-muted">
                    <span className={cn("h-2 w-2 rounded-[3px]", macro.color)} aria-hidden />
                    {t(macro.labelKey)}
                  </dt>
                  <dd className="tabular order-1 text-lg font-black">{number(perPortion[macro.key])} g</dd>
                  {macro.part && part !== undefined && <dd className="tabular order-3 text-xs text-muted">{extraText(t, language, macro.part, part)}</dd>}
                </div>
              );
            })}
          </dl>
          {more && <p className="tabular mt-3 border-t border-line pt-2.5 text-xs text-muted">{more}</p>}
        </section>

        <section>
          <h2 className="mb-2 text-[13px] font-bold text-muted">{t("food.ingredients")}</h2>
          {ingredients.length === 0 ? (
            <EmptyState>{t("food.noIngredients")}</EmptyState>
          ) : (
            <Card className="divide-y divide-line overflow-hidden">
              {ingredients.map((ingredient) => {
                const nutrition = portionNutrition(ingredient);
                return (
                  <button
                    key={ingredient.id}
                    type="button"
                    onClick={() => setEditing({ ingredient, open: true })}
                    className="flex min-h-[58px] w-full items-center justify-between gap-3 py-1 pl-4 pr-2 text-left active:bg-white/5"
                  >
                    <span className="min-w-0">
                      <span className="block text-[15px] font-bold leading-snug">{ingredient.name}</span>
                      <span className="tabular mt-0.5 block text-[13px] text-muted">
                        {number(nutrition.kcal)} kcal, {number(nutrition.protein)} g {t("food.protein")}
                      </span>
                    </span>
                    <span className="tabular flex h-11 min-w-[84px] shrink-0 items-center justify-center rounded-xl border border-line bg-elevated px-3 text-sm font-bold">
                      {amountText(t, language, ingredient)}
                    </span>
                  </button>
                );
              })}
            </Card>
          )}
          <FieldError>{submitted && ingredients.length === 0 && t("food.ingredientsRequired")}</FieldError>
          <Button variant="secondary" className="mt-2.5 w-full" onClick={() => setAdding(true)}>
            <Plus size={17} strokeWidth={2.4} aria-hidden /> {t("food.addIngredient")}
          </Button>
        </section>

        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] font-bold">{t(portions === 1 ? "food.yields.one" : "food.yields.other", { count: number(portions) })}</p>
          <Stepper className="w-[170px] shrink-0" label={t("food.portions")} value={portions} min={1} max={50} onChange={(value) => setPortions(value ?? 1)} />
        </div>

        {ingredients.length > 0 && (
          <div ref={cookedRef}>
            <NumberField inline label={t("food.cookedWeight")} value={cookedWeight} placeholder={t("common.optional")} onChange={setCookedWeight} />
            {tooLight && submitted ? (
              <FieldError>{t("food.cookedWeightTooLow")}</FieldError>
            ) : (
              <FieldHint>
                {values.cookedWeight && values.piece && !tooLight
                  ? t("food.cookedWeightResult", { portion: number(values.piece.weight), kcal: number(values.per100.kcal) })
                  : t("food.cookedWeightHint", { weight: number(rawWeight(ingredients)) })}
              </FieldHint>
            )}
          </div>
        )}

        {stored && (
          <Button variant="danger" className="w-full" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} aria-hidden /> {t("food.deleteRecipe")}
          </Button>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3 backdrop-blur-xl">
        <div className="mx-auto max-w-2xl">
          <Button size="lg" className="w-full" onClick={() => void save()}>
            {t("common.save")}
          </Button>
        </div>
      </div>

      <AddFoodSheet
        open={adding}
        onClose={() => setAdding(false)}
        title={name.trim() || t("food.recipeNew")}
        description={t("food.whichIngredient")}
        submitLabel={t("common.add")}
        ingredientsOnly
        onAdd={(portion) => {
          const ingredient = { ...portion, id: createId() };
          setIngredients((prev) => [...withName(prev, portion), ingredient]);
          toast(t("food.ingredientAdded", { name: portion.name }), {
            label: t("common.undo"),
            onClick: () => setIngredients((prev) => prev.filter((i) => i.id !== ingredient.id)),
          });
        }}
      />
      <AmountSheet
        open={Boolean(editing?.open)}
        onClose={() => setEditing((prev) => prev && { ...prev, open: false })}
        portion={editing?.ingredient}
        food={foods?.find((food) => food.id === editing?.ingredient.foodId)}
        submitLabel={t("food.apply")}
        onSubmit={(portion) => {
          if (!editing) return;
          setIngredients((prev) => withName(prev, portion).map((i) => (i.id === editing.ingredient.id ? { ...portion, id: i.id } : i)));
          setEditing({ ...editing, open: false });
        }}
        onDelete={() => {
          if (!editing) return;
          setIngredients((prev) => prev.filter((i) => i.id !== editing.ingredient.id));
          setEditing({ ...editing, open: false });
        }}
        deleteLabel={t("food.removeIngredient")}
      />
      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t("food.deleteRecipe")}
        description={t("food.deleteRecipeConfirm")}
        confirmLabel={t("common.delete")}
        destructive
        onConfirm={() => {
          if (stored) void foodRepository.deleteFood(stored.id).then(() => navigate(LIST_PATH, { replace: true }));
        }}
      />
    </Page>
  );
}
