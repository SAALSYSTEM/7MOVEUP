# Changelog

Alle nennenswerten Änderungen an 7MOVEUP. Neueste oben.

## 1.13.0 – 2026-12-26

- **Puls bei Cardio:** Nach dem Abhaken erinnert die Karte an den Puls am Ende (am Gerät ablesen oder 15 Sekunden zählen, mal 4). Fehlt er beim Abschließen, fragt das Fenster danach. Beides ist freiwillig.
- **Entwicklung sehen:** Auf der Übungsseite steht der Puls je Training als Linie und Liste, getrennt nach Leistung (Watt). Ab 5 Trainings mit gleicher Leistung vergleicht die App Anfang und zuletzt in einem Satz. Unter Fortschritt steht der letzte Wert je Cardio-Übung und führt dorthin.
- **Behoben:** Ein neues Cardio-Training hat bisher den Puls vom letzten Mal übernommen, auch wenn niemand gemessen hatte. Jetzt startet das Feld leer, Watt und RPM werden weiter vorbelegt.
- Auf sehr schmalen Handys (unter 350 px) stehen die Cardio-Felder untereinander, damit die Zahlen ganz zu lesen sind.
- „Neu hier?“: neue Frage „Werde ich bei Cardio fitter?“.
- Keine Änderung an Datenbank oder Backup-Format, das Feld für den Puls gab es schon.

## 1.12.2 – 2026-12-26

- **KI-Schätzung mit echtem Google:** Das Antwortschema enthielt Grenzwerte, mit denen Google Anfragen ablehnt. Sie sind raus, geprüft wird weiter auf dem eigenen Server.
- **Genauere Fehlermeldungen:** Die App unterscheidet jetzt, ob Google gerade nicht erreichbar ist, die Anfrage ablehnt oder eine unbrauchbare Antwort schickt. Darunter steht klein die genaue Meldung von Google.
- Keine Änderung an Datenbank, Backup-Format oder vorhandenen Daten.

## 1.12.1 – 2026-12-26

- **„Neu hier?“ erweitert:** Essen eintragen ist jetzt ein eigener Schritt. Dazu 14 Fragen zum Aufklappen, zum Beispiel „Training aus Versehen beendet?“, „Wie lege ich mein Ziel fest?“, „Neues Handy?“ und „Was verlässt mein Handy?“. Die bisherigen Tipps stecken in den Antworten.
- **Motivation auf Heute:** 15 neue Sprüche, 10 davon auf Deutsch. In der deutschen App laufen deutsche und englische gemischt (25 insgesamt), in der englischen nur englische (15).
- Keine Änderung an Datenbank, Backup-Format oder vorhandenen Daten.

## 1.12.0 – 2026-12-26

- **Mit KI schätzen:** Nährwerte aus einer Beschreibung, einem Foto oder beidem, zum Beispiel im Restaurant. Der Knopf steht beim Eintragen ganz unten unter „Nicht dabei?“. Das Ergebnis sind Zutaten mit Gramm: antippen, ändern, entfernen oder ergänzen, die Summe rechnet die App sofort neu. ½, ¾ oder alles gegessen, auf Wunsch als Rezept speichern. Einträge bleiben als „KI-Schätzung“ erkennbar.
- **Freischaltcode:** Ohne Code (Mehr → KI-Schätzung) ist die Funktion unsichtbar und der Server lehnt ab. 20 Schätzungen pro Code und Tag. Der Code steht nicht im Backup.
- **Datenschutz:** An Google gehen nur Beschreibung und Foto, erst beim Tippen auf „Nährwerte schätzen“. Das Foto wird vorher auf dem Handy verkleinert und ohne Aufnahmeort neu erzeugt. Der Server speichert nur, wann welcher Code wie viel verbraucht hat.
- **Serverteil:** kleiner Cloudflare Worker, nur für Adressen unter `/api/`. Ohne die Secrets `GEMINI_API_KEY` und `KI_CODES` ist die KI aus.
- Keine Änderung an Datenbank oder Backup-Format. Einträge bekommen ein freiwilliges Zusatzfeld.

## 1.11.3 – 2026-12-26

