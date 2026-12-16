# StuntEx

StuntEx ist ein eigenständiges 3D-Stuntrennspiel für MatGame, inspiriert von den Cockpitrennen und dem Streckenbau der frühen 1990er. In der [Boxengasse](https://games.matcloud.info/stuntex/) kannst du den Wagen mit der Maus oder dem Finger drehen. Über die Pfeile wechselst du zwischen Apex GT, Vektor F6 und Sprint RS. Wähle Kupfergrat, Sonnenpass, Flugfeld, Nordkap oder eine gespeicherte Strecke und starte mit **Losfahren**.

- Im **Duell** fährst du gegen Mila Voss, Nico Brandt, Tara Vega oder Juri Falk. Beide Autos fahren mit derselben Physik und können einander ohne Kollision überholen. Auf größeren Bildschirmen zeigt der Rückspiegel, wer dir folgt.
- Im [Zeitfahren](https://games.matcloud.info/stuntex/fahren) zählt deine Bestzeit. Nach dem Zieleinlauf kannst du dir die Wiederholung ansehen.
- **Freie Fahrt** beginnt sofort und bleibt auch nach der Ziellinie offen.

## Fahren

- **↑ / ↓** geben Gas und bremsen, **← / →** lenken. Auf Touchscreens gibt es Fahrknöpfe.
- Bei **Handschaltung** schaltet **A** hoch und **Z** herunter. Auch **+ / −** funktionieren. Der Apex GT hat eine Fünfgangschaltung, der Sprint RS vier Gänge. Im offenen Vektor F6 schaltest du mit zwei Wippen durch sechs Gänge. Alternativ gibt es für alle drei Wagen eine Automatik.
- **C** wechselt die Kamera. **Esc** öffnet die Pause. **R** setzt den Wagen zurück auf den Kurs. Nach einem Überschlag oder weitem Verlassen der Strecke geht die Runde am letzten sicheren Kontrollpunkt weiter.
- Die Bestzeit bleibt pro Fahrzeug und Streckenlayout im Browser gespeichert.

## Eigene Strecken

Öffne in der Boxengasse den [Streckeneditor](https://games.matcloud.info/stuntex/editor). Verschiebe Punkte auf der Karte, setze den Start und füge Rampen hinzu. Speichere den Rundkurs unter einem Namen oder starte gleich eine **Testfahrt**. Alle gespeicherten Kurse stehen im selben Browser im Hauptmenü zur Auswahl.

## Entwicklung

MatGame und StuntEx liegen in benachbarten Ordnern. MatGame bindet das .NET-10-Modul aus `src/StuntEx.Module` ein. Die Garage liegt unter `/stuntex/`, das Rennen unter `/stuntex/fahren` und der Editor unter `/stuntex/editor`. Die Fahr- und Editortests laufen im StuntEx-Ordner mit `node --test tests/*.test.cjs`. [MatGame](https://github.com/Real-TTX/MatGame)

Der lokale MatGame-Stack läuft auf Port 2770. [Lokale Garage](http://localhost:2770/stuntex/) · [Lokaler Editor](http://localhost:2770/stuntex/editor)

Das Repository ist ein Fork von **Stunts HD** von **mr-finster**. Das MatGame-Modul verwendet den JavaScript-Fahrkern mit neu modellierten Fahrzeugen und Strecken. Die Boxengasse, Fahrerporträts und das Canyonpanorama wurden für StuntEx generiert. Die Streckenbilder stammen aus dem Spiel. [Upstream](https://github.com/mr-finster/stunts-hd) · [Lizenz](LICENSE) · [Barlow-Schriftlizenz](src/StuntEx.Module/wwwroot/portal/Barlow-OFL.txt)
