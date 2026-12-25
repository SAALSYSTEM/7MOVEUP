import { ChevronRight, CircleCheck, Link2, PenLine, ScanBarcode, TriangleAlert } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FieldError, Label } from "@/components/ui/label";
import { Sheet } from "@/components/ui/sheet";
import { foodRepository } from "@/data";
import { findByBarcode, normalizeBarcode, withBarcode } from "@/domain/barcode";
import { checkPer100, foodLabel } from "@/domain/food";
import { searchFoods, searchText } from "@/domain/food-search";
import type { Food, FoodBarcode, Nutrition } from "@/domain/types";
import { useData } from "@/hooks/use-data";
import type { TranslationKey } from "@/i18n";
import { formatAmount } from "@/lib/food-format";
import { cn } from "@/lib/utils";
import { lookUpProduct, type Lookup, type Product } from "@/services/open-food-facts";

import { BarcodeCamera } from "./barcode-camera";
import { ItemSheet } from "./item-sheet";

/**
 * Alles rund ums Scannen. Dieses Modul wird erst beim ersten Antippen geladen (`useScanner`), damit Kamera, Erkennung
 * und Produktabfrage den Start der App nicht bremsen; der Service Worker hält es offline bereit.
 */

/** so lange ist der grüne Rahmen mindestens zu sehen */
const FOUND_MS = 350;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type CodeProps = { open: boolean; onClose: () => void; onCode: (code: string) => void; searching?: boolean };

/** Kamera, oder die Nummer von Hand */
function CodeInput({ open, onClose, onCode, searching }: CodeProps) {
  const { t } = useApp();
  const [typing, setTyping] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setTyping(false);
  }
  return (
    <>
      {open && !typing && <BarcodeCamera onClose={onClose} onType={() => setTyping(true)} onCode={onCode} message={t(searching ? "scan.searching" : "scan.recognized")} />}
      <Sheet open={open && typing} onClose={() => setTyping(false)} title={t("scan.type")}>
        <NumberForm onCode={onCode} searching={searching} />
      </Sheet>
    </>
  );
}

function NumberForm({ onCode, searching }: Pick<CodeProps, "onCode" | "searching">) {
  const { t } = useApp();
  const id = useId();
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const code = normalizeBarcode(text);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (code && !searching) onCode(code);
  };

  return (
    <form onSubmit={submit} className="space-y-5 pb-2">
      <div>
        <Label htmlFor={id}>{t("scan.number")}</Label>
        <Input id={id} value={text} inputMode="numeric" autoComplete="off" enterKeyHint="search" maxLength={20} aria-invalid={submitted && !code} onChange={(e) => setText(e.target.value)} className="tabular text-lg font-bold" />
        <FieldError>{submitted && !code && t("scan.numberInvalid")}</FieldError>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={searching}>
        {t(searching ? "scan.searching" : "scan.next")}
      </Button>
    </form>
  );
}

/** Nur die Nummer scannen, z. B. um einem Lebensmittel eine weitere Packung zuzuordnen. */
export function ScanCode({ onCode, ...props }: Omit<CodeProps, "searching">) {
  return <CodeInput {...props} onCode={(code) => void wait(FOUND_MS).then(() => onCode(code))} />;
}

type Step = "camera" | "check" | "missing" | "form" | "pick";
type Result = { code: string; lookup: Lookup };

/**
 * Vom Barcode zum Lebensmittel. Bekannte Barcodes führen sofort und ohne Internet ans Ziel. Unbekannte schlägt die App
 * bei Open Food Facts nach; die Werte werden einmal geprüft oder von Hand eingetragen und liegen danach auf dem Handy.
 */
