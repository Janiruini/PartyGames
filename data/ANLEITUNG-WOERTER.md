# Wörter für das Imposter-Spiel

Alle Spieler sehen dasselbe geheime Wort, nur der Imposter nicht. Er sieht höchstens ein Hilfswort.
Reihum sagt jeder EIN Wort, das zum Geheimwort passt. Danach stimmen alle ab, wer der Imposter ist.
Zielgruppe: deutschsprachige Freundesgruppe, etwa 16-35.

## Gute Geheimwörter
- Fast jeder in der Runde kennt sie und kann spontan mindestens fünf Dinge dazu sagen.
- Konkret, bunt, gern witzig oder überraschend. Mischung aus Klassikern und kreativen Sachen
  (nicht nur "Hund, Katze, Maus", sondern auch "Nacktmull", "Einkaufswagen mit kaputtem Rad").
- Ein Begriff, 1-4 Wörter. Keine Beinahe-Dubletten in einer Kategorie.
- Reale Personen: nur sehr bekannte, nur über ihr öffentliches Wirken. Nichts Herabsetzendes.

## Gute Hilfswörter (das Wichtigste!)
Das Hilfswort soll dem Imposter gerade so viel geben, dass er mitreden kann, ohne das Wort zu kennen.
- Es ist eine Assoziation um eine Ecke: Stimmung, Ort, Situation, Eigenschaft, Nebensache.
- Es passt auf mindestens 5-10 andere Begriffe derselben Kategorie.
- ZU LEICHT: Synonym, Oberbegriff, der nur eins zulässt, Wortteil oder das Erste, was jedem einfällt.
  Pizza -> "Italien", Messi -> "Argentinien", Titanic -> "Eisberg".
- ZU SCHWER: so allgemein oder weit hergeholt, dass es nichts bringt. Pizza -> "Ding", Messi -> "Mensch".
- GUT: Pizza -> "Karton" oder "Streit"; Messi -> "Linksfuß" oder "schüchtern"; Titanic -> "Orchester" oder "Tür";
  Pinguin -> "Anzug"; Zahnarzt -> "Wartezimmer"; IKEA -> "Beziehungstest".
- Das Hilfswort allein als Kategorie "Fußballer" o. Ä. ist verboten, die Kategorie kennt der Imposter evtl. schon.
- Ein Wort, höchstens zwei. Zu jedem Geheimwort ZWEI verschiedene, etwa gleich schwere Hilfswörter.
- Kein Hilfswort öfter als dreimal pro Kategorie benutzen.

## Dateiformat
UTF-8-JSON ohne BOM, eine Datei pro Kategorie: data/woerter/<id>.json
{"id":"essen","name":"Essen & Trinken","icon":"🍕","words":[{"w":"Döner","h":["Nachtschicht","Alufolie"]}]}
Ein Eintrag pro Zeile. Echte Umlaute und ß. Fakten müssen stimmen.
Ziel: mindestens 50 Wörter je Kategorie, gern mehr, solange die Qualität hält.
Lies am Ende jede Datei noch einmal kritisch durch und ersetze zu leichte und zu schwere Hilfswörter.
