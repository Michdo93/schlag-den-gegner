# Architektur

```text
                        Laptop
  ┌──────────────────────────────────────────┐
  │  Regie (Browser)      Beamer (Browser)   │
  │        │ Befehle            ▲ Sicht      │
  │        ▼                    │            │
  │  Server (Node.js): Show, Buzzer-Zentrale │
  └──────┬──────────────┬──────────────┬─────┘
    WLAN │         WLAN │      USB/WLAN │
  Tablet A, B       Moderator     Buzzer-Controller
```

Der Server besitzt den gesamten Zustand. Die Browser zeichnen nur, was sie geschickt bekommen, und senden Befehle zurück. Deshalb darf jedes Gerät jederzeit neu laden.

| Datei | Aufgabe |
| --- | --- |
| `server/index.js` | HTTP, WebSocket, Schlüssel, Medien, Speichern |
| `server/show.js` | Spielleitung: Ablauf, Wertung, Zeit, alle Befehle |
| `server/sichten.js` | baut je Rolle das erlaubte Bild des Zustands |
| `server/buzzer.js` | Buzzer-Zentrale, serielle Leitung |
| `server/spiele.js` | liest und prüft Spielelisten |
| `server/losen.js` | Zufallsziehung mit Pflichtspiel |
| `web/*.js` | Oberflächen ohne Framework und ohne Build-Schritt |

## Entscheidungen

**Kein Framework, kein Build.** Wer beitragen will, ändert eine Datei und lädt neu. Pflichtabhängigkeiten sind nur `ws` und `qrcode`, dazu optional `serialport`.

**Kein reveal.js.** Es ist für eine feste Folge von Folien gebaut. Der Beamer springt hier aber abhängig vom Spielstand, etwa wenn mitten im Bild jemand buzzert. Die Übergänge sind einfaches CSS.

**Offline.** Schriften, Karten und Töne liegen im Repository. Es gibt keinen Aufruf ins Internet.

**Nur eine Regie.** Der Moderator liest mit, steuert aber nicht. So kann niemand gleichzeitig zwei widersprüchliche Schritte auslösen.

## Uhren

Tablets messen den Versatz zur Serveruhr: Sie schicken regelmäßig einen Ping und behalten die Messung mit der kürzesten Laufzeit. Countdown und Buzzer-Zeitpunkte rechnen in Serverzeit.
