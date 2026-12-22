"""Führt <kategorie>-1.json, -2.json ... zu <kategorie>.json zusammen und entfernt Dubletten über alle Kategorien.
Aufruf: uv run --no-project python werkzeug/fragen_zusammenfuehren.py"""
import json, re, sys, unicodedata, collections, pathlib
sys.stdout.reconfigure(encoding="utf-8")
wurzel = pathlib.Path(__file__).parent.parent
ordner = wurzel / "data" / "fragen"
raus = wurzel / "werkzeug" / "aussortiert.txt"   # Fragen, die von Hand gestrichen wurden (eine pro Zeile)
gestrichen = {z.strip() for z in raus.read_text("utf-8").splitlines() if z.strip()} if raus.exists() else set()
STOPP = set("welche welcher welches welchen welchem was wie wo wer wen womit wofur wovor wozu woraus woran wonach wodurch weshalb warum der die das den dem des ein eine einen einem einer eines ist sind war waren wurde wurden wird werden man in im an am auf aus bei mit von vom zu zum zur fur und oder als sich es er sie nicht hat haben hatte hatten kann konnte durch uber unter nach vor gibt heisst hiess bedeutet nennt nannte steht soll sollte ursprunglich fruher anfangs welt tier tiere land jahr jahre jahrhundert beruf farbe".split())
def norm(t):
    t = unicodedata.normalize("NFKD", t.lower().replace("ß", "ss"))
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", t).strip()
def woerter(t, n=5): return {w[:n] for w in norm(t).split() if w not in STOPP and len(w) > 2}
eintraege = []
for d in sorted(ordner.glob("*.json")):
    if "test" in d.stem: continue
    kat = re.sub(r"-\d+$", "", d.stem)
    for e in json.loads(d.read_text("utf-8")):
        q, a = " ".join(e["q"].split()), " ".join(e["a"].split())
        if q in gestrichen: continue
        a = a[0].upper() + a[1:]
        if a.endswith(".") and not re.search(r"(\b[IVX]+|\d|\b\w)\.$", a): a = a[:-1]
        alt = [x.strip() for x in e.get("alt") or [] if x.strip() and norm(x) != norm(a)]
        eintraege.append(dict(kat=kat, q=q, a=a, alt=alt, w=woerter(q), aw=set().union(*(woerter(x) for x in [a, *alt])), an={norm(x) for x in [a, *alt]}))
anzahl = collections.Counter(e["kat"] for e in eintraege)
weg = []
def doppelt(x, y):
    g = len(x["w"] & y["w"]); k = min(len(x["w"]), len(y["w"])) or 1
    if x["w"] == y["w"] and x["w"] and norm(x["q"]) == norm(y["q"]): return True
    if not (x["an"] & y["an"] or x["aw"] & y["aw"]): return False
    return g >= 3 or g >= 2 and g / k >= .33 or g >= 1 and k <= 2 and g / k >= .5
for i, x in enumerate(eintraege):
    for y in eintraege[i + 1:]:
        if x.get("weg"): break
        if y.get("weg") or not doppelt(x, y): continue
        opfer, bleibt = (x, y) if anzahl[x["kat"]] > anzahl[y["kat"]] else (y, x)
        opfer["weg"] = True; anzahl[opfer["kat"]] -= 1
        bleibt["alt"] += [z for z in [opfer["a"]] if norm(z) not in bleibt["an"]] if len(x["an"] & y["an"]) else []
        weg.append((opfer, bleibt))
if "--zeigen" in sys.argv:
    for o, b in weg: print(f"{o['kat']}: {o['q']} [{o['a']}]\n    = {b['kat']}: {b['q']} [{b['a']}]")
else:
    neu = collections.defaultdict(list)
    for e in eintraege:
        if not e.get("weg"): neu[e["kat"]].append({"q": e["q"], "a": e["a"], "alt": e["alt"]})
    for d in ordner.glob("*.json"): d.unlink()
    for kat, liste in neu.items():
        (ordner / f"{kat}.json").write_text("[\n" + ",\n".join(json.dumps(e, ensure_ascii=False) for e in liste) + "\n]\n", "utf-8")
print(f"{len(eintraege)} gelesen, {len(weg)} Dubletten, {len(eintraege)-len(weg)} übrig:", dict(anzahl))
