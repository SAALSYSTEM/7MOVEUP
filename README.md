# 7MOVEUP

Persönliche, mobile-first Fitness-PWA: Tagesmotivation → Training starten → Gewichte/Wiederholungen/Zeiten schnell protokollieren → Körperwerte erfassen → Essen eintragen → Fortschritt sehen.
Kein Account, kein Backend – alle Daten liegen lokal im Browser (IndexedDB) des jeweiligen Geräts.

Aktueller Stand, Entscheidungen und nächste Schritte: [`PROJECT_STATE.md`](PROJECT_STATE.md) · Änderungen: [`CHANGELOG.md`](CHANGELOG.md)

## Stack

Vite · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui-Struktur · lucide-react · framer-motion · React Router · Dexie (IndexedDB) · zod · date-fns · zxing-wasm (Barcodes) · vite-plugin-pwa

## Lokal starten

```bash
npm install
npm run dev        # Entwicklungsserver (http://localhost:5173)
```

Vorschau des Produktions-Builds inkl. Service Worker / Offline:

```bash
npm run build
npm run preview    # http://localhost:4173
```

Auf dem iPhone im gleichen WLAN testen: `npm run preview -- --host` und die angezeigte Netzwerk-Adresse öffnen.
Hinweis: Installation als PWA und Service Worker funktionieren nur über `localhost` oder HTTPS – über die LAN-Adresse läuft die App, aber ohne Offline-Modus.

## Skripte

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Typecheck (`tsc -b`) + Produktions-Build nach `dist/` |
| `npm run preview` | Build lokal ausliefern |
| `npm run lint` | oxlint |
| `npm test` | Vitest (Domänenlogik, Seed, Backup-Round-Trip mit fake-indexeddb) |

## Struktur

```
src/
  app/            AppProvider (Profil, Einstellungen, Sprache)
  components/
    ui/           shadcn-artige Basis-Komponenten inkl. bottom-nav-bar
    layout/       Header, Seitencontainer
    home/         Motivationsanimation, Backup-Zeile
    training/     Kalender, Session-Karte, Timer, Pausen-Timer, Tabs Plan|Übungen
    body/         Körperwerte: Erfassung, Eingabefeld, Liniendiagramm (SVG)
    exercises/    Filter, Liste, Video-Embed
    food/         Tagesübersicht, Mahlzeiten, Wasser, Suche, Mengen, eigenes Lebensmittel, Teilen
  data/           Repository-Verträge, Backup-Schema, Seed, local/ (Dexie)
  domain/         Typen + reine Logik (Tagesspruch, Progression, Kalender, Körperwerte, Statistik, Essen, Backup-Hinweis)
  hooks/          useData, useCountdown, useToday, useBodyData, useBackup
  i18n/           de.ts / en.ts
  pages/          Heute, Kalender, Training, Plan-Editor, Session, Übungen, Fortschritt, Messwerte, Essen (Heute, Lebensmittel, Rezept, Ziel), Mehr
  services/       Session starten/abschließen, Töne/Vibration (iPhone-Besonderheiten: docs/PWA_NOTES.md)
public/icons/     App-Icon, Favicon, Header-Icon (aus brand/)
brand/            verbindliche Logo-Vorlage (1:1, nicht verändern)
docs/             Architektur- und PWA-Notizen
```

Details zu Schichten, Datenmodell und Entscheidungen: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Backup-Format

`Mehr → Daten sichern` exportiert ausschließlich das lokale Profil:

```json
{
  "app": "7MOVEUP",
  "schemaVersion": 6,
  "exportedAt": "2026-10-04T…",
  "profile": {},
  "customExercises": [],
  "exerciseNotes": [],
  "plans": [],
  "sessions": [],
  "settings": {},
  "bodySettings": {},
  "measurements": [],
  "foods": [],
  "foodEntries": [],
  "foodGoal": {},
  "waterDays": []
}
```

