using System.Text.Json;

namespace Krawallkiste;

/// <summary>
/// Reihum nennt jeder ein Wort zur Kategorie. Wer etwas nennt, das schon da war, oder zu lange braucht, fliegt raus.
/// Ablauf: Auswahl (einer bestimmt die Kategorie) -> Spielen -> Aufloesung -> ... -> Ende
/// </summary>
public class SchonGesagt : IPartySpiel
{
    private enum Phase { Lobby, Auswahl, Spielen, Aufloesung, Ende }

    private const int MaxKategorie = 60, MaxWort = 40, AnzahlVorschlaege = 4, SekundenAuswahl = 60;
    private const int PunkteUeberlebt = 50, PunkteSieg = 100;
    /// <summary>So viele der letzten Wörter sind immer zu sehen und lassen sich anzweifeln.</summary>
    private const int Zuletzt = 2;

    private record Wort(int Nr, string Text, string Von);
    /// <summary>Grund: doppelt, zeit, passt, zweifel oder weg. Zuerst = wer das doppelte Wort schon hatte.</summary>
    private record Raus(string Id, string Grund, string? Wort, string? Zuerst);

    public string Id => "schon-gesagt";
    public int MinSpieler => 2;
    public bool Laeuft => _phase != Phase.Lobby;
    public bool Vorbei => _phase == Phase.Ende;

    // Einstellungen
    private int _runden = 3;
    /// <summary>Sekunden pro Zug. 0 schaltet alle Zeitlimits ab.</summary>
    private int _sekunden = 20;
    private bool _sichtbar;
    private HashSet<string> _kategorien = [.. Zettelkasten.Aufzaehlen.Select(k => k.Id)];

    // Laufende Partie
    private Phase _phase = Phase.Lobby;
    private int _partie, _runde, _zug;
    private string _waehler = "", _amZug = "", _thema = "";
    /// <summary>Alle Spieler in Zugreihenfolge. Wer später kommt, sitzt am Ende.</summary>
    private readonly List<string> _folge = [];
    private readonly HashSet<string> _lebend = [];
    private readonly List<Wort> _woerter = [];
    private readonly List<Raus> _raus = [];
    private readonly Dictionary<int, HashSet<string>> _zweifel = [];
    private readonly Dictionary<string, int> _gewinn = [];
    private List<Zettel> _vorschlaege = [];
    private bool _tippt;
    private DateTime? _bis;

