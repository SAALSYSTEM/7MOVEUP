import "fake-indexeddb/auto";

import Dexie from "dexie";
import { describe, expect, it } from "vitest";

import { backupReminder } from "@/domain/backup-reminder";
import { findByBarcode, packOf, withBarcode } from "@/domain/barcode";
import { foodLabel, portionNutrition, recipeValues, toPortion, totalOf } from "@/domain/food";
import { EXTRA_NUTRIENTS, type FoodPortion, type Nutrition } from "@/domain/types";

import { BACKUP_SCHEMA_VERSION, parseBackup } from "./backup";
import { completeValues } from "./local/complete-values";
import { MoveUpDatabase } from "./local/db";
import { createLocalBackupService } from "./local/local-backup";
import { createLocalRepositories } from "./local/local-repositories";

function freshDb(name: string) {
  const db = new MoveUpDatabase(name);
  const repos = createLocalRepositories(db);
  return { db, repos, food: repos.food, backup: createLocalBackupService(db, repos) };
}

/** damit zwei Eingaben nicht in derselben Millisekunde liegen */
const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

const skyr: FoodPortion = { foodId: "bls-M710100", name: "Skyr", base: "g", per100: { kcal: 64, protein: 10.3, carbs: 3.2, fat: 0.8, sugar: 3.1 }, amount: 250, unit: "base" };
const nut: FoodPortion = { foodId: "bls-H180100", name: "Paranuss", base: "g", per100: { kcal: 704, protein: 17, carbs: 2.8, fat: 68.1, sugar: 2.4 }, piece: { kind: "piece", weight: 5 }, amount: 1, unit: "piece" };
const whey = { kind: "food" as const, source: "own" as const, name: "Whey", base: "g" as const, per100: { kcal: 392, protein: 78, carbs: 6.5, fat: 6 }, piece: { kind: "portion" as const, weight: 30 } };
const recipe = (portions: FoodPortion[]) => {
  const ingredients = portions.map((p, i) => ({ ...p, id: `i${i}` }));
  return { kind: "recipe" as const, source: "own" as const, name: "Mein Frühstück", ingredients, ...recipeValues(ingredients, 1) };
};

