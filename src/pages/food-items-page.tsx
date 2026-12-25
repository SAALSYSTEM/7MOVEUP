import { ChevronRight, ClipboardPaste, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { FoodTabs } from "@/components/food/food-tabs";
import { ImportSheet } from "@/components/food/import-sheet";
import { ItemSheet } from "@/components/food/item-sheet";
import { AppHeader, PageTitle } from "@/components/layout/app-header";
import { EmptyState, Page } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { foodRepository } from "@/data";
import { foodLabel, portionNutrition } from "@/domain/food";
import type { Food } from "@/domain/types";
import { useData } from "@/hooks/use-data";
import { formatAmount, pieceLabel, recipeSummary } from "@/lib/food-format";

const SOURCE_URL = "https://blsdb.de";
const PRODUCTS_URL = "https://world.openfoodfacts.org";

/** Essen · Lebensmittel: Rezepte und alles, was selbst angelegt oder schon einmal gegessen wurde. */
export function FoodItemsPage() {
  const { t, language } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: foods } = useData(() => foodRepository.getFoods());
  const [item, setItem] = useState<{ food?: Food; open: boolean }>({ open: false });
  const [importOpen, setImportOpen] = useState(false);

  const recipes = foods?.filter((food) => food.kind === "recipe") ?? [];
  const items = foods?.filter((food) => food.kind === "food") ?? [];
  const number = (value: number, decimals = 0) => formatAmount(value, language, decimals);
  const closeItem = () => setItem((prev) => ({ ...prev, open: false }));

  const itemDetail = (food: Food) =>
    food.piece
      ? t("food.pieceLine", {
          piece: pieceLabel(t, food.piece.kind, 1),
          weight: number(food.piece.weight, 1),
          unit: food.base,
          kcal: number(portionNutrition({ ...food, amount: 1, unit: "piece" }).kcal),
        })
      : t("food.per100Line", { kcal: number(food.per100.kcal), protein: number(food.per100.protein), unit: food.base });

  return (
    <Page>
      <AppHeader left={<PageTitle>{t("food.title")}</PageTitle>} className="mb-2.5" />
      <FoodTabs value="items" />

      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => navigate("/food/recipes/new")}>
          <Plus size={17} strokeWidth={2.4} aria-hidden /> {t("food.newRecipeShort")}
        </Button>
        <Button variant="secondary" onClick={() => setItem({ open: true })}>
          <Plus size={17} strokeWidth={2.4} aria-hidden /> {t("food.newItemShort")}
        </Button>
      </div>

      {foods && (
        <>
          <List title={t("food.recipes")}>
            {recipes.length > 0 ? (
              recipes.map((recipe) => (
                <Row key={recipe.id} name={recipe.name} detail={recipeSummary(t, language, recipe)} onClick={() => navigate(`/food/recipes/${recipe.id}`)} />
              ))
            ) : (
              <EmptyState>{t("food.recipesEmpty")}</EmptyState>
            )}
          </List>
          {items.length > 0 && (
            <List title={t("food.mine")}>
              {items.map((food) => (
                <Row key={food.id} name={foodLabel(food)} detail={itemDetail(food)} onClick={() => setItem({ food, open: true })} />
              ))}
            </List>
          )}
        </>
      )}

      <Button variant="ghost" className="mt-4 w-full" onClick={() => setImportOpen(true)}>
        <ClipboardPaste size={16} aria-hidden /> {t("food.import")}
      </Button>
      <div className="mt-4 space-y-2 px-1 text-xs leading-relaxed text-subtle">
        <Source text={t("food.source")} link={t("food.sourceLink")} url={SOURCE_URL} />
        <Source text={t("food.sourceProducts")} link="Open Food Facts" url={PRODUCTS_URL} />
      </div>

      <ItemSheet
        open={item.open}
        onClose={closeItem}
        food={item.food}
        onSaved={() => {
          closeItem();
          toast(t("common.saved"));
        }}
        onDeleted={closeItem}
      />
      <ImportSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(food) => {
          setImportOpen(false);
          toast(t("food.imported", { name: foodLabel(food) }));
        }}
      />
    </Page>
  );
}

/** Quellenangabe mit Verweis an der Stelle „{link}“ */
function Source({ text, link, url }: { text: string; link: string; url: string }) {
  const [before, after] = text.split("{link}");
  return (
    <p>
      {before}
      <a href={url} target="_blank" rel="noreferrer" className="underline">
        {link}
      </a>
      {after}
    </p>
  );
}

function List({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 text-[13px] font-bold text-muted">{title}</h2>
      <Card className="divide-y divide-line overflow-hidden has-[.border-dashed]:border-0">{children}</Card>
    </section>
  );
}

function Row({ name, detail, onClick }: { name: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center justify-between gap-3 py-1.5 pl-4 pr-3 text-left active:bg-white/5">
      <span className="min-w-0">
        <span className="block text-[15px] font-bold leading-snug">{name}</span>
        <span className="tabular mt-0.5 block text-[13px] text-muted">{detail}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
    </button>
  );
}
