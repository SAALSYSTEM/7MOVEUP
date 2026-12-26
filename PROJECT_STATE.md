# 7MOVEUP – Projektstand

Stand: Version 1.13.0 (`main`, Cloudflare-Produktion), freigegeben am 2026-12-26. Änderungen: [`CHANGELOG.md`](CHANGELOG.md).

## Grundsätze

- **Local-first:** alle Daten in IndexedDB auf dem Gerät. Kein Account, kein Supabase, keine Server-Datenbank, kein Cloud-Sync. Einzige Ausnahme ist die KI-Schätzung: Ein kleiner Serverteil reicht Text und Foto an Google weiter und zählt den Verbrauch je Freischaltcode.
- **Datensicherung = Backup-Datei** (Mehr → Daten sichern / importieren). Gerätewechsel und Preview-Tests laufen über Export → Import.
- **Bestehende Daten gehen nie verloren:** Schema-Änderungen nur additiv (neue Tabellen, optionale Felder). Alte Backups bleiben importierbar und löschen nichts, was sie noch nicht kennen.
- **Kein Overengineering:** eine Lösung pro Aufgabe, keine Archive, keine Statusmodelle, keine großen Bibliotheken.
- Freigabe für `main`, Produktion und Versionsnummer erfolgt erst nach dem Test auf dem Handy.

## Navigation

Feste Bottom-Navigation mit fünf Punkten:

| Punkt | Route(n) | Inhalt |
| --- | --- | --- |
| Heute | `/`, `/calendar` | Motivation, Training starten, heute fällig, als Nächstes, Woche kompakt, „Kalender öffnen“, Backup-Zeile |
| Training | `/training`, `/training/plans/:id`, `/training/session/:id`, `/exercises/…` | Tabs **Plan \| Übungen** – Plan, Vorlagen, Übungsbibliothek |
| Fortschritt | `/progress`, `/progress/metrics` | Körperwerte: 3 Kacheln, Analyse, Messwerte verwalten |
| Essen | `/food`, `/food/items`, `/food/recipes/:id`, `/food/goal` | Tabs **Heute \| Lebensmittel** – Tag mit Mahlzeiten und Wasser, eigene Lebensmittel und Rezepte, Ziel |
| Mehr | `/more` | Profil, Sprache, Einheiten, Ton/Haptik, Daten (Backup) |

Der Kalender hat keinen eigenen Navigationspunkt; er öffnet sich über „Kalender öffnen“ auf Heute und gehört in der Navigation zu Heute. Alte Links `/training?tab=calendar` leiten auf `/calendar` um.

## Entscheidungen

### Training

