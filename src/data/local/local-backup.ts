import { BACKUP_APP_ID, BACKUP_SCHEMA_VERSION, backupScope, type BackupFile } from "@/data/backup";
import { notifyDataChanged } from "@/data/events";
import { importImpact, type ImportImpact } from "@/data/import-impact";
import { normalizeBodySettings } from "@/domain/body";
import type {
  BodyMeasurement,
  BodySettings,
  Exercise,
  Food,
  FoodEntry,
  WaterDay,
  Weekday,
  WorkoutPlan,
  WorkoutSession,
} from "@/domain/types";

import { completeValues, VALUES_COMPLETED_KEY } from "./complete-values";
import type { MoveUpDatabase } from "./db";
import type { LocalRepositories } from "./local-repositories";

const LAST_BACKUP_KEY = "lastBackupAt";

export type BackupInfo = {
  /** Zeitpunkt des letzten erfolgreichen Exports (bzw. des importierten Backups) */
  lastBackupAt?: string;
  /** frühester / spätester Zeitpunkt eigener Daten – für den Backup-Hinweis */
  firstDataAt?: string;
  lastDataAt?: string;
  /** frühester Zeitpunkt beim Essen: liegt er nach dem letzten Backup, ist es noch gar nicht gesichert */
  firstFoodAt?: string;
};

export interface BackupService {
  /** Export enthält ausschließlich das aktuelle lokale Profil und dessen Daten. */
  exportCurrentProfile(): Promise<BackupFile>;
  /** Was ein Import dieser Datei auf dem Gerät verändern würde – für die Rückfrage davor. */
  getImportImpact(backup: BackupFile): Promise<ImportImpact>;
  /** Ersetzt die Daten des aktuellen lokalen Profils durch das Backup. Was die Datei noch nicht kennt, bleibt stehen. */
  importReplacingCurrentProfile(backup: BackupFile): Promise<void>;
  /** nach erfolgreichem Export aufrufen */
  markBackupCreated(at?: string): Promise<void>;
  getBackupInfo(): Promise<BackupInfo>;
}

