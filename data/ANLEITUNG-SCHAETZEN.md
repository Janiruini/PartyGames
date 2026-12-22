# Schätzfragen für den Circa-Imposter

Alle bekommen dieselbe Schätzfrage und stellen an einem Drehrad eine Zahl ein. Nur der Imposter bekommt eine
ANDERE Frage (oder, in einer Variante, nur einen Hinweis). Dann liegen alle Zahlen offen, danach wird die richtige
Frage gezeigt, jeder verteidigt seine Zahl, und es wird abgestimmt. Zielgruppe: deutschsprachige Freunde, 16-35.

## Gute Schätzfragen
- Man weiß es nicht, hat aber sofort ein Bauchgefühl. Lustig, absurd, überraschend, sehr abwechslungsreich.
  "Wie viele Bienenstiche verträgt ...", "Wie viele Kilo Staub ...", "Wie viele Gäste ..." statt Schulbuchfragen.
- Ein Satz, höchstens etwa 140 Zeichen, lockeres Deutsch. Eindeutig, was gezählt wird und in welcher Einheit.
- Zeitlos, sonst Jahr in die Frage. Antwort ist immer eine GANZE Zahl >= 0, höchstens 10 Milliarden.

## Die Imposter-Frage ("imp")
- Anderes Thema oder anderer Gegenstand, aber GLEICHE Einheit und ähnliche Größenordnung, sodass die Zahl des
  Imposters auffallen KANN, aber nicht muss. Die Bauchschätzung sollte grob Faktor 1,5 bis 5 daneben liegen.
- Beispiel: q "Wie viele Zähne hat ein ausgewachsener Hund?" (42), imp "Wie viele Knochen hat eine Hand?" (27).
- Sie muss für sich genommen wie eine ganz normale Frage aussehen, der Imposter merkt nichts.

## Der Hinweis ("hint")
Für die andere Variante: 1-3 Wörter, die Thema oder Größenordnung nur andeuten (hier z. B. "Tierkörper").
Nicht die Frage verraten, aber auch nicht nutzlos sein.

## Richtigkeit
q/a und imp/impA müssen beide stimmen. Bei Zweifeln per Websuche prüfen oder weglassen. Keine Internet-Mythen.
Bei Rundungen "etwa" bzw. "ungefähr" in die Frage schreiben. Keine Dubletten.

## Dateiformat
UTF-8-JSON ohne BOM, ein Array, ein Eintrag pro Zeile: data/schaetzen/<id>.json
[{"q":"Frage?","a":42,"unit":"Zähne","imp":"Andere Frage?","impA":27,"hint":"Tierkörper","min":0,"max":100}]
- unit: kurz ("km/h", "Euro", "Stück"), leer "" bei Jahreszahlen. Gilt für q UND imp.
- min/max: Grenzen des Drehrads, rund, für beide Fragen passend. max etwa das 2,5- bis 10-Fache der größeren Antwort,
  ungleichmäßig gewählt, damit man daraus nichts ablesen kann. Prozent: 0-100. Jahreszahlen: z. B. min 1500, max 2026.
- Meinungsfragen ohne richtige Antwort: a und impA sind null.
