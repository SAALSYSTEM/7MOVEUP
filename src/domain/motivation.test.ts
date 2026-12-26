import { addDays } from "date-fns";
import { describe, expect, it } from "vitest";

import { DAILY_QUOTES, getDailyQuote } from "./motivation";

const LANGUAGES = ["de", "en"] as const;

describe("Tagesspruch", () => {
  it("hat 25 Sprüche auf Deutsch und 15 auf Englisch, je 2–5 kurze Wörter in Großbuchstaben, keinen doppelt", () => {
    expect(LANGUAGES.map((language) => DAILY_QUOTES[language].length)).toEqual([25, 15]);
    for (const language of LANGUAGES) {
      const quotes = DAILY_QUOTES[language];
      expect(new Set(quotes.map((quote) => quote.join(" "))).size).toBe(quotes.length);
      for (const quote of quotes) {
        expect(quote.length).toBeGreaterThanOrEqual(2);
        expect(quote.length).toBeLessThanOrEqual(5);
        for (const word of quote) expect(word).toMatch(/^[A-ZÄÖÜ]{2,9}$/);
      }
    }
  });

  it("zeigt in der englischen App keine deutschen Sprüche", () => {
    expect(DAILY_QUOTES.en.flat().some((word) => /[ÄÖÜ]/.test(word))).toBe(false);
    expect(DAILY_QUOTES.en).not.toContainEqual(["EINFACH", "MACHEN"]);
    expect(DAILY_QUOTES.de).toContainEqual(["EINFACH", "MACHEN"]);
  });

  it("ist am selben Kalendertag stabil – egal zu welcher Uhrzeit", () => {
    const morning = new Date(2026, 9, 4, 0, 5);
    const night = new Date(2026, 9, 4, 23, 55);
    expect(getDailyQuote("de", morning)).toBe(getDailyQuote("de", night));
  });

  it("wechselt an jedem Folgetag, und jeder Spruch kommt einmal dran, bevor es von vorn losgeht", () => {
    const start = new Date(2026, 0, 1, 12);
    for (const language of LANGUAGES) {
      const { length } = DAILY_QUOTES[language];
      const round = Array.from({ length }, (_, day) => getDailyQuote(language, addDays(start, day)));
      expect(new Set(round).size).toBe(length);
      for (let day = 0; day < 800; day += 1) expect(getDailyQuote(language, addDays(start, day))).not.toBe(getDailyQuote(language, addDays(start, day + 1)));
    }
  });
});
