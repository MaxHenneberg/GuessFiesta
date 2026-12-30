# GuessFiesta

GuessFiesta ist ein tägliches Rätsel über Fiesta Online. In der Kategorie Monster vergleichst du Klasse, Typ, Level und Fundort mit dem gesuchten Monster. Unter **Gebiete** (`?kategorie=gebiete`) errätst du eine Karte. Unter **Skill** (`?kategorie=skill`) suchst du eine aktive Klassenfähigkeit. Um Mitternacht Berliner Zeit beginnt für jede Kategorie ein neues Rätsel. Versuche werden lokal im Browser getrennt nach Kategorie, Tag und Vorschau gespeichert.

Monster, Gebiete und Skills haben jeweils sechs Versuche. Ungültige und wiederholte Tipps zählen nicht. Nach einem Treffer oder sechs Fehlversuchen zeigt das Spiel die Lösung und markiert die Kategorie als „Gelöst“ oder „Gescheitert“. Die erste gültige Lösung innerhalb der ersten sechs unterschiedlichen Tipps zählt auch beim Einlesen alter Spielstände.

## Tages-Serie

Eine abgeschlossene Kategorie pro Berliner Kalendertag erhält die Serie. Ein Treffer, sechs verschiedene gültige Fehlversuche, drei NPC-Platzierungen oder ein All-In beim Taler-Poker zählen gleich viel. Weitere Abschlüsse am selben Tag zählen nicht doppelt. Das Öffnen fremder Ergebnisse und angefangene Runden zählen nicht.

Die Flamme im Titel öffnet den Rekord und die letzten sieben Tage. Sie leuchtet, sobald der heutige Tag zählt. Nach jeweils sieben Spieltagen in einer Serie erhältst du einen Serienschutz (maximal einen). Er überbrückt automatisch den nächsten verpassten Tag, ohne den Zähler zu erhöhen. Weitere Lücken ohne Schutz beenden die Serie. Der Rekord bleibt erhalten.

Jede weitere abgeschlossene Kategorie erhöht die Flammenstufe für diesen Tag. Die Reihenfolge spielt keine Rolle. Ohne Abschluss bleibt die Flamme grau. Ein Abschluss ergibt **Feuer**, zwei ergeben **Gold**, drei **Emerald**, vier **Diamond** und alle fünf **Amethyst**. Die Wochenübersicht zeigt die jeweils erreichte Flamme. Um Mitternacht in Berlin beginnt die Flamme wieder in Grau.

Die Serie bleibt lokal in diesem Browser, getrennt nach Vorschau und Produktion. Pro Datum speichert die App unter dem Rundenschlüssel mit Kategorie `streak` eine `1` für einen Abschluss. Der Schlüssel `flame` enthält die abgeschlossenen Kategorien. Ältere Spielstände prüft die App anhand der heutigen Kataloge und der jeweiligen Tageslösung. Bleibt die genaue Stufe eines früheren Spieltags unbekannt, erscheint ein Häkchen. Nur angefangene ältere Tage erhalten eine `0`, damit sie nicht bei jedem Aufruf erneut geprüft werden. Beim Löschen der Websitedaten gehen auch die Serie und der Rekord verloren.

## Monster