- **Versehentlich beendet:** Direkt nach dem Abschließen steht oben „Rückgängig“. Später geht es über Heute (das erledigte Training antippen) oder den Kalender (Pfeil): „Wieder öffnen“ am selben Tag. Alle Eingaben bleiben, die Laufzeit macht dort weiter, wo sie war.
- **Training löschen:** an derselben Stelle, auch an früheren Tagen, mit Rückfrage. Ein leeres Training erkennt man an „nichts abgehakt“.
- **Nachfrage:** Ist noch nichts abgehakt, fragt „Training beenden“ nach, statt ein leeres Training zu speichern. „Weiter trainieren“ ist der große Knopf.
- **Doppelt getippt:** Ein schneller zweiter Tipp löst in einem Fenster nichts mehr aus, solange es noch hereingleitet. Bisher konnte „Training beenden“ so in einem Zug auch abschließen. Das gilt für alle Fenster, auch beim Löschen.
- Keine Änderung an Datenbank, Backup-Format oder vorhandenen Daten.

## 1.11.2 – 2026-12-25

- **Stückgewicht bleibt richtig:** Einen alten Eintrag zu korrigieren oder ein Löschen rückgängig zu machen, ändert das heutige Stückgewicht nicht mehr. Ein Stückgewicht, das nur im Rezept eingestellt wurde, bleibt stehen, auch wenn das Lebensmittel umbenannt oder geändert wird.
- **Gramm ↔ Stück:** Umschalten ändert die Menge nicht mehr. 15 g sind bei 30 g je Portion jetzt 0,5 Portionen (vorher 1). Viertel lassen sich eintragen, Plus und Minus führen auf glatte Werte.
- **Neue Version verfügbar:** Heute und Mehr zeigen, wenn eine neue Version bereitliegt, mit „Neu laden“. Bisher erschien sie erst beim zweiten Öffnen. Von selbst lädt die App nie neu, damit nichts Eingetipptes verloren geht.
- **Backup:** Eine unvollständige Datei wird abgelehnt, statt fehlende Bereiche als leer zu übernehmen. Alle bisherigen Backups (Format 1 bis 6) bleiben importierbar.
- **Wasser:** Für Trinkziel und Glasgröße aus einer Datei gelten dieselben Grenzen wie beim Einstellen, und die App zeigt höchstens 100 Gläser.
- Keine Änderung an Datenbank oder Backup-Format.

## 1.11.1 – 2026-12-25

- **Name im Mengenfenster ändern:** Der Name oben lässt sich antippen (Stift), zum Beispiel um den Geschmack zu ergänzen. Das geht beim Hinzufügen, bei Zutaten im Rezept und bei Einträgen am Tag. Der neue Name gilt auch in der eigenen Liste und in allen Rezepten; andere Tage bleiben, wie sie sind. Die Marke bleibt erhalten, ein leeres Feld ändert nichts.
- **Zutaten im Rezept:** Die ganze Zeile öffnet das Mengenfenster, nicht mehr nur der Knopf mit der Menge. Dort lassen sich Menge und Name ändern oder die Zutat entfernen.
- Keine Änderung an Datenbank, Backup-Format oder vorhandenen Daten.

## 1.11.0 – 2026-12-25