- **Genau ein persönlicher Plan** (= alle Trainingstage des Profils, auch selbst angelegte). Dazu beliebig viele Vorlagen.
- **Vorlage übernehmen ersetzt den Plan** nach Rückfrage (nennt die Anzahl der Trainingstage). Absolvierte Trainings bleiben unverändert – sie speichern Planname und Übungen selbst.
- Kein Planarchiv, keine Gültigkeitsdaten, kein Statusmodell.
- **Notizen & Videos** (persönlich, je Übung) sind an drei Stellen erreichbar: Übungsdetail, im Training (i-Button) und im Plan-Editor (i-Button) – überall dasselbe Fenster, dieselbe Notiz.
- Progression nur als neutraler Hinweis nach der **2×-Regel** („Gewicht/Zeit/Schwierigkeit prüfen – ggf. erhöhen/reduzieren“, nur bei zwei vergleichbaren Einheiten in Folge, in „Letztes Mal“), nie automatisch. Details: `docs/ARCHITECTURE.md`.
- **Geräte:** feste Standardliste (Körpergewicht, Kurzhanteln, Langhantel, Kettlebell, Hantelbank, Kraftmaschine, Kabelzug, Klimmzugstange, Widerstandsband, Bauchrolle, Step, Ergometer/Cardio) plus **eigene Geräte**: einmal anlegen (Übung → „Eigenes Gerät“), lokal gespeichert, danach bei allen eigenen Übungen wählbar. Gleiche Namen – auch zu Standardgeräten, deutsch/englisch, Groß-/Kleinschreibung, Umlaute – werden erkannt und das vorhandene Gerät gewählt. Löschen nur, solange keine Übung das Gerät nutzt; Umbenennen gibt es (noch) nicht.
- **Anzeige:** Equipment steht als graue Kurzzeile unter dem Übungsnamen (Plan-Editor, Übungsliste, Training, Detail als Schilder): bis zu zwei Geräte, dann „+N"; „Körpergewicht“ allein wird nicht gezeigt (`equipmentSummary`).
- Der Übungsfilter zeigt nur Geräte, für die es mindestens eine Übung gibt.
- **Je Seite** (einseitige Übungen, `src/domain/sides.ts`, `side-sequence.ts`): Planübung `perSide?` (fehlt = aus), Zeitübungen zusätzlich `switchSec?` (Standard 5 s, 0–60). `sets` = Sätze **je Seite**; im Training 2 × `sets` Zeilen, immer paarweise (Zeile 2p/2p+1 = Satz p+1), die Seite steht **explizit** in `SetLog.side` (nie aus Position/Zeilennummer abgeleitet). Ein Satz zählt erst, wenn beide Zeilen erledigt sind (`countSets`); Pause erst nach der zweiten Seite. Startseite der nächsten Einheit = Gegenseite der letzten (`PerformanceSnapshot.startSide`, ohne Vorgeschichte LINKS). Keine Migration; Defaults (`PER_SIDE_DEFAULT_IDS` in `data/seed`) nur beim Neuanlegen (`plansFromTemplate`, Planeditor `newItem`), nie beim Laden oder Starten. Progressionshinweis nur, wenn alle Ausführungen beider Seiten die Bedingung erfüllen; Verbesserung nur zwischen gleich aufgebauten Einheiten.
- **Timer je Seite:** Ein Countdown pro Satz (Seite → Wechsel → Seite → Satzpause), Phase wird aus der verstrichenen Zeit berechnet (`phaseAt`); gespeichert wie jeder Zeit-Timer (`timers.set`, zusätzlich `sequence: { rows, restSec }`, nicht im Backup). Seiten werden einzeln abgehakt, sobald sie zu Ende sind; `restoreTimers` hakt auch nach Neustart fertig gelaufene Seiten ab. Nach der Satzpause steht der nächste Satz startbereit (Variante B: kein automatischer Start). Nur Zeitübungen haben Wechselpause; Cardio kennt keine Seiten.

### Heute

- Zeigt nur, was jetzt bzw. als Nächstes ansteht: heute geplante Trainings und (am Messtag) „Körperwerte erfassen“, mit „x von y erledigt“.
- „Als Nächstes“ = erster Tag nach heute (bis 14 Tage) mit Training oder Messtag.
- „Letztes Training“ entfällt – Verlauf steht im Kalender.
- **Training starten:** ein gemeinsamer Weg für Heute, Training und Kalender (`useStartPlan` → `startSessionFromPlan`). Höchstens **ein offenes Training pro Profil**: `workoutRepository.startSession` prüft und legt in einer Transaktion an (Doppeltippen, zwei Fenster); läuft schon eines, kommt dieses zurück. Die Karte unter „Heute fällig“ startet, setzt fort oder öffnet das laufende Training; erledigte Karten öffnen das beendete Training (nächster Punkt), der große Knopf und die Karte nutzen dieselbe Session.
- **Versehentlich beendet:** Ist noch nichts abgehakt (`nothingDone`), fragt „Training beenden“ nach; „Weiter trainieren“ steht unten. Direkt nach dem Abschließen gibt es „Rückgängig“ im Hinweis. Später öffnen die erledigte Karte auf Heute und der Pfeil im Kalender `SessionSheet`: „Training löschen“ geht immer (mit Rückfrage), „Wieder öffnen“ nur an dem Tag, an dem es beendet wurde. Später stünde ein altes Training sonst als neueste Einheit in „Letztes Mal“, denn beim Wiederöffnen rückt die Startzeit so nach, dass die Laufzeit bei der gespeicherten Dauer weitermacht (`reopenedSession`). `workoutRepository.reopenSession` öffnet nie ein zweites Training neben einem laufenden.
- **Doppeltippen:** `Sheet` ignoriert Antippen in den ersten 400 ms nach dem Öffnen. Vorher traf der zweite Tipp einen Knopf des hereingleitenden Fensters: „Training beenden“ schloss so gleich mit ab. Automatische Browser-Tests müssen nach dem Öffnen so lange warten.

