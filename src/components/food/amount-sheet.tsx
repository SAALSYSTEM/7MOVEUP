import { Trash2 } from "lucide-react";
import { useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { NumberField } from "@/components/ui/number-field";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Stepper } from "@/components/ui/stepper";
import { amountStep, portionNutrition, portionWeight } from "@/domain/food";
import type { FoodBarcode, FoodPortion } from "@/domain/types";
import { fiberSaltText, formatAmount, pieceLabel } from "@/lib/food-format";
import { cn } from "@/lib/utils";

import { MACROS } from "./macros";

/** Anteile einer Packung zum Antippen */
const PACK_PARTS = [
  { sign: "¼", part: 0.25 },
  { sign: "½", part: 0.5 },
  { sign: "1", part: 1 },
];
const MAX_AMOUNT = 5000;

type FormProps = {
  portion: FoodPortion;
  submitLabel: string;
  /** `packWeight` nur, wenn die Packungsgröße hier nachgetragen wurde */
  onSubmit: (portion: FoodPortion, packWeight?: number) => void;
  /** Packung mit Barcode: ¼, ½ und ganz zum Antippen. Fehlt nur ihre Größe, lässt sie sich hier nachtragen. */
  pack?: Pick<FoodBarcode, "packWeight">;
  /** Rezept: eine Portion ergibt sich aus den Zutaten und ist hier nicht änderbar */
  fixedPiece?: boolean;
  onDelete?: () => void;
  deleteLabel?: string;
};

type AmountSheetProps = Omit<FormProps, "portion"> & { open: boolean; onClose: () => void; portion?: FoodPortion };

/** Menge wählen: in Stück, Scheiben, Löffeln oder in Gramm – die Nährwerte laufen mit. */
export function AmountSheet({ open, onClose, portion, ...form }: AmountSheetProps) {
  const { t, language } = useApp();
  if (!portion) return null;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={portion.name}
      description={t("food.kcalPer100", { kcal: formatAmount(portion.per100.kcal, language), unit: portion.base })}
    >
      <AmountForm portion={portion} {...form} />
    </Sheet>
  );
}

