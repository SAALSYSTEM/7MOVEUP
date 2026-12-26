import { PenLine, Plus, ScanBarcode, Search, Sparkles, X, type LucideIcon } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { foodRepository } from "@/data";
import { loadBaseFoods, type BaseFood } from "@/data/seed/base-foods";
import { packOf } from "@/domain/barcode";
import { foodLabel, portionNutrition, toPortion } from "@/domain/food";
import { searchFoods, searchText } from "@/domain/food-search";
import type { Food, FoodBarcode, FoodPortion } from "@/domain/types";
import { useData } from "@/hooks/use-data";
import { useEstimate } from "@/hooks/use-estimate";
import { useScanner } from "@/hooks/use-scanner";
import { amountText, formatAmount } from "@/lib/food-format";
import { useAiCode } from "@/services/estimate";

import { AmountSheet } from "./amount-sheet";
import { ItemSheet } from "./item-sheet";

const MAX_BASE_HITS = 30;

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  /** Text auf dem Knopf im Mengenfenster, z. B. „Zum Frühstück hinzufügen“ */
  submitLabel: string;
  onAdd: (portion: FoodPortion) => void;
  /** Zutaten für ein Rezept: Rezepte selbst ausblenden */
  ingredientsOnly?: boolean;
};

/**
 * Lebensmittel suchen oder scannen und hinzufügen – erst die eigene Liste, dann die Grunddatenbank, sonst selbst anlegen.
 * Plus in der eigenen Liste nimmt gleich die letzte Menge; das Fenster bleibt für weitere Lebensmittel offen.
 */