### Körperwerte

- **Standardwerte:** Gewicht, Körperfett, Wasser, Muskel (kg), Knochen, kcal (Waage), BMI, Bauchumfang – aktiv. Muskel (%), Hüfte, Brust, Oberarm, Oberschenkel – vorhanden, aber zunächst aus.
- **Eigene Messwerte:** Name + freie Einheit + Schrittweite (± 0,1 / 0,5 / 1). Einheit ist nach dem ersten Wert gesperrt; löschen nur, solange es keine Werte gibt. Eigene Werte werden nie umgerechnet.
- Messwerte lassen sich aktivieren/deaktivieren und sortieren; die Reihenfolge gilt für Erfassung und Fortschritt. Deaktivierte Werte mit vorhandenen Daten bleiben auswertbar.
- **BMI** ist ein normaler Messwert (z. B. von der Waage), wird nie berechnet.
- **Muskel kg und Muskel %** sind getrennte Messwerte (nicht umrechenbar).
- **Einheiten:** gespeichert immer in kg / cm / % / kcal, ungerundet. Metrisch/Imperial ist nur Anzeige (kg ↔ lb, cm ↔ in). Schrittweiten: Gewicht 0,1 kg (0,2 lb), Körperfett/Wasser 0,1 %, Umfänge 0,5 cm (0,25 in), kcal 10.
- **Schnellerfassung:** letzter Wert erscheint grau als Vorschlag und wird nie automatisch gespeichert. Gespeichert wird nur, was bestätigt (✓), mit −/+ geändert oder eingetippt wurde. Erster Wert eines Messwerts: leeres Feld. Unplausible Werte → Hinweis, negative/ungültige → nicht speicherbar.
- **Eine Messung pro Tag:** erneutes Erfassen am selben Tag ergänzt/ändert die vorhandene Messung. Lokales Datum (`yyyy-MM-dd`) + optionale Uhrzeit.
- **Messtage:** frei wählbare Wochentage (Standard: keine). Am Messtag zeigt Heute „Körperwerte erfassen“. Im Kalender sind Körperwerte ein Eintrag wie ein Training: weißer Punkt an jedem Messtag und an Tagen mit Messung; in der Tagesliste (eine Liste, offen oben, erledigt unten) gelber leerer Kreis = offen, grüner Haken = erfasst. Pfeil → Erfassung für diesen Tag (heute/vergangen, auch Nachtragen), bei Zukunft ohne Pfeil. Trainings stehen im selben Format; ein absolviertes Training ersetzt seinen offenen Eintrag. „Erfasst“ = mindestens ein Wert an dem Tag.
- Ohne Vorwert ist das Eingabefeld sichtbar leer („Wert eingeben“); − / + setzen dann den Cursor ins Feld. Fortschritt-Kacheln ohne Wert öffnen direkt die Erfassung.

### Fortschritt

