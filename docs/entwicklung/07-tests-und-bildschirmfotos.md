# Tests und Bildschirmfotos

```sh
npm test
```

| Datei | Prüft |
| --- | --- |
| `test/grundlagen.test.js` | Losverfahren, Entfernung, Lader, Buzzer-Zentrale |
| `test/show.test.js` | Wertung, Geheimhaltung, Neustart |
| `test/server.test.js` | Schlüssel, Rechte, Medien, Controller im WLAN |
| `test/alle-spiele.test.js` | spielt jedes Spiel durch, dazu 20.000 Zufallsbefehle |

## Bildschirmfotos

```sh
npm install --no-save playwright && npx playwright install chromium
node werkzeuge/bildschirmfotos.mjs docs/bilder
```

Das Skript spielt eine Show mit Regie, Beamer, zwei Tablets und Moderator im echten Browser. Die Ziehung hat einen festen Startwert, dadurch zeigen die Bilder immer dieselben Teams und Spiele. Nach jeder Änderung an der Oberfläche entstehen so alle Bilder für Doku und Bücher neu. Das Skript bricht ab, wenn der Browser einen Fehler meldet.

## Karten

`werkzeuge/karten-bauen.mjs` erzeugt die Karten aus den GeoJSON-Dateien von [Natural Earth](https://github.com/nvkelso/natural-earth-vector).
