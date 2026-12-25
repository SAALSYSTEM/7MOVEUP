import { ScanBarcode, Share2, Trash2, X } from "lucide-react";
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
import { findByBarcode } from "@/domain/barcode";
import { checkPer100, foodLabel, kcalFromMacros } from "@/domain/food";
import type { Food, FoodBarcode, FoodBase, FoodDraft, Nutrition, PieceKind } from "@/domain/types";
import { useOnce } from "@/hooks/use-once";
import { useScanner } from "@/hooks/use-scanner";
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
  /** Vorschlag für ein neues: Name aus der Suche oder alles, was beim Scannen bekannt war */
  draft?: FoodDraft;
  /** Hinweis über dem Formular */
  note?: string;
  onSaved: (food: Food) => void;
  onDeleted?: () => void;
};

/** Eigenes Lebensmittel mit den Werten von der Packung anlegen oder ein gemerktes bearbeiten. */
export function ItemSheet({ open, onClose, ...form }: FormProps & { open: boolean; onClose: () => void }) {
  const { t } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title={t(form.food ? "food.editItem" : "food.newItem")} description={form.food ? t("food.editHint") : form.note}>
      <ItemForm {...form} />
    </Sheet>
  );
}

function ItemForm({ food, draft, onSaved, onDeleted }: FormProps) {
  const { t, language } = useApp();
  const share = useShareFood();
  const nameId = useId();
  const brandId = useId();
  const start: FoodDraft = food ?? draft ?? {};
  const [name, setName] = useState(start.name ?? "");
  const [brand, setBrand] = useState(start.brand ?? "");
  const [barcodes, setBarcodes] = useState(start.barcodes ?? []);
  const [base, setBase] = useState<FoodBase>(start.base ?? "g");
  const [values, setValues] = useState<Partial<Nutrition>>(start.per100 ?? {});
  const [kind, setKind] = useState<PieceKind | undefined>(start.piece?.kind);
  const [weight, setWeight] = useState(start.piece?.weight);
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { once } = useOnce();

  const complete = FIELDS.every((field) => !field.required || values[field.key] !== undefined);
  const per100 = complete ? (values as Nutrition) : undefined;
  const problem = per100 && checkPer100(per100);
  const impossible = problem && problem !== "kcal_mismatch" ? PROBLEM_TEXT[problem] : undefined;

  /** noch genau die Nährwerte der Vorlage: dann bleibt auch deren Quelle stehen */
  const unchanged = (start.base ?? "g") === base && FIELDS.every((field) => start.per100?.[field.key] === values[field.key]);

  const save = async () => {
    setSubmitted(true);
    if (!name.trim() || !per100 || impossible) return;
    await once(async () => {
      const saved = await foodRepository.saveFood({
        id: food?.id,
        kind: "food",
        source: unchanged && food ? food.source : "own",
        origin: unchanged ? start.origin : undefined,
        name: name.trim(),
        brand: brand.trim() || undefined,
        barcodes,
        base,
        per100,
        piece: kind && weight ? { kind, weight } : undefined,
      });
      onSaved(saved);
    });
  };

  return (
    <div className="space-y-5 pb-2">
      <div>
        <Label htmlFor={nameId}>{t("food.name")}</Label>
        <Input id={nameId} value={name} maxLength={80} placeholder={t("food.namePlaceholder")} aria-invalid={submitted && !name.trim()} onChange={(e) => setName(e.target.value)} />
        <FieldError>{submitted && !name.trim() && t("food.nameRequired")}</FieldError>
      </div>
      <div>
        <Label htmlFor={brandId}>
          {t("food.brand")} <Optional />
        </Label>
        <Input id={brandId} value={brand} maxLength={40} placeholder={t("food.brandPlaceholder")} onChange={(e) => setBrand(e.target.value)} />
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
        {unchanged && start.origin && <FieldHint>{t("food.fromOpenFoodFacts")}</FieldHint>}
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          {t("food.countAs")} <Optional />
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

      {/* neu und ohne Scan: erst anlegen, den Barcode gibt es danach beim Bearbeiten */}
      {(food || barcodes.length > 0) && <Barcodes foodId={food?.id} base={base} value={barcodes} onChange={setBarcodes} />}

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

function Optional() {
  const { t } = useApp();
  return <span className="normal-case tracking-normal text-subtle">({t("common.optional")})</span>;
}

type BarcodesProps = { foodId?: string; base: FoodBase; value: FoodBarcode[]; onChange: (update: (prev: FoodBarcode[]) => FoodBarcode[]) => void };

/** Dasselbe Produkt gibt es oft in mehreren Größen: je Barcode eine Packungsgröße. */
function Barcodes({ foodId, base, value, onChange }: BarcodesProps) {
  const { t } = useApp();
  const { Scanner, open, start, stop } = useScanner();
  /** Barcodes, die noch zu einem anderen Lebensmittel gehören, mit dessen Namen */
  const [owners, setOwners] = useState<Record<string, string>>({});

  const add = async (code: string) => {
    stop();
    const owner = findByBarcode(await foodRepository.getFoods(), code);
    if (owner && owner.id !== foodId) setOwners((prev) => ({ ...prev, [code]: foodLabel(owner) }));
    // die Packungsgröße gehört zum Barcode und kommt mit
    const added = owner?.barcodes?.find((barcode) => barcode.code === code) ?? { code };
    onChange((prev) => (prev.some((barcode) => barcode.code === code) ? prev : [...prev, added]));
  };

  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t("food.barcodes")}</p>
      <ul className="space-y-2">
        {value.map(({ code, packWeight }) => (
          <li key={code} className="rounded-2xl border border-line pb-3 pl-3.5 pr-1">
            <div className="flex items-center justify-between">
              <span className="tabular text-sm font-bold">{code}</span>
              <button
                type="button"
                aria-label={t("food.removeBarcode", { code })}
                onClick={() => onChange((prev) => prev.filter((barcode) => barcode.code !== code))}
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted"
              >
                <X size={17} aria-hidden />
              </button>
            </div>
            <NumberField
              decimal
              inline
              className="pr-2.5"
              label={t("food.packWeight", { unit: base })}
              value={packWeight}
              max={50000}
              onChange={(weight) => onChange((prev) => prev.map((barcode) => (barcode.code === code ? { code, packWeight: weight || undefined } : barcode)))}
            />
            {owners[code] && <p className="mt-2 pr-2.5 text-xs font-medium leading-relaxed text-warning">{t("food.barcodeMoves", { name: owners[code] })}</p>}
          </li>
        ))}
      </ul>
      <Button variant="secondary" className={value.length > 0 ? "mt-2 w-full" : "w-full"} onClick={() => void start()}>
        <ScanBarcode size={17} aria-hidden /> {t("food.addBarcode")}
      </Button>
      {Scanner && <Scanner.ScanCode open={open} onClose={stop} onCode={(code) => void add(code)} />}
    </div>
  );
}
