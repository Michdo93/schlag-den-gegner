# Spielformat

Ein Spiel ist ein Ordner mit Textdateien, Programmieren ist nicht nötig.

```text
spiele.json                      Liste aller Spiele
spiele/hauptstaedte/
  spiel.json                     Einstellungen
  anleitung.md                   Regeln für Moderator und Regie
  inhalte/aufgaben.json          Fragen
```

Die Liste nennt Kennung und Pfad:

```json
{ "spiele": [ { "id": "hauptstaedte", "pfad": "spiele/hauptstaedte/spiel.json" } ] }
```

## spiel.json

| Feld | Bedeutung |
| --- | --- |
| `id` | Kleinbuchstaben, Ziffern, Bindestriche; weltweit eindeutig halten |
| `titel`, `beschreibung` | erscheinen auf dem Beamer |
| `typ` | `manuell`, `buzzer`, `eingabe`, `stoppuhr`, `nacheinander` |
| `kategorie` | `quiz`, `tablet`, `darstellen`, `tisch`, `geschick`, `sport`, `sinne` |
| `spielerProTeam` | `1`, `2` oder `"team"` |
| `material` | Liste, was bereitliegen muss |
| `standardAktiv` | `false`, wenn besondere Ausstattung nötig ist |
| `isolierung` | `true`: das wartende Team wird beschallt |
| `anleitung` | Pfad zur Markdown-Datei |
| `inhalte` | Liste von Pfaden zu Aufgaben |
| `medien` | `true`: braucht eigene Dateien in `medien/<id>/` |
| `mindestInhalte` | ab so vielen Aufgaben ist das Spiel bereit |
| `optionen` | siehe unten |
| `autor`, `lizenz` | Angaben zum Beitrag |

## Optionen je Typ

Bei allen Typen: `siegpunkte` (0 = Regie entscheidet) und `zeitSek` (0 = ohne Limit).

| Typ | Option | Werte |
| --- | --- | --- |
| `buzzer` | `falsch` | `nachfragen`, `gegner`, `nichts` |
| | `frageAufBeamer` | `sofort`, `aufloesung`, `nie` |
| | `aufTablet` | `true`, `false` |
| | `bildeffekt`, `enthuellSek` | `unscharf`, `zoom`, `pixel`; Dauer bis zum klaren Bild |
| | `toneffekt` | `rueckwaerts`, `langsam`, `schnell`, `dumpf`, `telefon` |
| `eingabe` | `art` | `zahl`, `text`, `auswahl`, `zeichnen`, `karte` |
| | `auswertung` | `naechster`, `richtig`, `manuell` |
| | `beiAblauf` | `entwurf` zählt oder `leer` |
| | `region` | `welt`, `europa`, `deutschland` |
| `stoppuhr` | `start` | `gemeinsam`, `nacheinander` |
| | `wertung` | `schnellste`, `laengste`, `ziel` mit `zielSek` |
| | `verdeckt` | Zeit bleibt bis zum Ende geheim |
| `nacheinander` | `aufgabeFuer` | `alle` oder nur `spieler` |
| | `darstellung` | `text`, `zeichnen` |
| | `gleicheAufgaben`, `aufgabenProTeam`, `durchgaenge` | Ablauf der Runden |

`reihenfolge: "fest"` schaltet bei Typen mit Aufgaben das Mischen ab.

## Aufgaben

| Feld | Wofür |
| --- | --- |
| `frage`, `antwort`, `info`, `kategorie` | Text; `info` erscheint bei der Auflösung |
| `hinweise` | Liste, die die Regie nacheinander aufdeckt |
| `bild`, `audio`, `video` | Dateien, Pfad relativ zur JSON-Datei |
| `ab` | Startpunkt in Sekunden |
| `fokus` | Mittelpunkt beim Zoom, z. B. `[0.3, 0.6]` |
| `optionen` | Antworten bei `auswahl` |
| `einheit` | hinter Zahlen, z. B. `m` |
| `lat`, `lon` | Ziel auf der Karte |
| `verboten` | Tabu-Wörter |
| `nachweis` | Bildquelle und Lizenz |

## Prüfen

```sh
npm run pruefe -- ../schlag-den-gegner-spiele/spiele.json
```

Tippfehler in Optionen, fehlende Dateien und nicht eingetragene Ordner werden gemeldet. Dieselbe Prüfung läuft bei jedem Pull Request.