export function createLocalBackupService(db: MoveUpDatabase, repos: LocalRepositories): BackupService {
  const service: BackupService = {
    async exportCurrentProfile() {
      const profileId = await repos.currentProfileId();
      const [profile, settings, customExercises, exerciseNotes, plans, sessions, bodySettings, measurements, foods, foodEntries, foodGoal, waterDays] =
        await Promise.all([
          repos.profiles.getCurrent(),
          repos.settings.get(),
          db.customExercises.where("profileId").equals(profileId).toArray(),
          db.exerciseNotes.where("profileId").equals(profileId).toArray(),
          db.plans.where("profileId").equals(profileId).toArray(),
          db.sessions.where("profileId").equals(profileId).toArray(),
          db.bodySettings.get(profileId),
          db.measurements.where("profileId").equals(profileId).toArray(),
          db.foods.where("profileId").equals(profileId).toArray(),
          db.foodEntries.where("profileId").equals(profileId).toArray(),
          db.foodGoals.get(profileId),
          db.waterDays.where("profileId").equals(profileId).toArray(),
        ]);
      return {
        app: BACKUP_APP_ID,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        profile,
        customExercises: customExercises.map((e) => ({ ...e, builtIn: false as const })),
        exerciseNotes,
        plans,
        sessions,
        settings: {
          soundEnabled: settings.soundEnabled,
          hapticsEnabled: settings.hapticsEnabled,
          unitSystem: settings.unitSystem,
          customEquipment: settings.customEquipment,
        },
        bodySettings,
        measurements,
        foods,
        foodEntries,
        foodGoal,
        waterDays,
      };
    },

    async getImportImpact(backup) {
      return importImpact(await service.exportCurrentProfile(), backup);
    },

    async importReplacingCurrentProfile(backup) {
      const scope = backupScope(backup);
      const profileId = await repos.currentProfileId();
      const timestamp = new Date().toISOString();

      await db.transaction(
        "rw",
        [
          db.profiles,
          db.settings,
          db.customExercises,
          db.exerciseNotes,
          db.plans,
          db.sessions,
          db.bodySettings,
          db.measurements,
          db.foods,
          db.foodEntries,
          db.foodGoals,
          db.waterDays,
          db.meta,
        ],
        async () => {
          await db.customExercises.where("profileId").equals(profileId).delete();
          await db.exerciseNotes.where("profileId").equals(profileId).delete();
          await db.plans.where("profileId").equals(profileId).delete();
          await db.sessions.where("profileId").equals(profileId).delete();
          if (scope.body) {
            await db.measurements.where("profileId").equals(profileId).delete();
            await db.bodySettings.delete(profileId);
          }
          if (scope.food) {
            await db.foods.where("profileId").equals(profileId).delete();
            await db.foodEntries.where("profileId").equals(profileId).delete();
          }
          if (scope.water) await db.waterDays.where("profileId").equals(profileId).delete();

          const current = await db.profiles.get(profileId);
          await db.profiles.put({
            id: profileId,
            displayName: backup.profile.displayName,
            language: backup.profile.language,
            createdAt: current?.createdAt ?? backup.profile.createdAt,
            updatedAt: timestamp,
          });
          // Einheit und eigene Geräte kamen mit Version 2
          const settings = scope.body ? undefined : await db.settings.get(profileId);
          await db.settings.put({ ...settings, profileId, ...backup.settings, updatedAt: timestamp });

          await db.customExercises.bulkPut(
            backup.customExercises.map((e): Exercise => ({ ...e, builtIn: false, profileId })),
          );
          await db.exerciseNotes.bulkPut(backup.exerciseNotes.map((n) => ({ ...n, profileId })));
          await db.plans.bulkPut(
            backup.plans.map((p): WorkoutPlan => ({ ...p, profileId, weekdays: p.weekdays as WorkoutPlan["weekdays"] })),
          );
          await db.sessions.bulkPut(backup.sessions.map((s): WorkoutSession => ({ ...s, profileId })));

          if (backup.bodySettings) {
            const settings: BodySettings = normalizeBodySettings({
              ...backup.bodySettings,
              profileId,
              measureWeekdays: backup.bodySettings.measureWeekdays as Weekday[],
              plans: backup.bodySettings.plans?.map((p) => ({ ...p, weekdays: p.weekdays as Weekday[] })),
            });
            await db.bodySettings.put(settings);
          }
          await db.measurements.bulkPut(backup.measurements.map((m): BodyMeasurement => ({ ...m, profileId })));
          await db.foods.bulkPut(backup.foods.map((f): Food => ({ ...f, profileId })));
          await db.foodEntries.bulkPut(backup.foodEntries.map((e): FoodEntry => ({ ...e, profileId })));
          if (backup.foodGoal) {
            // Trinkziel und Glasgröße gibt es erst seit Version 4
            const { waterMl, glassMl } = (!scope.water && (await db.foodGoals.get(profileId))) || {};
            await db.foodGoals.put({ waterMl, glassMl, ...backup.foodGoal, profileId });
          } else if (scope.water) {
            await db.foodGoals.delete(profileId);
          }
          await db.waterDays.bulkPut(backup.waterDays.map((w): WaterDay => ({ ...w, profileId })));
          await db.meta.delete(VALUES_COMPLETED_KEY);

          // Der Stand ist jetzt der von diesem Backup
          await db.meta.put({ key: LAST_BACKUP_KEY, value: backup.exportedAt });
        },
      );
      // gelingt es hier nicht, holt es der nächste App-Start nach – der Import selbst ist fertig
      await completeValues(db).catch(() => undefined);
      notifyDataChanged();
    },

    async markBackupCreated(at = new Date().toISOString()) {
      await db.meta.put({ key: LAST_BACKUP_KEY, value: at });
      notifyDataChanged();
    },

    async getBackupInfo() {
      const profileId = await repos.currentProfileId();
      // Einträge kommen täglich dazu: nur den ersten und letzten lesen statt alle
      const entries = db.foodEntries.where("[profileId+updatedAt]").between([profileId, ""], [profileId, "\uffff"]);
      const water = db.waterDays.where("[profileId+updatedAt]").between([profileId, ""], [profileId, "\uffff"]);
      const [meta, sessions, plans, customExercises, notes, measurements, bodySettings, foods, ...rows] = await Promise.all([
        db.meta.get(LAST_BACKUP_KEY),
        db.sessions.where("profileId").equals(profileId).toArray(),
        db.plans.where("profileId").equals(profileId).toArray(),
        db.customExercises.where("profileId").equals(profileId).toArray(),
        db.exerciseNotes.where("profileId").equals(profileId).toArray(),
        db.measurements.where("profileId").equals(profileId).toArray(),
        db.bodySettings.get(profileId),
        db.foods.where("profileId").equals(profileId).toArray(),
        db.foodGoals.get(profileId),
        entries.clone().first(),
        entries.clone().last(),
        water.clone().first(),
        water.clone().last(),
      ]);
      // Zeitpunkte eigener Daten (Einstellungen wie Ton/Sprache zählen nicht)
      const stamps: string[] = [
        ...sessions.flatMap((s) => [s.startedAt, s.completedAt ?? s.startedAt]),
        ...plans.flatMap((p) => [p.createdAt, p.updatedAt]),
        ...customExercises.flatMap((e) => [e.createdAt, e.updatedAt].filter((x): x is string => Boolean(x))),
        ...notes.map((n) => n.updatedAt),
        ...measurements.flatMap((m) => [m.createdAt, m.updatedAt]),
        ...(bodySettings ? [bodySettings.updatedAt] : []),
        ...foods.flatMap((f) => [f.createdAt, f.updatedAt]),
        ...rows.flatMap((row) => (row ? [row.updatedAt] : [])),
      ].filter(Boolean);
      stamps.sort();
      const foodStamps = [...foods.map((f) => f.createdAt), ...rows.flatMap((row) => (row ? [row.updatedAt] : []))].sort();
      return { lastBackupAt: meta?.value, firstDataAt: stamps[0], lastDataAt: stamps.at(-1), firstFoodAt: foodStamps[0] };
    },
  };
  return service;
}
