# Fragen für das Bluff-Quiz

Spielprinzip: Alle Spieler bekommen dieselbe Frage und tippen eine erfundene oder echte Antwort.
Danach stehen alle Spielerantworten gemischt mit der echten Antwort da, und jeder wählt die aus,
die er für echt hält. Wer andere täuscht, bekommt Punkte. Zielgruppe: Freundesgruppe, deutschsprachig.

## Was eine gute Frage ausmacht
- Die meisten kennen die Antwort NICHT, können sich aber sofort etwas Glaubwürdiges ausdenken.
- Die echte Antwort ist überraschend, absurd oder witzig, klingt also selbst wie erfunden.
- Kein Schulwissen, das jeder weiß (nicht: "Hauptstadt von Frankreich?").
- Großer Antwortrahmen: 20 Leute müssen 20 verschiedene glaubwürdige Antworten finden. Also keine Fragen nach
  Farbe, Himmelsrichtung, Monat, Kontinent, Organ, Metall und Ähnlichem.
- Genau eine richtige Antwort. Die Frage lenkt klar auf die Art der Antwort (Tier, Gegenstand, Zahl, Ort ...).
- Die Antwort darf nicht in der Frage stecken. Keine Ja/Nein-Fragen. Höchstens 15 % Zahlenfragen.
- Frage: ein Satz, höchstens etwa 140 Zeichen. Abwechslungsreiche Satzanfänge und Themen.
- Antwort: so kurz wie möglich, 1-3 Wörter ideal, höchstens 5. Ohne Erklärung, ohne Klammern, ohne Punkt am Ende.
  Bei "Welcher Fisch ...?" steht dort nur der Name des Fisches.
- Zeitlos: nichts, was sich bald ändert ("aktueller Rekord"). Sonst Jahr in die Frage schreiben.
- Echte Umlaute und ß. Natürliches, lockeres Deutsch, duzen.
- Nichts Menschenverachtendes, nichts Intimes oder Rufschädigendes über reale Personen.

## Richtigkeit geht vor Menge
Nur Fakten, bei denen du dir sicher bist. Bekannte Internet-Mythen weglassen (z. B. erfundene "kuriose Gesetze").
Bei Zweifeln per Websuche prüfen oder weglassen. Keine Dubletten, auch nicht umformuliert.

## Dateiformat
UTF-8-JSON, ein Array: [{"q":"Frage?","a":"Antwort","alt":["andere Schreibweise oder Synonym"]}]
"alt" enthält nur echte Synonyme/Schreibweisen derselben Antwort und darf [] sein.
Schreibe in Teilen (z. B. 60 Fragen pro Datei: <kategorie>-1.json, <kategorie>-2.json).
