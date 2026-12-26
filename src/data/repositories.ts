import type {
  BodyMeasurement,
  BodySettings,
  Exercise,
  ExerciseNote,
  Food,
  FoodEntry,
  FoodGoal,
  FoodPortion,
  Meal,
  PerformanceSnapshot,
  Profile,
  Settings,
  WorkoutPlan,
  WorkoutSession,
} from "@/domain/types";

/**
 * Repository-Schnittstellen. Die UI kennt nur diese Verträge.
 * V1: lokale Implementierung (Dexie/IndexedDB) in `./local`.
 * Später: Supabase-Implementierung mit denselben Signaturen.
 * Alle Methoden arbeiten implizit auf dem aktuell lokalen Profil.
 */

export interface ProfileRepository {
  /** liefert das aktuelle Profil, legt beim ersten Start ein Standardprofil an */
  getCurrent(): Promise<Profile>;
  update(patch: Partial<Pick<Profile, "displayName" | "language">>): Promise<Profile>;
}

export interface SettingsRepository {
  get(): Promise<Settings>;
  update(patch: Partial<Pick<Settings, "soundEnabled" | "hapticsEnabled" | "unitSystem" | "customEquipment">>): Promise<Settings>;
}

export interface ExerciseRepository {
  getAll(): Promise<Exercise[]>;
  getById(id: string): Promise<Exercise | undefined>;
  saveCustom(exercise: Exercise): Promise<Exercise>;
  deleteCustom(id: string): Promise<void>;
  getNote(exerciseId: string): Promise<ExerciseNote | undefined>;
  getNotes(): Promise<ExerciseNote[]>;
  saveNote(exerciseId: string, patch: Partial<Pick<ExerciseNote, "note" | "videoUrls">>): Promise<ExerciseNote>;
}

export interface PlanRepository {
  getAll(): Promise<WorkoutPlan[]>;
  getById(id: string): Promise<WorkoutPlan | undefined>;
  save(plan: WorkoutPlan): Promise<WorkoutPlan>;
  saveMany(plans: WorkoutPlan[]): Promise<void>;
  /** ersetzt den aktuellen persönlichen Plan (alle Trainingstage) – Trainings-Historie bleibt unberührt */
  replaceAll(plans: WorkoutPlan[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface WorkoutRepository {
  getSession(id: string): Promise<WorkoutSession | undefined>;
  getActiveSession(): Promise<WorkoutSession | undefined>;
  getCompletedSessions(): Promise<WorkoutSession[]>;
  saveSession(session: WorkoutSession): Promise<WorkoutSession>;
  /**
   * Legt ein neues Training nur an, wenn noch keines offen ist – sonst kommt das offene zurück
   * (`created: false`). Prüfen und Anlegen laufen in einer Transaktion: Doppeltippen oder zwei
   * Fenster können keine zweite offene Session erzeugen.
   */
  startSession(session: WorkoutSession): Promise<{ session: WorkoutSession; created: boolean }>;
  /**
   * Öffnet ein beendetes Training wieder, aber nie neben einem laufenden: Dann kommt das laufende zurück
   * (`reopened: false`). `undefined` = das Training gibt es nicht mehr.
   */
  reopenSession(id: string): Promise<{ session: WorkoutSession; reopened: boolean } | undefined>;
  deleteSession(id: string): Promise<void>;
  /** letzte abgeschlossene Leistung einer Übung, optional vor einem Zeitpunkt */
  getLastPerformance(exerciseId: string, beforeIso?: string): Promise<PerformanceSnapshot | undefined>;
  /** die letzten `limit` abgeschlossenen Leistungen einer Übung, neueste zuerst (für den Progressionshinweis) */
  getRecentPerformances(exerciseId: string, limit: number, beforeIso?: string): Promise<PerformanceSnapshot[]>;
}

export type MeasurementInput = {
  /** vorhandene Messung aktualisieren */
  id?: string;
  date: string;
  time?: string;
  /** nur bestätigte Werte, in Basiseinheit */
  values: Record<string, number>;
  planId?: string;
  note?: string;
};

export interface BodyRepository {
  /** Auswahl, Reihenfolge, eigene Messwerte, Messtage (Standardvorlage, solange nichts gespeichert ist) */
  getSettings(): Promise<BodySettings>;
  saveSettings(patch: Partial<Pick<BodySettings, "metrics" | "custom" | "measureWeekdays" | "plans">>): Promise<BodySettings>;
  /** alle Messungen, älteste zuerst */
  getMeasurements(): Promise<BodyMeasurement[]>;
  /** Neueste zuerst, höchstens `limit` Messungen (der letzte Tag wird vollständig geliefert); `from`/`to` = Tage inklusive */
  getMeasurementsPage(options: { from?: string; to?: string; limit: number }): Promise<{ items: BodyMeasurement[]; hasMore: boolean }>;
  /** erstes und letztes Jahr mit Messungen */
  getMeasurementYearRange(): Promise<{ first: number; last: number } | undefined>;
  saveMeasurement(input: MeasurementInput): Promise<BodyMeasurement>;
  deleteMeasurement(id: string): Promise<void>;
}

/** neues oder geändertes Lebensmittel bzw. Rezept; ohne `id` wird es angelegt */
export type FoodInput = Pick<Food, "kind" | "source" | "name" | "base" | "per100"> &
  Partial<Pick<Food, "id" | "origin" | "brand" | "barcodes" | "piece" | "ingredients" | "portions" | "cookedWeight">>;

export interface FoodRepository {
  /** eigene Liste: Lebensmittel, Rezepte und schon einmal Eingetragenes – zuletzt Benutztes zuerst */
  getFoods(): Promise<Food[]>;
  getFood(id: string): Promise<Food | undefined>;
  /**
   * speichert und übernimmt geänderte Werte in Rezepte mit dieser Zutat; vorhandene Tage bleiben unverändert.
   * Barcodes gehören danach nur noch zu diesem Lebensmittel.
   */
  saveFood(input: FoodInput): Promise<Food>;
  /** entfernt es nur aus der eigenen Liste – Rezepte und Tage behalten ihre Kopie */
  deleteFood(id: string): Promise<void>;
  /** Einträge eines Zeitraums (Tage inklusive), älteste zuerst */
  getEntries(from: string, to: string): Promise<FoodEntry[]>;
  /** trägt ein und merkt sich Lebensmittel und Menge für das nächste Mal */
  addEntries(date: string, meal: Meal, portions: FoodPortion[]): Promise<FoodEntry[]>;
  updateEntry(id: string, patch: Partial<Pick<FoodPortion, "name" | "amount" | "unit" | "piece">>): Promise<void>;
  deleteEntries(ids: string[]): Promise<void>;
  /** macht das Löschen rückgängig: Einträge genau wie vorher, ohne Einfluss auf Menge und Stückgewicht für das nächste Mal */
  restoreEntries(entries: FoodEntry[]): Promise<void>;
  getGoal(): Promise<FoodGoal | undefined>;
  saveGoal(goal: Omit<FoodGoal, "profileId" | "updatedAt">): Promise<FoodGoal>;
  /** getrunkenes Wasser eines Tages in ml */
  getWater(date: string): Promise<number>;
  setWater(date: string, ml: number): Promise<void>;
}