- Drei Kacheln (Standard: Gewicht, Körperfett, Muskel) mit Wert, Einheit, Datum der letzten Messung; Antippen wählt den Messwert für die Analyse.
- Ein Analysebereich: Messwert-Auswahl, Zeitraum **30 Tage · 365 Tage · Gesamt** (rollierend: heute + 29 bzw. 364 vorherige lokale Tage).
- Eigenes SVG-Liniendiagramm (keine Chart-Bibliothek), Antippen zeigt Wert und Datum.
- **Entwicklung** = neuester minus erster Wert im Zeitraum; bei weniger als 2 Werten „Zu wenige Werte“. Dazu Ø · Min · Max.
- Zugang zur Verwaltung über „Messwerte“.

### Essen

- **Reihenfolge beim Eintragen:** eigene Liste (`foods`, zuletzt benutzt zuerst) → Grunddatenbank (liegt der App bei, offline) → selbst anlegen. Online abgefragt wird nur ein unbekannter Barcode. Wer etwas aus der Grunddatenbank einträgt, hat es danach in der eigenen Liste (`id` = `bls-<Code>`), samt letzter Menge und Stückgewicht.
- **Einträge und Zutaten speichern ihre Werte selbst** (`FoodPortion`: Name, Werte je 100 g/ml, Stückgewicht, Menge). Deshalb bleiben alte Tage richtig, wenn ein Lebensmittel geändert oder gelöscht wird. Rezepte übernehmen geänderte Werte ihrer Zutaten (`updateIngredient`), Tage nie.
- **Stückgewicht:** Ein Eintrag gibt sein Stückgewicht nur an die Liste weiter, wenn es dort gerade geändert wurde (`rememberFood`). Hatte ein älterer Eintrag bis dahin ein anderes als die Liste heute, betrifft die Änderung nur ihn. Ein Löschen rückgängig zu machen (`restoreEntries`) ändert am Lebensmittel nichts. Umgekehrt genauso: Ein neues Stückgewicht der Liste gilt auch in Rezepten, außer dort wurde ein eigenes eingestellt.
- **Gramm ↔ Stück** (`amountIn`) behält immer die Menge, auch wenn dabei krumme Zahlen wie 3,23 entstehen. Plus und Minus führen auf glatte Werte (`nextAmount`: ¼ · ½ · 1 · 2 …).
- **Name im Mengenfenster ändern** (`AmountSheet`, Stift am Namen): gilt für den Eintrag bzw. die Zutat und, wenn das Lebensmittel in der eigenen Liste steht, auch dort und in allen Rezepten. Andere Tage behalten ihren Namen. Geändert wird nur der Name, die Marke hat ihr eigenes Feld beim Lebensmittel. Gespeichert wird erst mit dem Hauptknopf des Fensters; ein leeres Feld ändert nichts.
- **Rezept = Lebensmittel mit Zutaten:** `per100` und `piece` (eine Portion) werden beim Speichern berechnet, dadurch gibt es nur eine Mengenlogik. Rezepte in Rezepten gibt es nicht. `cookedWeight?` (Gewicht nach dem Kochen) ersetzt beim Verteilen die Summe der Zutaten: Es ändert die Werte je 100 g und das Gewicht einer Portion, nie die Kalorien einer Portion.
- **„Wie gestern“** gibt es höchstens einmal: für die nächste offene Hauptmahlzeit nach der letzten eingetragenen (`suggestMeal`, schaut 14 Tage zurück). Menge von damals, Werte von heute.
- **Ziel:** kcal (mindestens 1.200) und Eiweiß in Gramm, Fett als Anteil; Kohlenhydrate sind der Rest (`goalMacros`). Es gilt für alle Tage, auch rückwirkend.
- **Wasser** (`WaterCard`, `waterGlasses`, `tapGlass`): eine Menge in ml je Tag, angezeigt als Gläser in der Größe aus dem Ziel. Zählt nicht in Kalorien und Makros; Getränke mit Kalorien werden als Lebensmittel eingetragen.
- **Zucker, gesättigte Fettsäuren, Ballaststoffe, Salz** (`EXTRA_NUTRIENTS`) sind freiwillig: fehlt = nicht bekannt, nie 0. Summen und Rezepte haben nur dann einen Wert, wenn alle Teile einen haben (`sumNutrition`); der Tag zeigt sonst das Minimum (`extrasOf`, „min.“). Bewusst ohne Zielwert; beim Zucker kennt die Datenbank nur den gesamten, auch den aus Obst und Milch. `complete-values.ts` trägt fehlende Angaben bei Eingaben aus 1.9.0 und 1.10.0 einmalig nach. Kommt eine weitere dazu: `EXTRA_NUTRIENTS`, Spalte in `base-foods.tsv`, `nutritionSchema`, Merker hochzählen.
- **Grunddatenbank** (`src/data/seed/base-foods.tsv`): Auszug aus dem BLS 4.0, Quelle und Änderungen stehen in `base-foods.ts` und in der App unter Lebensmittel (Pflicht nach CC BY 4.0). Alltagsnamen, Zähleinheiten und Suchwörter: `everyday-foods.ts`. Wird erst beim ersten Suchen geladen.
- **Barcode** (`scanner.tsx`, `barcode-camera.tsx`, `src/domain/barcode.ts`): Bekannter Barcode → sofort zur Menge, offline. Unbekannter → Open Food Facts → einmal prüfen (oder ändern) → speichern. Nicht gefunden, unvollständig oder kein Internet → Formular, der Barcode wird gemerkt.
  - Jeder Barcode gehört zu genau einem Lebensmittel (`saveFood` nimmt ihn anderen weg) und hat seine eigene Packungsgröße (`Food.barcodes: { code, packWeight? }[]`). Die App ordnet nie nach Namen zu und führt nichts zusammen; „Steht schon in meiner Liste“ ist immer eine Entscheidung des Nutzers.
  - Kein Abgleich mit Open Food Facts nach dem Bestätigen, auch nicht auf Knopfdruck. `origin: "openfoodfacts"` steht nur, solange die Nährwerte unverändert sind.
  - Schnittstelle v2 (`open-food-facts.ts`): Aufbau eingefroren, v3 ändert sich noch. Die App nennt sich im Feld `X-User-Agent`. Grenze dort: 15 Abfragen pro Minute und Anschluss.
  - Erkennung (`barcode-reader.ts`, `barcode-image.ts`): ZXing als WebAssembly, je Bild drei Versuche (geglättet, geschärft, roh), jedes zweite Bild um 90° gedreht. Erst zwei gleiche Lesungen zählen.
  - Die Kamera ist aus, sobald etwas erkannt ist, das Fenster schließt oder die App in den Hintergrund geht.
