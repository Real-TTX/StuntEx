# StuntEx

StuntEx ist ein Rennspiel für MatGame. Fahre im **Apex GT** auf der Stuntstrecke **Kupfergrat** direkt im Browser. Wagen, Fahrwerksdaten, Strecke und Landschaft werden mitgeliefert. Das Zeitfahren verwendet den JavaScript-Fahrkern aus dem Fork. Wer eine eigene Kopie von Stunts 1.1 hat, kann außerdem den DOS-Modus mit seinen Fahrzeugen, Gegnern, Replays und seinem Streckeneditor spielen. [Stunts HD](https://github.com/mr-finster/stunts-hd)

## Spielen

1. Öffne in MatGame die Spielkarte **StuntEx**. In der lokalen Installation erreichst du das Spiel auch unter [localhost:2770/stuntex/](http://localhost:2770/stuntex/).
2. Klicke auf **Rennen starten**. Beschleunige mit **↑** oder **W**, lenke mit **← / →** oder **A / D** und bremse mit **↓** oder **S**. Auf dem Touchscreen stehen Fahrknöpfe zur Verfügung.

Für den **DOS-Modus** wählst du auf der Startseite den Ordner deiner eigenen PC-Ausgabe von Stunts 1.1 oder ein ZIP mit den Installationsdateien. Klicke nach der Prüfung auf **Stunts HD starten**. Der Import und die Speicherung erfolgen lokal im Browser. **H** schaltet im Rennen zwischen HD- und Originalgrafik um.

## In MatGame entwickeln

Klone **MatGame** und **StuntEx** in zwei benachbarte Ordner. Der Host bindet das .NET-10-Modul aus `src/StuntEx.Module` ein und stellt dessen Webclient unter `/stuntex/` bereit. Mit den übrigen Spiel-Repositories neben MatGame baut `./scripts/redeploy.ps1` im MatGame-Ordner den lokalen Docker-Stack. [MatGame](https://github.com/Real-TTX/MatGame)

Das Zeitfahren unter `/stuntex/fahren` verwendet WebGL. Der DOS-Modus benötigt zusätzlich HTTPS oder `localhost` sowie die vom Host auf den Spielpfad gesetzten Header `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Embedder-Policy: require-corp`.

Die Datei `stunts/map.json` ordnet Adressen und Symbole beim Übersetzen der lokalen Spieldateien zu. Die eingecheckte Tabelle stammt aus der [Webfassung von Stunts HD](https://stunts-recomp.pages.dev/stunts/map.json) und hat den SHA-256-Wert `a9f611863d73612ef5c185f4775b1741e13e7d7802efdb847bf6c98c1cd1d628`. Bei einem Update des Übersetzers müssen Tabelle und Übersetzungsprüfsumme zusammenpassen. Für die Erzeugung aus einer Referenzkopie enthält der Fork das Upstream-Werkzeug `stunts/tools/mkmap.py`.

## Herkunft

StuntEx ist ein Fork von **Stunts HD** von **mr-finster**, das auf Vorarbeiten des ReStunts-Projekts aufbaut. Das DOS-Spiel wurde von Distinctive Software entwickelt. Die MIT-Lizenz des Ports gilt für den Projektcode. [Lizenz](LICENSE) · [Upstream und technische Dokumentation](https://github.com/mr-finster/stunts-hd)