describe("Essen eintragen", () => {
  it("merkt sich Lebensmittel aus der Grunddatenbank samt letzter Menge – beim nächsten Mal ohne Suche", async () => {
    const { food } = freshDb("food-remember");
    expect(await food.getFoods()).toEqual([]);
    await food.addEntries("2026-12-24", "breakfast", [skyr]);
    await food.addEntries("2026-12-25", "breakfast", [{ ...skyr, amount: 200 }]);
    const foods = await food.getFoods();
    expect(foods).toHaveLength(1);
    expect(foods[0]).toMatchObject({ id: "bls-M710100", source: "bls", lastAmount: { amount: 200, unit: "base" } });
    expect(toPortion(foods[0])).toEqual({ ...skyr, amount: 200, piece: undefined });
  });

  it("liefert die Einträge des Zeitraums in der Reihenfolge der Eingabe", async () => {
    const { food } = freshDb("food-order");
    await food.addEntries("2026-12-25", "lunch", [nut]);
    await pause();
    await food.addEntries("2026-12-25", "breakfast", [skyr, nut]);
    await food.addEntries("2026-12-10", "breakfast", [skyr]);
    const entries = await food.getEntries("2026-12-20", "2026-12-25");
    expect(entries.map((e) => `${e.meal} ${e.name}`)).toEqual(["lunch Paranuss", "breakfast Skyr", "breakfast Paranuss"]);
    expect(totalOf(entries).kcal).toBe(35 + 160 + 35);
    await food.deleteEntries([entries[0].id]);
    expect(await food.getEntries("2026-12-25", "2026-12-25")).toHaveLength(2);
  });

  it("korrigierte Menge und Stückgewicht gelten auch beim nächsten Mal", async () => {
    const { food } = freshDb("food-correct");
    const [older] = await food.addEntries("2026-12-24", "snacks", [nut]);
    await pause();
    const [latest] = await food.addEntries("2026-12-25", "snacks", [nut]);
    await food.updateEntry(latest.id, { amount: 2, unit: "piece", piece: { kind: "piece", weight: 4 } });
    expect(await food.getFood("bls-H180100")).toMatchObject({ piece: { weight: 4 }, lastAmount: { amount: 2, unit: "piece" } });
    // ein älterer Eintrag ändert den Vorschlag nicht mehr
    await food.updateEntry(older.id, { amount: 9, unit: "piece", piece: { kind: "piece", weight: 4 } });
    expect((await food.getFood("bls-H180100"))?.lastAmount?.amount).toBe(2);
  });

  it("alte Einträge ändern das heutige Stückgewicht nicht – weder beim Korrigieren noch beim Rückgängigmachen", async () => {
    const { food } = freshDb("food-old-piece");
    const slice = (weight: number) => ({ kind: "slice" as const, weight });
    const bread = await food.saveFood({ ...whey, name: "Brot", piece: slice(40) });
    const current = async () => {
      const { piece, lastAmount } = (await food.getFood(bread.id))!;
      return [piece?.weight, lastAmount?.amount];
    };
    const [monday] = await food.addEntries("2026-12-21", "breakfast", [toPortion(bread)]);
    await pause();
    // neue Packung: beim Eintragen 55 g je Scheibe eingestellt
    const [friday] = await food.addEntries("2026-12-25", "breakfast", [{ ...toPortion(bread), piece: slice(55), amount: 2 }]);
    expect(await current()).toEqual([55, 2]);

    await food.updateEntry(monday.id, { amount: 3, unit: "piece", piece: monday.piece });
    expect(await current()).toEqual([55, 2]);
    // auch ein berichtigtes Gewicht vom Montag betrifft nur den Montag
    await food.updateEntry(monday.id, { piece: slice(45) });
    expect(await current()).toEqual([55, 2]);
    const before = await food.getEntries("2026-12-21", "2026-12-21");
    await food.deleteEntries([monday.id]);
    await food.restoreEntries(before);
    expect(await food.getEntries("2026-12-21", "2026-12-21")).toEqual(before);
    expect(await current()).toEqual([55, 2]);

    // in der Liste berichtigt: Den neuesten Eintrag zu ändern, dreht das nicht zurück
    await food.saveFood({ ...bread, piece: slice(50) });
    await food.updateEntry(friday.id, { amount: 1, unit: "piece", piece: friday.piece });
    expect(await current()).toEqual([50, 1]);
    // dort ausdrücklich geändert, zählt es
    await food.updateEntry(friday.id, { amount: 1, unit: "piece", piece: slice(52) });
    expect(await current()).toEqual([52, 1]);
  });

  it("ein geändertes Stückgewicht wird auch gemerkt, wenn danach schon wieder dasselbe eingetragen wurde", async () => {
    const { food } = freshDb("food-same-day-piece");
    const [breakfast] = await food.addEntries("2026-12-25", "breakfast", [nut]);
    await pause();
    const [snack] = await food.addEntries("2026-12-25", "snacks", [{ ...nut, amount: 3 }]);
    await food.updateEntry(breakfast.id, { amount: 1, unit: "piece", piece: { kind: "piece", weight: 4 } });
    expect(await food.getFood("bls-H180100")).toMatchObject({ piece: { weight: 4 }, lastAmount: { amount: 3 } });
    expect((await food.getEntries("2026-12-25", "2026-12-25")).find((e) => e.id === snack.id)).toEqual(snack);
  });
});