- **Barcode scannen:** oranger Knopf neben der Lebensmittelsuche, am Tag und bei den Zutaten im Rezept. Barcode in den Rahmen halten; sobald er erkannt ist, wird der Rahmen grün, es kommt ein kurzer Ton (nur wenn „Ton“ eingeschaltet ist) und die Kamera geht aus. Schräge, hochkant stehende, leicht unscharfe und schlecht beleuchtete Barcodes werden auch gelesen. Licht lässt sich einschalten, wenn das Handy es anbietet. Alternativ geht die Nummer von Hand.
- **Beim ersten Mal kurz prüfen:** Unbekannte Produkte schlägt die App bei Open Food Facts nach und zeigt alle Werte in der Reihenfolge der Packung zum Vergleichen. Stimmt etwas nicht, lässt es sich gleich ändern. Passen Kalorien und Nährwerte nicht zusammen, steht das dabei; unmögliche Werte lassen sich nicht übernehmen. Unbekanntes bleibt unbekannt und wird nie zu 0.
- **Ab dem zweiten Scan** geht es sofort zur Menge, ohne Abfrage und ohne Internet, mit der zuletzt verwendeten Menge. Eigene Korrekturen werden nie überschrieben, einen automatischen Abgleich gibt es nicht.
- **Packung:** ¼, ½ und ganze Packung zum Antippen, mit Gramm. Fehlt die Größe, lässt sie sich einmal eintragen.
- **Mehrere Barcodes je Lebensmittel,** jeder mit eigener Packungsgröße: beim Scannen über „Steht schon in meiner Liste“ oder beim Bearbeiten über „Barcode hinzufügen“. Zugeordnet wird nie von selbst, auch nicht bei gleichem Namen. Zwei Produkte mit gleichem Namen und anderer Rezeptur bleiben getrennt; die Liste zeigt dann ihre Kalorien dazu.
- **Nicht gefunden oder kein Internet:** selbst anlegen, der Barcode wird gemerkt.
- **Marke** als eigenes, freiwilliges Feld beim Lebensmittel („Skyr Natur, ja!“).
- **Datenschutz:** Kein Kamerabild verlässt das Handy oder wird gespeichert. An Open Food Facts geht nur die Nummer eines Barcodes, den die App noch nicht kennt, nie eine eigene Eingabe.
- **Schutzregeln:** Der Browser lässt die App nur noch mit ihrer eigenen Adresse und Open Food Facts sprechen und nur YouTube-Videos einbetten (`public/_headers`).
- **Ladezeit:** Kamera, Erkennung und Abfrage (rund 0,4 MB) lädt der Browser erst beim ersten Scan oder im Hintergrund, danach geht der Scanner auch offline. Der Start der App wächst um rund 6 kB.
- **Backup-Format 6:** Marke, Barcodes mit Packungsgröße und Quelle als freiwillige Felder, Datenbank unverändert (Version 4). Ältere Backups bleiben importierbar; ein neues Backup lässt sich in 1.10.1 und älter nicht importieren. Geteilte Lebensmittel bringen Marke und Barcodes mit; 1.10.1 kann sie weiterhin übernehmen, ohne diese Angaben.

## 1.10.1 – 2026-12-25

- **Backup schützt das Essen:** Ein Import ersetzt nur noch, was das Backup überhaupt kennen kann. Stammt die Datei aus der Zeit vor Essen, Wasser oder Körperwerten, bleiben diese Bereiche auf dem Gerät stehen (vorher wurden sie geleert).
- **Vor dem Import** steht da, was neuer ist als das Backup und danach weg wäre (zum Beispiel „Essenseinträge: 24“), mit einem Knopf, um den aktuellen Stand erst zu sichern. „Heute“ empfiehlt sofort ein Backup, wenn Essen eingetragen, aber noch in keinem Backup ist. Der Text unter „Daten sichern“ nennt jetzt auch Essen und Wasser.
- **Gewicht nach dem Kochen:** freiwilliges Feld im Rezept. Beim Kochen geht Wasser verloren (Braten) oder kommt dazu (Nudeln). Wer das fertige Essen wiegt und das Gewicht einträgt, bekommt beim Abwiegen in Gramm die richtigen Werte. Eine Portion hat mit und ohne Angabe dieselben Kalorien. Unmöglich leichte Angaben werden beim Speichern abgelehnt.
- **Ballaststoffe, Salz und gesättigte Fettsäuren** stehen im Mengenfenster, im Rezept und am Tag, beim eigenen Lebensmittel als freiwillige Felder und stecken beim Teilen mit in der Nachricht. In der Grunddatenbank sind sie bei rund 99 % der Lebensmittel bekannt. Fehlt eine Angabe bei einem Eintrag, steht am Tag „min.“.
- **Bereits Eingetragenes** aus der Grunddatenbank bekommt die neuen Angaben beim ersten Start nach dem Update automatisch ergänzt. Vorhandene, selbst angelegte und selbst korrigierte Werte bleiben unangetastet.
- **Backup-Format 5:** neue freiwillige Felder, Datenbank unverändert (Version 4). Ältere Backups bleiben importierbar; ein neues Backup lässt sich in 1.10.0 und älter nicht importieren. Geteilte Rezepte und Lebensmittel kann 1.10.0 weiterhin übernehmen.

## 1.10.0 – 2026-12-25

