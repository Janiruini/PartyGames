using System.Text.Json;
using System.Text.RegularExpressions;

namespace Krawallkiste;

/// <summary>
/// Alle außer einem kennen eine Zahl von 1 bis 10. Der Rater stellt Fragen, die anderen antworten so,
/// dass ihre Antwort auf der Skala genau zur Zahl passt.
/// Ablauf: (Fragen -> Antworten) bis zu FragenMax mal -> Raten -> Aufloesung -> nächster Rater ... -> Ende
/// </summary>
public partial class Geheimzahl : IPartySpiel
{
    private enum Phase { Lobby, Fragen, Antworten, Raten, Aufloesung, Ende }

    private const int MaxFrage = 90, MaxAntwort = 40, AnzahlVorschlaege = 3, PunkteJeGesparterFrage = 50;
    // Index = Abstand zwischen Tipp und Zahl, weiter daneben gibt nichts.
    private static readonly int[] PunkteRater = [300, 150, 50];
    private static readonly int[] PunkteHelfer = [100, 50, 0];

    private record Gestellt(string Text, Dictionary<string, string> Antworten);

    public string Id => "geheimzahl";
    public int MinSpieler => 2;
    public bool Laeuft => _phase != Phase.Lobby;
    public bool Vorbei => _phase == Phase.Ende;

    // Einstellungen
    /// <summary>So oft ist jeder mit Raten dran.</summary>
    private int _durchgaenge = 1;
    private int _fragenMax = 3;
    /// <summary>Sekunden pro Schritt. 0 schaltet alle Zeitlimits ab.</summary>
    private int _sekunden = 60;
    private HashSet<string> _kategorien = [.. Zettelkasten.Skalen.Select(k => k.Id)];

    // Laufende Partie
    private Phase _phase = Phase.Lobby;
    private int _partie, _runde, _zahl;
    private string _rater = "";
    /// <summary>Wer noch raten darf, in dieser Reihenfolge.</summary>
    private readonly List<string> _reihe = [];
    private readonly Dictionary<string, int> _warDran = [];
    private readonly List<Gestellt> _fragen = [];
    private List<Zettel> _vorschlaege = [];
    private readonly HashSet<string> _dabei = [], _fertig = [], _tippt = [];
    private readonly Dictionary<string, int> _gewinn = [];
    private int? _tipp;
    private bool _ausgefallen;
    private DateTime? _bis;