describe("Eigene Lebensmittel und Rezepte", () => {
  it("geänderte Werte gelten ab jetzt auch in Rezepten, frühere Tage bleiben unverändert", async () => {
    const { food } = freshDb("food-change");
    const own = await food.saveFood(whey);
    const breakfast = await food.saveFood(recipe([skyr, { ...toPortion(own) }]));
    await food.addEntries("2026-12-24", "breakfast", [toPortion(breakfast)]);
    const before = portionNutrition(toPortion(breakfast)).kcal;

    await food.saveFood({ ...whey, id: own.id, name: "Whey neu", per100: { ...whey.per100, kcal: 492 } });
    const changed = await food.getFood(breakfast.id);
    expect(portionNutrition(toPortion(changed!)).kcal).toBeCloseTo(before + 30);
    expect(changed?.ingredients?.[1].name).toBe("Whey neu");
    const [entry] = await food.getEntries("2026-12-24", "2026-12-24");
    expect(portionNutrition(entry).kcal).toBeCloseTo(before);
  });

  it("neuer Name gilt in der Liste, in Rezepten und am geänderten Eintrag – andere Tage behalten ihren", async () => {
    const { food } = freshDb("food-rename");
    const own = await food.saveFood({ ...whey, brand: "ESN" });
    const breakfast = await food.saveFood(recipe([skyr, toPortion(own)]));
    await food.addEntries("2026-12-24", "breakfast", [toPortion(own)]);
    const [entry] = await food.addEntries("2026-12-25", "breakfast", [toPortion(own)]);

    // wie im Mengenfenster: erst das Lebensmittel, dann der Eintrag
    const renamed = await food.saveFood({ ...own, name: "Whey Vanille" });
    await food.updateEntry(entry.id, { name: foodLabel(renamed), amount: 2, unit: "piece" });

    expect(await food.getFood(own.id)).toMatchObject({ name: "Whey Vanille", brand: "ESN", per100: whey.per100, piece: whey.piece, lastAmount: { amount: 2, unit: "piece" } });
    expect((await food.getFood(breakfast.id))?.ingredients?.map((i) => i.name)).toEqual(["Skyr", "Whey Vanille, ESN"]);
    const entries = await food.getEntries("2026-12-24", "2026-12-25");
    expect(entries.map((e) => [e.name, e.amount])).toEqual([["Whey, ESN", 1], ["Whey Vanille, ESN", 2]]);
  });

  it("ein Stückgewicht, das nur im Rezept angepasst wurde, bleibt beim Umbenennen des Lebensmittels", async () => {
    const { food } = freshDb("food-recipe-piece");
    const own = await food.saveFood(whey);
    const breakfast = await food.saveFood(recipe([skyr, { ...toPortion(own), piece: { kind: "portion", weight: 45 } }]));
    await food.saveFood({ ...own, name: "Whey Vanille" });
    const after = (await food.getFood(breakfast.id))!;
    expect(after.ingredients?.[1]).toMatchObject({ name: "Whey Vanille", piece: { weight: 45 } });
    expect(after.per100).toEqual(breakfast.per100);
  });

  it("Löschen nimmt es nur aus der Liste – Tage und Rezepte behalten ihre Werte", async () => {
    const { food } = freshDb("food-delete");
    const own = await food.saveFood(whey);
    const breakfast = await food.saveFood(recipe([toPortion(own)]));
    await food.addEntries("2026-12-25", "breakfast", [toPortion(own), toPortion(breakfast)]);
    await food.deleteFood(own.id);
    expect((await food.getFoods()).map((f) => f.name)).toEqual(["Mein Frühstück"]);
    expect((await food.getFood(breakfast.id))?.ingredients).toHaveLength(1);
    expect((await food.getEntries("2026-12-25", "2026-12-25")).map((e) => Math.round(portionNutrition(e).kcal))).toEqual([118, 118]);
    // gelöschtes eigenes Lebensmittel entsteht durch „Wie gestern“ nicht wieder neu
    await food.addEntries("2026-12-26", "breakfast", [toPortion(own)]);
    expect(await food.getFood(own.id)).toBeUndefined();
  });

  it("Rezept neu speichern behält Kennung und Erstelldatum", async () => {
    const { food } = freshDb("food-recipe-edit");
    const first = await food.saveFood(recipe([skyr]));
    const second = await food.saveFood({ ...recipe([skyr, nut]), id: first.id });
    expect(second).toMatchObject({ id: first.id, createdAt: first.createdAt });
    expect(await food.getFoods()).toHaveLength(1);
  });
});

