# StuntEx

StuntEx startet das DOS-Spiel **Stunts** von 1990 direkt im MatGame-Portal. Das Spielprogramm übernimmt Menü, Cockpits, Fahrphysik, Schaltung und Streckeneditor. Beim ersten Besuch lädt der Browser die DOS-Version 1.0 aus der öffentlichen Stunts-Demo von js-dos. Die MatGame-Karte öffnet das Spiel ohne Dateiauswahl. [Quelle und Beispiel zur Einbindung](https://js-dos.com/Stunts/)

## Spielen

1. Öffne in MatGame die Spielkarte **StuntEx**. Die lokale Installation läuft unter [localhost:2770/stuntex/](http://localhost:2770/stuntex/). Die Leertaste überspringt das Intro.
2. Unter **Car** wählst du Wagen und Getriebe. **Let’s Drive!** startet die Fahrt. Mit **↑** gibst du Gas, mit **↓** bremst du und mit **← / →** lenkst du. Beim manuellen Getriebe schaltet **A** hoch und **Z** herunter. Das originale Spiel kann vor dem ersten Rennen nach einem Wort aus dem Handbuch fragen. [Originalhandbuch (PDF)](https://www.dosdays.co.uk/media/games/4ddrive/stunts_manual.pdf)
3. Unter **Track → New/Edit Tracks** öffnest du den Originaleditor. Eigene Strecken speicherst du dort mit **Save**. StuntEx sichert geänderte Dateien in diesem Browser. Wenn du direkt danach den Tab schließen möchtest, bestätigt **Spielhilfe → Spieldaten jetzt sichern** den Schreibvorgang.

## HD-Modus

Für einen serverweiten HD-Direktstart kann der Betreiber eine zur Bereitstellung freigegebene PC-Ausgabe von **Stunts 1.1 (Brøderbund)** als `stunts11.zip` im StuntEx-Datenordner ablegen. Im MatGame-Container ist das `/data/games/stuntex/stunts11.zip`. Beim Öffnen der Karte prüft der Browser die Spieldaten und die Prüfsumme des übersetzten Programms und startet den HD-Modus. Über `/stuntex/?classic=1` ist weiterhin DOS 1.0 spielbar.

Für den persönlichen HD-Modus öffnest du **Spielhilfe → Stunts 1.1 in HD** und wählst deinen Stunts-Ordner oder ein ZIP aus. Dein Import bleibt auf deinem Gerät. **H** schaltet während des Rennens zwischen HD- und Originalgrafik um. [Stunts HD](https://github.com/mr-finster/stunts-hd)

## In MatGame entwickeln

Klone **MatGame** und **StuntEx** in zwei benachbarte Ordner. Der Host bindet das .NET-10-Modul aus `src/StuntEx.Module` ein und stellt dessen Webclient unter `/stuntex/` bereit. Mit den übrigen Spiel-Repositories neben MatGame baut `./scripts/redeploy.ps1` im MatGame-Ordner den lokalen Docker-Stack. [MatGame](https://github.com/Real-TTX/MatGame)

Der frühere Link `/stuntex/fahren` führt zum Originalspiel. Das separate Zeitfahren Kupfergrat ist unter `/stuntex/kupfergrat` erreichbar. Der klassische Player lädt js-dos 8.5.4 und die dazugehörige DOSBox-Laufzeit von jsDelivr. Der HD-Modus unter `/stuntex/hd` benötigt HTTPS oder `localhost` sowie die Header `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Embedder-Policy: require-corp`.

Die Datei `stunts/map.json` ordnet Adressen und Symbole beim Übersetzen der lokalen Spieldateien zu. Die eingecheckte Tabelle stammt aus der [Webfassung von Stunts HD](https://stunts-recomp.pages.dev/stunts/map.json) und hat den SHA-256-Wert `a9f611863d73612ef5c185f4775b1741e13e7d7802efdb847bf6c98c1cd1d628`. Bei einem Update des Übersetzers müssen Tabelle und Übersetzungsprüfsumme zusammenpassen. Für die Erzeugung aus einer Referenzkopie enthält der Fork das Upstream-Werkzeug `stunts/tools/mkmap.py`.

## Herkunft

StuntEx ist ein Fork von **Stunts HD** von **mr-finster**, das auf Vorarbeiten des ReStunts-Projekts aufbaut. Das DOS-Spiel wurde von Distinctive Software entwickelt. Die MIT-Lizenz des Ports gilt für den Projektcode. [Lizenz](LICENSE) · [Upstream und technische Dokumentation](https://github.com/mr-finster/stunts-hd)
