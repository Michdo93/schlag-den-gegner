# Einen neuen Spieltyp bauen

Die meisten Ideen passen in einen der fünf Typen und sind reine JSON-Dateien. Erst wenn der **Ablauf** ein anderer ist, lohnt sich ein neuer Typ. Er gehört ins Hauptprogramm. Spielordner dürfen bewusst keinen Code mitbringen: Wer eine fremde Spielesammlung einbindet, soll damit kein fremdes Programm starten.

1. **`server/spiele.js`**: Voreinstellungen in `TYPEN` eintragen, feste Werte in `ERLAUBT`, Pflichtfelder in `pruefeAufgabe`.
2. **`server/show.js`**: Befehle ergänzen und in `naechster()` beschreiben, was die große Taste tut.
3. **`server/sichten.js`**: festlegen, wer wann was sieht. Im Zweifel weglassen.
4. **`web/beamer.js`**: Darstellung in `spiele` ergänzen.
5. **`web/tablet.js`**: in `bauen()` ergänzen, falls Tablets beteiligt sind.
6. **`web/regie.js`**: Knöpfe in `steuerung` ergänzen.
7. **Tests**: ein Durchlauf und ein Geheimhaltungstest in `test/show.test.js`. `test/alle-spiele.test.js` spielt danach jedes Spiel des neuen Typs automatisch durch und braucht dafür einen Zweig.