- **KI-Schätzung** (`estimate-sheet.tsx`, `src/domain/estimate.ts`, Server in `worker/`): bewusst der letzte Weg unter „Nicht dabei?“, Suchen, Scannen und Anlegen sind genauer. Nur sichtbar, wenn auf dem Gerät ein Freischaltcode liegt (Mehr → KI-Schätzung, `localStorage`, nicht im Backup).
  - Die KI nennt nur Zutaten mit Gramm und Werten je 100 g. Summe, Ändern und Entfernen laufen über die Rezeptlogik, ohne weitere Anfrage. Der Name oben ist änderbar, ½ · ¾ · alles, auf Wunsch als Rezept.
  - Textfeld zuerst, Foto freiwillig: Zutaten mit Mengen machen die Schätzung deutlich genauer als ein Foto allein.
  - Einträge behalten `estimated: true` und zeigen „KI-Schätzung“. Das Feld ist freiwillig; ältere Versionen (Backup-Format 6) überlesen es.
  - Das Foto wird auf dem Gerät auf 1024 px verkleinert und neu als JPEG erzeugt (ohne Aufnahmeort), danach verworfen.
- **Teilen** (`src/lib/food-share.ts`): lesbare Nachricht mit kurzem Code am Ende. Bewusst kein Link: Auf dem iPhone würde er Safari öffnen, dessen Speicher von der App auf dem Home-Bildschirm getrennt ist.
- Jedes Handy hat seine eigene Liste. Eine gemeinsame Liste bräuchte einen Server.