    public void Einstellen(JsonElement d)
    {
        if (Zahl(d, "durchgaenge") is { } r) _durchgaenge = Math.Clamp(r, 1, 5);
        if (Zahl(d, "fragenMax") is { } f) _fragenMax = Math.Clamp(f, 1, 8);
        if (Zahl(d, "sekunden") is { } s) _sekunden = s <= 0 ? 0 : Math.Clamp(s, 15, 300);
        if (d.TryGetProperty("kategorien", out var k) && k.ValueKind == JsonValueKind.Array)
            _kategorien = [.. k.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!)
                .Where(id => Zettelkasten.Skalen.Any(x => x.Id == id))];
    }

    public string? Start(Raum raum)
    {
        var alle = raum.Spieler.Where(s => !s.Gegangen).Select(s => s.Id).ToArray();
        Random.Shared.Shuffle(alle);
        _reihe.Clear();
        for (var i = 0; i < _durchgaenge; i++) _reihe.AddRange(alle);
        _warDran.Clear();
        _partie++;
        _runde = 0;
        NaechsteRunde(raum);
        return null;
    }

    public void Beenden() => _phase = Phase.Lobby;

    public void SpielerDazu(Spieler s)
    {
        if (_phase == Phase.Ende) return;
        if (_phase == Phase.Antworten && s.Id != _rater) _dabei.Add(s.Id);
        // Wer schon oft genug geraten hat, bekommt durch Raus und wieder Rein keine Extrarunde.
        if (!_reihe.Contains(s.Id) && _warDran.GetValueOrDefault(s.Id) < _durchgaenge) _reihe.Add(s.Id);
    }

    private static bool IstDa(Raum raum, string id) => raum.Finde(id) is { Da: true };

    private void NaechsteRunde(Raum raum)
    {
        // Wer gerade kurz weg ist, behält seinen Platz in der Reihe und kommt später dran.
        var i = _reihe.FindIndex(id => IstDa(raum, id));
        if (i < 0) { PhaseSetzen(Phase.Ende); return; }
        _rater = _reihe[i];
        _reihe.RemoveAt(i);
        _warDran[_rater] = _warDran.GetValueOrDefault(_rater) + 1;
        _runde++;
        _zahl = Random.Shared.Next(1, 11);
        _tipp = null;
        _ausgefallen = false;
        _fragen.Clear();
        _gewinn.Clear();
        FrageAbwarten(raum);
    }

    private void PhaseSetzen(Phase phase)
    {
        _phase = phase;
        _fertig.Clear();
        _tippt.Clear();
        _bis = _sekunden == 0 || phase is Phase.Aufloesung or Phase.Ende ? null : DateTime.UtcNow.AddSeconds(_sekunden);
    }

    private void FrageAbwarten(Raum raum)
    {
        VorschlaegeZiehen(raum);
        PhaseSetzen(Phase.Fragen);
    }

    private void VorschlaegeZiehen(Raum raum) =>
        _vorschlaege = Ziehen(raum, Zettelkasten.Skalen.Where(k => _kategorien.Contains(k.Id)), AnzahlVorschlaege);

    private List<Zettel> Ziehen(Raum raum, IEnumerable<ZettelKategorie> aus, int anzahl)
    {
        var gezogen = ImposterKiste.Ziehen(anzahl, aus.Select(k => k.Zettel), Schluessel, raum.GespielteFragen);
        foreach (var z in gezogen) raum.GespielteFragen.Add(Schluessel(z));
        return gezogen;
    }

    private string Schluessel(Zettel z) => Id + ":" + z.Text;

    private void FrageStellen(Raum raum, string text)
    {
        _fragen.Add(new(text, []));
        _dabei.Clear();
        foreach (var s in raum.Spieler.Where(s => !s.Gegangen && s.Id != _rater)) _dabei.Add(s.Id);
        PhaseSetzen(Phase.Antworten);
    }

    public bool Nachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        var rater = von.Id == _rater;
        switch (_phase, typ)
        {
            case (Phase.Fragen, "tippt") when rater:
            case (Phase.Antworten, "tippt") when _dabei.Contains(von.Id) && !_fertig.Contains(von.Id):
                var an = d.TryGetProperty("an", out var a) && a.ValueKind == JsonValueKind.True;
                return an ? _tippt.Add(von.Id) : _tippt.Remove(von.Id);

            case (Phase.Fragen, "mischen") when rater:
                VorschlaegeZiehen(raum);
                return true;

            case (Phase.Fragen, "frage") when rater:
                var frage = Text(d, MaxFrage);
                if (GlattGelogen.Vergleichbar(frage).Length == 0) { Raum.Fehler(von, "Da fehlt noch deine Frage."); return false; }
                FrageStellen(raum, frage);
                return true;

            case (Phase.Fragen, "festlegen") when rater && _fragen.Count > 0:
                PhaseSetzen(Phase.Raten);
                return true;

            case (Phase.Antworten, "antwort") when _dabei.Contains(von.Id):
                var antwort = Text(d, MaxAntwort);
                if (GlattGelogen.Vergleichbar(antwort).Length == 0) { Raum.Fehler(von, "Da fehlt noch deine Antwort."); return false; }
                if (Zahlen().IsMatch(antwort)) { Raum.Fehler(von, "Zahlen von 1 bis 10 sind tabu, das wäre zu leicht."); return false; }
                _fragen[^1].Antworten[von.Id] = antwort;
                _fertig.Add(von.Id);
                _tippt.Remove(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Antworten, "aendern"):
                return _fertig.Remove(von.Id);

            case (Phase.Raten, "raten") when rater && Zahl(d, "zahl") is >= 1 and <= 10:
                _tipp = Zahl(d, "zahl");
                Aufloesen(raum);
                return true;

            case (Phase.Aufloesung, "weiter") when von.Id == raum.HostId && Zahl(d, "runde") == _runde:
                NaechsteRunde(raum);
                return true;
        }
        return false;
    }

    public bool Tick(Raum raum)
    {
        if (_phase is not (Phase.Fragen or Phase.Antworten or Phase.Raten)) return false;
        // Ist gerade niemand verbunden, bleibt das Spiel stehen statt durchzulaufen.
        if (!raum.Spieler.Any(s => s.Da)) return false;
        if (!IstDa(raum, _rater))
        {
            _ausgefallen = true;
            PhaseSetzen(Phase.Aufloesung);
            return true;
        }
        // Etwas Luft: die Handys schicken bei 0 noch ab, was gerade im Feld steht.
        if (_bis is { } bis && DateTime.UtcNow > bis.AddSeconds(1.5))
        {
            if (_phase == Phase.Fragen)
                FrageStellen(raum, (_vorschlaege.FirstOrDefault() ?? Ziehen(raum, Zettelkasten.Skalen, 1).FirstOrDefault())?.Text ?? "Irgendwas, von mies bis genial");
            else if (_phase == Phase.Antworten) AntwortenVorbei(raum);
            else Aufloesen(raum);
            return true;
        }
        return _phase == Phase.Antworten && WeiterWennAlleFertig(raum);
    }

    private bool WeiterWennAlleFertig(Raum raum)
    {
        if (_dabei.Any(id => IstDa(raum, id) && !_fertig.Contains(id))) return false;
        AntwortenVorbei(raum);
        return true;
    }

    private void AntwortenVorbei(Raum raum)
    {
        if (_fragen.Count < _fragenMax) FrageAbwarten(raum); else PhaseSetzen(Phase.Raten);
    }

    private void Aufloesen(Raum raum)
    {
        if (_tipp is { } tipp && Math.Abs(tipp - _zahl) is var daneben && daneben < PunkteRater.Length)
        {
            var bonus = daneben == 0 ? (_fragenMax - _fragen.Count) * PunkteJeGesparterFrage : 0;
            Gutschreiben(raum, _rater, PunkteRater[daneben] + bonus);
            // Nur wer mitgeholfen hat, bekommt etwas ab.
            foreach (var id in _fragen.SelectMany(f => f.Antworten.Keys).Distinct()) Gutschreiben(raum, id, PunkteHelfer[daneben]);
        }
        PhaseSetzen(Phase.Aufloesung);
    }

    private void Gutschreiben(Raum raum, string id, int punkte)
    {
        if (punkte == 0 || raum.Finde(id) is not { } s) return;
        s.Punkte += punkte;
        _gewinn[id] = punkte;
    }

    public object Ansicht(Raum raum, Spieler fuer)
    {
        var v = new Dictionary<string, object?> { ["phase"] = _phase.ToString().ToLowerInvariant() };
        if (_phase is Phase.Lobby or Phase.Ende)
        {
            v["einstellungen"] = new { durchgaenge = _durchgaenge, fragenMax = _fragenMax, sekunden = _sekunden, kategorien = _kategorien };
            v["kategorien"] = Zettelkasten.Skalen.Select(k => new { k.Id, k.Name, anzahl = k.Zettel.Length });
            return v;
        }
        var rater = fuer.Id == _rater;
        var offen = _phase == Phase.Antworten;
        v["partie"] = _partie;
        v["runde"] = _runde;
        v["runden"] = _runde + _reihe.Count(id => raum.Finde(id) is { Gegangen: false });
        v["rater"] = _rater;
        // Der Rater bekommt die Zahl erst zur Auflösung geschickt, auch nicht versteckt.
        v["zahl"] = !rater || _phase == Phase.Aufloesung ? _zahl : null;
        v["frageNr"] = _fragen.Count + (_phase == Phase.Fragen ? 1 : 0);
        v["fragenMax"] = _fragenMax;
        v["frage"] = offen ? _fragen[^1].Text : null;
        // Laufende Antworten sieht noch keiner, damit niemand abschreibt.
        v["bisher"] = _fragen.Take(_fragen.Count - (offen ? 1 : 0))
            .Select(f => new { f.Text, antworten = f.Antworten.Select(x => new { von = x.Key, text = x.Value }) });
        v["tippt"] = _tippt;
        v["restMs"] = _bis is { } b ? Math.Max(0, (int)(b - DateTime.UtcNow).TotalMilliseconds) : null;
        if (_phase == Phase.Fragen)
        {
            v["maxLaenge"] = MaxFrage;
            if (rater) v["vorschlaege"] = _vorschlaege.Select(z => z.Text);
        }
        if (offen)
        {
            v["maxLaenge"] = MaxAntwort;
            v["dabeiIds"] = _dabei;
            v["fertig"] = _fertig;
            v["meinText"] = _fragen[^1].Antworten.GetValueOrDefault(fuer.Id);
        }
        if (_phase == Phase.Aufloesung)
        {
            v["tipp"] = _tipp;
            v["ausgefallen"] = _ausgefallen;
            v["gewinn"] = _gewinn;
            v["letzte"] = !_reihe.Any(id => IstDa(raum, id));
        }
        return v;
    }

    [GeneratedRegex(@"\b(10|[1-9]|eins|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Zahlen();

    private static string Text(JsonElement d, int max) =>
        Raum.Saeubern(d.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : "", max);

    private static int? Zahl(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.Number && x.TryGetInt32(out var n) ? n : null;
}