export function ScanProduct({ open, onClose, onFood }: { open: boolean; onClose: () => void; onFood: (food: Food, code: string) => void }) {
  const { t, language } = useApp();
  const { data: foods = [] } = useData(() => foodRepository.getFoods());
  const items = foods.filter((food) => food.kind === "food");
  const [step, setStep] = useState<Step>("camera");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<Result>();
  /** steigt mit jedem Scan und beim Schließen: eine verspätete Antwort kommt dann nicht mehr an */
  const attempt = useRef(0);
  const saved = useRef(false);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setStep("camera");
    setSearching(false);
  }
  const close = () => {
    attempt.current += 1;
    onClose();
  };

  const find = async (code: string) => {
    const current = ++attempt.current;
    const pause = wait(FOUND_MS);
    const known = findByBarcode(await foodRepository.getFoods(), code);
    if (!known) setSearching(true);
    const [lookup] = await Promise.all([known ? undefined : lookUpProduct(code, language), pause]);
    if (current !== attempt.current) return;
    setSearching(false);
    if (known) return onFood(known, code);
    if (!lookup) return;
    saved.current = false;
    setResult({ code, lookup });
    setStep(lookup.status === "found" ? "check" : lookup.status === "incomplete" ? "form" : "missing");
  };

  /** Je Scan höchstens einmal speichern: Doppeltes Antippen legt nichts doppelt an. */
  const finish = async (save: () => Promise<Food>) => {
    if (saved.current || !result) return;
    saved.current = true;
    try {
      onFood(await save(), result.code);
    } catch (error) {
      saved.current = false;
      throw error;
    }
  };

  const { code = "", lookup } = result ?? {};
  const product = lookup && "product" in lookup ? lookup.product : undefined;
  const back = () => (lookup?.status === "incomplete" ? close() : setStep(lookup?.status === "found" ? "check" : "missing"));

  return (
    <>
      <CodeInput open={open && step === "camera"} onClose={close} onCode={(next) => void find(next)} searching={searching} />

      {lookup?.status === "found" && (
        <CheckSheet
          open={open && step === "check"}
          onClose={close}
          code={code}
          {...lookup}
          onConfirm={() => void finish(() => foodRepository.saveFood({ ...lookup.product, kind: "food", source: "own" }))}
          onChange={() => setStep("form")}
          onAttach={items.length > 0 ? () => setStep("pick") : undefined}
        />
      )}
      {lookup && (
        <MissingSheet
          open={open && step === "missing"}
          onClose={close}
          code={code}
          unreachable={lookup.status === "unreachable"}
          onRetry={() => void find(code)}
          onScan={() => setStep("camera")}
          onCreate={() => setStep("form")}
          onAttach={items.length > 0 ? () => setStep("pick") : undefined}
          searching={searching}
        />
      )}
      <ItemSheet
        open={open && step === "form"}
        onClose={back}
        draft={product ?? { barcodes: [{ code }] }}
        note={lookup?.status === "incomplete" ? t("scan.incomplete") : undefined}
        onSaved={(food) => onFood(food, code)}
      />
      <PickSheet
        open={open && step === "pick"}
        onClose={back}
        foods={items}
        scanned={lookup?.status === "found" ? lookup.product : undefined}
        onPick={(food) => {
          const barcode: FoodBarcode = product?.barcodes?.[0] ?? { code };
          void finish(() => foodRepository.saveFood(withBarcode(food, barcode)));
        }}
      />
    </>
  );
}

// ------------------------------------------------------------------ Gefunden: einmal prüfen

/** Reihenfolge wie auf der Packung */
const ROWS: { key: keyof Nutrition; labelKey: TranslationKey; part?: boolean }[] = [
  { key: "kcal", labelKey: "food.kcal" },
  { key: "fat", labelKey: "food.fat" },
  { key: "saturated", labelKey: "scan.saturated", part: true },
  { key: "carbs", labelKey: "food.carbs" },
  { key: "sugar", labelKey: "scan.sugar", part: true },
  { key: "fiber", labelKey: "scan.fiber" },
  { key: "protein", labelKey: "food.protein" },
  { key: "salt", labelKey: "scan.salt" },
];

type CheckProps = {
  open: boolean;
  onClose: () => void;
  code: string;
  product: Product;
  doubtful: boolean;
  onConfirm: () => void;
  onChange: () => void;
  onAttach?: () => void;
};

