# Eigene Spiele und Medien

## Musik, Bilder und Videos

Musik-, Promi- und Filmspiele sind enthalten, aber ohne Dateien. Sie erscheinen in der Liste als „nicht spielbereit", bis genug Dateien da sind. Eure Dateien liegen im Ordner `medien/<spiel-id>/`. Das Werkzeug aus **schlag-den-gegner-medien** legt sie dort ab und schreibt die Liste dazu:

```sh
python sdgmedien.py musik "D:\Musik\Showabend"
python sdgmedien.py bilder "D:\Fotos\Nahaufnahmen"
```

Rückwärts und verzerrt rechnet das Programm selbst. Ihr legt nur normale Songs ab.

Für Musik und Filme in einer Veranstaltung können Rechte Dritter gelten, zum Beispiel über die GEMA. Klärt das mit eurem Träger.

## Eigene Fragen

Jede Frageliste ist eine Textdatei. Eine Aufgabe sieht so aus:

```json
{ "kategorie": "Unsere Gruppe", "frage": "Wohin ging das Zeltlager 2024?", "antwort": "Bodensee" }
```

Damit Aktualisierungen der Sammlung eure Fragen nicht überschreiben, legt sie als `medien/<spiel-id>/inhalte.json` an. Sie werden zu den vorhandenen dazugemischt.

## Ganz eigene Spiele

Legt den Ordner `eigene-spiele` neben den Ordner `server` und beschreibt das Spiel wie in [Spielformat](../entwicklung/04-spielformat.md). Danach unter **Spiele** auf **Spiele neu einlesen** klicken.
