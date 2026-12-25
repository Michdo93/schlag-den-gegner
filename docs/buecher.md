# Plan für die beiden Bücher

Die Doku ist so geteilt, wie die Bücher es sind. Ein Kapitel beginnt mit der passenden Datei und den Bildern, nicht mit einem leeren Blatt. Titel und Gliederung sind Arbeitsstände.

## Buch 1: Entwicklung

Arbeitstitel: *Schlag den Gegner entwickeln – Eine Spielshow als Open-Source-Projekt*. Für Leser mit Grundkenntnissen in JavaScript.

| Kapitel | Quelle |
| --- | --- |
| 1 Von der Showidee zu den Anforderungen | README, `bedienung/01` |
| 2 Architektur: ein Server, fünf Rollen | `entwicklung/01`, `server/index.js` |
| 3 Zustand, Befehle, Wiederanlauf | `entwicklung/02`, `server/show.js` |
| 4 Geheimhaltung und Zugang | `entwicklung/03`, `server/sichten.js` |
| 5 Zufall, der fair ist | `server/losen.js`, Verteilungstest |
| 6 Spiele als Daten | `entwicklung/04`, `server/spiele.js` |
| 7 Oberflächen ohne Framework | `web/` |
| 8 Karte, Zeichnen, Ton im Browser | `web/karte.js`, `web/gemeinsam.js`, `web/ton.js` |
| 9 Wer war zuerst? Zeit und Buzzer | `entwicklung/06`, Repository Buzzer |
| 10 Firmware für ESP32 | Repository Buzzer |
| 11 Testen, bis nichts mehr überrascht | `entwicklung/07`, `test/` |
| 12 Eine Community aufbauen | Beitragsregeln, Prüfung im Pull Request |
| 13 Ausblick | `entwicklung/08` |

## Buch 2: Anwendung

Arbeitstitel: *Schlag den Gegner – Der Showabend für Jugendgruppe, Verein und Familie*. Für Gruppenleiter ohne Technikkenntnisse, kein Quelltext.

| Kapitel | Quelle |
| --- | --- |
| 1 Was euch erwartet | Bilder 02 bis 14 |
| 2 Was ihr braucht | `bedienung/01` |
| 3 Installieren und verbinden | `bedienung/02` |
| 4 Den Abend vorbereiten | `bedienung/03` |
| 5 Regie führen | `bedienung/04` |
| 6 Moderieren | Moderator-Bilder 08 und 12 |
| 7 Alle Spiele von A bis Z | Repository Spiele, `anleitung.md` je Spiel |
| 8 Eigene Musik, Bilder und Fragen | `bedienung/05`, Repository Medien |
| 9 Für jede Gruppe das Richtige | `bedienung/06` |
| 10 Buzzer selbst bauen oder ersetzen | Repository Buzzer |
| 11 Wenn etwas hakt | `bedienung/07` |
| Anhang | Checklisten, Packliste, Punktezettel |

Kapitel 7 lässt sich aus den Spieldateien erzeugen, damit Buch und Sammlung nicht auseinanderlaufen.

## Damit Iterationen nicht wehtun

1. **Jede Buchfassung gehört zu einer Version.** Im Impressum steht zum Beispiel „beschreibt Version 0.4". Alle vier Repositories bekommen dann den Tag `v0.4.0`.
2. **Das Changelog nennt betroffene Kapitel.** Vor der nächsten Fassung ist es die Arbeitsliste.
3. **Bilder nie von Hand aufnehmen.** Das Skript erzeugt sie. Die Dateinamen sind stabil, neue Bilder kommen ans Ende.
4. **Quelltext aus den Dateien einbinden**, nicht abtippen.
5. **Erst Doku, dann Buch.** Eine Änderung steht zuerst in `docs/`, damit beide denselben Stand haben.
6. **Ab Version 1.0** bleiben Spielformat und Buzzer-Protokoll abwärtskompatibel. Erst dann lohnt sich der Druck.