describe("Barcodes", () => {
  const SMALL = "4388860260373";
  const BIG = "4337256571074";
  /** wie nach dem ersten Scan */
  const scanned = {
    kind: "food" as const,
    source: "own" as const,
    origin: "openfoodfacts" as const,
    name: "Skyr Natur",
    brand: "ja!",
    barcodes: [{ code: SMALL, packWeight: 500 }],
    base: "g" as const,
    per100: { kcal: 64, protein: 11, carbs: 4, fat: 0.2 },
  };

  it("mehrere Barcodes führen zum selben Produkt, jeder mit seiner Packungsgröße", async () => {
    const { food } = freshDb("barcode-sizes");
    const saved = await food.saveFood(scanned);
    await food.saveFood(withBarcode(saved, { code: BIG, packWeight: 1000 }));
    const foods = await food.getFoods();
    expect(foods).toHaveLength(1);
    for (const [code, packWeight] of [[SMALL, 500], [BIG, 1000]] as const) {
      const found = findByBarcode(foods, code)!;
      expect([found.id, packOf(found, code)?.packWeight]).toEqual([saved.id, packWeight]);
    }
  });

  it("gleicher Name, andere Rezeptur: bleiben zwei Produkte, jedes mit eigenen Werten", async () => {
    const { food } = freshDb("barcode-recipes");
    const first = await food.saveFood(scanned);
    const second = await food.saveFood({ ...scanned, barcodes: [{ code: BIG, packWeight: 500 }], per100: { ...scanned.per100, kcal: 72, carbs: 6 } });
    const foods = await food.getFoods();
    expect(foods).toHaveLength(2);
    expect(findByBarcode(foods, SMALL)).toMatchObject({ id: first.id, per100: { kcal: 64 } });
    expect(findByBarcode(foods, BIG)).toMatchObject({ id: second.id, per100: { kcal: 72 } });
  });

  it("ein Barcode gehört nie zu zwei Produkten – er wandert zum zuletzt gespeicherten", async () => {
    const { food } = freshDb("barcode-unique");
    const first = await food.saveFood({ ...scanned, barcodes: [{ code: SMALL, packWeight: 500 }, { code: BIG }] });
    await pause();
    const second = await food.saveFood({ ...scanned, name: "Skyr neue Rezeptur" });
    const foods = await food.getFoods();
    expect(findByBarcode(foods, SMALL)?.id).toBe(second.id);
    const rest = foods.find((f) => f.id === first.id)!;
    expect(rest).toMatchObject({ name: "Skyr Natur", barcodes: [{ code: BIG }], per100: scanned.per100 });
    expect(rest.updatedAt > first.updatedAt).toBe(true); // zählt als Änderung, damit ein altes Backup davor warnt
  });

  it("merkt sich die letzte Menge; Korrekturen und neue Barcodes ändern daran und an früheren Tagen nichts", async () => {
    const { food } = freshDb("barcode-last");
    const saved = await food.saveFood(scanned);
    const [entry] = await food.addEntries("2026-12-24", "breakfast", [{ ...toPortion(saved), amount: 250 }]);
    expect(entry.name).toBe("Skyr Natur, ja!");
    const used = (await food.getFood(saved.id))!;
    // die Marke wandert nicht in den Namen
    expect(used).toMatchObject({ name: "Skyr Natur", brand: "ja!", barcodes: scanned.barcodes, origin: "openfoodfacts" });
    await food.saveFood(withBarcode({ ...used, origin: undefined, per100: { ...used.per100, kcal: 66 } }, { code: BIG }));
    const after = (await food.getFood(saved.id))!;
    expect(toPortion(after)).toMatchObject({ amount: 250, unit: "base", per100: { kcal: 66 } });
    expect(await food.getEntries("2026-12-24", "2026-12-24")).toEqual([entry]);
  });
});

describe("Wasser", () => {
  it("speichert eine Menge je Tag, 0 entfernt den Tag", async () => {
    const { food, db } = freshDb("water");
    expect(await food.getWater("2026-12-25")).toBe(0);
    await food.setWater("2026-12-25", 250);
    await food.setWater("2026-12-25", 500);
    await food.setWater("2026-12-24", 1000);
    expect([await food.getWater("2026-12-24"), await food.getWater("2026-12-25")]).toEqual([1000, 500]);
    await food.setWater("2026-12-25", 0);
    expect(await food.getWater("2026-12-25")).toBe(0);
    expect(await db.waterDays.count()).toBe(1);
  });
});

