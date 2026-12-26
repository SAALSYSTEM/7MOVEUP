import { useSyncExternalStore } from "react";

import { ESTIMATE_PATH, type EstimateAnswer, type EstimateFailure, type EstimateStatus } from "@/domain/estimate";
import type { Language } from "@/domain/types";

/**
 * Freischaltcode für „Mit KI schätzen“. Er liegt nur auf diesem Gerät und bewusst nicht im Backup: Eine Backup-Datei
 * gibt man eher einmal weiter.
 */
const KEY = "7moveup.kiCode";
/** etwas länger, als der Server auf Google wartet */
const TIMEOUT_MS = 60_000;
const listeners = new Set<() => void>();

function readCode(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function saveCode(code: string | undefined): void {
  try {
    if (code) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {
    // ohne Speicher bleibt der Knopf eben weg
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Code auf diesem Gerät; `undefined` = nicht freigeschaltet */
export function useAiCode(): string | undefined {
  return useSyncExternalStore(subscribe, readCode);
}

export type EstimateError = EstimateFailure | "offline";
export type EstimateProblem = { error: EstimateError; detail?: string };
type Answer<T> = Exclude<T, { error: EstimateFailure }> | EstimateProblem;

async function ask<T>(code: string, init?: RequestInit): Promise<Answer<T>> {
  if (!navigator.onLine) return { error: "offline" };
  try {
    const response = await fetch(ESTIMATE_PATH, {
      ...init,
      headers: { authorization: `Bearer ${encodeURIComponent(code)}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return (await response.json()) as Answer<T>;
  } catch (error) {
    // ein TypeError heißt: keine Verbindung; sonst dauerte es zu lange oder die Antwort war nicht lesbar
    return { error: error instanceof TypeError ? "offline" : "busy" };
  }
}

/** Gilt der Code, und wie viele Schätzungen sind heute noch frei? */
export const checkCode = (code: string) => ask<EstimateStatus>(code);

/** `photo` = JPEG als Base64, ohne den Vorspann `data:…` */
export const requestEstimate = (code: string, input: { text: string; photo?: string; language: Language }) =>
  ask<EstimateAnswer>(code, { method: "POST", body: JSON.stringify(input) });