### Messpläne und Fortschritt

- Seiten unter Fortschritt: `/progress` (Analyse, unverändert) mit Knöpfen **Messwerte** (`/progress/metrics`) | **Plan** (`/progress/plan`) | **Erfassen** (`/progress/capture`) und Link **Meine erfassten Werte** (`/progress/values`); Unterseiten mit Zurück-Knopf (`SubHeader`).
- `BodySettings.plans` (`MeasurePlan`: id, name, metricKeys?, weekdays, perDay 1–5 als Richtwert). Fehlt `plans` (ältere Daten/Backups), macht `normalizeBodySettings` aus `measureWeekdays` einen Plan `legacy` (Name leer = „Körperwerte“, alle aktiven Werte, 1× täglich). Beim Speichern von Plänen wird `measureWeekdays` mit der Vereinigung der Plantage mitgeschrieben (ältere App-Versionen). Pläne ohne feste Auswahl werden eingefroren, sobald im Katalog etwas aktiviert oder ein eigener Messwert angelegt wird.
- `BodyMeasurement.planId` (nur Herkunft) und `note` (optional, max. 200 Zeichen). Backup bleibt Format 2 (Felder optional).
- `src/domain/measure-plans.ts`: `measureCardsForDate` → eine Karte pro Plan des Wochentags (Messungen mit diesem `planId` am Tag), übrige Messungen als `free`. Freie Messungen füllen nie eine Karte. Heute/Erfassen: `MeasureCardRow`; Kalender: Karte pro Plan + freie Messungen einzeln.
- `MeasurementSheet`: `plan` (Messung aus Plan starten, nur dessen Werte, Tag fest), `measurement` (bearbeiten/löschen) oder weder noch (freie Messung, alle aktiven Werte) – speichert immer eine neue Messung bzw. aktualisiert die übergebene.
- Auswertung: `dailySeries` (Tagesdurchschnitt, `count`) für Chart, Kacheln, Entwicklung, Ø/Min/Max; `histogram` über Einzelmessungen (nur `bp_sys`/`bp_dia`, 10er-Klassen, ab 5 Messungen).
- Meine erfassten Werte: `bodyRepository.getMeasurementsPage({ from, to, limit })` (Index `[profileId+date]`, ein Tag wird nie zerschnitten) und `getMeasurementYearRange()`; „Weitere laden“ erhöht das Limit um 10.
- Katalog: `bp_sys`, `bp_dia` (mmHg), `pulse` (bpm), standardmäßig inaktiv.

### Neu hier?

- Seite `/welcome`: Start in fünf Schritten, **Daten liegen nur auf dem Gerät → Backup-Knopf**, Installationsanleitung iPhone (Safari) und Android (Chrome), danach 15 Fragen zum Aufklappen (Training, Essen, App und Daten). Ändert sich ein Ablauf oder ein Knopfname, die Antwort dort mitziehen. „Was verlässt mein Handy?“ muss jeden Dienst nennen, mit dem die App spricht.
- Einstieg: einmalige Karte auf Heute für Nutzer ohne Training (verschwindet nach Besuch oder Wegtippen; Merker `localStorage` `7moveup.welcomeSeen`, nicht im Backup) und dauerhaft unter Mehr → Über.

- `nudgeViewport()` (`src/lib/viewport.ts`) überspringt den Scroll-Impuls, wenn `scrollY > 0`.

### Backup-Hinweis

