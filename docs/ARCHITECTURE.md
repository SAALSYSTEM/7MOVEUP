# 7MOVEUP V1 – Architektur

## Ziel

Lokale mobile-first PWA ohne Backend. Daten zuerst in IndexedDB. UI greift über Repository-Interfaces auf Daten zu, damit später Supabase ergänzt werden kann.

## Schichten

1. **UI** – React Pages + Components
2. **Application Services** – Workouts, Timer, Backup, Motivation
3. **Repositories** – abstrakte Datenzugriffe
4. **Local Adapter** – Dexie/IndexedDB
5. **Future Adapter** – Supabase, noch nicht implementieren

## Routing

- `/` Heute · `/calendar` Kalender (gehört zu Heute)
- `/training` Training mit Tabs `Plan | Übungen` · `/exercises` Übungen
- `/progress` Fortschritt · `/progress/metrics` Messwerte
- `/food` Essen (Heute) · `/food/items` Lebensmittel und Rezepte · `/food/recipes/:id` Rezept · `/food/goal` Ziel
- `/more` Mehr

## Datenpersistenz

IndexedDB speichert:

- Profil
- Einstellungen (inkl. Einheit und eigene Geräte)
- Built-in-/Custom-Übungen
- persönliche Übungsnotizen
- Pläne
- Trainingseinheiten
- Satzdaten/Zeiten
- Kalenderzuordnung
- Körperwerte (Messwert-Einstellungen, Messungen)
- Essen (eigene Lebensmittel und Rezepte, Einträge, Ziel, Wasser)

Keine Blob-Videos in V1.

## Backup

Ein Export enthält nur den aktuellen Nutzer. Format versioniert mit `schemaVersion` (aktuell 6; Version 1 bis 5 werden weiterhin importiert). Was eine ältere Datei noch nicht kennt, lässt der Import stehen (`backupScope`).

## Serverteil für die KI-Schätzung

`worker/` ist ein Cloudflare Worker im selben Projekt. Nur Adressen unter `/api/` laufen durch ihn (`run_worker_first` in `wrangler.jsonc`), die App selbst wird weiter als Dateien ausgeliefert.

- `GET /api/estimate`: Gilt der Code, wie viel ist heute frei? `POST /api/estimate`: `{ text, photo?, language }` → `{ estimate, left }` oder `{ error }` (`EstimateFailure`). Der Code steht in der Kopfzeile `Authorization`.
- **Einrichten:** zwei Secrets im Cloudflare-Dashboard (Workers & Pages → 7moveup → Settings → Variables and Secrets): `GEMINI_API_KEY` und `KI_CODES` (`name:code, name:code`, je Code mindestens 12 Zeichen, ohne Komma und Semikolon). Fehlt eines, ist die KI aus. Das ist zugleich der Ausschalter.
- **Zähler:** KV-Speicher `USAGE`, legt Cloudflare beim ersten Deployment selbst an. Je Anfrage ein Schlüssel `Tag/Name/Zeit` mit Modell und Token als Metadaten, nach 400 Tagen gelöscht. Nie Text, Foto oder Ergebnis. Grenze: 20 pro Code und Tag. Kein D1, weil Workers Builds dafür keine Rechte hat; kein Durable Object, weil sich danach nicht mehr auf ältere Versionen zurückrollen lässt.
- **Google:** Modell, Adresse, Anweisung und Antwortschema stehen nur in `worker/google.ts`. Die Antwort wird geprüft (`readEstimate`): Unmögliches wird abgelehnt, unpassende Kalorien werden aus den Nährwerten berechnet. Das Schema hat bewusst keine Grenzen (`minimum`, `maxItems` …), sonst lehnt Google es mit „too many states for serving“ ab.
- **Fehler:** Lehnt Google etwas ab, steht die genaue Meldung (`detail`, Status und Text von Google, ohne Schlüssel) klein unter dem Hinweis in der App. So lässt sich die Ursache ohne Blick ins Cloudflare-Protokoll finden.
- **Vorschau-Versionen** übernehmen keine Secrets der Produktion. Dort gilt der Code `vorschau` (`KI_TEST` in `previews`), und die Antwort ist immer dasselbe Beispiel. In der Produktion darf `KI_TEST` nicht stehen.
- Aus `worker/index.ts` darf nur der Standard-Export kommen, sonst startet der Worker nicht. Lokal prüfen: `npx wrangler dev`.

