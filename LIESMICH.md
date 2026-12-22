# PartyGames

Partyspiele im Browser. Einer startet den Server am PC, alle anderen kommen per Link oder 4-stelligem Code dazu.

## Starten

- **Alle im selben WLAN:** Doppelklick auf `Starten (WLAN).bat`. Fragt Windows nach der Firewall, für private Netzwerke zulassen.
- **Von überall:** Doppelklick auf `Starten (Online).bat`. Nach ein paar Sekunden steht im Fenster und in der Lobby ein
  Link, der auf `trycloudflare.com` endet. Er gilt, bis du das Fenster schließt, und ist beim nächsten Start ein anderer.

Für die Online-Variante muss einmalig cloudflared installiert sein: `winget install Cloudflare.cloudflared`

Benötigt wird das .NET 11 SDK.

## Fragen ergänzen

`data/fragen/<kategorie>.json` öffnen und eine Zeile hinzufügen, dann neu starten:

    {"q": "Frage?", "a": "Kurze Antwort", "alt": ["andere Schreibweise"]}

`alt` sind andere Schreibweisen der echten Antwort. Wer sie oder die echte Antwort eintippt, muss umformulieren. Eine neue Kategorie braucht zusätzlich einen
Namen in `data/kategorien.json`. `werkzeug/fragen_pruefen.py` sucht Formatfehler und Dubletten.

Wörter für Imposter stehen in `data/woerter`, Schätzfragen für Circa-Imposter in `data/schaetzen`.
Fragen für Wer hat's geschrieben? und Begriffe für Gleicher Gedanke stehen in `data/zettel`.
Zeichen-Imposter nimmt dieselben Wörter wie Imposter.
Was gute Einträge ausmacht, steht in den beiden `data/ANLEITUNG-*.md`.

## Ein weiteres Spiel einbauen

1. `server/Spiele/MeinSpiel.cs`: Klasse, die `IPartySpiel` umsetzt.
2. In `SpieleRegal` (`server/IPartySpiel.cs`) mit einer ID eintragen.
3. `wwwroot/spiele/mein-spiel.js` mit `Kiste.spiele['mein-spiel'] = { name, satz, schritte, punkte, lobby, lobbyNeu, schirm }`
   anlegen, in `kiste.js` bei `reihenfolge` eintragen und in `index.html` einbinden.

Lobby, Partycode, Figuren, Wiederverbinden, Uhr und Siegerehrung sind schon da. `satz`, `schritte` und `punkte` sind die Kurzanleitung im Auswahlmenü.

## Dauerhaft online stellen

GitHub Pages reicht nicht, weil das Spiel einen laufenden Server braucht. Bei Render geht es so:

1. Auf https://render.com mit GitHub anmelden.
2. **New > Blueprint** wählen und dieses Repository verbinden. `render.yaml` und `Dockerfile` regeln den Rest.
3. Nach dem Bauen zeigt Render die feste Adresse an, die du verschicken kannst.

Räume liegen nur im Arbeitsspeicher: Bei einem Neustart des Servers sind laufende Runden weg.

## Wenn Windows das Spiel blockiert

Meldet das Fenster „Eine Anwendungssteuerungsrichtlinie hat diese Datei blockiert“, steckt Smart App Control dahinter:
Windows misstraut frisch gebauten, unsignierten Programmen. Die Online-Variante bei einem Hoster ist davon nicht betroffen.
