import { backupScope, type BackupFile } from "./backup";

/** Bereiche in der Reihenfolge der Anzeige – mit Kennung und Änderungszeitpunkt je Eintrag. */
const AREAS = {
  sessions: (file: BackupFile) => file.sessions.map((s) => [s.id, s.completedAt ?? s.startedAt]),
  plans: (file: BackupFile) => file.plans.map((p) => [p.id, p.updatedAt]),
  measurements: (file: BackupFile) => file.measurements.map((m) => [m.id, m.updatedAt]),
  foodEntries: (file: BackupFile) => file.foodEntries.map((e) => [e.id, e.updatedAt]),
  foods: (file: BackupFile) => file.foods.map((f) => [f.id, f.updatedAt]),
  waterDays: (file: BackupFile) => file.waterDays.map((w) => [w.date, w.updatedAt]),
  customExercises: (file: BackupFile) => file.customExercises.map((e) => [e.id, e.updatedAt ?? ""]),
  exerciseNotes: (file: BackupFile) => file.exerciseNotes.map((n) => [n.exerciseId, n.updatedAt]),
} satisfies Record<string, (file: BackupFile) => string[][]>;

export type ImportArea = keyof typeof AREAS;
export type KeptArea = "body" | "food" | "water";

export type ImportImpact = {
  /** auf dem Gerät neu oder geändert seit diesem Backup: nach dem Import weg */
  lost: { area: ImportArea; count: number }[];
  /** gab es noch nicht, als dieses Backup entstand: bleibt auf dem Gerät, wie es ist */
  kept: KeptArea[];
};

/** Was ein Import mit den Daten auf diesem Gerät macht. `current` = Export des jetzigen Stands. */
export function importImpact(current: BackupFile, backup: BackupFile): ImportImpact {
  const scope = backupScope(backup);
  const kept: KeptArea[] = [];
  if (!scope.body && current.measurements.length > 0) kept.push("body");
  if (!scope.food && current.foods.length + current.foodEntries.length > 0) kept.push("food");
  if (!scope.water && current.waterDays.length > 0) kept.push("water");

  const stays: Partial<Record<ImportArea, boolean>> = { measurements: !scope.body, foods: !scope.food, foodEntries: !scope.food, waterDays: !scope.water };
  const lost = (Object.keys(AREAS) as ImportArea[]).flatMap((area) => {
    if (stays[area]) return [];
    const inBackup = new Map(AREAS[area](backup).map(([id, stamp]) => [id, stamp]));
    const count = AREAS[area](current).filter(([id, stamp]) => {
      const known = inBackup.get(id);
      return known === undefined || known < stamp;
    }).length;
    return count > 0 ? [{ area, count }] : [];
  });
  return { lost, kept };
}