Im Monsterrätsel entfallen Varianten mit einem Fundort aus der [Liste der Kingdom Quests](https://fiesta-online.fandom.com/de/wiki/Kingdom_Quests). Gleichnamige reguläre Monster und Einträge ohne bekannten Fundort bleiben spielbar. Die 738 CSV-Zeilen ergeben nach Ausschluss von Questmonstern und Leveln über 100 sowie Zusammenfassung eines Duplikats 446 auswählbare Varianten. Die Gebietsauswertung verwendet weiterhin die vollständige CSV.

Für Tage mit einer ausgeschlossenen Lösung bestimmt derselbe Tagescode ein Ersatzmonster aus den 446 Varianten. Alle anderen Tageslösungen und gespeicherten regulären Tipps bleiben erhalten.

Beim Einlesen der Monster entfernt das Spiel Kartenkoordinaten aus den Fundorten. „Lodernde Mine F6/7“ und „Lodernde Mine G1/2“ zählen beide als „Lodernde Mine“. Etagen und Schwierigkeitsgrade bleiben erhalten. Die ursprünglichen CSV-Werte bestimmen weiterhin die IDs gespeicherter Tipps.

## Gebiete

Die Auswahl verwendet die Gebietstypen der [Wiki-Weltkarte](https://fiesta-online.fandom.com/de/wiki/Weltkarte) und die Monster aus der vorhandenen CSV. `src/area.js` vereinheitlicht Fundorte und ordnet Varianten wie „Düsterer Durchgang 2“ der richtigen Karte zu. Zur Auswahl stehen aktuell 54 Gebiete mit mindestens drei unterschiedlichen Monstereinträgen mit Level und mindestens einem bekannten Monstertyp. Kingdom Quests und Jobwechselhinweise sind keine eigenen Karten im Rätsel.

Die vier Hinweise vergleichen den Gebietstyp, das typische Monsterlevel, die Monstertypen und die gemeinsamen Monster. Pro Monster zählt der Median seiner Level, pro Gebiet der gerundete Median dieser Werte. Das ist kein Zugangslevel. Gemeinsame Monster sind dieselben Einträge aus dem Monsterkatalog, nicht nur gleichnamige Varianten. Über die Anzahl lassen sich die Namen aufklappen. Selbst wenn zwei Gebiete dieselben Monster haben, zählt nur das gesuchte Gebiet als Lösung.

## NPCs

Im dritten Reiter **NPCs** (`?kategorie=npc`) platzierst du täglich drei verschiedene NPCs auf den Stadtplänen. Die Zeilen laufen von A bis J und die Spalten von 0 bis 9. Klicke oder tippe auf ein Feld, um deinen Tipp sofort abzugeben. Mit der Tastatur wählst du das Feld über die Pfeiltasten und gibst den Tipp mit Eingabe oder Leertaste ab. Bis zur nächsten Runde siehst du die Manhattan-Distanz zum Ziel, also die Summe der horizontalen und vertikalen Schritte. Bei mehreren Zielfeldern zählt das nächstgelegene. Das Ergebnis ist die Summe der drei Distanzen. Null ist perfekt.

Für Aktualisierungen `Crawler/output/npc.csv` unverändert nach `data/npc.csv` kopieren. Die 142 Einträge aus sechs Städten verwenden die Spalte `Koordinaten`, auch wenn der Artikel abweicht. NPC-Bilder (`Bildlink`, sonst `Iconlink`) werden direkt vom Fandom-CDN geladen.

Für Roumen, Elderine, Uruga, Adelia und Bera sind die Stadtpläne ohne NPC-Symbole von [Core Fiesta](https://corefiesta.to/Database/Maps) verlinkt. In Valtara zeigt das Raster zunächst eine vereinfachte CSS-Skizze der Wege. Erst nach der Abgabe wird der [Wiki-Stadtplan](https://fiesta-online.fandom.com/de/wiki/Valtara) mit eingebetteten NPC-Symbolen geladen. Bei Bildausfällen bleibt das beschriftete Raster spielbar.

## Skill

Die 178 aktiven Fähigkeiten aus `data/skills.csv` werden nach Klasse, Zielart, Lernlevel und Abklingzeit verglichen. Auch identische Hinweise können zu unterschiedlichen Skills gehören. Nur die gesuchte CSV-ID gewinnt.

Die Zielart in `src/skill-targets.js` beschreibt die Hauptwirkung auf Rang 1. Zum Abgleich mit dem deutschen Client 9.7.7 für jede aktive CSV-ID den Eintrag mit `InxName` gleich ID plus `01` und `Step = 1` in `ActiveSkill.shn` suchen. `Area` und `TargetNumber` zusammen mit `Descript` und `Function` desselben Eintrags in `ActiveSkillView.shn` prüfen. Neue aktive IDs benötigen vor dem Build eine Zuordnung.

- **Einzelziel** umfasst auch gezielte Heilung und Angriffe mit späteren Ketten- oder Explosionseffekten.
- **Fläche** trifft mehrere Ziele im Wirkungsbereich, auch um den eigenen Charakter herum. Dazu zählen die Aura Zorneshitze und die Verringerung der Aggro mehrerer Gegner durch Schutz der Natur.
- **Selbst** wirkt auf den eigenen Charakter, einschließlich Bewegung.
- **Gruppe** betrifft das eigene Team, auch bei begrenztem Radius.
- **Beschwörung** ruft Kreaturen herbei.

Neue einzelne Skill-Ergebnisse nutzen die Pages-Ergebnisseite mit `hinweis=zielart`. Alte Links ohne Kennzeichnung behalten die Spalte „Buchstaben“.

Der Bildhinweis zeigt das Wiki-Symbol des gesuchten Skills mit zunächst 4 × 4 Pixeln. Nach jedem neuen Fehlversuch wächst die Auflösung über 6, 9, 14 und 21 auf 34 Pixel pro Seite. Beim Lösen ist sofort das vollständige Bild sichtbar. Beim Neuladen bestimmen die gespeicherten Tipps den Fortschritt. Fällt die reguläre Tageswahl auf einen Skill ohne Bild, wird für diesen Tag deterministisch ein Skill mit Bild ausgewählt. Ein CDN-Ausfall ändert die Lösung nicht.

Nach einer Aktualisierung von `Crawler/output/skills.csv` die Datei unverändert nach `data/skills.csv` kopieren und `node scripts/skill-images.mjs` ausführen. Das Skript liest aus jedem verlinkten Wiki-Abschnitt den Dateinamen für Rang 1 und prüft das Bild über die MediaWiki-API. Es schreibt ausschließlich Links nach `src/skill-images.js`. Bei den beiden klassenübergreifenden Skills verweisen beide Abschnitte auf dasselbe Bild. Im Spiel werden die Symbole für 166 aktive Skills direkt vom Fandom-CDN geladen. Die 12 aktiven Einträge ohne Link und nicht erreichbare Bilder erhalten den üblichen Platzhalter.

## Taler-Poker

Im fünften Reiter **Taler** (`?kategorie=taler`) schätzt du täglich den regulären Preis eines Artikels aus dem [deutschen Fiesta-Shop](https://de.gamigo.com/fiestaonline/de/itemshop). Du siehst zuerst nur die Kategorie. Nach deinem Tipp deckst du das Bild und nach dem nächsten Tipp den Namen auf. Du kannst deinen Tipp bei jeder neuen Karte ändern oder beibehalten. Mit **All-In** legst du dich in jeder der drei Runden fest. Dann siehst du alle Karten, deine abgegebenen Tipps, den regulären Preis und die Abweichung deines letzten Tipps. Der kleinste Abstand zum Preis gewinnt beim Vergleich mit Freunden.

Mit `npm run crawl:taler` aktualisierst du `data/taler.json`. Die Startseite dient nur zum Einlesen des Menüs. Die Bereiche „Start“, „Item des Tages“, „Flash Sale“, „Angebot der Woche“ und „Besondere Angebote“ samt allen Unterkategorien sind ausgeschlossen. Das Skript ruft alle übrigen Kategorien und danach die zugehörigen Detailseiten nacheinander ab. Auf Sammelseiten zählen nur Artikel aus dem jeweiligen Kategoriebaum. Wenn der Shop einen Artikel mehrfach listet, bleibt pro Artikel-ID die letzte zulässige Kategorie in der Menüreihenfolge erhalten. So haben konkrete Unterkategorien Vorrang vor den Oberkategorien. Unterschiedliche IDs bleiben getrennt. Bei widersprüchlichen Listungen oder unerwartetem Preisformat bricht der Abruf ab. Der Build liest nur den Snapshot. Die Bilder werden erst beim Aufdecken vom Shop-CDN geladen.

Stand 29.12.2026 ergaben 39 Kategorien mit 1.276 Listungen insgesamt 573 eindeutige Artikel. Alle berücksichtigten Kategorien einschließlich leerer Seiten stehen unter `counts`. Jeder angezeigte Preis wurde mit der Detailseite abgeglichen. Bei 130 Angeboten gilt der durchgestrichene reguläre Preis. Bei zwölf rabattierten Glückskisten veröffentlicht der Shop nur den Aktionspreis. Diese Artikel stehen ohne Preis unter `missingOriginalPrice` und nehmen am Spiel nicht teil. Es bleiben 561 Artikel mit regulären Preisen von 100 bis 28.999 Talern. Den Kategorienamen „Permanente Reittier“ zeigt die Oberfläche als „Permanente Reittiere“.

## Lokal starten

Node.js 24 verwenden.

    npm ci
    npm run build
    npm start

Die Seite läuft auf http://127.0.0.1:4173/.

## Daten aktualisieren

Die Datei data/monster.csv stammt unverändert aus Crawler/output/monster.csv im benachbarten Crawler-Projekt. Eine aktualisierte Ausgabe an dieselbe Stelle kopieren. Der Build benötigt keine laufenden Wiki-Abfragen. Beim Spielen werden Monsterporträts und die Ladebildschirme der geratenen Gebiete direkt vom Fandom-CDN geladen.

`src/area-images.js` enthält für alle 54 Gebiete die Links zu den 320 × 240 Pixel großen Vorschaubildern. Die [Wiki-Vorlage für Gebiete](https://fiesta-online.fandom.com/de/wiki/Vorlage:Gebiet) verwendet für den Ladebildschirm das Feld `Load`, standardmäßig `<Seitentitel> Load.png`. Für „Leviathans Nest“ heißt die Wiki-Seite „Leviathan Nest“. Bei neuen Karten liefert die [MediaWiki-API](https://fiesta-online.fandom.com/de/api.php) den Eintrag `imageinfo.thumburl` mit `action=query`, `prop=imageinfo`, `iiprop=url`, `iiurlwidth=320` und dem entsprechenden Dateititel. Wenn das Bild nicht erreichbar ist, bleibt das Gebiet mit Name und allen Hinweisen spielbar.

Bei mehreren Leveln werden zuerst gemeinsame Werte und anschließend die nächstliegenden Werte verglichen. Eine Abweichung von einschließlich 10 % des gesuchten Levels ergibt einen leichten Richtungshinweis.

## Tests und Veröffentlichung

    npm test
    npx playwright install chromium
    npm run test:integration

Die GitHub-Pages-Veröffentlichung verwendet das getestete Build-Artefakt. Die Produktion liegt im Stammverzeichnis der Projektseite. Vorschauen aus Branches desselben Repositories liegen unter previews/pr-N/. In jedem Verzeichnis identifiziert commit.txt den jeweils veröffentlichten Commit. Der von Actions verwaltete Branch pages-artifact-state hält die veröffentlichten Artefakte vor, damit Vorschauen und Produktion gleichzeitig erreichbar bleiben.

## Geteilte Ergebnisse

Nach einer abgeschlossenen Runde lässt sich das Ergebnis direkt ansehen oder über Discord und X teilen. Die Übersicht zeigt für alle fünf Kategorien das geteilte Ergebnis oder „Nicht geteilt“. Jede geteilte Kategorie lässt sich unabhängig aufklappen. Die Spielstände des Empfängers dienen ausschließlich zum Freischalten der Tipps für die jeweilige Kategorie.

Alle neuen Ergebnislinks enthalten die Tages-Serie (`streak`) und die Flammenstufe (`tier`) beim Teilen. Die Linkkarte und die Ergebnisansicht zeigen diesen Stand auch später beim Öffnen. Die Werte stammen aus dem Browser und sind nicht verifiziert. Der persönliche Verlauf bleibt lokal. Alte Links ohne Serienangabe funktionieren weiterhin und blenden die Serie aus.

Bei mehreren abgeschlossenen Kategorien oder einem NPC- oder Taler-Ergebnis enthält der Link zu `ergebnis/tag.html` den Stand dieses Tages beim Teilen. Er nutzt die kompakten v2-Muster und Tippkennungen sowie für NPCs nur die drei Abstände, ohne Namen oder Koordinaten. Die Kategorie, aus der geteilt wurde, bestimmt das Ziel von „Selbst spielen“.

Einzelne Ergebnislinks (v2) enthalten das Rätseldatum, den Ausgang, das rot-grüne Hinweismuster und eine kompakte Kennung pro Tipp. Erst wenn das gleiche Rätsel (Kategorie, Datum und Vorschau) in diesem Browser gelöst oder gescheitert ist, zeigt die Ergebnisseite die Tipps in Spielreihenfolge samt Varianten. Ohne lokalen Abschluss bleibt das Muster anonym. Das ist ein Spoilerschutz in der Oberfläche. Die Kennungen sind nicht verschlüsselt. Alte v1-Links enthalten keine Tippkennungen und zeigen weiterhin nur das Muster.

Nach dem Abschluss kopiert **Discord-Link kopieren** die Adresse zum Einfügen in Discord. **Auf Twitter/X teilen** öffnet den vorausgefüllten Beitrag.

Der Build erzeugt pro Kategorie die alte statische Ergebnisseite sowie je eine Variante pro Ausgang unter `ergebnis/`. So enthalten die Linkkarten auf GitHub Pages die Kategorie, den Punktestand und das GuessFiesta-Logo, ohne Tipps zu verraten.

Bei Taler-Poker enthält die Vorschau die Runde des All-Ins und die absolute Abweichung oder einen Volltreffer. Artikelname, Preis und Tipp bleiben verborgen. Auch bei einer vollständigen Tagesübersicht mit Amethyst führt der Link über den Ergebnisdienst.

Der Fetch-Handler unter `worker/index.js` erzeugt die Linkkarten für Discord und Twitter/X. Das öffentliche PNG unter `/preview.png` zeigt die Flamme, die Tages-Serie und den Stand aller fünf Kategorien. Für alte Links ohne Serie bleibt das rot-grüne Raster erhalten. Bei mehr als 16 Versuchen zeigt das Bild die ersten 15 und den letzten Versuch. Die Ergebnisseite zeigt das vollständige Raster.

Nach Änderungen an `favicon.png` mit installiertem Playwright-Chromium einmal `node scripts/build-preview-brand.mjs` ausführen. Das Skript erzeugt `worker/preview-brand.js` mit dem Icon und dem Schriftzug. Für neue Link- und Bildadressen danach `shareCardRevision` in `src/result-link.js` erhöhen. Bereits verschickte Links zum Ergebnisdienst funktionieren weiterhin.

Nach Änderungen an Logo, Kategorie- oder Flammensymbolen mit `node scripts/build-day-card.mjs` die eingebetteten Grafiken in `worker/day-art.js` erneuern und `dayCardRevision` in `src/day-result.js` erhöhen.

Der Integrationstest `test/discord.e2e.js` liest den kopierten Discord-Link über die Zwischenablage aus. Er prüft die Bot-Antwort, das eingebettete PNG und die Weiterleitung beim Öffnen, sowohl für Taler-Poker allein als auch für alle Spiele zusammen aus jedem Reiter. Neue Kategorien müssen in der Navigation, in `gameCategories`, im Testspielstand und auf der Karte übereinstimmen.

Vor der Veröffentlichung einer PR-Vorschau oder der Hauptseite verlangt GitHub Actions einen gesetzten `RESULT_SHARE_ENDPOINT`. Mit `VERIFY_DISCORD_PREVIEW=true` ruft der Desktop-Test zusätzlich den öffentlichen Dienst für einen Einzel- und einen gemischten Link ab. Er vergleicht die dekodierten Bildpixel mit dem Worker aus dem geprüften Commit. So blockiert auch ein veralteter Ergebnisdienst die Veröffentlichung. Lokal lässt sich dieselbe Prüfung mit beiden Umgebungsvariablen und `npm run test:integration` ausführen.

Für dynamische Karten zuerst den aktualisierten Worker veröffentlichen. Danach die GitHub-Actions-Repositoryvariable `RESULT_SHARE_ENDPOINT` auf dessen HTTPS-Adresse setzen und die Seite neu bauen. Ohne Konfiguration öffnen die Links direkt die statischen Pages-Seiten mit allgemeinen Linkkarten. Bei neuen Links und v2 leitet der Worker Browser auf die zugehörige Ergebnisseite auf GitHub Pages weiter, damit sie den lokalen Spielstand prüfen kann. Der optionale Parameter `p` wählt dabei die PR-Vorschau. Bestehende v1-Karten und -Ergebnisse funktionieren weiterhin direkt beim Worker.