## Supabase später

Die UI soll von lokalen Details entkoppelt sein. Später können Repository-Implementierungen ausgetauscht werden. Mögliche Tabellen: profiles, exercises, exercise_notes, workout_plans, workout_sessions, session_exercises, session_sets, settings.

---

## Umsetzung V1 (Stand Code)

| Schicht | Ort |
| --- | --- |
| UI – Seiten | `src/pages/*` |
| UI – Komponenten | `src/components/{ui,layout,home,training,exercises,body,food}` (shadcn-Struktur: `src/components/ui`) |
| Application Services | `src/services/workout-service.ts` (Session starten/abschließen), `src/services/feedback.ts` (Web Audio + Vibration/iOS-Haptik), `src/hooks/use-countdown.ts` (Timer, Wake Lock) |
| Domänenlogik (rein, getestet) | `src/domain/*` – Typen, Tagesspruch, Progression, Kalender/Wochenstatistik |
| Repository-Verträge | `src/data/repositories.ts` |
| Local Adapter (Dexie) | `src/data/local/*` |
| Einstiegspunkt der UI in die Daten | `src/data/index.ts` – hier später die Supabase-Implementierung einsetzen |
| Backup-Format (zod) | `src/data/backup.ts` |
| Seed-Daten (unverändert geliefert) | `src/data/seed/*.json`, Mapping in `src/data/seed/index.ts` |
| Texte DE/EN | `src/i18n/de.ts`, `src/i18n/en.ts` |

Die UI importiert nie Dexie. Repositories melden Schreibvorgänge über `src/data/events.ts`; `useData()` lädt daraufhin neu. Eine Supabase-Implementierung muss nur dieselben Interfaces erfüllen und nach Schreibvorgängen `notifyDataChanged()` aufrufen.

### IndexedDB-Tabellen (Dexie, DB `7moveup`, Version 4)

`meta` (aktuelles Profil, letztes Backup), `profiles`, `settings`, `customExercises`, `exerciseNotes` (`[profileId+exerciseId]`), `plans`, `sessions`; seit Version 2 zusätzlich `bodySettings` und `measurements` (`[profileId+date]`), seit Version 3 `foods`, `foodEntries` (`[profileId+date]`, `[profileId+updatedAt]`) und `foodGoals`, seit Version 4 `waterDays` (`[profileId+date]`). Schema-Änderungen nur additiv.
Built-in-Übungen liegen nicht in der DB, sondern kommen aus den Seed-Dateien – so können spätere Seed-Updates ohne Migration ausgeliefert werden.

### Entscheidungen