- **Wasser:** Kachel unter den Mahlzeiten mit Gläsern. Antippen füllt ein Glas, mehrere lassen sich auf einmal nachtragen, ein volles Glas antippen leert es wieder. Ist das Ziel erreicht, steht immer noch ein leeres Glas bereit. Jeder Tag hat seine eigene Menge.
- **Trinkziel und Glasgröße** stehen unter „Ziel“ (Standard 2 Liter, Glas 250 ml; in Schritten von 50 ml, also auch 200 ml). Ändert sich die Glasgröße, bleibt die getrunkene Menge gleich.
- **Zucker:** „davon Zucker“ im Mengenfenster, im Rezept und am Tag, beim eigenen Lebensmittel als freiwilliges Feld und beim Teilen. Kalorien und Makros ändern sich nicht, Zucker war in den Kohlenhydraten schon enthalten. Fehlt die Angabe bei einem Eintrag, steht am Tag „min.“ statt einer falschen Summe.
- **Bereits Eingetragenes:** Lebensmittel, Rezepte und Tage aus der Grunddatenbank bekommen den Zucker beim ersten Start nach dem Update automatisch ergänzt. Selbst angelegte und selbst korrigierte Werte bleiben unangetastet.
- **Datenbank Version 4, Backup-Format 4:** eine neue Tabelle (Wasser) und neue freiwillige Felder. Ältere Backups bleiben importierbar; ein neues Backup lässt sich in 1.9.0 und älter nicht importieren.
- **GitHub Pages:** Die ungenutzte Zweitvorschau startet nicht mehr bei jedem Push auf `main` (sie schlug jedes Mal fehl und verschickte Mails), nur noch von Hand. Die App läuft unverändert über Cloudflare.

## 1.9.0 – 2026-12-25

- **Essen ist da:** Der Bereich „Essen“ ersetzt den Platzhalter. **Heute** zeigt, wie viele Kalorien noch übrig sind, den Stand von Eiweiß, Kohlenhydraten und Fett und eine Zeile je Mahlzeit (Frühstück, Mittagessen, Abendessen, Snacks). Antippen klappt die Einträge auf; dort lässt sich die Menge ändern oder der Eintrag löschen. Mit den Pfeilen geht es zu anderen Tagen, auch zum Nachtragen.
- **Schnell eintragen:** Erst kommen die eigenen Lebensmittel (zuletzt benutzte zuerst), dann die Grunddatenbank. Was einmal eingetragen wurde, steht danach in der eigenen Liste; das Plus nimmt gleich die letzte Menge. Die nächste offene Mahlzeit bietet „Wie gestern“ mit einem Tipp an. „Rückgängig“ steht im Hinweis.
- **Grunddatenbank:** 7.140 Lebensmittel aus dem Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut, CC BY 4.0) liegen der App bei und funktionieren offline. 253 Alltagslebensmittel haben normale Namen und Suchwörter („Nudeln“, „Hüttenkäse“), viele zählen in Stück, Scheiben, EL, TL, Gläsern oder Tassen. Die Gewichte sind Durchschnittswerte und je Lebensmittel änderbar.
- **Selbst anlegen:** Name und Werte von der Packung je 100 g oder 100 ml, auf Wunsch mit Gewicht pro Stück oder Portion. Tippfehler fallen auf: kJ statt kcal, mehr als 100 g Nährstoffe, unpassende Kalorien.
- **Rezepte:** Zutaten mit Menge, Anzahl der Portionen, Werte pro Portion laufen mit. Ändert sich ein Lebensmittel, rechnen Rezepte mit den neuen Werten weiter; eingetragene Tage bleiben unverändert.
- **Ziel:** Kalorien höchstens, Eiweiß mindestens, Fett als Anteil. Die Kohlenhydrate ergeben sich; die drei Anteile ergeben immer 100 %.
- **Teilen:** Rezepte und Lebensmittel als normale Nachricht verschicken (lesbar für alle) und in einer anderen 7MOVEUP-App über „Geteiltes übernehmen“ einfügen. Kein Server, kein Konto.
- **Datenbank Version 3, Backup-Format 3:** nur neue Tabellen und Felder. Trainings, Pläne, Körperwerte und Einstellungen bleiben unverändert, ältere Backups bleiben importierbar. Ein Backup mit Essen lässt sich in 1.8.1 und älter nicht importieren (die App lehnt es ab, statt Essen still wegzulassen). Ein Rückschritt auf 1.8.1 ist ohne Datenverlust möglich.

## 1.8.1 – 2026-12-25