export function AddFoodSheet({ open, onClose, title, description, submitLabel, onAdd, ingredientsOnly }: Props) {
  const { t, language } = useApp();
  const { data: foods = [] } = useData(() => foodRepository.getFoods());
  const [base, setBase] = useState<BaseFood[]>();
  const [baseFailed, setBaseFailed] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [added, setAdded] = useState(false);
  /** `food` und `pack` nur bei Lebensmitteln aus der eigenen Liste */
  const [choice, setChoice] = useState<{ portion: FoodPortion; food?: Food; pack?: FoodBarcode }>();
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const { Scanner, ...scan } = useScanner();
  const { Estimate, ...estimate } = useEstimate();
  const aiCode = useAiCode();

  // bei jedem Öffnen frisch anfangen
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuery("");
      setAdded(false);
      setBaseFailed(false);
      setChoiceOpen(false);
      setCreateOpen(false);
    }
    scan.stop();
    estimate.stop();
  }

  // Grunddatenbank erst laden, wenn sie gebraucht wird – und nach dem Aufgleiten des Fensters, damit nichts ruckelt
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      loadBaseFoods(language)
        .then((list) => !cancelled && setBase(list))
        .catch(() => !cancelled && setBaseFailed(true));
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, language]);

  const mine = useMemo(() => {
    const list = foods.filter((food) => !ingredientsOnly || food.kind === "food").map((food) => ({ name: foodLabel(food), search: searchText(foodLabel(food)), food }));
    const names = list.map(({ name }) => name);
    // gleicher Name, andere Rezeptur: nur an den Werten zu unterscheiden
    return list.map((item) => ({ ...item, twin: names.indexOf(item.name) !== names.lastIndexOf(item.name) }));
  }, [foods, ingredientsOnly]);
  const hasQuery = deferredQuery.trim().length > 0;
  const mineHits = useMemo(() => searchFoods(mine, deferredQuery), [mine, deferredQuery]);
  const baseHits = useMemo(() => {
    if (!base || !deferredQuery.trim()) return [];
    const known = new Set(foods.map((food) => food.id));
    return searchFoods(base, deferredQuery).filter((food) => !known.has(food.id));
  }, [base, foods, deferredQuery]);

  const add = (portion: FoodPortion) => {
    setAdded(true);
    // Suche frei machen für das nächste Lebensmittel
    setQuery("");
    onAdd(portion);
  };
  const choose = (food: Food | BaseFood, code?: string) => {
    const own = "kind" in food ? food : undefined;
    setChoice({ portion: toPortion(food), food: own, pack: own && packOf(own, code) });
    setChoiceOpen(true);
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={title}
        description={description}
        tall
        // Escape schließt nur das oberste Fenster
        dismissible={!choiceOpen && !createOpen && !scan.open && !estimate.open}
        footer={
          added && (
            <Button size="lg" className="w-full" onClick={onClose}>
              {t("food.done")}
            </Button>
          )
        }
      >
        <div className="sticky top-0 z-10 -mx-1 flex gap-2 bg-card px-1 pb-3">
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-subtle" aria-hidden />
            <input
              type="search"
              aria-label={t("food.search")}
              placeholder={t("food.search")}
              value={query}
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="search"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="h-12 w-full rounded-2xl border border-line bg-bg pl-11 pr-11 text-[16px] font-semibold text-fg outline-none placeholder:font-normal placeholder:text-subtle focus:border-accent/70 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-muted"
                aria-label={t("food.clearSearch")}
              >
                <X size={16} aria-hidden />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void scan.start()}
            aria-label={t("scan.title")}
            className="flex h-12 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-black active:scale-95"
          >
            <ScanBarcode size={24} strokeWidth={2.2} aria-hidden />
          </button>
        </div>

        <div className="space-y-5">
          {mineHits.length > 0 && (
            <Section title={t("food.mine")}>
              {mineHits.map(({ food, name, twin }) => {
                const portion = toPortion(food);
                const amount = amountText(t, language, portion);
                const kcal = formatAmount(portionNutrition(portion).kcal, language);
                const detail = food.kind === "recipe" && !food.lastAmount ? t("food.recipeLine", { kcal }) : t(food.lastAmount ? "food.last" : "food.usual", { amount, kcal });
                return (
                  <Row
                    key={food.id}
                    name={name}
                    detail={twin ? `${detail} · ${t("food.kcalPer100", { kcal: formatAmount(food.per100.kcal, language), unit: food.base })}` : detail}
                    chooseLabel={t("food.chooseAmount", { name })}
                    onChoose={() => choose(food)}
                    addLabel={t("food.quickAdd", { name, amount })}
                    onAdd={() => add(portion)}
                  />
                );
              })}
            </Section>
          )}
          {!hasQuery && mine.length === 0 && <p className="text-sm leading-relaxed text-muted">{t("food.mineEmpty")}</p>}

          {hasQuery && baseHits.length > 0 && (
            <Section title={t("food.base")}>
              {baseHits.slice(0, MAX_BASE_HITS).map((food) => (
                <Row
                  key={food.id}
                  name={food.name}
                  detail={t("food.per100Line", { kcal: formatAmount(food.per100.kcal, language), protein: formatAmount(food.per100.protein, language), unit: food.base })}
                  chooseLabel={t("food.chooseAmount", { name: food.name })}
                  onChoose={() => choose(food)}
                />
              ))}
              {baseHits.length > MAX_BASE_HITS && <li className="px-1 pt-1 text-[13px] text-subtle">{t("food.moreHits")}</li>}
            </Section>
          )}
          {baseFailed && <p className="text-sm text-warning">{t("food.baseError")}</p>}
          {hasQuery && base && mineHits.length === 0 && baseHits.length === 0 && <p className="text-sm text-muted">{t("food.noHits", { query: deferredQuery.trim() })}</p>}

          <section>
            <h3 className="mb-2 text-[13px] font-bold text-muted">{t("food.missing")}</h3>
            <div className="space-y-2">
              <OtherWay icon={PenLine} title={t("food.create")} hint={t("food.createHint")} onClick={() => setCreateOpen(true)} />
              {/* bewusst zuletzt: Suchen, Scannen und Anlegen sind genauer */}
              {aiCode && !ingredientsOnly && <OtherWay icon={Sparkles} title={t("ai.open")} hint={t("ai.openHint")} onClick={() => void estimate.start()} />}
            </div>
          </section>
        </div>
      </Sheet>

      <AmountSheet
        open={open && choiceOpen}
        onClose={() => setChoiceOpen(false)}
        portion={choice?.portion}
        food={choice?.food}
        pack={choice?.pack}
        submitLabel={submitLabel}
        onSubmit={(portion) => {
          setChoiceOpen(false);
          add(portion);
        }}
      />
      <ItemSheet
        open={open && createOpen}
        onClose={() => setCreateOpen(false)}
        draft={{ name: query.trim().replace(/^./, (first) => first.toUpperCase()) }}
        onSaved={(food) => {
          setCreateOpen(false);
          choose(food);
        }}
      />
      {Scanner && (
        <Scanner.ScanProduct
          open={open && scan.open}
          onClose={scan.stop}
          onFood={(food, code) => {
            scan.stop();
            choose(food, code);
          }}
        />
      )}
      {Estimate && (
        <Estimate.EstimateSheet open={open && estimate.open} onClose={estimate.stop} initialText={query.trim()} submitLabel={submitLabel} onAdd={add} />
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[13px] font-bold text-muted">{title}</h3>
      <ul className="space-y-2">{children}</ul>
    </section>
  );
}

/** Knopf unter „Nicht dabei?“ */
function OtherWay({ icon: Icon, title, hint, onClick }: { icon: LucideIcon; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-line px-3.5 py-1.5 text-left">
      <Icon size={20} className="shrink-0 text-accent-light" aria-hidden />
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[13px] text-muted">{hint}</span>
      </span>
    </button>
  );
}

type RowProps = {
  name: string;
  detail: string;
  chooseLabel: string;
  onChoose: () => void;
  /** nur in der eigenen Liste: Plus trägt sofort die übliche Menge ein */
  addLabel?: string;
  onAdd?: () => void;
};

function Row({ name, detail, chooseLabel, onChoose, addLabel, onAdd }: RowProps) {
  return (
    <li className="flex items-center gap-2 rounded-2xl bg-elevated pr-2">
      <button type="button" onClick={onChoose} className="min-h-12 min-w-0 flex-1 py-1.5 pl-3.5 text-left" aria-label={onAdd ? chooseLabel : undefined}>
        <span className="block text-[15px] font-bold leading-snug">{name}</span>
        <span className="tabular mt-0.5 block text-[13px] text-muted">{detail}</span>
      </button>
      <button
        type="button"
        onClick={onAdd ?? onChoose}
        aria-label={addLabel ?? chooseLabel}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent-light active:scale-95"
      >
        <Plus size={20} strokeWidth={2.4} aria-hidden />
      </button>
    </li>
  );
}