describe("Nährwerte nachtragen (Eingaben aus 1.9.0 und 1.10.0)", () => {
  const SKYR = { saturated: 0.5, fiber: 0.2, salt: 0.08, sugar: 3.1 };
  const only = <T extends FoodPortion>({ per100: { kcal, protein, carbs, fat, sugar }, ...rest }: T, withSugar: boolean) => ({
    ...rest,
    per100: { kcal, protein, carbs, fat, ...(withSugar ? { sugar } : {}) },
  });
  /** Stand wie nach 1.9.0 (nur kcal und Makros) bzw. 1.10.0 (dazu Zucker) */
  const filled = async (name: string, withSugar: boolean) => {
    const target = freshDb(name);
    const { food, db } = target;
    const own = await food.saveFood(whey);
    const breakfast = await food.saveFood(recipe([only(skyr, withSugar), only(nut, withSugar)]));
    const mixed = await food.saveFood({ ...recipe([only(skyr, withSugar), toPortion(own)]), name: "Mit Whey" });
    await food.addEntries("2026-12-25", "breakfast", [toPortion(breakfast), only(skyr, withSugar), toPortion(own)]);
    await pause();
    // selbst korrigiert: weicht von der Grunddatenbank ab
    await food.addEntries("2026-12-25", "lunch", [{ ...only(nut, withSugar), per100: { kcal: 650, protein: 17, carbs: 2.8, fat: 68.1 } }]);
    if (withSugar) await db.meta.put({ key: "sugarAdded", value: "1" }); // Merker aus 1.10.0
    return { ...target, own, breakfast, mixed };
  };
  const extras = (item: { per100: Nutrition } | undefined) => Object.fromEntries(EXTRA_NUTRIENTS.flatMap((key) => (item?.per100[key] === undefined ? [] : [[key, item.per100[key]]])));
  const main = ({ kcal, protein, carbs, fat }: Nutrition) => ({ kcal, protein, carbs, fat });

  it.each([
    ["1.9.0", false],
    ["1.10.0", true],
  ])("Stand aus %s: ergänzt Liste, Rezepte und Tage – nur bei unveränderten Werten", async (version, withSugar) => {
    const { db, food, own, breakfast, mixed } = await filled(`values-fill-${version}`, withSugar);
    const before = await food.getEntries("2026-12-25", "2026-12-25");
    await completeValues(db);

    expect(extras(await food.getFood("bls-M710100"))).toEqual(SKYR);
    const updated = (await food.getFood(breakfast.id))!;
    expect(updated.ingredients?.map(extras)).toEqual([SKYR, { sugar: 2.4, saturated: 16.7, fiber: 5.8, salt: 0.06 }]);
    const portion = portionNutrition(toPortion(updated));
    expect(portion.sugar).toBeCloseTo(250 * 0.031 + 5 * 0.024);
    expect(portion.fiber).toBeCloseTo(250 * 0.002 + 5 * 0.058);
    expect(portion.salt).toBeCloseTo(250 * 0.0008 + 5 * 0.0006);
    // eigene Lebensmittel und selbst korrigierte Werte bleiben unbekannt, damit auch das Rezept
    for (const id of [own.id, "bls-H180100"]) expect(extras(await food.getFood(id)), id).toEqual({});
    expect(extras(await food.getFood(mixed.id))).toEqual({});

    const entries = await food.getEntries("2026-12-25", "2026-12-25");
    expect(entries.map((e) => [e.name, Object.keys(extras(e)).length])).toEqual([["Mein Frühstück", 4], ["Skyr", 4], ["Whey", 0], ["Paranuss", 0]]);
    // sonst ist nichts anders
    expect(entries.map((e) => ({ ...e, per100: main(e.per100) }))).toEqual(before.map((e) => ({ ...e, per100: main(e.per100) })));
    expect(updated).toMatchObject({ updatedAt: breakfast.updatedAt, piece: breakfast.piece, per100: main(breakfast.per100) });
  });

  it("läuft nur einmal, nach dem Import einer älteren Datei aber wieder", async () => {
    const { db, food, backup } = await filled("values-once", false);
    const file = { ...JSON.parse(JSON.stringify(await backup.exportCurrentProfile())), schemaVersion: 3 };
    delete file.waterDays;
    await completeValues(db);
    const skyrFood = (await food.getFood("bls-M710100"))!;
    await db.foods.put({ ...skyrFood, per100: main(skyrFood.per100) });
    await completeValues(db);
    expect(extras(await food.getFood("bls-M710100"))).toEqual({});

    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await backup.importReplacingCurrentProfile(parsed.backup);
    expect(extras(await food.getFood("bls-M710100"))).toEqual(SKYR);
  });

  it("lässt einen selbst geänderten Zuckerwert und alles daneben, wie es ist", async () => {
    const { db, food } = freshDb("values-own-sugar");
    await food.addEntries("2026-12-25", "snacks", [{ ...skyr, per100: { ...skyr.per100, sugar: 2 } }]);
    await completeValues(db);
    expect(extras((await food.getEntries("2026-12-25", "2026-12-25"))[0])).toEqual({ sugar: 2 });
  });

  it("macht bei leerer Liste nichts", async () => {
    const { db, food } = freshDb("values-empty");
    await completeValues(db);
    expect(await food.getFoods()).toEqual([]);
  });
});

