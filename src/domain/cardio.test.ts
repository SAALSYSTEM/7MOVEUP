import { describe, expect, it } from "vitest";

import { latestPulses, pulseGroups, pulseTrend } from "./cardio";
import type { PerformanceSnapshot, SetLog, WorkoutSession } from "./types";

let day = 0;
const unit = (heartRate: number | undefined, watts?: number, extra: Partial<SetLog> = {}): PerformanceSnapshot => {
  day += 1;
  return { sessionId: `s${day}`, date: `2026-12-${String(day).padStart(2, "0")}`, trackingType: "cardio", target: { sets: 1 }, sets: [{ durationSec: 1800, watts, heartRate, done: true, ...extra }] } as PerformanceSnapshot;
};
/** älteste zuerst geschrieben, wie das Repository geliefert: neueste zuerst */
const units = (...list: [number | undefined, number?][]) => {
  day = 0;
  return list.map(([heartRate, watts]) => unit(heartRate, watts)).reverse();
};

describe("Puls bei Cardio", () => {
  it("trennt nach Leistung (auf 5 W gerundet), zuletzt trainierte zuerst, darin älteste zuerst", () => {
    const groups = pulseGroups(units([134, 110], [140, 120], [132, 112], [138, 120], [130, 110], [120]));
    expect(groups.map((g) => [g.watts, g.points.map((p) => p.heartRate)])).toEqual([
      [undefined, [120]],
      [110, [134, 132, 130]],
      [120, [140, 138]],
    ]);
    // die eingetragenen Watt bleiben, gerundet wird nur zum Vergleichen
    expect(groups[1].points[1].watts).toBe(112);
  });

  it("lässt Einheiten ohne Puls, Tippfehler und andere Übungen weg", () => {
    expect(pulseGroups(units([undefined, 110], [4, 110]))).toEqual([]);
    expect(pulseGroups([{ ...unit(120, 110), trackingType: "duration" }])).toEqual([]);
  });

  it("vergleicht erst ab fünf Einheiten mit gleicher Leistung", () => {
    const [four] = pulseGroups(units([134, 110], [133, 110], [130, 110], [128, 110]));
    expect(pulseTrend(four)).toBeUndefined();
    const [five] = pulseGroups(units([135, 110], [133, 110], [131, 110], [129, 110], [127, 110]));
    expect(pulseTrend(five)).toEqual({ from: 134, to: 128, change: -6 });
  });

  it("nennt kleine Unterschiede gleich und Anstiege als Anstieg", () => {
    const [same] = pulseGroups(units([130, 110], [130, 110], [140, 110], [131, 110], [132, 110]));
    expect(pulseTrend(same)?.change).toBe(0);
    const [higher] = pulseGroups(units([130, 110], [130, 110], [131, 110], [134, 110], [136, 110]));
    expect(pulseTrend(higher)?.change).toBe(5);
  });

  it("vergleicht ohne Watt gar nicht, denn die Leistung ist unbekannt", () => {
    const [group] = pulseGroups(units([140], [138], [130], [128], [120]));
    expect(group.points).toHaveLength(5);
    expect(pulseTrend(group)).toBeUndefined();
  });

  it("findet je Übung die letzte Einheit mit Puls", () => {
    const session = (id: string, exerciseId: string, heartRate?: number, done = true) =>
      ({ id, date: "2026-12-26", exercises: [{ exerciseId, name: { de: exerciseId }, trackingType: "cardio", sets: [{ heartRate, watts: 110, done }] }] }) as unknown as WorkoutSession;
    const found = latestPulses([session("1", "rad", 140), session("2", "band", 150), session("3", "rad", 130), session("4", "rad"), session("5", "band", 99, false)]);
    expect(found.map((f) => [f.exerciseId, f.point.sessionId, f.point.heartRate])).toEqual([
      ["rad", "3", 130],
      ["band", "2", 150],
    ]);
  });
});
