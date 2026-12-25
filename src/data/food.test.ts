import "fake-indexeddb/auto";

import Dexie from "dexie";
import { describe, expect, it } from "vitest";

import { backupReminder } from "@/domain/backup-reminder";
import { portionNutrition, recipeValues, toPortion, totalOf } from "@/domain/food";
import type { FoodPortion } from "@/domain/types";

import { BACKUP_SCHEMA_VERSION, parseBackup } from "./backup";
import { addMissingSugar } from "./local/add-sugar";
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

describe("Zucker nachtragen (Eingaben aus 1.9.0)", () => {
  const without = <T extends FoodPortion>({ per100, ...rest }: T) => {
    const { sugar: _sugar, ...values } = per100;
    return { ...rest, per100: values };
  };
  /** Stand wie nach 1.9.0: alles ohne Zucker */
  const filled = async (name: string) => {
    const target = freshDb(name);
    const { food } = target;
    const own = await food.saveFood(whey);
    const breakfast = await food.saveFood(recipe([without(skyr), without(nut)]));
    const mixed = await food.saveFood({ ...recipe([without(skyr), toPortion(own)]), name: "Mit Whey" });
    await food.addEntries("2026-12-25", "breakfast", [toPortion(breakfast), without(skyr), toPortion(own)]);
    await pause();
    // selbst korrigiert: weicht von der Grunddatenbank ab
    await food.addEntries("2026-12-25", "lunch", [{ ...without(nut), per100: { kcal: 650, protein: 17, carbs: 2.8, fat: 68.1 } }]);
    return { ...target, own, breakfast, mixed };
  };
  const sugar = (item: { per100: { sugar?: number } } | undefined) => item?.per100.sugar;

  it("ergänzt Liste, Rezepte und Tage – nur bei unveränderten Werten", async () => {
    const { db, food, own, breakfast, mixed } = await filled("sugar-fill");
    const before = await food.getEntries("2026-12-25", "2026-12-25");
    await addMissingSugar(db);

    expect(sugar(await food.getFood("bls-M710100"))).toBe(3.1);
    const updated = await food.getFood(breakfast.id);
    expect(updated?.ingredients?.map(sugar)).toEqual([3.1, 2.4]);
    expect(portionNutrition(toPortion(updated!)).sugar).toBeCloseTo(250 * 0.031 + 5 * 0.024);
    // eigene Lebensmittel und selbst korrigierte Werte bleiben unbekannt, damit auch das Rezept
    expect([sugar(await food.getFood(own.id)), sugar(await food.getFood("bls-H180100")), sugar(await food.getFood(mixed.id))]).toEqual([undefined, undefined, undefined]);

    const entries = await food.getEntries("2026-12-25", "2026-12-25");
    expect(entries.map((e) => [e.name, sugar(e) !== undefined])).toEqual([["Mein Frühstück", true], ["Skyr", true], ["Whey", false], ["Paranuss", false]]);
    // sonst ist nichts anders
    expect(entries.map((e) => ({ ...e, per100: { ...e.per100, sugar: undefined } }))).toEqual(before.map((e) => ({ ...e, per100: { ...e.per100, sugar: undefined } })));
    expect(updated).toMatchObject({ updatedAt: breakfast.updatedAt, piece: breakfast.piece, per100: breakfast.per100 });
  });

  it("läuft nur einmal, nach dem Import einer Datei aus 1.9.0 aber wieder", async () => {
    const { db, food, backup } = await filled("sugar-once");
    const file = { ...JSON.parse(JSON.stringify(await backup.exportCurrentProfile())), schemaVersion: 3 };
    delete file.waterDays;
    await addMissingSugar(db);
    const skyrFood = (await food.getFood("bls-M710100"))!;
    await db.foods.put({ ...skyrFood, per100: without({ ...skyr }).per100 });
    await addMissingSugar(db);
    expect(sugar(await food.getFood("bls-M710100"))).toBeUndefined();

    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await backup.importReplacingCurrentProfile(parsed.backup);
    expect(sugar(await food.getFood("bls-M710100"))).toBe(3.1);
  });

  it("macht bei leerer Liste nichts", async () => {
    const { db, food } = freshDb("sugar-empty");
    await addMissingSugar(db);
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
    const own = await source.food.saveFood(whey);
    const breakfast = await source.food.saveFood(recipe([skyr, toPortion(own)]));
    await source.food.addEntries("2026-12-24", "breakfast", [toPortion(breakfast)]);
    await source.food.addEntries("2026-12-25", "snacks", [nut, skyr]);
    await source.food.saveGoal({ kcal: 1800, proteinG: 150, fatPercent: 30, waterMl: 2500, glassMl: 200 });
    await source.food.setWater("2026-12-24", 1800);
    await source.food.setWater("2026-12-25", 400);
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
    expect(exported.foods).toHaveLength(4);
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
