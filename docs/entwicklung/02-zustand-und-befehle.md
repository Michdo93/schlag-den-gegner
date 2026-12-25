# Zustand und Befehle

`Show.z` ist ein einfaches JSON-Objekt. Nach jeder Änderung wird es verteilt und nach `daten/show.json` geschrieben, erst in eine Hilfsdatei, dann umbenannt. So ist die Datei nie halb.

## Punkte werden nie gespeichert

Gespeichert ist nur, wer welches Spiel gewonnen hat. `punkte()` rechnet daraus den Stand. Eine Korrektur kann ihn deshalb nicht verfälschen.

## Befehle

Die Regie schickt `{"t":"cmd","cmd":"...",...}`. Alle Befehle stehen in `Show.befehl()`. Ein unzulässiger Befehl wirft einen Fehler mit einer Meldung für Menschen, die in der Regie erscheint.

| Gruppe | Befehle |
| --- | --- |
| Vorbereitung | `team.setzen` `pool.setzen` `spiel.anpassen` `einstellung` `auslosen` `ablauf.ersetzen` |
| Show | `show.starten` `show.beenden` `show.weiter` `show.neu` `ansicht` `ergebnis.setzen` |
| Spiel | `spiel.waehlen` `spiel.starten` `spiel.beenden` `spiel.abbrechen` `spieler.losen` `spieler.setzen` `punkt` |
| Aufgaben | `aufgabe.weiter` `aufgabe.laden` `aufgabe.ueberspringen` `aufgabe.zeigen` `hinweis` `aufloesen` `wertung` `antwort` |
| Liste | `liste.verschieben` `liste.streichen` `liste.mischen` |
| Eingabe | `eingabe.starten` `eingabe.schliessen` `eingabe.oeffnen` |
| Buzzer | `buzzer.freigeben` `buzzer.zuruecksetzen` `buzzer.sperren` `buzzer.uebersteuern` `buzzer.quelle` |
| Zeit | `timer.start` `timer.pause` `timer.plus` `timer.aus` `lauf.*` `zug.*` |
| Ton | `medium` `medium.lautstaerke` `medium.original` `beschallen` `ton` |

## Der nächste Schritt

`naechster()` liefert Text und Befehl für die große Taste. Diese Funktion ist zugleich die lesbarste Beschreibung des Ablaufs jedes Spieltyps.

## Verlauf

`daten/verlauf.json` merkt sich gespielte Aufgaben. Beim nächsten Abend kommen neue zuerst. Löschen setzt das zurück.
