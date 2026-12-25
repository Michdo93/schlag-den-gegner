# Schlag den Gegner

Software für einen Showabend mit zwei Teams: 15 Spiele, ausgelost aus einer Liste, die zu eurer Ausstattung passt. Ein Laptop steuert Beamer, zwei Tablets, ein Moderator-Tablet und zwei Buzzer. Alles läuft im eigenen WLAN, Internet braucht ihr nur für die Vorbereitung.

![Beamer: Auflösung bei „Näher dran"](docs/bilder/22-beamer-karte-aufloesung.png)

## Schnellstart

Node.js 20 oder neuer installieren, dann beide Repos **nebeneinander** ablegen:

```sh
git clone https://github.com/Michdo93/schlag-den-gegner.git
git clone https://github.com/Michdo93/schlag-den-gegner-spiele.git
cd schlag-den-gegner
npm install
npm start
```

Unter Windows genügt danach ein Doppelklick auf `start.bat`. Die Regie liegt unter <http://localhost:3000/regie>.

Fertige Buzzer sind keine Voraussetzung: Ohne Hardware wird auf den Tablets oder mit den Tasten **A** und **L** gebuzzert.

## Dokumentation

| Für wen | Einstieg |
| --- | --- |
| Gruppenleiter, die einen Abend veranstalten | [docs/bedienung](docs/bedienung/README.md) |
| Alle, die mitentwickeln oder Spiele beitragen | [docs/entwicklung](docs/entwicklung/README.md) |

## Die vier Repositories

| Repository | Inhalt |
| --- | --- |
| **schlag-den-gegner** | Server, Regie, Beamer, Tablets, Moderator |
| [schlag-den-gegner-spiele](https://github.com/Michdo93/schlag-den-gegner-spiele) | 88 Spiele als JSON-Dateien, von allen erweiterbar |
| [schlag-den-gegner-buzzer](https://github.com/Michdo93/schlag-den-gegner-buzzer) | ESP32-Firmware für Kabel- und Funkbuzzer, Protokoll |
| [schlag-den-gegner-medien](https://github.com/Michdo93/schlag-den-gegner-medien) | Werkzeug für eigene Musik, Bilder und Videos |

## Hinweis

Freies Fan-Projekt ohne Verbindung zu Fernsehsendern, Produktionsfirmen oder deren Shows.

Code: MIT. Karten: [Natural Earth](https://www.naturalearthdata.com), gemeinfrei. Schrift: Barlow, SIL OFL 1.1.

Gefällt dir das Projekt? [Buy me a coffee](https://buymeacoffee.com/Michdo93)
