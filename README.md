# GuessFiesta

GuessFiesta ist ein tägliches Rätsel über Fiesta Online. In der Kategorie Monster vergleichst du Klasse, Typ, Level und Fundort mit dem gesuchten Monster. Um Mitternacht Berliner Zeit beginnt ein neues Rätsel. Versuche werden lokal im Browser gespeichert.

## Lokal starten

Node.js 24 verwenden.

    npm ci
    npm run build
    npm start

Die Seite läuft auf http://127.0.0.1:4173/.

## Daten aktualisieren

Die Datei data/monster.csv stammt unverändert aus Crawler/output/monster.csv im benachbarten Crawler-Projekt. Eine aktualisierte Ausgabe an dieselbe Stelle kopieren. Der Build benötigt keine laufenden Wiki-Abfragen. Beim Spielen werden vorhandene Monsterporträts direkt vom Fandom-CDN geladen.

Bei mehreren Leveln werden zuerst gemeinsame Werte und anschließend die nächstliegenden Werte verglichen. Eine Abweichung von einschließlich 10 % des gesuchten Levels ergibt einen leichten Richtungshinweis.

## Tests und Veröffentlichung

    npm test
    npx playwright install chromium
    npm run test:integration

Die GitHub-Pages-Veröffentlichung verwendet das getestete Build-Artefakt. Die Produktion liegt im Stammverzeichnis der Projektseite. Vorschauen aus Branches desselben Repositories liegen unter previews/pr-N/. In jedem Verzeichnis identifiziert commit.txt den jeweils veröffentlichten Commit. Der von Actions verwaltete Branch pages-artifact-state hält die veröffentlichten Artefakte vor, damit Vorschauen und Produktion gleichzeitig erreichbar bleiben.

## Geteilte Ergebnisse

Ein Ergebnislink enthält die Formatversion, das Rätseldatum und eine Hexziffer pro Versuch. Jede Hexziffer steht für vier rote oder grüne Felder. Monsternamen, Porträts, Werte und Pfeilrichtungen verlassen das Spiel dabei nicht. Die Ergebnisseite liest den Link direkt und benötigt weder die Monstertabelle noch einen gespeicherten Spielstand.

Nach dem Lösen kopiert **Für Discord kopieren** eine Nachricht mit farbigen Feldern und Ergebnislink. **Auf Twitter/X teilen** öffnet den vorausgefüllten Beitrag. **Ergebnislink kopieren** kopiert nur die Adresse.

Der Fetch-Handler unter worker/index.js erzeugt die Seite und die Linkkarten für Discord und Twitter/X. Das öffentliche PNG unter /preview.png liest das Raster aus demselben Ergebnisparameter. Lange Runden werden in der geteilten Nachricht und der Linkkarte kompakt dargestellt. Die Ergebnisseite zeigt das vollständige Raster.

Die GitHub-Actions-Repositoryvariable RESULT_SHARE_ENDPOINT verweist auf den öffentlich bereitgestellten Handler. Ohne diese Einstellung erzeugt der Build Links zur Ergebnisseite auf der jeweiligen GitHub-Pages- oder lokalen Instanz.
