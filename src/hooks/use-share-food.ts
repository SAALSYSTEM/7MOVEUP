import { useApp } from "@/app/app-context";
import { useToast } from "@/components/ui/toast";
import type { Food } from "@/domain/types";
import { shareMessage } from "@/lib/food-share";

/** Teilen-Menü des Handys öffnen; gibt es keins (z. B. am PC), landet die Nachricht in der Zwischenablage. */
export function useShareFood() {
  const { t, language } = useApp();
  const toast = useToast();
  return async (food: Food) => {
    const text = shareMessage(food, t, language);
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        // abgebrochen ist kein Fehler
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(t("food.shareCopied"));
    } catch {
      window.prompt(t("food.share"), text);
    }
  };
}