- Mehr → Daten zeigt immer „Letztes Backup: vor X Tagen“ bzw. „Noch kein Backup erstellt“.
- Heute zeigt unten eine kleine Zeile; hervorgehoben („Backup empfohlen · …“ + „Backup erstellen“), wenn seit dem letzten Backup ≥ 7 Tage vergangen sind **und** seitdem neue Daten entstanden sind (ohne Backup: erste Daten ≥ 7 Tage alt). Sofort hervorgehoben, wenn Essen eingetragen ist, das letzte Backup aber älter ist als der erste Eintrag („Dein Essen ist noch nicht gesichert“).
- Kein Popup, kein Modal, keine tägliche Erinnerung. Neues Gerät ohne Daten: kein Hinweis.
- **Unvollständige Dateien** lehnt der Import ab (`migrate` in `backup.ts`): Fehlt ein Bereich, den die Version der Datei kennt, würde er sonst als leer übernommen und die Daten auf dem Gerät löschen. Ein neuer Bereich gehört deshalb in `SECTION_SINCE`.
- Das Backup-Datum wird nach erfolgreichem Export gespeichert (nicht bei Abbruch des Teilen-Dialogs). Nach einem Import gilt der Exportzeitpunkt der Datei als letztes Backup.
- **Import:** `importImpact` vergleicht vorher den Stand auf dem Gerät mit der Datei. Die Rückfrage nennt, was neuer ist und danach weg wäre (mit „Erst aktuellen Stand sichern“), und was stehen bleibt. Was eine Datei nach ihrer Version noch nicht kennen kann (`backupScope`: Körperwerte ab 2, Essen ab 3, Wasser ab 4), rührt der Import nicht an.

### Neue Versionen

- Der Service Worker lädt eine neue Version im Hintergrund, beim Start und beim Zurückkehren in die App. Heute und Mehr zeigen dann „Neue Version verfügbar“ mit „Neu laden“ (`src/services/app-update.ts`). Ohne Antippen wird sie aktiv, sobald die App ganz geschlossen war.
- Nie von selbst neu laden: Ein gerade eingetipptes Rezept wäre weg.

## Datenmodell

Typen: `src/domain/types.ts`. Jede Zeile gehört zu genau einem Profil (`profileId`).

| Typ | Inhalt |
| --- | --- |
| `Profile` | Anzeigename, Sprache |
| `Settings` | Ton, Haptik, `unitSystem?` (`metric` \| `imperial`, Standard metric), `customEquipment?` (eigene Geräte: `key` = `equip-…`, `name`) |
| `Exercise` | eigene Übungen (Built-ins kommen aus `src/data/seed`); `equipment` = Standard-Schlüssel oder `equip-…` |
| `ExerciseNote` | persönliche Notiz + Video-Links je Übung |
| `WorkoutPlan` | ein Trainingstag des Plans: Übungen (`perSide?`, `switchSec?`), Wochentage, `templateId?` |
| `WorkoutSession` | ein Training mit Sätzen/Zeiten (bei „Je Seite“ Zeilenpaare mit `side`); offenes Training inkl. laufender Timer |
| `BodySettings` | Reihenfolge + aktiv je Messwert (`metrics`), eigene Messwerte (`custom`), `measureWeekdays` |
| `BodyMeasurement` | `date` (lokal), `time?`, `values: { [messwertSchlüssel]: Zahl in Basiseinheit }` |
| `Food` | eigenes oder gemerktes Lebensmittel bzw. Rezept (`kind`, `source`, `origin?`, `brand?`, `barcodes?`, `per100`, `piece?`, `ingredients?`, `portions?`, `cookedWeight?`, `lastAmount?`) |
| `FoodEntry` | ein Eintrag: `date` (lokal), `meal`, Menge und eigene Kopie der Nährwerte |
| `FoodGoal` | `kcal`, `proteinG`, `fatPercent`, `waterMl?`, `glassMl?` |
| `WaterDay` | `date` (lokal), `ml` |

