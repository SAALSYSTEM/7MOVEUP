import { Camera, LoaderCircle, Plus, Sparkles, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { FieldError, Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { foodRepository } from "@/data";
import { ESTIMATE_LIMITS, estimatedPortion, toIngredients } from "@/domain/estimate";
import { recipeValues, totalOf } from "@/domain/food";
import type { FoodPortion, RecipeIngredient } from "@/domain/types";
import { useOnce } from "@/hooks/use-once";
import { createId } from "@/lib/id";
import { shrinkPhoto } from "@/lib/photo";
import { dismissKeyboard } from "@/lib/viewport";
import { requestEstimate, useAiCode, type EstimateProblem } from "@/services/estimate";

import { AddFoodSheet } from "./add-food-sheet";
import { AmountSheet } from "./amount-sheet";
import { IngredientList, NutritionCard } from "./recipe-parts";

const JPEG_PREFIX = "data:image/jpeg;base64,";
/** so viel vom Gericht gegessen */
const SHARES = { half: 0.5, most: 0.75, all: 1 };
type Share = keyof typeof SHARES;

type Props = {
  open: boolean;
  onClose: () => void;
  /** Suchtext von eben als Anfang der Beschreibung */
  initialText: string;
  /** z. B. „Zum Mittagessen hinzufügen“ */
  submitLabel: string;
  onAdd: (portion: FoodPortion) => void;
};

/**
 * Nährwerte aus Beschreibung und/oder Foto schätzen. Die KI nennt nur Zutaten; ab da gilt die Rezeptlogik: Zutat antippen,
 * ändern oder entfernen, und die App rechnet die Summe neu – ohne weitere Anfrage.
 */
export function EstimateSheet({ open, onClose, initialText, submitLabel, onAdd }: Props) {
  const { t, language } = useApp();
  const code = useAiCode();
  const textId = useId();
  const nameId = useId();
  const recipeId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  /** Nummer der laufenden Anfrage: Eine Antwort zählt nur, solange das Fenster nicht neu geöffnet wurde. */
  const run = useRef(0);
  const { once, reset } = useOnce();

  const [text, setText] = useState(initialText);
  const [photo, setPhoto] = useState<string>();
  const [photoFailed, setPhotoFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<EstimateProblem>();
  const [result, setResult] = useState<{ name: string; ingredients: RecipeIngredient[] }>();
  const [share, setShare] = useState<Share>("all");
  const [asRecipe, setAsRecipe] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ ingredient: RecipeIngredient; open: boolean }>();

  // bei jedem Öffnen frisch anfangen
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setText(initialText);
      setPhoto(undefined);
      setPhotoFailed(false);
      setBusy(false);
      setProblem(undefined);
      setResult(undefined);
      setShare("all");
      setAsRecipe(false);
      setAdding(false);
      setEditing(undefined);
    }
  }

  const close = () => {
    run.current += 1;
    onClose();
  };

  const choosePhoto = async (file: File | undefined) => {
    // damit dasselbe Bild noch einmal gewählt werden kann
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    setProblem(undefined);
    setPhotoFailed(false);
    try {
      setPhoto(await shrinkPhoto(file));
    } catch {
      setPhotoFailed(true);
    }
  };

  const estimate = async () => {
    if (busy || !code) return;
    dismissKeyboard();
    run.current += 1;
    const current = run.current;
    setBusy(true);
    setProblem(undefined);
    const answer = await requestEstimate(code, { text: text.trim(), photo: photo?.slice(JPEG_PREFIX.length), language });
    if (run.current !== current) return;
    setBusy(false);
    if ("error" in answer) {
      setProblem(answer);
      return;
    }
    reset();
    setResult({ name: answer.estimate.name, ingredients: toIngredients(answer.estimate, createId) });
  };

  const change = (next: (ingredients: RecipeIngredient[]) => RecipeIngredient[]) => setResult((prev) => prev && { ...prev, ingredients: next(prev.ingredients) });

  const title = result?.name.trim() || t("ai.result");
  const portion = result && result.ingredients.length > 0 ? estimatedPortion(title, result.ingredients, SHARES[share]) : undefined;

  const submit = () =>
    once(async () => {
      if (!result || !portion) return;
      const { ingredients } = result;
      const recipe = asRecipe ? await foodRepository.saveFood({ kind: "recipe", source: "own", name: title, ingredients, ...recipeValues(ingredients, 1) }) : undefined;
      onAdd({ ...portion, ...(recipe ? { foodId: recipe.id } : {}) });
      close();
    });

  return (
    <>
      <Sheet
        open={open}
        onClose={close}
        title={result ? t("ai.result") : t("ai.open")}
        description={result ? t("ai.resultHint") : undefined}
        tall
        // Eingetipptes geht nicht durch einen Tipp daneben verloren
        dismissible={!text.trim() && !photo && !busy && !result && !adding && !editing?.open}
        footer={
          result && (
            <Button size="lg" className="w-full" disabled={!portion} onClick={() => void submit()}>
              {submitLabel}
            </Button>
          )
        }
      >
        {!result ? (
          <div className="space-y-4">
            <div>
              <Label htmlFor={textId}>{t("ai.text")}</Label>
              <p className="-mt-1 mb-2.5 text-sm font-semibold leading-snug text-accent-light">{t("ai.hint")}</p>
              <Textarea
                id={textId}
                value={text}
                rows={4}
                maxLength={ESTIMATE_LIMITS.text}
                placeholder={t("ai.placeholder")}
                disabled={busy}
                onChange={(e) => setText(e.target.value)}
              />
            </div>

            <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden data-photo onChange={(e) => void choosePhoto(e.target.files?.[0])} />
            {photo ? (
              <div className="flex items-center gap-3">
                <img src={photo} alt={t("ai.photo")} className="h-20 w-20 rounded-2xl border border-line object-cover" />
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPhoto(undefined)}>
                  <X size={16} aria-hidden /> {t("ai.removePhoto")}
                </Button>
              </div>
            ) : (
              <Button variant="secondary" className="w-full" disabled={busy} onClick={() => fileInput.current?.click()}>
                <Camera size={18} aria-hidden /> {t("ai.addPhoto")}
              </Button>
            )}
            <FieldError>{photoFailed && t("ai.photoError")}</FieldError>

            <div>
              <Button size="lg" className="w-full" disabled={busy || (!text.trim() && !photo)} onClick={() => void estimate()}>
                {busy ? <LoaderCircle size={19} className="animate-spin" aria-hidden /> : <Sparkles size={19} aria-hidden />}
                {t(busy ? "ai.busy" : "ai.submit")}
              </Button>
              <FieldError>{problem && t(`ai.error.${problem.error}`)}</FieldError>
              {problem?.detail && <p className="mt-1 text-xs leading-relaxed break-words text-subtle">{t("ai.detail", { detail: problem.detail })}</p>}
              <p className="mt-3 text-xs leading-relaxed text-subtle">{t("ai.privacy")}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <Label htmlFor={nameId}>{t("food.name")}</Label>
              <Input id={nameId} value={result.name} maxLength={80} onChange={(e) => setResult({ ...result, name: e.target.value })} />
            </div>
            {portion && <NutritionCard nutrition={totalOf([portion])} unit="kcal" />}
            <section>
              <h3 className="mb-2 text-[13px] font-bold text-muted">{t("food.ingredients")}</h3>
              {result.ingredients.length > 0 && <IngredientList ingredients={result.ingredients} onEdit={(ingredient) => setEditing({ ingredient, open: true })} />}
              <Button variant="secondary" className="mt-2.5 w-full" onClick={() => setAdding(true)}>
                <Plus size={17} strokeWidth={2.4} aria-hidden /> {t("food.addIngredient")}
              </Button>
            </section>
            <div>
              <p className="mb-2 text-[13px] font-bold text-muted">{t("ai.share")}</p>
              <Segmented<Share>
                role="radio"
                ariaLabel={t("ai.share")}
                layoutId="estimate-share"
                value={share}
                onChange={setShare}
                options={[
                  { value: "half", label: "½" },
                  { value: "most", label: "¾" },
                  { value: "all", label: t("ai.shareAll") },
                ]}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <label htmlFor={recipeId} className="min-w-0">
                <span className="block text-[15px] font-bold">{t("ai.saveRecipe")}</span>
                <span className="block text-[13px] text-muted">{t("ai.saveRecipeHint")}</span>
              </label>
              <Switch id={recipeId} checked={asRecipe} onCheckedChange={setAsRecipe} />
            </div>
            <Button variant="ghost" className="w-full" onClick={() => setResult(undefined)}>
              {t("ai.again")}
            </Button>
          </div>
        )}
      </Sheet>

      <AmountSheet
        open={open && Boolean(editing?.open)}
        onClose={() => setEditing((prev) => prev && { ...prev, open: false })}
        portion={editing?.ingredient}
        submitLabel={t("food.apply")}
        onSubmit={(next) => {
          if (!editing) return;
          change((list) => list.map((i) => (i.id === editing.ingredient.id ? { ...next, id: i.id } : i)));
          setEditing({ ...editing, open: false });
        }}
        onDelete={() => {
          if (!editing) return;
          change((list) => list.filter((i) => i.id !== editing.ingredient.id));
          setEditing({ ...editing, open: false });
        }}
        deleteLabel={t("food.removeIngredient")}
      />
      <AddFoodSheet
        open={open && adding}
        onClose={() => setAdding(false)}
        title={title}
        description={t("ai.whichIngredient")}
        submitLabel={t("common.add")}
        ingredientsOnly
        onAdd={(next) => change((list) => [...list, { ...next, id: createId() }])}
      />
    </>
  );
}