- **Sicherheitsupdates:** Alle 13 Meldungen von `npm audit` sind geschlossen (jetzt 0). In der App selbst: React Router 7.18.8 und Zod 4.6.7. Nur beim Bauen verwendet: Vite 8.3.8 sowie cross-spawn, fast-uri, semver, serialize-javascript, terser und glob.
- **glob:** steckt im PWA-Werkzeug `workbox-build`, das selbst noch die alte Version verlangt. `overrides` in `package.json` setzt die bereinigte Version 14 ein; der Eintrag kann entfallen, sobald `workbox-build` nachzieht. Die Liste der offline gespeicherten Dateien ist unverändert.
- Keine Änderung an Oberfläche, Datenbank, Backup-Format oder Nutzerdaten.

## 1.8.0 – 2026-10-09

- **Progression als 2×-Regel:** 7MOVEUP ändert nie selbst Gewicht, Wiederholungen oder Zeit. In „Letztes Mal“ erscheint nur dann eine kleine Zeile, wenn **zwei vergleichbare Einheiten hintereinander** ein eindeutiges Bild zeigen: **jeder** Satz erreicht die obere Grenze (Wdh. bis bzw. Zielzeit) → „Gewicht prüfen – ggf. erhöhen.“ / „Zeit prüfen – ggf. erhöhen.“; **jeder** Satz liegt unter der unteren Grenze (Wdh. von bzw. Zielzeit) → „… ggf. reduzieren.“. Alles dazwischen (z. B. 15/14/12 oder 10/9/7 bei 8–10): kein Hinweis. Wiederholungsübungen ohne Gewicht: „Schwierigkeit prüfen – ggf. erhöhen/reduzieren.“ Ein einzelner guter oder schlechter Tag löst nichts aus, die Zahl der Einheiten (2) steht als eine Konstante im Code.
- **Vergleichbar** sind Einheiten nur bei gleicher Satzzahl, gleichem Wdh. von/bis (bei Zeit: gleiche Zielzeit), gleichem Je-Seite-Status und **gleichem Gewicht in allen Sätzen** – und nur, wenn auch das heutige Ziel so aussieht. Zusätzliche oder fehlende Sätze, gemischte Gewichte (12/12/10 kg), fehlende Werte oder fehlende Zielgrenzen machen eine Einheit nicht auswertbar: dann gibt es **keinen** Hinweis. Eine Einheit mit anderem Gewicht dazwischen unterbricht die Kette; nach einer Gewichtsänderung beginnt sie von selbst neu.
- **Je Seite:** Es zählen alle Ausführungen beider Seiten; LINKS 15/15/15 und RECHTS 15/14/15 ist nicht „oben“. Fehlt eine Seite oder ein Satz, ist die Einheit nicht auswertbar.
- **Hinweis verschwindet,** sobald heute schon ein anderes Gewicht eingetragen ist (er soll beim Entscheiden helfen, nicht kommentieren, was schon geschehen ist).
- **Entfallen:** die Anzeige „Steigerung möglich“ / „+2 kg“, die feste Grenze „nur bis 12 Wiederholungen“ und das Plan-Feld „Steigerungshinweis“. Vorhandene Pläne und Einheiten behalten den alten Wert unverändert (Backup, Import und Speichern verändern ihn nicht), er wird nur nicht mehr ausgewertet. Die Vorlage „4-Tage Kraft & Core“ trägt ihn nicht mehr ein, ihre Plannotiz beschreibt die neue Regel (bereits übernommene Pläne behalten ihre eigene Notiz).
- Keine Änderung an Datenbank, Backup-Format oder Trainingsdaten; die Hinweise werden aus den vorhandenen Einheiten abgeleitet. Der Zähler „Steigerungen“ auf Heute arbeitet unabhängig weiter.

## 1.7.3 – 2026-10-08

