# StuntEx

StuntEx ist ein eigenständiges 3D-Stuntrennspiel für MatGame, inspiriert von den Cockpitrennen und dem Streckenbau der frühen 1990er. Wähle im Hauptmenü einen Wagen, das Getriebe und die Strecke. **Losfahren** startet das Zeitfahren mit Countdown und Bestzeit. **Freie Fahrt** beginnt sofort und bleibt auch nach der Ziellinie offen. [Hauptmenü öffnen](https://games.rltx.de/stuntex/) · [Direkt ins Zeitfahren](https://games.rltx.de/stuntex/fahren)

## Fahren

- **↑ / ↓** geben Gas und bremsen, **← / →** lenken. Auf Touchscreens gibt es Fahrknöpfe.
- Bei **Handschaltung** schaltet **A** hoch und **Z** herunter. Der Schalthebel im Cockpit bewegt sich mit. Der Apex GT verfügt über fünf Vorwärtsgänge, der Sprint RS über vier.
- **C** wechselt die Kamera. **Esc** öffnet die Pause. **R** setzt den Wagen zurück auf den Kurs. Nach einem Überschlag oder weitem Verlassen der Strecke geht die Runde am letzten sicheren Kontrollpunkt weiter.
- Die Bestzeit bleibt pro Fahrzeug und Streckenlayout im Browser gespeichert.

## Eigene Strecken

Öffne im Hauptmenü den **Streckeneditor**. Verschiebe Punkte auf der Karte, setze den Start und füge Rampen hinzu. Speichere den Rundkurs unter einem Namen oder starte gleich eine **Testfahrt**. Alle gespeicherten Kurse stehen im selben Browser im Hauptmenü zur Auswahl. [Streckeneditor öffnen](https://games.rltx.de/stuntex/editor)

## Entwicklung

MatGame und StuntEx liegen in benachbarten Ordnern. MatGame bindet das .NET-10-Modul aus `src/StuntEx.Module` ein. Die Garage liegt unter `/stuntex/`, das Rennen unter `/stuntex/fahren` und der Editor unter `/stuntex/editor`. Die Fahr- und Editortests laufen im StuntEx-Ordner mit `node --test tests/*.test.cjs`. [MatGame](https://github.com/Real-TTX/MatGame)

Der lokale MatGame-Stack läuft auf Port 2770. [Lokale Garage](http://localhost:2770/stuntex/) · [Lokaler Editor](http://localhost:2770/stuntex/editor)

Das Repository ist ein Fork von **Stunts HD** von **mr-finster**. Das MatGame-Modul verwendet den JavaScript-Fahrkern mit neu modellierten Fahrzeugen und Strecken. Das Artwork für die Garage und das Canyonpanorama wurde für StuntEx generiert. [Upstream](https://github.com/mr-finster/stunts-hd) · [Lizenz](LICENSE) · [Barlow-Schriftlizenz](src/StuntEx.Module/wwwroot/portal/Barlow-OFL.txt)
