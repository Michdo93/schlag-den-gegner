# Sichten und Geheimhaltung

Regel: **Was eine Rolle nicht sehen darf, wird ihr nicht geschickt.** Verstecken im Browser genügt nicht, denn ein Tablet lässt sich untersuchen und ein Darstellungsfehler würde die Lösung auf die Leinwand bringen.

| Inhalt | Regie, Moderator | Beamer | Tablet des Teams | Tablet des Gegners |
| --- | --- | --- | --- | --- |
| Frage vor dem Zeigen | ja | nein | nein | nein |
| Lösung vor der Auflösung | ja | nein | nein | nein |
| Eingabe vor „Eingaben zeigen" | ja | nur „eingeloggt" | ja | nur „eingeloggt" |
| Begriff bei Pantomime und Montagsmaler | ja | nein | ja | nein |
| Laufende Zeit bei Zeitgefühl | ja | nein | nein | nein |

Medien werden unter zufälligen Adressen ausgeliefert, weil Dateinamen oft die Antwort enthalten.

## Zugang

Jede Rolle hat einen eigenen Schlüssel in `daten/schluessel.json`, enthalten in den QR-Codes. Ohne Schlüssel gehen nur Regie und Beamer, und nur auf dem Laptop selbst. Anfragen fremder Webseiten werden an der Herkunft erkannt und abgelehnt.

Die Verbindung ist nicht verschlüsselt. Für einen Abend im eigenen WLAN ist das angemessen, ins Internet gehört der Server nicht.

Wer Sichten ändert, ergänzt einen Test in `test/show.test.js`: Er sucht im verschickten Text nach der Lösung.