- **Je Seite (einseitige Übungen):** Jede Planübung hat in „Training bearbeiten“ den Schalter „Je Seite“. „3 × 10 je Seite“ bleibt **3 Sätze**: Jeder Satz hat eine Zeile für LINKS und eine für RECHTS. Ein Satz zählt erst, wenn **beide** Seiten erledigt sind – im Fortschritt „x von y“, im Kalender und in den Zusammenfassungen; eine einzelne Seite ist nie ein ganzer Satz. Die Satzpause startet erst nach der zweiten Seite. Die Seite steht an jeder Zeile fest gespeichert; die Startseite wechselt von Einheit zu Einheit (zuerst links, beim nächsten Mal rechts, …). „Letztes Mal“ zeigt Links und Rechts getrennt.
- **Zeitübungen je Seite (z. B. Side Plank):** ein Timer pro Satz – LINKS → Wechsel (Standard 5 s, im Plan 0–60 s) → RECHTS → Satzpause. Danach wartet der nächste Satz mit „Bereit – Satz 2 · beginnt LINKS“ und großem Start-Knopf; es gibt keinen automatischen Start und kein Timeout. Pause/Fortsetzen, Sperrbildschirm und Neustart der App funktionieren wie bei normalen Zeitübungen (Endzeit wird gespeichert, die Phase wird aus der Zeit berechnet). Jede Seite wird abgehakt, sobald sie zu Ende ist. „Übernehmen & abhaken“ vor dem Ende hakt die gelaufenen Seiten ab; wer das Fenster in der Satzpause schließt, behält die Restpause unten als Pausenleiste. Auf dem iPhone sind Töne bei gesperrtem Bildschirm nicht garantiert.
- **Kompakterer Kartenkopf im Planeditor:** drei Zeilen – Nummer links, Info/Hoch/Runter/Löschen rechts; darunter der Name in voller Breite; darunter klein und grau Messart und Equipment. Lange Namen brechen nicht mehr in vier Zeilen um.
- **Bestehende Pläne bleiben unverändert:** keine Migration, fehlendes „Je Seite“ gilt als aus – nie abgeleitet aus Übungsname oder -ID. Nur beim bewussten Neuanlegen (Vorlage übernehmen, Übung neu aus dem Katalog in den Plan aufnehmen) ist „Je Seite“ für sieben eindeutig einseitige Übungen vorbelegt (Einarmiges Rudern, Bulgarian Split Squat, Einbeinige Glute Bridge, Clamshell, Side Plank, Einbein-Stand, Suitcase Carry). Satzzahlen der Vorlagen bleiben gleich, gelten dort jetzt je Seite.
- **Backup:** Version 2 bleibt; `perSide`, `switchSec` und `side` sind optionale Felder. Ältere Dateien und Daten ohne Seiten laufen unverändert.

## 1.7.2 – 2026-10-08

- **Heute: Trainingskarte immer antippbar:** Die ganze Karte unter „Heute“ („Tag 3 – Pull“) startet das Training, setzt es fort (mit dem Zusatz „läuft gerade“) oder öffnet – wenn ein anderes Training läuft – dieses laufende, mit Hinweis. Erledigte Karten bleiben inaktiv. Bisher war die Karte ausgegraut, sobald irgendein Training lief.
- **Nie eine zweite offene Session:** Heute, Training und Kalender starten über denselben Weg. Die Absicherung sitzt zentral in der Datenschicht (Prüfen und Anlegen in einer Transaktion) und hält auch bei schnellem Doppeltippen oder zwei offenen Fenstern. Der große Knopf und die Karte führen immer in dieselbe Session. Keine Änderung an Trainingsdaten oder Backup.

## 1.7.1 – 2026-10-07

- **Messkarte wie die Trainingszeile:** Ist die geplante Anzahl erfasst, steht der Name durchgestrichen mit grünem Haken rechts – ohne „Erfassen“-Knopf, genau wie ein erledigtes Training. Offene Karten behalten den Knopf. Ein Tipp auf die erledigte Zeile erlaubt weiterhin eine zusätzliche Messung.

## 1.7.0 – 2026-10-07