    public void Einstellen(JsonElement d)
    {
        if (Zahl(d, "runden") is { } r) _runden = Math.Clamp(r, 1, 20);
        if (Zahl(d, "sekunden") is { } s) _sekunden = s <= 0 ? 0 : Math.Clamp(s, 5, 120);
        if (Zahl(d, "sichtbar") is { } v) _sichtbar = v != 0;
        if (d.TryGetProperty("kategorien", out var k) && k.ValueKind == JsonValueKind.Array)
            _kategorien = [.. k.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!)
                .Where(id => Zettelkasten.Aufzaehlen.Any(x => x.Id == id))];
    }

    public string? Start(Raum raum)
    {
        var alle = raum.Spieler.Where(s => !s.Gegangen).Select(s => s.Id).ToArray();
        Random.Shared.Shuffle(alle);
        _folge.Clear();
        _folge.AddRange(alle);
        _waehler = _folge[^1];
        _partie++;
        _runde = 0;
        AuswahlStarten(raum);
        return null;
    }

    public void Beenden() => _phase = Phase.Lobby;

    /// <summary>Neue schauen erst zu und spielen ab der nächsten Kategorie mit.</summary>
    public void SpielerDazu(Spieler s)
    {
        if (!_folge.Contains(s.Id)) _folge.Add(s.Id);
    }

    private static bool IstDa(Raum raum, string id) => raum.Finde(id) is { Da: true };

    /// <summary>Der Nächste nach diesem Spieler, für den die Bedingung gilt. Er selbst kommt als Letzter infrage.</summary>
    private string? Naechster(string nach, Func<string, bool> passt)
    {
        var start = _folge.IndexOf(nach);
        return Enumerable.Range(1, _folge.Count).Select(i => _folge[(start + i) % _folge.Count]).FirstOrDefault(passt);
    }

    private void Uhr(int sekunden) => _bis = _sekunden == 0 ? null : DateTime.UtcNow.AddSeconds(sekunden);

    private void AuswahlStarten(Raum raum)
    {
        _runde++;
        _lebend.Clear(); _woerter.Clear(); _raus.Clear(); _zweifel.Clear(); _gewinn.Clear();
        _phase = Phase.Auswahl;
        WaehlerBestimmen(raum);
    }

    private void WaehlerBestimmen(Raum raum)
    {
        _waehler = Naechster(_waehler, id => IstDa(raum, id)) ?? _waehler;
        _tippt = false;
        VorschlaegeZiehen(raum);
        Uhr(SekundenAuswahl);
    }

    private void VorschlaegeZiehen(Raum raum) =>
        _vorschlaege = Ziehen(raum, Zettelkasten.Aufzaehlen.Where(k => _kategorien.Contains(k.Id)), AnzahlVorschlaege);

    private List<Zettel> Ziehen(Raum raum, IEnumerable<ZettelKategorie> aus, int anzahl)
    {
        var gezogen = ImposterKiste.Ziehen(anzahl, aus.Select(k => k.Zettel), Schluessel, raum.GespielteFragen);
        foreach (var z in gezogen) raum.GespielteFragen.Add(Schluessel(z));
        return gezogen;
    }

    private string Schluessel(Zettel z) => Id + ":" + z.Text;

    private bool SpielenStarten(Raum raum, string thema)
    {
        var da = _folge.Where(id => IstDa(raum, id)).ToArray();
        if (da.Length < 2) return false;
        _thema = thema;
        _lebend.UnionWith(da);
        _phase = Phase.Spielen;
        // Wer die Kategorie ausgesucht hat, ist als Letzter dran.
        _amZug = _waehler;
        ZugWeiter(5); // beim ersten Zug muss man die Kategorie erst lesen
        return true;
    }

    private void ZugWeiter(int extra = 0)
    {
        _amZug = Naechster(_amZug, _lebend.Contains)!;
        _zug++;
        _tippt = false;
        Uhr(_sekunden + extra);
    }

    private void Rauswerfen(Raum raum, string id, string grund, string? wort = null, string? zuerst = null)
    {
        if (!_lebend.Remove(id)) return;
        _raus.Add(new(id, grund, wort, zuerst));
        foreach (var l in _lebend) Gutschreiben(raum, l, PunkteUeberlebt);
        if (_lebend.Count == 1)
        {
            Gutschreiben(raum, _lebend.First(), PunkteSieg);
            _phase = Phase.Aufloesung;
            _bis = null;
        }
        else if (id == _amZug) ZugWeiter();
    }

    private void Gutschreiben(Raum raum, string id, int punkte)
    {
        if (raum.Finde(id) is not { } s) return;
        s.Punkte += punkte;
        _gewinn[id] = _gewinn.GetValueOrDefault(id) + punkte;
    }

    /// <summary>Groß/klein, Umlaute, Leerzeichen und Artikel sind egal. Plus und Raute nicht, sonst wäre C++ dasselbe wie C.</summary>
    private static string Vergleich(string text) =>
        GlattGelogen.Vergleichbar(text) + string.Concat(text.Where(c => c is '+' or '#'));

    public bool Nachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        var dran = von.Id == (_phase == Phase.Auswahl ? _waehler : _amZug);
        switch (_phase, typ)
        {
            case (Phase.Auswahl or Phase.Spielen, "tippt") when dran:
                var an = d.TryGetProperty("an", out var a) && a.ValueKind == JsonValueKind.True;
                if (an == _tippt) return false;
                _tippt = an;
                return true;

            case (Phase.Auswahl, "mischen") when dran:
                VorschlaegeZiehen(raum);
                return true;

            case (Phase.Auswahl, "thema") when dran:
                var thema = Text(d, MaxKategorie);
                if (GlattGelogen.Vergleichbar(thema).Length == 0) { Raum.Fehler(von, "Da fehlt noch die Kategorie."); return false; }
                if (SpielenStarten(raum, thema)) return true;
                Raum.Fehler(von, "Allein geht das nicht. Warte, bis noch jemand da ist.");
                return false;

            // Die Zugnummer verhindert, dass ein verspäteter oder doppelter Tipp im falschen Zug landet.
            case (Phase.Spielen, "wort") when dran && Zahl(d, "zug") == _zug:
                var wort = Text(d, MaxWort);
                if (GlattGelogen.Vergleichbar(wort).Length == 0) { Raum.Fehler(von, "Da fehlt noch dein Wort."); return false; }
                if (_woerter.FirstOrDefault(w => Vergleich(w.Text) == Vergleich(wort)) is { } alt)
                    Rauswerfen(raum, von.Id, "doppelt", wort, alt.Von);
                else
                {
                    _woerter.Add(new(_woerter.Count, wort, von.Id));
                    ZugWeiter();
                }
                return true;

            case (Phase.Spielen, "passen") when dran && Zahl(d, "zug") == _zug:
                Rauswerfen(raum, von.Id, "passt");
                return true;

            case (Phase.Spielen, "zweifeln") when Zahl(d, "nr") is { } nr && nr >= 0 && nr < _woerter.Count && nr >= _woerter.Count - Zuletzt:
                var w = _woerter[nr];
                if (w.Von == von.Id || !_lebend.Contains(w.Von)) return false;
                if (!_zweifel.TryGetValue(nr, out var stimmen)) _zweifel[nr] = stimmen = [];
                if (!stimmen.Remove(von.Id)) stimmen.Add(von.Id);
                if (stimmen.Count(id => IstDa(raum, id)) >= Noetig(raum, w)) Rauswerfen(raum, w.Von, "zweifel", w.Text);
                return true;

            case (Phase.Aufloesung, "weiter") when von.Id == raum.HostId && Zahl(d, "runde") == _runde:
                if (_runde < _runden) AuswahlStarten(raum); else _phase = Phase.Ende;
                return true;
        }
        return false;
    }

    /// <summary>Mehr als die Hälfte der anderen muss zweifeln. Auch wer schon raus ist, stimmt mit.</summary>
    private static int Noetig(Raum raum, Wort w) => raum.Spieler.Count(s => s.Da && s.Id != w.Von) / 2 + 1;

    public bool Tick(Raum raum)
    {
        // Ist gerade niemand verbunden, bleibt das Spiel stehen statt durchzulaufen.
        if (_phase is not (Phase.Auswahl or Phase.Spielen) || !raum.Spieler.Any(s => s.Da)) return false;
        // Etwas Luft: die Handys schicken bei 0 noch ab, was gerade im Feld steht.
        var um = _bis is { } bis && DateTime.UtcNow > bis.AddSeconds(1.5);

        if (_phase == Phase.Auswahl)
        {
            if (!IstDa(raum, _waehler)) { WaehlerBestimmen(raum); return true; }
            return um && SpielenStarten(raum, (_vorschlaege.FirstOrDefault() ?? Ziehen(raum, Zettelkasten.Aufzaehlen, 1).FirstOrDefault())?.Text ?? "Tiere");
        }

        var weg = _lebend.Where(id => !IstDa(raum, id)).ToArray();
        foreach (var id in weg)
            if (_phase == Phase.Spielen) Rauswerfen(raum, id, "weg");
        if (weg.Length > 0) return true;
        if (um) Rauswerfen(raum, _amZug, "zeit");
        return um;
    }

    public object Ansicht(Raum raum, Spieler fuer)
    {
        var v = new Dictionary<string, object?> { ["phase"] = _phase.ToString().ToLowerInvariant() };
        if (_phase is Phase.Lobby or Phase.Ende)
        {
            v["einstellungen"] = new { runden = _runden, sekunden = _sekunden, sichtbar = _sichtbar ? 1 : 0, kategorien = _kategorien };
            v["kategorien"] = Zettelkasten.Aufzaehlen.Select(k => new { k.Id, k.Name, anzahl = k.Zettel.Length });
            return v;
        }
        v["partie"] = _partie;
        v["runde"] = _runde;
        v["runden"] = _runden;
        v["waehler"] = _waehler;
        v["tippt"] = _tippt;
        v["restMs"] = _bis is { } b ? Math.Max(0, (int)(b - DateTime.UtcNow).TotalMilliseconds) : null;
        if (_phase == Phase.Auswahl)
        {
            v["maxLaenge"] = MaxKategorie;
            if (fuer.Id == _waehler) v["vorschlaege"] = _vorschlaege.Select(z => z.Text);
            return v;
        }
        v["thema"] = _thema;
        v["raus"] = _raus;
        v["anzahl"] = _woerter.Count;
        // Versteckte Wörter gehen gar nicht erst raus, sonst könnte man im Browser nachsehen.
        var alle = _sichtbar || _phase == Phase.Aufloesung;
        v["woerter"] = (alle ? _woerter : _woerter.TakeLast(Zuletzt)).Select(w => new { w.Nr, w.Text, w.Von });
        if (_phase == Phase.Spielen)
        {
            v["maxLaenge"] = MaxWort;
            v["sichtbar"] = _sichtbar;
            v["zug"] = _zug;
            v["amZug"] = _amZug;
            v["folge"] = _folge.Where(id => _lebend.Contains(id) || _raus.Any(r => r.Id == id));
            v["lebend"] = _lebend;
            v["zweifel"] = _woerter.TakeLast(Zuletzt).Where(w => w.Von != fuer.Id && _lebend.Contains(w.Von)).Select(w => new
            {
                w.Nr,
                stimmen = _zweifel.TryGetValue(w.Nr, out var z) ? z.Count(id => IstDa(raum, id)) : 0,
                noetig = Noetig(raum, w),
                meins = z?.Contains(fuer.Id) ?? false,
            });
        }
        else
        {
            v["sieger"] = _lebend.First();
            v["gewinn"] = _gewinn;
            v["letzte"] = _runde >= _runden;
        }
        return v;
    }

    private static string Text(JsonElement d, int max) =>
        Raum.Saeubern(d.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : "", max);

    private static int? Zahl(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.Number && x.TryGetInt32(out var n) ? n : null;
}
