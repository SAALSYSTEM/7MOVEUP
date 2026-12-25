import { useSyncExternalStore } from "react";
import { registerSW } from "virtual:pwa-register";

/**
 * Neue Versionen lädt der Service Worker im Hintergrund; aktiv werden sie erst auf Knopfdruck oder wenn die App ganz
 * geschlossen war. Von selbst neu geladen wird nie: Ein gerade eingetipptes Rezept wäre sonst weg.
 */
let ready = false;
let activate = () => {};
const listeners = new Set<() => void>();

/** Einmal beim Start, nur im Produktions-Build. */
export function startAppUpdates() {
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      ready = true;
      for (const listener of listeners) listener();
    },
    onRegisteredSW(_url, registration) {
      // Auf dem iPhone bleibt die App oft tagelang im Hintergrund offen: beim Zurückkehren nachsehen
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") registration?.update().catch(() => undefined);
      });
    },
  });
  activate = () => {
    void update(true);
    // lädt normalerweise sofort neu, sobald die neue Version übernommen hat – sonst spätestens hier
    window.setTimeout(() => window.location.reload(), 3000);
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Funktion zum Neuladen, sobald eine neue Version bereitliegt; sonst `undefined`. */
export function useAppUpdate(): (() => void) | undefined {
  return useSyncExternalStore(subscribe, () => ready) ? activate : undefined;
}