- **Fortschritt neu geordnet:** Oben stehen **Messwerte | Plan | Erfassen**, direkt darunter der Link „Meine erfassten Werte“. Die Fortschrittsanalyse (3 Kacheln, Messwert, 30 Tage / 365 Tage / Gesamt, Linienchart, Entwicklung, Ø / Min / Max) bleibt, wo sie war. Solange noch keine Messung existiert, steht dort die kurze Erklärung „So funktioniert’s“.
- **Messwerte** (Katalog, Reihenfolge, eigene Werte, Einheiten) und **Plan** (Messpläne) sind eigene Seiten mit Zurück-Knopf. **Erfassen** zeigt oben die für heute geplanten Messungen und darunter „Freie Messung“.
- **Messpläne:** beliebig viele, je mit Name, Messwerten, Wochentagen und Messungen pro Tag (1–5, nur Richtwert). Auf Heute, Erfassen und im Kalender erscheint **eine Karte pro Plan** („Blutdruck · 3× geplant · bereits 2“) mit dem Knopf „Erfassen“. Mehr Messungen als geplant sind jederzeit möglich. Eine freie Messung hakt nie einen Plan ab.
- **Meine erfassten Werte:** alle Messungen, neueste zuerst, Filter Jahr/Monat/Tag, in 10er-Schritten geladen („Weitere laden“), Antippen = bearbeiten oder löschen. Blutdruck als „118 / 72 mmHg · Puls 64“.
- **Mehrere Messungen am Tag:** Der Linienchart zeigt pro Tag einen Punkt (Tagesdurchschnitt, Tooltip „Ø 118,7 mmHg · 3 Messungen“); Kacheln, Entwicklung, Ø, Min und Max rechnen mit den Tageswerten. Die Einzelmessungen bleiben unverändert gespeichert. Für Blutdruck (oben/unten) gibt es unter dem Chart eine **Verteilung** aller Einzelmessungen in 10er-Klassen.
- **Blutdruck und Puls im Katalog:** Blutdruck oben (sys.), unten (dia.) in mmHg und Puls in bpm, zunächst inaktiv. Keine Bewertung. Messungen haben ein optionales Notizfeld.
- **Bisherige Messtage** werden automatisch zum Plan „Körperwerte“ (1× täglich, bisherige Werte). Neue Messwerte gehören erst dazu, wenn du sie im Plan anhakst. Messungen und Backups bleiben erhalten; ältere Backups lassen sich importieren.

## 1.6.1 – 2026-10-07

- **Video-Hinweis:** Vor dem Abspielen steht jetzt ausdrücklich, dass der YouTube-Player (Google) erst beim Tippen geladen wird und dabei Daten an YouTube übertragen werden.

## 1.6.0 – 2026-10-06

- **„Neu hier?“-Seite:** kurze Erklärung in vier Schritten, der Hinweis „Deine Daten liegen nur auf diesem Handy“ mit Backup-Knopf (Tipp: einmal pro Woche, in iCloud Drive ablegen), Anleitung zum Installieren für iPhone (Safari) **und Android (Chrome)** und Tipps. Auf Heute erscheint für neue Nutzer (noch kein Training) eine einmalige, wegtippbare Karte; dauerhaft erreichbar unter Mehr → „Neu hier? Kurz erklärt“.
- **Scrollen auf iOS:** Die Viewport-Reparatur (kleiner 1-px-Scroll nach Seitenwechsel) greift nicht mehr ein, wenn man schon scrollt – das konnte das Wischen ruckeln lassen.

## 1.5.0 – 2026-10-06

- **Equipment sichtbar:** Das Equipment der Übung steht jetzt in der grauen Zeile unter dem Namen – in „Training bearbeiten“, in der Übungsliste und im Training („Kurzhanteln, Hantelbank“, bei mehr als zwei Geräten „+1“). „Körpergewicht“ allein wird nicht angezeigt.

## 1.4.0 – 2026-10-06

- **Notizen & Videos im Plan-Editor:** Jede Übung in „Training bearbeiten“ hat den i-Button wie im Training. Notiz und Video-Links lassen sich schon am Vortag ansehen und bearbeiten, ohne das Training zu starten. Die Notiz gilt weiter für die Übung in allen Plänen und Trainings.

## 1.3.1 – 2026-10-06

- **Ton iPhone:** Pieptöne (Pause, Zeitübung, „Ton testen“) sind auch bei Lautlos-Schalter hörbar (`navigator.audioSession = playback`); Musik anderer Apps pausiert dabei kurz.

## 1.3.0 – 2026-10-05

Körperwerte, neue Navigation, eigene Geräte. Auf dem Handy getestet (Preview `feature-koerperwerte`).

### Neu

