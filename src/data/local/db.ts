import Dexie, { type EntityTable } from "dexie";

import type {
  BodyMeasurement,
  BodySettings,
  Exercise,
  ExerciseNote,
  Food,
  FoodEntry,
  FoodGoal,
  Profile,
  Settings,
  WaterDay,
  WorkoutPlan,
  WorkoutSession,
} from "@/domain/types";

type MetaRow = { key: string; value: string };

export class MoveUpDatabase extends Dexie {
  meta!: EntityTable<MetaRow, "key">;
  profiles!: EntityTable<Profile, "id">;
  settings!: EntityTable<Settings, "profileId">;
  customExercises!: EntityTable<Exercise, "id">;
  exerciseNotes!: Dexie.Table<ExerciseNote, [string, string]>;
  plans!: EntityTable<WorkoutPlan, "id">;
  sessions!: EntityTable<WorkoutSession, "id">;
  bodySettings!: EntityTable<BodySettings, "profileId">;
  measurements!: EntityTable<BodyMeasurement, "id">;
  foods!: EntityTable<Food, "id">;
  foodEntries!: EntityTable<FoodEntry, "id">;
  foodGoals!: EntityTable<FoodGoal, "profileId">;
  waterDays!: Dexie.Table<WaterDay, [string, string]>;

  constructor(name = "7moveup") {
    super(name);
    this.version(1).stores({
      meta: "key",
      profiles: "id",
      settings: "profileId",
      customExercises: "id, profileId",
      exerciseNotes: "[profileId+exerciseId], profileId",
      plans: "id, profileId",
      sessions: "id, profileId, [profileId+startedAt]",
    });
    // Version 2 (Körperwerte): nur neue Tabellen – bestehende Daten bleiben unverändert.
    this.version(2).stores({
      bodySettings: "profileId",
      measurements: "id, profileId, [profileId+date]",
    });
    // Version 3 (Essen): wieder nur neue Tabellen – auch ein Rückschritt auf eine ältere App-Version bleibt möglich.
    this.version(3).stores({
      foods: "id, profileId",
      foodEntries: "id, profileId, [profileId+date], [profileId+updatedAt]",
      foodGoals: "profileId",
    });
    // Version 4 (Wasser): eine neue Tabelle, ein Datensatz je Tag.
    this.version(4).stores({
      waterDays: "[profileId+date], profileId, [profileId+updatedAt]",
    });
  }
}

export const db = new MoveUpDatabase();