describe("Datenbank: Update und Rückweg", () => {
  /** Tabellen von 1.8.1 */
  const openOld = async (name: string) => {
    const old = new Dexie(name);
    old.version(1).stores({
      meta: "key",
      profiles: "id",
      settings: "profileId",
      customExercises: "id, profileId",
      exerciseNotes: "[profileId+exerciseId], profileId",
      plans: "id, profileId",
      sessions: "id, profileId, [profileId+startedAt]",
    });
    old.version(2).stores({ bodySettings: "profileId", measurements: "id, profileId, [profileId+date]" });
    await old.open();
    return old;
  };

  it("vorhandene Daten bleiben beim Update unverändert; auch zurück auf 1.8.1 und wieder vor geht nichts verloren", async () => {
    const name = "food-up-and-down";
    const stamp = "2026-12-01T08:00:00.000Z";
    const old = await openOld(name);
    await old.table("meta").put({ key: "currentProfileId", value: "p-old" });
    const rows = {
      profiles: { id: "p-old", displayName: "Alt", language: "de", createdAt: stamp, updatedAt: stamp },
      plans: { id: "plan-old", profileId: "p-old", name: "Tag 1", items: [], weekdays: [1], createdAt: stamp, updatedAt: stamp },
      sessions: { id: "s-old", profileId: "p-old", planName: "Tag 1", date: "2026-12-01", startedAt: stamp, completedAt: stamp, exercises: [] },
      measurements: { id: "m-old", profileId: "p-old", date: "2026-12-01", values: { weight: 80 }, createdAt: stamp, updatedAt: stamp },
    };
    for (const [table, row] of Object.entries(rows)) await old.table(table).put(row);
    old.close();

    const next = freshDb(name);
    for (const [table, row] of Object.entries(rows)) expect(await next.db.table(table).toArray(), table).toEqual([row]);
    expect(await next.food.getFoods()).toEqual([]);
    await next.food.addEntries("2026-12-25", "breakfast", [skyr]);
    await next.food.saveGoal({ kcal: 1800, proteinG: 150, fatPercent: 30 });
    next.db.close();

    // zurück auf die alte Version: öffnet, liest und schreibt weiter
    const back = await openOld(name);
    expect(await back.table("sessions").toArray()).toEqual([rows.sessions]);
    await back.table("sessions").put({ ...rows.sessions, id: "s-back", startedAt: "2026-12-26T08:00:00.000Z" });
    back.close();

    const again = freshDb(name);
    expect((await again.repos.workouts.getCompletedSessions()).map((s) => s.id)).toEqual(["s-old", "s-back"]);
    expect((await again.food.getEntries("2026-12-25", "2026-12-25")).map((e) => e.name)).toEqual(["Skyr"]);
    expect(await again.food.getGoal()).toMatchObject({ kcal: 1800, proteinG: 150, fatPercent: 30 });
  });
});