- **Körperwerte erfassen:** Gewicht, Körperfett, Wasser, Muskel (kg), Knochen, kcal (Waage), BMI, Bauchumfang als Standard; Muskel (%), Hüfte, Brust, Oberarm, Oberschenkel zuschaltbar; eigene Messwerte mit Name, Einheit und Schrittweite.
- **Schnellerfassung:** letzter Wert als grauer Vorschlag (✓ übernimmt), −/+ und direkte Eingabe, Datum und optionale Uhrzeit. Gespeichert wird nur Bestätigtes; erneutes Erfassen am selben Tag ergänzt die vorhandene Messung.
- **Messwerte verwalten** (Fortschritt → Messwerte): aktivieren/deaktivieren, sortieren, eigene Werte anlegen/bearbeiten, Messtage, Einheiten.
- **Messtage:** an gewählten Wochentagen zeigt Heute „Körperwerte erfassen“.
- **Fortschritt:** drei Kacheln (Gewicht, Körperfett, Muskel), Analyse mit 30 Tage · 365 Tage · Gesamt, eigenes Liniendiagramm, Entwicklung (bzw. „Zu wenige Werte“), Ø · Min · Max.
- **Metrisch/Imperial** (Mehr bzw. Messwerte): Anzeige in kg/cm oder lb/in; gespeichert wird immer metrisch und ungerundet.
- **Kalender:** Körperwerte erscheinen wie ein Training: weißer Punkt im Raster an jedem Messtag und an Tagen mit Messung (Vergangenheit, heute, Zukunft). Unter dem Raster steht pro Tag eine einzige Liste – grüner Haken = erledigt, gelber leerer Kreis = offen; „Körperwerte erfassen“ mit Pfeil öffnet die Erfassung (auch zum Nachtragen). Keine Überschriften „Geplant“/„Abgeschlossen“.
- **Geräte:** neue Standardgeräte Langhantel, Kraftmaschine, Kabelzug, Klimmzugstange, Widerstandsband. Eigene Geräte lassen sich bei eigenen Übungen einmal anlegen und sind danach überall wählbar und im Übungsfilter; gleiche Namen (auch zu Standardgeräten) werden erkannt.
- **Backup-Datum:** Mehr → Daten zeigt „Letztes Backup: vor X Tagen“ / „Noch kein Backup erstellt“; Heute zeigt unten eine kleine Zeile, hervorgehoben mit „Backup erstellen“ ab 7 Tagen und neuen Daten.

### Geändert

- **Navigation:** Heute · Training · Fortschritt · Essen · Mehr. Übungen sind ein Tab in Training; der Kalender öffnet sich über „Kalender öffnen“ auf Heute (eigene Seite `/calendar`).
- **Ein Plan:** Eine Vorlage zu übernehmen ersetzt nach Rückfrage den aktuellen Plan (alle Trainingstage). Absolvierte Trainings bleiben unverändert.
- **Heute vereinfacht:** heute fällig (Trainings + Messtag, „x von y erledigt“), „Als Nächstes“, Woche kompakt. „Letztes Training“ entfällt.
- **Schnellerfassung ohne Vorwert:** Eingabefeld deutlich sichtbar („Wert eingeben“), − / + setzen den Cursor ins Feld; Fortschritt-Kacheln ohne Wert öffnen direkt die Erfassung.
- **Übungsfilter:** zeigt nur Geräte, für die es Übungen gibt (inkl. eigener Geräte).
- **Backup-Format Version 2:** enthält Körperwerte, Messwert-Einstellungen, Einheit und eigene Geräte. Backups der Version 1 lassen sich weiterhin importieren.

### Daten

- IndexedDB Version 2: nur neue Tabellen `bodySettings` und `measurements`. Bestehende Trainingsdaten werden nicht verändert.

## 1.2.0 – 2026-10-05

- Zeit-, Cardio- und Pausen-Timer überstehen Bildschirmsperre und App-Neustart (Endzeit wird im offenen Training gespeichert; abgelaufene Sätze werden mit voller Zeit abgehakt).
- Start auf Heute springt in ein offenes Training, das vor höchstens 6 Stunden begann.
- Cardio-Karte mit Timer-Button.
- Heute: „Erledigt“ erst, wenn alle geplanten Trainings fertig sind, sonst „x von y erledigt“.

## 1.1.2 – 2026-10-05

- i-Button bei jeder Übung im Training: Notiz und Video-Links ansehen/bearbeiten, ohne das Training zu verlassen.
- iOS: Bottom-Navigation verrutscht nach Tastatur/Seitenwechsel nicht mehr.

## 1.1.1 – 2026-10-05

- iOS: Pausen-Countdown piept zuverlässig nach Sperre/App-Wechsel; Bildschirm bleibt während des Trainings an; Haptik beim Abhaken.

## 1.1.0 – 2026-10-04

- Tagesspruch Wort für Wort, Profil-Chip, Abdeckung über der Navigation.
- Deployment über Cloudflare Workers.

## 1.0.0 – 2026-10-04

- Erste Version: lokale Fitness-PWA mit Plänen, Vorlagen, Training, Übungsbibliothek, Kalender, Backup (DE/EN).
