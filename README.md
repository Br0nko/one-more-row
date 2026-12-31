# One More Row

Rundenbasiertes Blockpuzzle für PC und Handy im Browser. **Spielen: https://br0nko.github.io/one-more-row/**

Kurzer Run mit drei Etappen zu je zwei Runden und Boss, Voller Run mit acht Etappen zu je drei Runden und Boss, nach dem Sieg auf Wunsch endlos weiter („Row After Row“), Shop, acht Bosse mit je drei Stufen, Freischaltungen und Sammlung. Der Feinschliff der Balance läuft noch.

HTML, CSS und JavaScript als ES-Module, ohne Framework und ohne Build-Schritt. Node.js (ab Version 22) wird nur für den lokalen Server und die Tests gebraucht.

## Lokal starten

```
node tools/serve.mjs
```

Dann die angezeigte Adresse öffnen, normalerweise <http://localhost:8080>. Ist der Port belegt, nimmt der Server den nächsten freien. Ein Doppelklick auf `index.html` reicht nicht, weil Browser ES-Module nur über einen Server laden.

**Auf dem Handy testen:** `node tools/serve.mjs --lan` starten und die angezeigte Adresse im selben WLAN öffnen. Windows fragt beim ersten Mal eventuell, ob Node.js im Netzwerk erreichbar sein darf.

**Bestimmten Run spielen:** `http://localhost:8080/?seed=123` legt den ersten Run fest, also Steinfolgen, Bosse und Angebote. Der Startwert steht am Ende des Runs. Gleiche Angebote gibt es nur bei gleichem Freischaltstand. Der laufende Run wird im Browser gespeichert.

**Freischaltungen mitnehmen:** In den Optionen steht unter „Sicherung“ ein Code, der sich auf einem anderen Gerät einlösen lässt.

**Statistik, Erfolge und Hinweise:** Rekorde, Combos, Spielzeit und Siege je Spielweise stehen im Hauptmenü unter „Statistik“, 20 Erfolge in der Sammlung. Sie bleiben in diesem Browser und sind nicht im Sicherungscode. Neue Spieler sehen im ersten Run kurze Hinweise, in den Optionen lassen sie sich abschalten oder neu starten.

**Fähigkeiten und Module ausprobieren:** `http://localhost:8080/?test` blendet im Startmenü das Testmenü ein: eine einzelne Runde mit frei gewähltem Deck, Modulen, Boss und Stufe.

**Musik anhören:** `http://localhost:8080/tools/musik.html` spielt beide Stücke ab; jede Spur lässt sich einzeln schalten.

## Testen

```
node --test
```

**Balance messen:** `node tools/bot.mjs runs` lässt einen Bot ganze Runs in mehreren Spielstilen spielen, `start` dasselbe ohne Freischaltungen, `full` den Vollen Run, `endless` spielt nach einem Sieg endlos weiter, `loot` vergleicht die Beute nach Bossen; `node tools/bot.mjs values` misst einzelne Effekte, `shapes` nur die Spezialformen. Die Zahlen taugen zum Vergleichen, nicht als Siegquote eines Menschen.

**Eigene Runs auswerten:** Das Spiel schreibt die letzten 30 Runs mit, nur im eigenen Browser. Im Testmenü (`?test`) lässt sich das Protokoll kopieren.

## Veröffentlichen

Das Spiel läuft über GitHub Pages aus dem Branch `main`. Jeder Push aktualisiert die Seite nach etwa einer Minute:

```
node tools/version.mjs
git add .
git commit -m "Was sich geändert hat"
git push
```

`tools/version.mjs` gibt jeder Datei eine Versionsnummer, damit Browser nach einer Veröffentlichung nicht alte und neue Dateien mischen, und zählt die Version hoch, die in den Optionen steht: 1.0.6 → 1.0.7, bei großen Änderungen mit `--gross` 1.0.6 → 1.1.0. Ein Test meldet, wenn die Nummern nicht mehr passen.

## Lizenzen

Schrift: [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans), SIL Open Font License 1.1, Text in `assets/fonts/OFL.txt`. Alle Grafiken und Klänge entstehen im Code, die Musik ist eigens für das Spiel geschrieben.
