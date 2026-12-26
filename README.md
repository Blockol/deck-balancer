# Deck Balancer

Website für ausgeglichene Yu-Gi-Oh!-Duelle: Decks bauen, echte Decks finden und vor dem Spiel vergleichen.
Ein **Regelcode** (z. B. `DUELL-2SA-HZ0E`) enthält alle Einstellungen. Wer denselben Code nutzt, baut und findet Decks nach denselben Regeln.

- `docs/` ist die Website (GitHub Pages, kein Server nötig)
- `docs/engine.js` enthält Regelcode, Bewertung, Deckbau sowie Import und Export (YDKE, Omega, YDK, Namensliste)
- `docs/live.js` ist die Live-Decksuche
- Schwerpunkte wie „auf Ausrüstungszauber ausgelegt“ (`KINDS` in `docs/engine.js`): Vorbilder aus echten Decks, dazu passende Karten laut Kartentext (`txr`, `txa`, `aid`, `special` in `cards.json`)
- `docs/ai.js` ist die freiwillige KI-Hilfe, die ein fertiges Deck verfeinert: Anfrage für ChatGPT oder Gemini, Antwort einlesen
- `extension/` ist die Browser-Erweiterung dazu. Sie trägt die Anfrage ein und bringt die kopierte Antwort zurück. Senden und Kopieren bleibt beim Menschen, weil OpenAI das automatische Auslesen von Antworten verbietet. Vor jedem Hochladen `python tools/stamp.py` ausführen: packt die Erweiterung und vergibt eine Versionsnummer, damit Browser keinen alten Code behalten
- `docs/plans.js` enthält Ziele („kein Kampfschaden“) und Siegpläne für Karten wie True Exodia, die nur auf eine bestimmte Art gewinnen
- `docs/wish.js` versteht Wünsche wie „Deck von Kaiba mit Spiegelkraft und mehr Zauberkarten“
- `docs/account.js` und `worker/account.js` sind die Accounts (Benutzername und Passwort). Sie halten gespeicherte Decks und Regelcodes auf allen Geräten gleich. Daten liegen in der Cloudflare-Datenbank D1 `deck-balancer`, Tabellen in `worker/schema.sql`. Das Passwort wird im Browser umgerechnet und kommt nie beim Server an, vergessene Passwörter lassen sich deshalb nicht zurücksetzen
- `worker/` ist der Vermittler bei Cloudflare, der die Suche an YGOPRODeck, MasterDuelMeta und YugiohMeta weiterleitet. Hochladen: im Ordner `worker` `npx wrangler deploy`
- `tools/` holt und berechnet Kartendaten und eine kleine Sammlung Beispieldecks, aus der der Deckbau-Assistent lernt

## Bewertung

- **Komplexität (1–5):** Textlänge, Zahl der Effekte, Reaktionen im gegnerischen Zug
- **Stärke (0–10):** Genesys-Punkte, Häufigkeit in Turnierdecks, Effektarten (Suchen, Beschwören, Annullieren …), Erscheinungsjahr

Beide Werte sind Schätzungen und werden an den gesammelten Decks geeicht.

## Daten aktualisieren

`Daten aktualisieren.bat` starten (Python mit `pillow` nötig), danach committen und pushen.
Die Skripte fragen YGOPRODeck absichtlich langsam ab und halten Sperrzeiten ein.

Kartendaten und Bilder: [YGOPRODeck](https://ygoprodeck.com). Decks: YGOPRODeck, [MasterDuelMeta](https://www.masterduelmeta.com), [YugiohMeta](https://www.yugiohmeta.com). Inoffizielles Fanprojekt ohne Verbindung zu Konami.

Schriften: Michroma, Electrolize und Saira (SIL Open Font License), lokal in `docs/fonts/`.
