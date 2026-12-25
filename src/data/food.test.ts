import "fake-indexeddb/auto";

import Dexie from "dexie";
import { describe, expect, it } from "vitest";

import { portionNutrition, recipeValues, toPortion, totalOf } from "@/domain/food";
import type { FoodPortion } from "@/domain/types";

import { parseBackup } from "./backup";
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

const skyr: FoodPortion = { foodId: "bls-M710100", name: "Skyr", base: "g", per100: { kcal: 64, protein: 10.4, carbs: 3.7, fat: 0.2 }, amount: 250, unit: "base" };
const nut: FoodPortion = { foodId: "bls-H180100", name: "Paranuss", base: "g", per100: { kcal: 704, protein: 17, carbs: 2.8, fat: 68.1 }, piece: { kind: "piece", weight: 5 }, amount: 1, unit: "piece" };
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
  it("Round-Trip Format 3: Lebensmittel, Rezept, Einträge und Ziel kommen vollständig an", async () => {
    const source = freshDb("food-backup-source");
    const own = await source.food.saveFood(whey);
    const breakfast = await source.food.saveFood(recipe([skyr, toPortion(own)]));
    await source.food.addEntries("2026-12-24", "breakfast", [toPortion(breakfast)]);
    await source.food.addEntries("2026-12-25", "snacks", [nut, skyr]);
    await source.food.saveGoal({ kcal: 1800, proteinG: 150, fatPercent: 30 });
    await source.db.foods.put({ ...own, id: "fremd", profileId: "jemand-anders" });

    const exported = await source.backup.exportCurrentProfile();
    const parsed = parseBackup(JSON.stringify(exported));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const target = freshDb("food-backup-target");
    await target.food.addEntries("2026-12-20", "lunch", [nut]);
    await target.backup.importReplacingCurrentProfile(parsed.backup);

    const again = await target.backup.exportCurrentProfile();
    expect(exported.foods.map((f) => f.id)).not.toContain("fremd");
    expect(exported.foods).toHaveLength(4);
    /** wie in der Datei, ohne die Profil-Kennung des jeweiligen Geräts */
    const plain = (rows: { id: string }[]) =>
      JSON.parse(JSON.stringify(rows.map((row) => ({ ...row, profileId: "" })).sort((a, b) => a.id.localeCompare(b.id)))) as unknown;
    expect(plain(again.foods)).toEqual(plain(exported.foods));
    expect(plain(again.foodEntries)).toEqual(plain(exported.foodEntries));
    expect(again.foodGoal).toMatchObject({ kcal: 1800, proteinG: 150, fatPercent: 30 });
  });

  it("ein Backup aus 1.8.1 (Format 2) bleibt importierbar", async () => {
    const { food, backup } = freshDb("food-import-v2");
    await food.addEntries("2026-12-25", "lunch", [nut]);
    const file = { ...JSON.parse(JSON.stringify(await backup.exportCurrentProfile())), schemaVersion: 2 };
    for (const key of ["foods", "foodEntries", "foodGoal"]) delete file[key];
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await backup.importReplacingCurrentProfile(parsed.backup);
    expect(await food.getFoods()).toEqual([]); // ersetzen = alles, wie bei den Körperwerten
    expect(await food.getEntries("2026-01-01", "2026-12-31")).toEqual([]);
  });

  it("Essen zählt beim Backup-Hinweis als neue Daten", async () => {
    const { food, backup } = freshDb("food-backup-info");
    expect(await backup.getBackupInfo()).toEqual({ lastBackupAt: undefined, firstDataAt: undefined, lastDataAt: undefined });
    const [entry] = await food.addEntries("2026-12-25", "lunch", [nut]);
    expect(await backup.getBackupInfo()).toMatchObject({ firstDataAt: entry.createdAt, lastDataAt: entry.createdAt });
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