`settings` enthält Ton/Haptik, Einheit (`unitSystem`) und eigene Geräte (`customEquipment`). Import wird mit zod validiert, zeigt vorher, was danach weg wäre, verlangt eine Bestätigung und ersetzt dann die lokalen Daten. Dateien mit `schemaVersion: 1` bis `5` werden weiterhin importiert; Bereiche, die sie noch nicht kennen (Körperwerte, Essen, Wasser), bleiben auf dem Gerät stehen. Neuere Schema-Versionen werden abgelehnt.

## Lebensmitteldaten

Die Grunddatenbank ist ein Auszug aus: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank. Karlsruhe. DOI [10.25826/Data20251217-134202-0](https://doi.org/10.25826/Data20251217-134202-0), Lizenz [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de). Änderungen: nur kcal, Eiweiß, Kohlenhydrate, Zucker, Fett, gesättigte Fettsäuren, Ballaststoffe und Salz (Natrium × 2,5), Werte gerundet, Alltagsnamen und Stückgewichte ergänzt. Bei 19 Alltagslebensmitteln stammt ein fehlender Wert (Ballaststoffe oder Salz, überall 0 oder fast 0) aus USDA SR Legacy (gemeinfrei). Nicht vom Max Rubner-Institut herausgegeben.

Unbekannte Barcodes schlägt die App bei [Open Food Facts](https://world.openfoodfacts.org) nach, einer freien Produktdatenbank, gepflegt von Freiwilligen, Lizenz [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) (Inhalte: [DbCL](https://opendatacommons.org/licenses/dbcl/1-0/)). Geschickt wird nur die Nummer. Ein bestätigtes Produkt liegt danach auf dem Gerät und wird nicht erneut abgefragt. Barcodes erkennt [ZXing](https://github.com/zxing-cpp/zxing-cpp) (Apache 2.0) über [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT) direkt auf dem Gerät.

## Deployment

**Cloudflare Workers (Static Assets)** über den GitHub-Import: Jeder Push auf `main` wird von Cloudflare gebaut und ausgerollt.

- Konfiguration: [`wrangler.jsonc`](wrangler.jsonc) – `wrangler deploy` baut selbst (`npm run build`) und lädt `dist/` hoch.
- SPA-Routing: `not_found_handling: "single-page-application"` → Direktaufrufe wie `/training` liefern die App.
- „Mit KI schätzen“: kleiner Serverteil in `worker/`, nur für `/api/`. Eingeschaltet wird er mit zwei Secrets, siehe [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#serverteil-für-die-ki-schätzung).
- Node-Version für den Cloudflare-Build: `.node-version` (22).
- Lokal mit der Cloudflare-Laufzeit testen: `npx wrangler dev`.
- Feature-Branches: Cloudflare baut sie als Preview-Version (eigene `*.workers.dev`-Adresse), die Produktion bleibt unberührt. Die Preview hat einen eigenen lokalen Speicher – Daten per Backup-Datei mitnehmen.

### Ablauf für eine neue Version

1. Entwicklung auf einem Feature-Branch → Cloudflare baut eine Preview.
2. Test auf dem Handy (Backup aus der Produktion in die Preview importieren).
3. Nach Freigabe: Feature-Branch per Fast-Forward nach `main`, Push → Cloudflare baut die Produktion.
4. Danach eigener Commit „release: x.y.z“: Versionsnummer in `package.json` (erscheint unter Mehr) und CHANGELOG-Eintrag statt „Unveröffentlicht“.

Die GitHub-Pages-Vorschau (`.github/workflows/deploy-pages.yml`) baut mit `BASE_PATH=/<repo>/`, ist nur eine Test-Spielwiese und startet nur von Hand (vorher Pages im Repo einschalten).

## Status

- Veröffentlicht: 1.12.1 (Cloudflare Workers, `main`) – „Neu hier?“ erweitert, neue Motivationssprüche, siehe `CHANGELOG.md`.
- Supabase ist bewusst nicht angebunden; die Repository-Schicht ist dafür vorbereitet.
