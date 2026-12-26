/**
 * Domänenmodell von 7MOVEUP.
 * Bewusst frei von Speicher-Details (Dexie, später Supabase).
 */

export type Language = "de" | "en";

export type TrackingType = "weight_reps" | "reps" | "duration" | "cardio";

export const BODY_REGIONS = [
  "chest",
  "shoulders",
  "back",
  "arms",
  "core",
  "glutes",
  "legs",
  "calves",
  "full_body",
  "stability",
] as const;
export type BodyRegion = (typeof BODY_REGIONS)[number];

/** Standardgeräte – Reihenfolge = Anzeige. Schlüssel nie ändern, neue einfach ergänzen. */
export const EQUIPMENT = [
  "bodyweight",
  "dumbbells",
  "barbell",
  "kettlebell",
  "bench",
  "machine",
  "cable",
  "pullup_bar",
  "resistance_band",
  "ab_wheel",
  "step",
  "cardio_machine",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** Eigenes Gerät (lokal je Profil, wiederverwendbar) – Schlüssel beginnt mit "equip-" */
export type CustomEquipmentKey = `equip-${string}`;
export type EquipmentKey = Equipment | CustomEquipmentKey;
export type CustomEquipment = { key: CustomEquipmentKey; name: string; createdAt: string };

export const TRACKING_TYPES = ["weight_reps", "reps", "duration", "cardio"] as const;

export type LocalizedText = { de: string; en: string };

export type Profile = {
  id: string;
  displayName?: string;
  language: Language;
  createdAt: string;
  updatedAt: string;
};

/** Anzeige der Körperwerte: metrisch (kg, cm) oder imperial (lb, in). Gespeichert wird immer in kg/cm. */
export type UnitSystem = "metric" | "imperial";

export type Settings = {
  profileId: string;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  /** fehlt bei älteren Daten → metrisch */
  unitSystem?: UnitSystem;
  /** eigene Geräte – stehen bei allen eigenen Übungen und im Filter zur Auswahl */
  customEquipment?: CustomEquipment[];
  updatedAt: string;
};

export type Exercise = {
  id: string;
  builtIn: boolean;
  /** nur bei eigenen Übungen gesetzt */
  profileId?: string;
  name: LocalizedText;
  bodyRegions: BodyRegion[];
  equipment: EquipmentKey[];
  trackingType: TrackingType;
  defaultSets?: number;
  defaultRepMin?: number;
  defaultRepMax?: number;
  defaultDurationSec?: number;
  defaultRestSec?: number;
  videoUrls?: string[];
  createdAt?: string;
  updatedAt?: string;
};

/** Persönliche, profilbezogene Ergänzung zu jeder Übung (auch Built-ins). */
export type ExerciseNote = {
  profileId: string;
  exerciseId: string;
  note: string;
  /** zusätzliche eigene Video-Links des Nutzers */
  videoUrls?: string[];
  updatedAt: string;
};

/** Seite einer einseitigen Ausführung (Planübung mit „Je Seite“) */
export type Side = "left" | "right";

export type WorkoutPlanItem = {
  id: string;
  exerciseId: string;
  sets: number;
  repMin?: number;
  repMax?: number;
  durationSec?: number;
  restSec?: number;
  /** Gewichtsstufen als Schnellauswahl, Angabe in kg je Hantel */
  weightStepsKg?: number[];
  /** „Je Seite“: Sätze, Wiederholungen und Zeit gelten für jede Seite. Fehlt = false (nie nachträglich ableiten). */
  perSide?: boolean;
  /** Wechselpause zwischen den Seiten in Sekunden – nur bei Zeitübungen mit „Je Seite“ */
  switchSec?: number;
  note?: string;
};

/** ISO-Wochentag: 1 = Montag … 7 = Sonntag */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type WorkoutPlan = {
  id: string;
  profileId: string;
  name: string;
  items: WorkoutPlanItem[];
  weekdays: Weekday[];
  notes?: string;
  /** Gruppenname, z. B. Name der übernommenen Vorlage */
  group?: string;
  templateId?: string;
  /** Veraltet (bis 1.7.3: „Steigerungshinweis“ in kg). Wird nicht mehr ausgewertet; bleibt, damit vorhandene Pläne und Backups unverändert bleiben. */
  progressionStepKg?: number;
  createdAt: string;
  updatedAt: string;
};

export type SetLog = {
  /** Gewicht der einzelnen benutzten Hantel (kg je Hantel) */
  weightPerDumbbellKg?: number;
  reps?: number;
  durationSec?: number;
  watts?: number;
  rpm?: number;
  heartRate?: number;
  done: boolean;
  completedAt?: string;
  /** nur bei „Je Seite“: auf welcher Seite diese Ausführung stattfindet; fehlt bei älteren Daten */
  side?: Side;
};

export type SessionTarget = {
  sets: number;
  repMin?: number;
  repMax?: number;
  durationSec?: number;
  restSec?: number;
  weightStepsKg?: number[];
  /** Snapshot von WorkoutPlanItem.perSide – `sets` bleibt die Zahl der Sätze je Seite */
  perSide?: boolean;
  switchSec?: number;
  note?: string;
};

export type SessionExercise = {
  id: string;
  exerciseId: string;
  /** Snapshot, falls die Übung später gelöscht/umbenannt wird */
  name: LocalizedText;
  trackingType: TrackingType;
  target: SessionTarget;
  sets: SetLog[];
};

export type WorkoutSession = {
  id: string;
  profileId: string;
  planId?: string;
  planName: string;
  /** lokales Datum yyyy-MM-dd, an dem das Training stattfand */
  date: string;
  startedAt: string;
  completedAt?: string;
  durationSec?: number;
  /** Veraltet – Kopie des Plan-Werts älterer Einheiten; wird nicht mehr ausgewertet, bleibt für vorhandene Daten */
  progressionStepKg?: number;
  exercises: SessionExercise[];
  /** laufende Timer eines offenen Trainings – überstehen so einen Neustart der App (nicht im Backup) */
  timers?: SessionTimers;
};

export type SetTimerState = {
  /** SessionExercise.id */
  entryId: string;
  setIndex: number;
  durationSec: number;
  status: "running" | "paused";
  /** Endzeitpunkt (ISO), solange er läuft */
  endAt?: string;
  /** Restzeit, solange pausiert */
  remainingMs?: number;
  /**
   * „Je Seite“-Zeitsatz: ein Timer für Seite → Wechsel → Seite → Satzpause. `rows` = die Zeilen, die er
   * abhakt (1 oder 2), `restSec` = Satzpause am Ende; `durationSec` ist die Gesamtdauer. `setIndex` = erste Zeile.
   */
  sequence?: { rows: number[]; restSec: number };
};

export type RestTimerState = { endAt: string; seconds: number; label: string };

export type SessionTimers = {
  /** Zeit-Timer eines Satzes (Zeitübung oder Cardio) */
  set?: SetTimerState;
  /** Pause nach einem abgehakten Satz */
  rest?: RestTimerState;
};

export type PerformanceSnapshot = {
  sessionId: string;
  date: string;
  trackingType: TrackingType;
  target: SessionTarget;
  sets: SetLog[];
  /** Startseite der damaligen Einheit (Seite der ersten geplanten Zeile) – daraus folgt die nächste Startseite */
  startSide?: Side;
};

// ------------------------------------------------------------------ Körperwerte

/** Eigener Messwert des Nutzers – Einheit frei, wird nicht umgerechnet. */
export type CustomBodyMetric = {
  /** stabiler Schlüssel, beginnt mit "custom-" */
  key: string;
  name: string;
  /** frei, z. B. "cm" oder "Punkte"; fest, sobald Werte existieren */
  unit: string;
  step: number;
  createdAt: string;
};

/** Messplan: welche Messwerte an welchen Wochentagen wie oft pro Tag erfasst werden. */
export type MeasurePlan = {
  id: string;
  /** leer = „Körperwerte“ (übernommener alter Messtage-Satz) */
  name: string;
  /** Schlüssel der Messwerte; fehlt = alle aktiven */
  metricKeys?: string[];
  weekdays: Weekday[];
  /** geplante Messungen pro Tag (1–5) – nur Planungshilfe, mehr sind jederzeit erlaubt */
  perDay: number;
};

/** Auswahl und Reihenfolge der Messwerte, eigene Messwerte, Messtage – je Profil ein Datensatz. */
export type BodySettings = {
  profileId: string;
  /** Reihenfolge = Anzeigereihenfolge; fehlende Standardwerte werden beim Lesen ergänzt */
  metrics: { key: string; enabled: boolean }[];
  custom: CustomBodyMetric[];
  /** Wochentage, an denen gemessen werden soll */
  measureWeekdays: Weekday[];
  /** Messpläne; fehlt in älteren Daten → wird aus `measureWeekdays` abgeleitet */
  plans?: MeasurePlan[];
  updatedAt: string;
};

/** Eine Erfassung (z. B. ein Ablesen der Waage). Werte immer in Basiseinheit (kg, cm, %, kcal). */
export type BodyMeasurement = {
  id: string;
  profileId: string;
  /** lokaler Tag yyyy-MM-dd */
  date: string;
  /** optionale Uhrzeit HH:mm */
  time?: string;
  /** Messwert-Schlüssel → Zahl; nur bestätigte Werte */
  values: Record<string, number>;
  /** Messplan, aus dem die Messung gestartet wurde (nur Herkunft – Auswertungen sind davon unabhängig) */
  planId?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

// ------------------------------------------------------------------ Essen

export const MEALS = ["breakfast", "lunch", "dinner", "snacks"] as const;
export type Meal = (typeof MEALS)[number];

/**
 * Angaben, die fehlen dürfen (fehlt = nicht bekannt, nie 0), alle in Gramm: Zucker ist ein Teil der Kohlenhydrate,
 * gesättigte Fettsäuren sind ein Teil des Fetts.
 */
export const EXTRA_NUTRIENTS = ["sugar", "saturated", "fiber", "salt"] as const;
export type ExtraNutrient = (typeof EXTRA_NUTRIENTS)[number];
/** kcal sowie Eiweiß, Kohlenhydrate und Fett in Gramm */
export type Nutrition = { kcal: number; protein: number; carbs: number; fat: number } & Partial<Record<ExtraNutrient, number>>;
export type Macros = Pick<Nutrition, "protein" | "carbs" | "fat">;

/** Bezugsgröße der Nährwerte: je 100 g oder – bei Getränken – je 100 ml */
export type FoodBase = "g" | "ml";

export const PIECE_KINDS = ["piece", "slice", "tbsp", "tsp", "glass", "cup", "portion"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];
/** Zähleinheit mit Durchschnittsgewicht (g bzw. ml), z. B. 1 Paranuss ≈ 5 g oder 1 Scheibe Brot ≈ 50 g */
export type Piece = { kind: PieceKind; weight: number };

/**
 * Menge eines Lebensmittels samt allem, was zum Rechnen nötig ist (Kopie der Werte zum Zeitpunkt der Eingabe).
 * Deshalb bleiben alte Tage richtig, auch wenn das Lebensmittel später geändert oder gelöscht wird.
 */
export type FoodPortion = {
  /** Food.id; fehlt bei Zutaten aus geteilten Rezepten */
  foodId?: string;
  name: string;
  base: FoodBase;
  per100: Nutrition;
  piece?: Piece;
  /** Anzahl Stücke oder Gramm bzw. Milliliter */
  amount: number;
  unit: "piece" | "base";
  /** von der KI geschätzt – steht so auch beim Eintrag */
  estimated?: true;
};

export type RecipeIngredient = FoodPortion & { id: string };

/** Barcode auf einer Packung. Dasselbe Produkt gibt es oft in mehreren Größen, jede hat ihren eigenen Barcode. */
export type FoodBarcode = {
  /** nur Ziffern: 8 (EAN-8) oder 13 Stellen (EAN-13, UPC mit führender 0) */
  code: string;
  /** Inhalt dieser Packung in g bzw. ml; fehlt = nicht bekannt */
  packWeight?: number;
};

/**
 * Eigene Liste: selbst angelegte Lebensmittel, Rezepte und alles, was schon einmal eingetragen wurde.
 * Ein Rezept hat Zutaten; `per100` und `piece` (= eine Portion) werden daraus beim Speichern berechnet.
 */
export type Food = {
  id: string;
  profileId: string;
  kind: "food" | "recipe";
  /** own = selbst angelegt oder geändert, bls = unverändert aus der Grunddatenbank */
  source: "own" | "bls";
  /** openfoodfacts = eigenes Lebensmittel mit unveränderten Nährwerten von dort (die Quelle muss genannt werden) */
  origin?: "openfoodfacts";
  name: string;
  /** Marke, z. B. „ja!“ – steht in Listen und Einträgen hinter dem Namen (`foodLabel`) */
  brand?: string;
  /** Jeder Barcode gehört zu genau einem Lebensmittel und hat seine eigene Packungsgröße. */
  barcodes?: FoodBarcode[];
  base: FoodBase;
  per100: Nutrition;
  piece?: Piece;
  ingredients?: RecipeIngredient[];
  /** Rezept: ergibt so viele Portionen */
  portions?: number;
  /** Rezept: Gewicht des fertigen Essens in g; fehlt = Summe der Zutaten */
  cookedWeight?: number;
  /** zuletzt eingetragene Menge – Vorschlag für das nächste Mal */
  lastAmount?: Pick<FoodPortion, "amount" | "unit">;
  lastUsedAt?: string;
  createdAt: string;
  updatedAt: string;
};

/** Vorausgefülltes Formular für ein neues Lebensmittel, z. B. nach dem Scannen. Nährwerte dürfen noch fehlen. */
export type FoodDraft = Partial<Pick<Food, "origin" | "name" | "brand" | "barcodes" | "base" | "piece">> & { per100?: Partial<Nutrition> };

/** Ein Eintrag im Tagebuch. */
export type FoodEntry = FoodPortion & {
  id: string;
  profileId: string;
  /** lokaler Tag yyyy-MM-dd */
  date: string;
  meal: Meal;
  createdAt: string;
  updatedAt: string;
};

/** Tagesziel: Kalorien höchstens, Eiweiß mindestens, Fett als Anteil. Kohlenhydrate sind der Rest. */
export type FoodGoal = {
  profileId: string;
  kcal: number;
  proteinG: number;
  fatPercent: number;
  /** Trinkziel pro Tag und Größe eines Glases in ml; fehlt bei Zielen aus 1.9.0 → `waterGoal` */
  waterMl?: number;
  glassMl?: number;
  updatedAt: string;
};

/** Getrunkenes Wasser eines Tages. */
export type WaterDay = { profileId: string; date: string; ml: number; updatedAt: string };
