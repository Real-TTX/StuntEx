# StuntEx

StuntEx bringt den Rennsimulator **Stunts 1.1** in das Spieleportal MatGame. Die Fahrphysik, die Gegner, der Streckeneditor und die Replays stammen aus der DOS-Version, die der Spieler auf seinem Gerät importiert. Die Browsertechnik und der HD-Renderer stammen aus dem Projekt [Stunts HD](https://github.com/mr-finster/stunts-hd).

## Spielen

1. Öffne in MatGame die Spielkarte **StuntEx**. In der lokalen Installation erreichst du das Spiel auch unter [localhost:2770/stuntex/](http://localhost:2770/stuntex/).
2. Wähle den Ordner deiner eigenen PC-Ausgabe von **Stunts 1.1** oder ein ZIP-Archiv mit den entpackten Installationsdateien. Der Import erfolgt auf deinem Gerät. Der Browser merkt sich die Dateien für spätere Starts auf derselben MatGame-Adresse.
3. Klicke auf **Spiel starten** und fahre mit den Pfeiltasten. **C** wechselt die Kamera und **H** schaltet zwischen der HD-Ansicht und der Originalgrafik um.

## In MatGame entwickeln

Klone **MatGame** und **StuntEx** in zwei benachbarte Ordner. Der Host bindet das .NET-10-Modul aus `src/StuntEx.Module` ein und stellt dessen Webclient unter `/stuntex/` bereit. Mit den übrigen Spiel-Repositories neben MatGame baut `./scripts/redeploy.ps1` im MatGame-Ordner den lokalen Docker-Stack. [MatGame](https://github.com/Real-TTX/MatGame)

Der Browser benötigt HTTPS oder `localhost` sowie die vom Host auf den Spielpfad gesetzten Header `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Embedder-Policy: require-corp`.

Die Datei `stunts/map.json` ordnet Adressen und Symbole beim Übersetzen der lokalen Spieldateien zu. Die eingecheckte Tabelle stammt aus der [Webfassung von Stunts HD](https://stunts-recomp.pages.dev/stunts/map.json) und hat den SHA-256-Wert `a9f611863d73612ef5c185f4775b1741e13e7d7802efdb847bf6c98c1cd1d628`. Bei einem Update des Übersetzers müssen Tabelle und Übersetzungsprüfsumme zusammenpassen. Für die Erzeugung aus einer Referenzkopie enthält der Fork das Upstream-Werkzeug `stunts/tools/mkmap.py`.

## Herkunft

StuntEx ist ein Fork von **Stunts HD** von **mr-finster**, das auf Vorarbeiten des ReStunts-Projekts aufbaut. Das Originalspiel wurde von Distinctive Software entwickelt. Die MIT-Lizenz des Ports gilt für den Projektcode. Für das Spiel selbst wird eine eigene Kopie benötigt. [Lizenz](LICENSE) · [Upstream und technische Dokumentation](https://github.com/mr-finster/stunts-hd)
