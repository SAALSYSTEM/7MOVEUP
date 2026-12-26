import type { Language } from "./types";

/**
 * Kurze Tagessprüche (2–5 Wörter). Ein Spruch gilt den ganzen Kalendertag, auf der Startseite läuft er Wort für Wort in
 * einer Endlosschleife. Das längste Wort bestimmt die Schriftgröße, deshalb höchstens 9 Buchstaben je Wort.
 */
const ENGLISH: readonly (readonly string[])[] = [
  ["FEEL", "GOOD", "TODAY"],
  ["MOVE", "AND", "BREATHE"],
  ["STRONGER", "EVERY", "DAY"],
  ["JUST", "START", "TODAY"],
  ["TRAIN", "FEEL", "BETTER"],
  ["MOVE", "CLEAR", "YOUR", "MIND"],
  ["SMALL", "STEPS", "BIG", "PROGRESS"],
  ["SHOW", "UP", "TODAY"],
  ["PUSH", "BREATHE", "REPEAT"],
  ["MAKE", "TODAY", "COUNT"],
  ["STRONG", "BODY", "CALM", "MIND"],
  ["DONE", "BEATS", "PERFECT"],
  ["LIFT", "REST", "GROW"],
  ["EARN", "YOUR", "SHOWER"],
  ["KEEP", "GOING"],
];
const GERMAN: readonly (readonly string[])[] = [
  ["EINFACH", "MACHEN"],
  ["BEWEGUNG", "MACHT", "DEN", "KOPF", "FREI"],
  ["SCHRITT", "FÜR", "SCHRITT"],
  ["DU", "SCHAFFST", "DAS"],
  ["JEDER", "SATZ", "ZÄHLT"],
  ["EINE", "GEHT", "NOCH"],
  ["KURZ", "SCHWITZEN", "LANGE", "STOLZ"],
  ["ERST", "TRAINING", "DANN", "COUCH"],
  ["DEIN", "TEMPO", "DEIN", "WEG"],
  ["PAUSE", "GEHÖRT", "DAZU"],
];

/** In der deutschen App laufen beide Sprachen gemischt, in der englischen nur englische Sprüche. */
export const DAILY_QUOTES: Record<Language, readonly (readonly string[])[]> = { de: [...ENGLISH, ...GERMAN], en: ENGLISH };

/**
 * Jeden Tag 7 Plätze weiter. 7 hat mit keiner der beiden Listenlängen (25 und 15) einen gemeinsamen Teiler: So kommt jeder
 * Spruch einmal dran, bevor es von vorn losgeht, und zwei Tage hintereinander sind nie gleich. Kein Zufall → kein Wechsel
 * beim Neuladen.
 */
const DAY_STEP = 7;

/** Tage seit 1970-01-01, bezogen auf das lokale Kalenderdatum (nicht UTC). */
function localDayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

export function getDailyQuote(language: Language, date: Date = new Date()): readonly string[] {
  const quotes = DAILY_QUOTES[language];
  return quotes[(localDayNumber(date) * DAY_STEP) % quotes.length];
}