- **Körperregionen/Equipment als stabile Schlüssel** (`chest`, `dumbbells` …) statt deutscher Labels; `Trizeps`/`Bizeps` aus dem Seed werden auf `Arme` gemappt. Eigene Geräte haben Schlüssel `equip-…` und stehen in `settings.customEquipment`; doppelte Namen (auch zu Standardgeräten) werden erkannt (`src/lib/equipment.ts`).
- **Ergometer** als 41. Built-in-Übung (`id: ergometer`, Tracking `cardio`): Die 6-Tage-Vorlage hat zwei Ergometer-Tage, die 40 Seed-Übungen enthalten aber keine Cardio-Übung.
- **Ein Plan, Vorlagen ersetzen ihn:** Der persönliche Plan besteht aus Trainingstagen (`plans`) mit Wochentagen. Eine Vorlage zu übernehmen ersetzt nach Rückfrage alle Trainingstage (4-Tage: Mo/Di/Do/Fr, 6-Tage: Mo–Sa); absolvierte Trainings bleiben unverändert. Planung gilt ab dem Anlagetag, nicht rückwirkend.
- **Körperwerte:** gespeichert in Basiseinheit (kg, cm, %, kcal) und ungerundet; Imperial ist nur Anzeige. Details und weitere Entscheidungen: `PROJECT_STATE.md`.
- **Gewicht** wird immer als `weightPerDumbbellKg` gespeichert und bei Kurzhantel-/Kettlebell-Übungen als „kg je Hantel“ angezeigt.
- **Puls bei Cardio:** `SetLog.heartRate` ist der Puls am Ende, von Hand eingetragen. Er wird nie aus dem letzten Training vorbelegt. Auswertung in `src/domain/cardio.ts`: verglichen wird nur bei gleicher Leistung (auf 5 W gerundet), ab 5 Einheiten der Schnitt der ersten zwei gegen den der letzten zwei, unter 3 Schlägen Unterschied gilt als gleich. Ohne Watt kein Vergleich.
- **Tagesspruch:** kurze Sprüche à 2–5 Wörter mit höchstens 9 Buchstaben je Wort, denn das längste Wort bestimmt die Schriftgröße (`src/domain/motivation.ts`). Deutsche App: 15 englische und 10 deutsche gemischt, englische App: nur die 15 englischen. Auswahl über die lokale Tagesnummer in 7er-Schritten → am selben Tag stabil, am Folgetag garantiert anders, jeder Spruch einmal pro Runde. Kommt ein Spruch dazu, darf die Listenlänge kein Vielfaches von 7 werden. Die Startseite zeigt immer nur ein Wort: einblenden 0,42 s → 1,2 s stehen (letztes Wort 1,4 s) → ausblenden 0,38 s → nächstes Wort, endlos. Schriftgröße richtet sich nach dem längsten Wort des Tages, damit nichts springt.
- **Progression (2×-Regel, `progressionHint` in `src/domain/progression.ts`):** Nie automatische Änderung. Eine Einheit ist „oben“ (jeder Satz ≥ Wdh. bis bzw. Zielzeit), „unten“ (jeder Satz < Wdh. von bzw. Zielzeit) oder „Mitte“. Hinweis „Gewicht/Zeit/Schwierigkeit prüfen – ggf. erhöhen/reduzieren“ nur, wenn die **beiden letzten** Einheiten der Übung beide oben oder beide unten sind. Vergleichbar nur bei gleicher Satzzahl, Wdh. von/bis bzw. Zielzeit, Je-Seite-Status (fehlend = aus), gleichem Gewicht in allen Sätzen – und gleich dem heutigen Ziel; alles andere (zusätzliche/fehlende Sätze, gemischte Gewichte, fehlende Werte) → kein Hinweis. Zustandslos: keine gespeicherte Kette, kein Feld; nach Gewichts- oder Planänderung beginnt sie von selbst neu. Heute schon anderes Gewicht eingetragen → Hinweis aus. `getRecentPerformances` liefert die letzten Einheiten. `progressionStepKg` (Plan/Einheit) ist veraltet und wird nur noch durchgereicht.
- **Essen:** Die Grunddatenbank liegt wie die Built-in-Übungen nicht in der DB, sondern als Datei im Build (eigener Chunk, erst bei der ersten Suche geladen, vom Service Worker offline gehalten). Einträge und Zutaten sind Kopien (`FoodPortion`), siehe `PROJECT_STATE.md`.
- **Barcode:** `src/components/food/scanner.tsx` ist ein eigener Chunk (Kamera, ZXing, Open-Food-Facts-Abfrage), geladen über `useScanner()` beim ersten Antippen und vom Service Worker offline gehalten. Die Zuordnung steckt am Lebensmittel (`Food.barcodes`), keine eigene Tabelle. Details: `PROJECT_STATE.md`.
- **Schutzregeln** (`public/_headers`, wendet Cloudflare an): Die App darf nur mit sich selbst und `world.openfoodfacts.org` sprechen und nur `youtube-nocookie.com` einbetten. Kommt ein weiterer Server dazu, muss er dort eingetragen werden, sonst blockt ihn der Browser. `vite dev` und `vite preview` kennen die Datei nicht.
- **YouTube** wird erst nach Tippen über `youtube-nocookie.com` eingebettet; der Link „Video öffnen“ ist immer da.