describe("Backup mit Essen", () => {
  it("Round-Trip: Lebensmittel, Rezept, Einträge, Ziel und Wasser kommen vollständig an", async () => {
    const source = freshDb("food-backup-source");
    const own = await source.food.saveFood({ ...whey, per100: { ...whey.per100, saturated: 3.9, fiber: 1.5, salt: 0.55 } });
    const breakfast = await source.food.saveFood(recipe([skyr, toPortion(own)]));
    const stew = recipe([skyr, nut]);
    await source.food.saveFood({ ...stew, name: "Eintopf", ...recipeValues(stew.ingredients, 2, 200) });
    const scanned = { brand: "ja!", origin: "openfoodfacts" as const, barcodes: [{ code: "4388860260373", packWeight: 500 }, { code: "20005825" }] };
    await source.food.saveFood({ ...whey, name: "Skyr Natur", ...scanned });
    await source.food.addEntries("2026-12-24", "breakfast", [toPortion(breakfast)]);
    await source.food.addEntries("2026-12-25", "snacks", [nut, skyr]);
    await source.food.saveGoal({ kcal: 1800, proteinG: 150, fatPercent: 30, waterMl: 2500, glassMl: 200 });
    await source.food.setWater("2026-12-24", 1800);
    await source.food.setWater("2026-12-25", 400);
    await completeValues(source.db); // wie beim Start der App
    await source.db.foods.put({ ...own, id: "fremd", profileId: "jemand-anders" });

    const exported = await source.backup.exportCurrentProfile();
    const parsed = parseBackup(JSON.stringify(exported));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const target = freshDb("food-backup-target");
    await target.food.addEntries("2026-12-20", "lunch", [nut]);
    await target.food.setWater("2026-12-20", 999);
    await target.backup.importReplacingCurrentProfile(parsed.backup);

    const again = await target.backup.exportCurrentProfile();
    expect(exported.foods.map((f) => f.id)).not.toContain("fremd");
    expect(exported.foods).toHaveLength(6);
    expect(again.foods.find((f) => f.name === "Skyr Natur")).toMatchObject(scanned);
    expect(again.foods.find((f) => f.name === "Eintopf")).toMatchObject({ cookedWeight: 200, portions: 2, piece: { kind: "portion", weight: 100 } });
    expect(again.foods.find((f) => f.name === "Whey")?.per100).toMatchObject({ saturated: 3.9, fiber: 1.5, salt: 0.55 });
    /** wie in der Datei, ohne die Profil-Kennung des jeweiligen Geräts */
    const plain = (rows: { id: string }[]) =>
      JSON.parse(JSON.stringify(rows.map((row) => ({ ...row, profileId: "" })).sort((a, b) => a.id.localeCompare(b.id)))) as unknown;
    expect(plain(again.foods)).toEqual(plain(exported.foods));
    expect(plain(again.foodEntries)).toEqual(plain(exported.foodEntries));
    expect(again.foodGoal).toMatchObject({ kcal: 1800, proteinG: 150, fatPercent: 30, waterMl: 2500, glassMl: 200 });
    expect(again.waterDays.map(({ date, ml }) => ({ date, ml }))).toEqual([{ date: "2026-12-24", ml: 1800 }, { date: "2026-12-25", ml: 400 }]);
  });

  /** Datei, wie sie eine ältere Version geschrieben hätte */
  const older = (file: object, schemaVersion: number, missing: string[]) => {
    const copy = { ...JSON.parse(JSON.stringify(file)), schemaVersion };
    for (const key of missing) delete copy[key];
    const parsed = parseBackup(JSON.stringify(copy));
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.error));
    return parsed.backup;
  };
  const state = async ({ food }: ReturnType<typeof freshDb>) => ({
    foods: await food.getFoods(),
    entries: await food.getEntries("2026-01-01", "2026-12-31"),
    goal: await food.getGoal(),
    water: await food.getWater("2026-12-25"),
  });

  it("ein Backup von vor dem Essen (Format 2) lässt Essen, Rezepte, Ziel und Wasser stehen", async () => {
    const target = freshDb("food-import-v2");
    const { food, backup, repos } = target;
    const file = older(await backup.exportCurrentProfile(), 2, ["foods", "foodEntries", "foodGoal", "waterDays"]);
    await pause();
    await repos.body.saveMeasurement({ date: "2026-12-25", values: { weight: 80 } });
    await food.saveFood(recipe([skyr, nut]));
    await food.addEntries("2026-12-25", "lunch", [nut, skyr]);
    await food.saveGoal({ kcal: 1800, proteinG: 150, fatPercent: 30, waterMl: 2500, glassMl: 200 });
    await food.setWater("2026-12-25", 600);
    await completeValues(target.db); // wie beim Start der App
    const before = await state(target);
    expect(before.foods).toHaveLength(3);

    expect(await backup.getImportImpact(file)).toEqual({ lost: [{ area: "measurements", count: 1 }], kept: ["food", "water"] });
    await backup.importReplacingCurrentProfile(file);
    expect(await state(target)).toEqual(before);
    expect(await repos.body.getMeasurements()).toEqual([]); // die kennt Format 2
    // das Backup ist älter als das Essen: „Heute“ empfiehlt gleich ein neues
    const info = await backup.getBackupInfo();
    expect(backupReminder(info)).toMatchObject({ recommended: true, foodMissing: true });
  });

  it("ein Backup aus 1.9.0 (Format 3) ersetzt das Essen, lässt aber Wasser, Trinkziel und Glasgröße stehen", async () => {
    const target = freshDb("food-import-v3");
    const { food, backup } = target;
    await food.addEntries("2026-12-24", "lunch", [nut]);
    await food.saveGoal({ kcal: 1800, proteinG: 150, fatPercent: 30 });
    const file = older(await backup.exportCurrentProfile(), 3, ["waterDays"]);
    await pause();
    await food.addEntries("2026-12-25", "lunch", [skyr, skyr]);
    await food.saveGoal({ kcal: 2200, proteinG: 120, fatPercent: 25, waterMl: 2500, glassMl: 200 });
    await food.setWater("2026-12-25", 600);

    expect(await backup.getImportImpact(file)).toEqual({ lost: [{ area: "foodEntries", count: 2 }, { area: "foods", count: 1 }], kept: ["water"] });
    await backup.importReplacingCurrentProfile(file);
    const after = await state(target);
    expect(after.entries.map((e) => e.name)).toEqual(["Paranuss"]);
    expect(after.goal).toMatchObject({ kcal: 1800, proteinG: 150, fatPercent: 30, waterMl: 2500, glassMl: 200 });
    expect(after.water).toBe(600);
  });

  it("ein Backup aus 1.10.1 (Format 5) kommt vollständig an; später gescannte Produkte nennt die Rückfrage vorher", async () => {
    const target = freshDb("food-import-v5");
    const { food, backup } = target;
    const own = await food.saveFood({ ...whey, per100: { ...whey.per100, fiber: 1.5, salt: 0.55 } });
    await food.addEntries("2026-12-24", "lunch", [toPortion(own), nut]);
    await completeValues(target.db); // wie beim Start der App
    const file = older(await backup.exportCurrentProfile(), 5, []);
    const before = await state(target);
    await pause();
    await food.saveFood({ ...whey, name: "Skyr Natur", barcodes: [{ code: "4388860260373", packWeight: 500 }] });
    await food.saveFood(withBarcode(own, { code: "20005825" }));
    expect(await backup.getImportImpact(file)).toEqual({ lost: [{ area: "foods", count: 2 }], kept: [] });
    await backup.importReplacingCurrentProfile(file);
    expect(await state(target)).toEqual(before);
  });

  it("sagt vor dem Import, was neuer ist als das Backup – beim gleichen Stand nichts", async () => {
    const { food, backup } = freshDb("food-import-impact");
    const [first] = await food.addEntries("2026-12-25", "lunch", [nut, skyr]);
    await food.setWater("2026-12-25", 250);
    const file = older(await backup.exportCurrentProfile(), BACKUP_SCHEMA_VERSION, []);
    expect(await backup.getImportImpact(file)).toEqual({ lost: [], kept: [] });
    await pause();
    await food.updateEntry(first.id, { amount: 3, unit: "piece", piece: first.piece }); // geändert
    await food.addEntries("2026-12-26", "lunch", [skyr]); // neu
    await food.setWater("2026-12-25", 500);
    const { lost, kept } = await backup.getImportImpact(file);
    expect(kept).toEqual([]);
    expect(lost.filter(({ area }) => area !== "foods")).toEqual([{ area: "foodEntries", count: 2 }, { area: "waterDays", count: 1 }]);
    // auf einem neuen Handy gibt es nichts zu verlieren
    expect(await freshDb("food-import-empty").backup.getImportImpact(file)).toEqual({ lost: [], kept: [] });
  });

  it("Essen zählt beim Backup-Hinweis als neue Daten", async () => {
    const { food, backup } = freshDb("food-backup-info");
    expect(await backup.getBackupInfo()).toEqual({ lastBackupAt: undefined, firstDataAt: undefined, lastDataAt: undefined });
    const [entry] = await food.addEntries("2026-12-25", "lunch", [nut]);
    expect(await backup.getBackupInfo()).toMatchObject({ firstDataAt: entry.createdAt, lastDataAt: entry.createdAt, firstFoodAt: entry.createdAt });
    await pause();
    await food.setWater("2026-12-25", 250);
    expect((await backup.getBackupInfo()).lastDataAt! > entry.createdAt).toBe(true);
  });

  it("lehnt unmögliche Werte in einer Datei ab", async () => {
    const { food, backup } = freshDb("food-invalid");
    await food.addEntries("2026-12-25", "lunch", [nut]);
    const file = JSON.parse(JSON.stringify(await backup.exportCurrentProfile()));
    file.foodEntries[0].per100.kcal = -1;
    expect(parseBackup(JSON.stringify(file)).ok).toBe(false);
    file.foodEntries[0].per100.kcal = 1;
    file.foodEntries[0].meal = "brunch";
    expect(parseBackup(JSON.stringify(file)).ok).toBe(false);
  });
});
