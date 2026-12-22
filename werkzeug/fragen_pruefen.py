"""Prüft alle Fragen in data/fragen. Aufruf: uv run --no-project python werkzeug/fragen_pruefen.py [--paare]"""
import json, re, sys, unicodedata, collections, pathlib
sys.stdout.reconfigure(encoding="utf-8")
ordner = pathlib.Path(__file__).parent.parent / "data" / "fragen"
def norm(t):
    t = t.lower().replace("ß", "ss")
    for a, b in ("äa", "öo", "üu"): t = t.replace(a, b)
    return re.sub(r"[^a-z0-9 ]", " ", unicodedata.normalize("NFKD", t))
STOPP = set("welche welcher welches welchen welchem was wie wo wer womit wofur wovor wozu woraus woran der die das den dem des ein eine einen einem einer eines ist sind war waren wurde wurden wird werden man in im an am auf aus bei mit von vom zu zum zur fur und oder als sich es er sie nicht hat haben hatte kann durch uber unter nach vor gibt heisst heissen hiess bedeutet nennt nannte".split())
alle, fehler, zahl = [], [], collections.Counter()
for d in sorted(ordner.glob("*.json")):
    if "test" in d.stem: continue
    kat = re.sub(r"-\d+$", "", d.stem)
    for e in json.loads(d.read_text("utf-8")):
        q, a = e["q"].strip(), e["a"].strip()
        zahl[kat] += 1
        if len(a.split()) > 5: fehler.append(("Antwort > 5 Wörter", kat, q, a))
        if len(a) > 50: fehler.append(("Antwort > 50 Zeichen", kat, q, a))
        if len(q) > 150: fehler.append(("Frage lang", kat, q, a))
        if not q.endswith("?"): fehler.append(("kein Fragezeichen", kat, q, a))
        if a[-1] in ".!" or "(" in a: fehler.append(("Zeichen in Antwort", kat, q, a))
        if len(norm(a).strip()) > 3 and norm(a).strip() in norm(q): fehler.append(("Antwort in Frage", kat, q, a))
        if re.search(r"\b(ae|oe|ue)|fuer|ueber|koenn|moeg|groess", q.lower()): fehler.append(("Umlaut?", kat, q, a))
        if not isinstance(e.get("alt", []), list): fehler.append(("alt", kat, q, a))
        w = {x[:6] for x in norm(q).split() if x not in STOPP and len(x) > 2}
        alle.append((kat, d.name, q, a, w, {norm(x).replace(" ", "") for x in [a, *e.get("alt", [])]}))
print(sum(zahl.values()), "Fragen", dict(zahl))
for f in fehler: print("!", *f, sep=" | ")
print("--- mögliche Dubletten")
for i, x in enumerate(alle):
    for y in alle[i+1:]:
        gleich = len(x[4] & y[4]); klein = min(len(x[4]), len(y[4])) or 1
        if (x[5] & y[5] and gleich >= 2 and gleich / klein >= .3) or gleich / klein >= .75 and gleich >= 3:
            print(f"{x[1]}: {x[2]} [{x[3]}]\n   {y[1]}: {y[2]} [{y[3]}]")