function CheckSheet({ open, onClose, code, product, doubtful, onConfirm, onChange, onAttach }: CheckProps) {
  const { t, language } = useApp();
  const { per100, base } = product;
  const packWeight = product.barcodes[0].packWeight;
  const size = packWeight && t("food.packSize", { weight: formatAmount(packWeight, language), unit: base });
  const problem = checkPer100(per100);
  // unmögliche Werte (z. B. mehr Zucker als Kohlenhydrate) lassen sich nur ändern, nicht übernehmen
  const impossible = problem !== undefined && problem !== "kcal_mismatch";
  const Icon = doubtful ? TriangleAlert : CircleCheck;
  const change = (
    <Button variant={impossible ? "primary" : "secondary"} size={impossible ? "lg" : "md"} className="w-full" onClick={onChange}>
      <PenLine size={17} aria-hidden /> {t("scan.change")}
    </Button>
  );
  const [before, after] = t("scan.source").split("{link}");

  return (
    <Sheet open={open} onClose={onClose} title={product.name} description={[product.brand, size].filter(Boolean).join(" · ") || undefined}>
      <div className="flex flex-col gap-3.5 pb-2">
        <div className={cn("flex items-center gap-2.5 rounded-[14px] px-3.5 py-3", doubtful ? "bg-warning/12 text-warning" : "bg-accent/12 text-[#ffb27a]")}>
          <Icon size={19} className="shrink-0" aria-hidden />
          <p className="text-sm font-semibold leading-snug">{t(doubtful ? "scan.doubtful" : "scan.check")}</p>
        </div>

        <div className="overflow-hidden rounded-[18px] border border-line bg-elevated pb-1">
          <p className="px-4 pb-2 pt-2.5 text-[13px] font-bold text-muted">{t("scan.per100", { unit: base })}</p>
          <dl>
            {ROWS.map(({ key, labelKey, part }) => {
              const value = per100[key];
              if (value === undefined) return null;
              return (
                <div key={key} className={cn("flex items-center justify-between px-4", part ? "min-h-8 text-sm text-muted" : "min-h-10 border-t border-line text-[15px] font-bold")}>
                  <dt className={cn(part && "pl-3.5")}>{t(labelKey)}</dt>
                  <dd className={cn("tabular", part ? "font-semibold" : "text-base font-extrabold")}>
                    {formatAmount(value, language, 2)} {key === "kcal" ? "kcal" : "g"}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        {!impossible && (
          <Button size="lg" className="w-full" onClick={onConfirm}>
            {t("scan.confirm")}
          </Button>
        )}
        {change}
        {onAttach && <AttachButton onClick={onAttach} />}
        <p className="text-center text-xs leading-relaxed text-muted">
          {before}
          <a href={`https://world.openfoodfacts.org/product/${code}`} target="_blank" rel="noreferrer" className="underline">
            Open Food Facts
          </a>
          {after}
          <br />
          {t("scan.code", { code })}
        </p>
      </div>
    </Sheet>
  );
}

function AttachButton({ onClick }: { onClick: () => void }) {
  const { t } = useApp();
  return (
    <Button variant="ghost" className="w-full" onClick={onClick}>
      <Link2 size={17} aria-hidden /> {t("scan.attach")}
    </Button>
  );
}

// ------------------------------------------------------------------ Nicht gefunden oder nicht erreichbar

type MissingProps = {
  open: boolean;
  onClose: () => void;
  code: string;
  unreachable: boolean;
  searching: boolean;
  onRetry: () => void;
  onScan: () => void;
  onCreate: () => void;
  onAttach?: () => void;
};

function MissingSheet({ open, onClose, code, unreachable, searching, onRetry, onScan, onCreate, onAttach }: MissingProps) {
  const { t } = useApp();
  // 13 Ziffern mit 2 vorn vergibt der Laden selbst; an der Frischetheke stecken Preis oder Gewicht darin
  const ownNumber = code.length === 13 && code.startsWith("2");
  return (
    <Sheet open={open} onClose={onClose} title={t(unreachable ? "scan.unreachable" : "scan.unknown")} description={t("scan.code", { code })}>
      <div className="flex flex-col gap-3 pb-2">
        <p className="mb-1.5 text-base leading-normal">{t(unreachable ? "scan.unreachableText" : ownNumber ? "scan.shopText" : "scan.unknownText")}</p>
        {unreachable && (
          <Button size="lg" className="w-full" onClick={onRetry} disabled={searching}>
            {t(searching ? "scan.searching" : "scan.retry")}
          </Button>
        )}
        <Button variant={unreachable ? "secondary" : "primary"} size={unreachable ? "md" : "lg"} className="w-full" onClick={onCreate}>
          {t("food.create")}
        </Button>
        {!unreachable && (
          <Button variant="secondary" className="w-full" onClick={onScan}>
            <ScanBarcode size={17} aria-hidden /> {t("scan.again")}
          </Button>
        )}
        {onAttach && <AttachButton onClick={onAttach} />}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Weitere Packung eines vorhandenen Lebensmittels

type PickProps = { open: boolean; onClose: () => void; foods: Food[]; scanned?: Product; onPick: (food: Food) => void };

/** Die App ordnet nie von selbst zu, auch nicht bei gleichem Namen. Zum Vergleichen stehen überall die Werte dabei. */
function PickSheet({ open, onClose, foods, scanned, onPick }: PickProps) {
  const { t, language } = useApp();
  const values = ({ per100, base }: Pick<Food, "per100" | "base">) => ({ kcal: formatAmount(per100.kcal, language), protein: formatAmount(per100.protein, language, 1), unit: base });
  return (
    <Sheet open={open} onClose={onClose} title={t("scan.pick")} description={scanned ? t("scan.pickValues", values(scanned)) : t("scan.pickHint")} tall>
      <PickList foods={foods} detail={(food) => t("food.per100Line", values(food))} onPick={onPick} />
    </Sheet>
  );
}

function PickList({ foods, detail, onPick }: Pick<PickProps, "foods" | "onPick"> & { detail: (food: Food) => string }) {
  const { t } = useApp();
  const [query, setQuery] = useState("");
  const list = foods.map((food) => ({ name: foodLabel(food), search: searchText(foodLabel(food)), food }));
  const hits = searchFoods(list, query);
  return (
    <div className="space-y-3">
      {foods.length > 6 && <Input type="search" aria-label={t("food.search")} placeholder={t("food.search")} value={query} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />}
      {hits.length > 0 ? (
        <Card className="divide-y divide-line overflow-hidden">
          {hits.map(({ food, name }) => (
            <button key={food.id} type="button" onClick={() => onPick(food)} className="flex min-h-14 w-full items-center justify-between gap-3 py-1.5 pl-4 pr-3 text-left active:bg-white/5">
              <span className="min-w-0">
                <span className="block text-[15px] font-bold leading-snug">{name}</span>
                <span className="tabular mt-0.5 block text-[13px] text-muted">{detail(food)}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
            </button>
          ))}
        </Card>
      ) : (
        <p className="text-sm text-muted">{t("food.noHits", { query: query.trim() })}</p>
      )}
    </div>
  );
}
