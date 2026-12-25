import { ClipboardPaste } from "lucide-react";
import { useId, useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { FieldError, Label } from "@/components/ui/label";
import { Sheet } from "@/components/ui/sheet";
import { foodRepository } from "@/data";
import type { FoodInput } from "@/data/repositories";
import { findByBarcode } from "@/domain/barcode";
import { foodLabel, totalOf } from "@/domain/food";
import type { Food } from "@/domain/types";
import { useOnce } from "@/hooks/use-once";
import { formatAmount } from "@/lib/food-format";
import { readShared } from "@/lib/food-share";

/** Geteiltes Rezept oder Lebensmittel aus einer Nachricht übernehmen. */
export function ImportSheet({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: (food: Food) => void }) {
  const { t } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title={t("food.import")} description={t("food.importHint")}>
      <ImportForm onImported={onImported} />
    </Sheet>
  );
}

function ImportForm({ onImported }: { onImported: (food: Food) => void }) {
  const { t, language } = useApp();
  const id = useId();
  const [text, setText] = useState("");
  const { once } = useOnce();
  const shared = readShared(text);
  const number = (value: number) => formatAmount(value, language);

  const paste = async () => {
    try {
      setText(await navigator.clipboard.readText());
    } catch {
      // kein Zugriff auf die Zwischenablage → von Hand ins Feld einfügen
      document.getElementById(id)?.focus();
    }
  };

  const apply = (food: FoodInput) =>
    once(async () => {
      // was hier schon einen Barcode hat, behält ihn
      const foods = await foodRepository.getFoods();
      onImported(await foodRepository.saveFood({ ...food, barcodes: food.barcodes?.filter(({ code }) => !findByBarcode(foods, code)) }));
    });

  const portion = shared && totalOf([{ ...shared, ...(shared.kind === "recipe" ? { amount: 1, unit: "piece" } : { amount: 100, unit: "base" }) }]);

  return (
    <div className="space-y-4 pb-2">
      <Button variant="secondary" className="w-full" onClick={() => void paste()}>
        <ClipboardPaste size={17} aria-hidden /> {t("food.importPaste")}
      </Button>
      <div>
        <Label htmlFor={id}>{t("food.importField")}</Label>
        <Textarea id={id} value={text} onChange={(e) => setText(e.target.value)} className="min-h-24" />
        <FieldError>{text.trim() && !shared && t("food.importInvalid")}</FieldError>
      </div>
      {shared && portion && (
        <Card className="p-4">
          <p className="font-bold">{foodLabel(shared)}</p>
          <p className="tabular mt-1 text-sm text-muted">
            {shared.kind === "recipe" ? `1 ${t("food.piece.portion.one")}` : `100 ${shared.base}`}: {number(portion.kcal)} kcal, {number(portion.protein)} g {t("food.protein")},{" "}
            {number(portion.carbs)} g {t("food.carbs")}, {number(portion.fat)} g {t("food.fat")}
          </p>
          {shared.ingredients && <p className="mt-1 text-sm text-subtle">{shared.ingredients.map((i) => i.name).join(", ")}</p>}
        </Card>
      )}
      <Button size="lg" className="w-full" disabled={!shared} onClick={() => shared && void apply(shared)}>
        {t("food.apply")}
      </Button>
    </div>
  );
}