function AmountForm({ portion, submitLabel, onSubmit, pack, fixedPiece, onDelete, deleteLabel }: FormProps) {
  const { t, language } = useApp();
  const [piece, setPiece] = useState(portion.piece);
  const [unit, setUnit] = useState(portion.unit);
  const [amount, setAmount] = useState<number | undefined>(portion.amount);
  const [editPiece, setEditPiece] = useState(false);
  const [packWeight, setPackWeight] = useState(pack?.packWeight);
  const [editPack, setEditPack] = useState(false);

  const current: FoodPortion = { ...portion, piece, unit, amount: amount ?? 0 };
  const nutrition = portionNutrition(current);
  const weight = portionWeight(current);
  const label = piece ? pieceLabel(t, piece.kind, 1) : t("food.piece.piece.one");
  const number = (value: number, decimals = 0) => formatAmount(value, language, decimals);
  const more = fiberSaltText(t, language, nutrition, 1);

  const switchUnit = (next: FoodPortion["unit"]) => {
    if (next === unit || !piece) return;
    setUnit(next);
    // beim Umschalten möglichst dieselbe Menge behalten
    setAmount(next === "base" ? Math.round(weight) : Math.max(1, Math.round(weight / piece.weight)));
  };

  return (
    <div className="flex flex-col gap-3.5 pb-2">
      {piece && (
        <Segmented<FoodPortion["unit"]>
          role="radio"
          ariaLabel={t("food.unitSwitch")}
          layoutId="food-amount-unit"
          value={unit}
          onChange={switchUnit}
          options={[
            { value: "piece", label },
            { value: "base", label: t(`food.unit.${portion.base}`) },
          ]}
          className="bg-bg"
        />
      )}

      <div className="py-1.5">
        <Stepper
          size="xl"
          live
          decimal
          label={t("food.amount")}
          value={amount}
          onChange={setAmount}
          step={amountStep(unit, amount ?? 0)}
          min={unit === "piece" ? 0.5 : 1}
          max={unit === "piece" ? 999 : MAX_AMOUNT}
        />
        <p className="tabular mt-1 text-center text-sm font-semibold text-muted">
          {unit === "piece" && piece
            ? t("food.aboutWeight", { piece: pieceLabel(t, piece.kind, current.amount), weight: number(weight, 1), unit: portion.base })
            : t(`food.unit.${portion.base}`)}
        </p>
      </div>

      {editPack && (
        <NumberField decimal label={t("food.packWeight", { unit: portion.base })} value={packWeight} max={50000} onChange={(value) => setPackWeight(value || undefined)} />
      )}
      {packWeight ? (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={t("food.pack")}>
          {PACK_PARTS.map(({ sign, part }) => {
            const share = Math.round(packWeight * part);
            const active = unit === "base" && amount === share;
            return (
              <button
                key={sign}
                type="button"
                aria-pressed={active}
                disabled={share < 1 || share > MAX_AMOUNT}
                onClick={() => {
                  setUnit("base");
                  setAmount(share);
                }}
                className={cn(
                  "tabular min-h-13 rounded-[14px] border px-1 py-1.5 leading-tight active:scale-[0.98] disabled:opacity-40",
                  active ? "border-accent/60 bg-accent/15 text-accent-light" : "border-line bg-card",
                )}
              >
                <span className="block text-sm font-bold">
                  {sign} {t("food.pack")}
                </span>
                <span className={cn("mt-0.5 block text-xs", !active && "text-muted")}>
                  {number(share)} {portion.base}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        pack &&
        !editPack && (
          <button type="button" className="-my-1.5 h-11 self-center px-3 text-sm font-bold text-accent-light" onClick={() => setEditPack(true)}>
            {t("food.addPackWeight")}
          </button>
        )
      )}

      <dl className="grid grid-cols-2 gap-2">
        <Tile label={t("food.kcal")} value={number(nutrition.kcal)} />
        {MACROS.map((macro) => {
          const part = macro.part && nutrition[macro.part];
          return (
            <Tile
              key={macro.key}
              label={t(macro.labelKey)}
              value={`${number(nutrition[macro.key], 1)} g`}
              color={macro.color}
              detail={macro.partKey && part !== undefined ? t(macro.partKey, { value: number(part, 1) }) : undefined}
            />
          );
        })}
      </dl>
      {more && <p className="tabular -mt-1 px-1 text-[13px] text-muted">{more}</p>}

      {!fixedPiece &&
        (editPiece ? (
          <NumberField
            decimal
            label={t("food.pieceWeight", { piece: label, unit: portion.base })}
            value={piece?.weight}
            max={5000}
            onChange={(value) => {
              if (!value) return;
              // erstes Stückgewicht: gleich in Stück weiterzählen
              if (!piece) {
                setUnit("piece");
                setAmount(1);
              }
              setPiece({ kind: piece?.kind ?? "piece", weight: value });
            }}
          />
        ) : (
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p className="text-sm text-muted">{piece ? t("food.pieceIs", { piece: label, weight: number(piece.weight, 1), unit: portion.base }) : ""}</p>
            <button type="button" className="h-11 shrink-0 px-1 text-sm font-bold text-accent-light" onClick={() => setEditPiece(true)}>
              {t(piece ? "food.change" : "food.countPieces")}
            </button>
          </div>
        ))}

      <Button size="lg" onClick={() => onSubmit(current, editPack ? packWeight : undefined)} disabled={!amount}>
        {submitLabel}
      </Button>
      {onDelete && (
        <Button variant="ghost" className="hover:text-danger" onClick={onDelete}>
          <Trash2 size={16} aria-hidden /> {deleteLabel}
        </Button>
      )}
    </div>
  );
}

function Tile({ label, value, color, detail }: { label: string; value: string; color?: string; detail?: string }) {
  return (
    <div className="rounded-[14px] bg-elevated px-3.5 pb-3 pt-2.5">
      <dt className="flex items-center gap-1.5 text-[13px] font-semibold text-muted">
        {color && <span className={cn("h-2.25 w-2.25 rounded-[3px]", color)} aria-hidden />}
        {label}
      </dt>
      <dd className="tabular mt-0.5 text-xl font-black">{value}</dd>
      {detail && <dd className="tabular mt-0.5 text-xs text-balance text-muted">{detail}</dd>}
    </div>
  );
}