Schlüssel der Standardwerte sind fest (`weight`, `body_fat`, `body_water`, `muscle_kg`, `muscle_pct`, `bone`, `scale_kcal`, `bmi`, `waist`, `hip`, `chest`, `upper_arm`, `thigh`); eigene beginnen mit `custom-`.

## Lokale Speicherung

IndexedDB-Datenbank `7moveup` über Dexie (`src/data/local/db.ts`):

| Version | Tabellen |
| --- | --- |
| 1 | `meta`, `profiles`, `settings`, `customExercises`, `exerciseNotes`, `plans`, `sessions` |
| 2 | + `bodySettings`, `measurements` (rein additiv – keine Umwandlung bestehender Daten) |
| 3 | + `foods`, `foodEntries`, `foodGoals` (rein additiv; ältere App-Versionen öffnen die Datenbank weiterhin) |
| 4 | + `waterDays` (rein additiv) |

`meta` enthält das aktuelle Profil, `lastBackupAt` und `sugarAdded` (Stand der nachgetragenen Nährwerte: 1 = Zucker, 2 = alle vier Angaben).

**Backup-Datei** (`src/data/backup.ts`, zod): `schemaVersion: 6` (`brand`, `barcodes` und `origin` am Lebensmittel als freiwillige Felder); seit Version 5 Ballaststoffe, gesättigte Fettsäuren, Salz und `cookedWeight`; seit Version 4 `waterDays`; seit Version 3 `foods`, `foodEntries` und `foodGoal?`; seit Version 2 zusätzlich `bodySettings?`, `measurements`, `settings.unitSystem?` und `settings.customEquipment?` (Geräte-Schlüssel an Übungen: Standard oder `equip-…`). Dateien mit `schemaVersion: 1` bis `5` werden weiterhin importiert. Import ersetzt die Daten des Profils, soweit die Version der Datei sie kennt; der Rest bleibt stehen. Version 1.2.0 lehnt Dateien mit Version 2 ab („neuere Version“), statt Daten still zu verlieren. „Je Seite“ ergänzt nur optionale Felder (`perSide`, `switchSec` am Plan und Ziel, `side` am Satz) – keine neue Schemaversion, alte Dateien bleiben gültig.

## Tests

- `npm test` – Vitest: Domänenlogik (Kalender, Progression, Körperwerte, Zeiträume, Statistik, Backup-Hinweis), Essen (Rechnen, Nährwerte, Wasser, Suche, Teilen), Barcode (Prüfziffer, Zuordnung, Antworten von Open Food Facts, Erkennung an künstlich verschlechterten Bildern), Backup-Round-Trip v1 bis v6 und was ein Import verändert, Dexie-Upgrade und Rückweg (fake-indexeddb).
- `npm run build` – Typecheck + Build; `npm run lint` – oxlint.
- End-to-End-Prüfskripte (Playwright) liegen lokal unter `marketing-video/work/` (nicht eingecheckt).

## Nächste Schritte

1. Neue Entwicklungsstufen wieder auf einem Feature-Branch (Cloudflare-Preview), `main` erst nach Freigabe.
2. Marketing-Video neu rendern, wenn der Launch vorbereitet wird (Navigation hat sich geändert; die Szene „Merkt sich alles“ zeigt noch den alten Hinweis „Steigerung möglich · +2 kg“, den es seit 1.8.0 nicht mehr gibt).
3. Essen weiter: Supplements; Wochen- und Monatsschnitt (nur Tage mit Einträgen); KI-Foto fürs Essengehen und als Tipphilfe für Zutaten (Gemini), erst nach einem Test mit Gerichten, deren Werte bekannt sind. Jeder Schritt einzeln und erst nach Absprache.
4. Bewusst **noch nicht**: Blutwerte, Supabase/Accounts/Cloud-Sync, Planarchive, Dashboards.
