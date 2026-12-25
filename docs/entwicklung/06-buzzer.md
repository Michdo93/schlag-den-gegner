# Buzzer

Das Protokoll und die Firmware liegen in [schlag-den-gegner-buzzer](https://github.com/Michdo93/schlag-den-gegner-buzzer). Hier geht es um die Seite des Servers.

**Mit Hardware entscheidet der Controller.** Der Server übernimmt Sieger und Zeit und rechnet nichts nach. Jede Freigabe hat eine neue Rundennummer, verspätete Meldungen aus alten Runden fallen heraus.

**Ohne Hardware entscheidet der Server.** Er sammelt nach dem ersten Druck 80 ms lang und vergleicht die Zeitpunkte des Drückens in Serverzeit. Ein Tablet darf höchstens 300 ms zurückdatieren. Das gleicht Schwankungen im WLAN weitgehend aus, erreicht aber nicht die Genauigkeit der Hardware.

**Reißt die Hardware mitten in der Runde ab**, übernehmen Tablets und Tasten sofort.

## Einrichten

In `konfiguration.json` (Vorlage: `konfiguration.beispiel.json`):

```json
{ "buzzer": { "seriell": "auto" } }
```

`auto` sucht übliche USB-Chips und wartet auf die Begrüßung des Controllers. Sonst den Anschluss nennen, etwa `COM5` oder `/dev/ttyUSB0`. Ein eigener Controller im WLAN verbindet sich mit der Adresse, die in der Regie unter **Geräte** steht.
