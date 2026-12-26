import type { LocalizedText, PerformanceSnapshot, SetLog, WorkoutSession } from "./types";

/** Puls am Ende einer Cardio-Einheit. Allein sagt er wenig, deshalb immer zusammen mit der Leistung. */
export type PulsePoint = { sessionId: string; date: string; heartRate: number; watts?: number; rpm?: number; durationSec?: number };
/** Vergleichbar sind nur Einheiten mit gleicher Leistung, auf 5 W gerundet. Ohne eingetragene Watt fehlt `watts`. */
export type PulseGroup = { watts?: number; points: PulsePoint[] };

/** kleinere Werte sind Tippfehler */
export const MIN_PULSE = 40;
/** einzelne Tage schwanken (Schlaf, Kaffee, Hitze): Vergleich erst ab so vielen Einheiten */
export const PULSE_TREND_FROM = 5;
/** kleinere Unterschiede (Schläge pro Minute) gelten als gleich */
const SAME_WITHIN = 3;

function pulsePoint(sessionId: string, date: string, set: SetLog | undefined): PulsePoint | undefined {
  if (!set?.done || !set.heartRate || set.heartRate < MIN_PULSE) return undefined;
  return { sessionId, date, heartRate: set.heartRate, watts: set.watts || undefined, rpm: set.rpm || undefined, durationSec: set.durationSec };
}

/** Einheiten (neueste zuerst) nach Leistung getrennt. Die zuletzt trainierte Leistung steht vorn, darin die älteste Einheit zuerst. */
export function pulseGroups(snapshots: PerformanceSnapshot[]): PulseGroup[] {
  const groups = new Map<number | undefined, PulseGroup>();
  for (const { sessionId, date, trackingType, sets } of snapshots) {
    const point = trackingType === "cardio" ? pulsePoint(sessionId, date, sets[0]) : undefined;
    if (!point) continue;
    const watts = point.watts && Math.round(point.watts / 5) * 5;
    const group = groups.get(watts) ?? { watts, points: [] };
    group.points.unshift(point);
    groups.set(watts, group);
  }
  return [...groups.values()];
}

/** Anfang (Schnitt der ersten zwei) gegen zuletzt (Schnitt der letzten zwei), nur bei bekannter Leistung. `change` 0 = etwa gleich */
export function pulseTrend({ watts, points }: PulseGroup): { from: number; to: number; change: number } | undefined {
  if (!watts || points.length < PULSE_TREND_FROM) return undefined;
  const mean = (list: PulsePoint[]) => Math.round(list.reduce((sum, p) => sum + p.heartRate, 0) / list.length);
  const from = mean(points.slice(0, 2));
  const to = mean(points.slice(-2));
  return { from, to, change: Math.abs(to - from) < SAME_WITHIN ? 0 : to - from };
}

/** je Cardio-Übung die letzte Einheit mit Puls, zuletzt trainierte Übung zuerst (Einheiten kommen älteste zuerst) */
export function latestPulses(sessions: WorkoutSession[]): { exerciseId: string; name: LocalizedText; point: PulsePoint }[] {
  const latest = new Map<string, { exerciseId: string; name: LocalizedText; point: PulsePoint }>();
  for (const session of [...sessions].reverse()) {
    for (const { exerciseId, name, trackingType, sets } of session.exercises) {
      const point = trackingType === "cardio" && !latest.has(exerciseId) ? pulsePoint(session.id, session.date, sets[0]) : undefined;
      if (point) latest.set(exerciseId, { exerciseId, name, point });
    }
  }
  return [...latest.values()];
}
