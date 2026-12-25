import { Share2, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, Label } from "@/components/ui/label";
import { NumberField } from "@/components/ui/number-field";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { foodRepository } from "@/data";
import { checkPer100, kcalFromMacros } from "@/domain/food";
import type { Food, FoodBase, Nutrition, PieceKind } from "@/domain/types";
import { useShareFood } from "@/hooks/use-share-food";
import { formatAmount, pieceLabel } from "@/lib/food-format";

const KINDS: Record<FoodBase, PieceKind[]> = {
  g: ["piece", "slice", "tbsp", "tsp", "portion"],
  ml: ["glass", "cup", "tbsp", "portion"],
};
// zweispaltig: „davon …“ steht jeweils neben seinem Oberbegriff, sonst die Reihenfolge der Packung
const FIELDS = [
  { key: "kcal", labelKey: "food.kcalField", required: true },
  { key: "protein", labelKey: "food.proteinField", required: true },
  { key: "fat", labelKey: "food.fatField", required: true },
  { key: "saturated", labelKey: "food.saturatedField", required: false },
  { key: "carbs", labelKey: "food.carbsField", required: true },
  { key: "sugar", labelKey: "food.sugarField", required: false },
  { key: "fiber", labelKey: "food.fiberField", required: false },
  { key: "salt", labelKey: "food.saltField", required: false },
] as const;
const PROBLEM_TEXT = {
  kcal_too_high: "food.kcalTooHigh",
  macros_too_high: "food.macrosTooHigh",
  sugar_too_high: "food.sugarTooHigh",
  saturated_too_high: "food.saturatedTooHigh",
  over_100: "food.over100",
} as const;

type FormProps = {
  /** vorhandenes Lebensmittel bearbeiten; fehlt = neu anlegen */
  food?: Food;
  /** Vorschlag für den Namen, z. B. aus der Suche */
  name?: string;
  onSaved: (food: Food) => void;
  onDeleted?: () => void;
};

/** Eigenes Lebensmittel mit den Werten von der Packung anlegen oder ein gemerktes bearbeiten. */
export function ItemSheet({ open, onClose, ...form }: FormProps & { open: boolean; onClose: () => void }) {
  const { t } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title={t(form.food ? "food.editItem" : "food.newItem")} description={form.food && t("food.editHint")}>
      <ItemForm {...form} />
    </Sheet>
  );
}

function ItemForm({ food, name: suggestedName = "", onSaved, onDeleted }: FormProps) {
  const { t, language } = useApp();
  const share = useShareFood();
  const nameId = useId();
  const [name, setName] = useState(food?.name ?? suggestedName);
  const [base, setBase] = useState<FoodBase>(food?.base ?? "g");
  const [values, setValues] = useState<Partial<Nutrition>>(food?.per100 ?? {});
  const [kind, setKind] = useState<PieceKind | undefined>(food?.piece?.kind);
  const [weight, setWeight] = useState(food?.piece?.weight);
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const complete = FIELDS.every((field) => !field.required || values[field.key] !== undefined);
  const per100 = complete ? (values as Nutrition) : undefined;
  const problem = per100 && checkPer100(per100);
  const impossible = problem && problem !== "kcal_mismatch" ? PROBLEM_TEXT[problem] : undefined;

  const save = async () => {
    setSubmitted(true);
    if (!name.trim() || !per100 || impossible) return;
    const unchanged = food?.source === "bls" && food.base === base && FIELDS.every((field) => food.per100[field.key] === per100[field.key]);
    const piece = kind && weight ? { kind, weight } : undefined;
    onSaved(await foodRepository.saveFood({ id: food?.id, kind: "food", source: unchanged ? "bls" : "own", name: name.trim(), base, per100, piece }));
  };

  return (
    <div className="space-y-5 pb-2">
      <div>
        <Label htmlFor={nameId}>{t("food.name")}</Label>
        <Input id={nameId} value={name} maxLength={80} placeholder={t("food.namePlaceholder")} aria-invalid={submitted && !name.trim()} onChange={(e) => setName(e.target.value)} />
        <FieldError>{submitted && !name.trim() && t("food.nameRequired")}</FieldError>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t("food.valuesPer")}</p>
        <Segmented<FoodBase>
          role="radio"
          ariaLabel={t("food.valuesPer")}
          layoutId="food-item-base"
          value={base}
          onChange={(next) => {
            setBase(next);
            if (kind && !KINDS[next].includes(kind)) setKind(undefined);
          }}
          options={[
            { value: "g", label: t("food.per100g") },
            { value: "ml", label: t("food.per100ml") },
          ]}
          className="bg-bg"
        />
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {FIELDS.map((field) => (
            <NumberField
              key={field.key}
              decimal
              label={t(field.labelKey)}
              value={values[field.key]}
              placeholder={field.required ? undefined : t("common.optional")}
              onChange={(value) => setValues((prev) => ({ ...prev, [field.key]: value }))}
            />
          ))}
        </div>
        {impossible ? (
          <FieldError>{t(impossible, { unit: base })}</FieldError>
        ) : problem === "kcal_mismatch" && per100 ? (
          <p className="mt-2 text-xs font-medium leading-relaxed text-warning">{t("food.kcalMismatch", { kcal: formatAmount(kcalFromMacros(per100), language) })}</p>
        ) : (
          <FieldError>{submitted && !complete && t("food.valuesRequired")}</FieldError>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {t("food.countAs")} <span className="normal-case tracking-normal text-subtle">({t("common.optional")})</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {KINDS[base].map((option) => (
            <Chip key={option} active={kind === option} onClick={() => setKind(kind === option ? undefined : option)}>
              {pieceLabel(t, option, 1)}
            </Chip>
          ))}
        </div>
        {kind ? (
          <NumberField
            decimal
            className="mt-3"
            label={t("food.pieceWeight", { piece: pieceLabel(t, kind, 1), unit: base })}
            value={weight}
            max={5000}
            onChange={setWeight}
          />
        ) : (
          <FieldHint>{t("food.countAsHint")}</FieldHint>
        )}
      </div>

      <Button size="lg" className="w-full" onClick={() => void save()}>
        {t("common.save")}
      </Button>
      {food && (
        <div className="grid gap-1">
          <Button variant="ghost" onClick={() => void share(food)}>
            <Share2 size={16} aria-hidden /> {t("food.share")}
          </Button>
          <Button variant="ghost" className="hover:text-danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} aria-hidden /> {t("food.removeItem")}
          </Button>
          <ConfirmSheet
            open={confirmDelete}
            onClose={() => setConfirmDelete(false)}
            title={t("food.removeItem")}
            description={t("food.removeItemConfirm")}
            confirmLabel={t("common.delete")}
            destructive
            onConfirm={() => {
              setConfirmDelete(false);
              void foodRepository.deleteFood(food.id).then(onDeleted);
            }}
          />
        </div>
      )}
    </div>
  );
}
