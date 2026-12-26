using System.Text.Json;

namespace Krawallkiste;

/// <summary>
/// Eine Person sortiert fünf Dinge von "liebe ich" bis "hasse ich". Gleichzeitig versuchen alle anderen,
/// genau ihre Reihenfolge zu treffen. Ablauf: Sortieren -> Aufloesung -> nächste Person ... -> Ende
/// </summary>
public class Rangliste : IPartySpiel
{
    private enum Phase { Lobby, Sortieren, Aufloesung, Ende }

    private const int Anzahl = 5, PunkteProPlatz = 50, PunkteAllesRichtig = 100;

    public string Id => "rangliste";
    public int MinSpieler => 2;
    public bool Laeuft => _phase != Phase.Lobby;
    public bool Vorbei => _phase == Phase.Ende;

    // Einstellungen
    /// <summary>So oft geht es um jeden.</summary>
    private int _durchgaenge = 1;
    /// <summary>Sekunden zum Sortieren. 0 schaltet das Zeitlimit ab.</summary>
    private int _sekunden = 60;
    private HashSet<string> _kategorien = [.. Zettelkasten.Ranglisten.Select(k => k.Id)];

    // Laufende Partie
    private Phase _phase = Phase.Lobby;
    private int _partie, _runde;
    /// <summary>Um wen es gerade geht.</summary>
    private string _person = "", _thema = "";
    private string[] _dinge = [];
    /// <summary>Um wen es noch gehen wird, in dieser Reihenfolge.</summary>
    private readonly List<string> _reihe = [];
    private readonly Dictionary<string, int> _warDran = [];
    private readonly HashSet<string> _dabei = [];
    private readonly HashSet<string> _fertig = [];
    /// <summary>Pro Spieler die Nummern der Dinge, das Liebste zuerst.</summary>
    private readonly Dictionary<string, int[]> _folgen = [];
    private readonly Dictionary<string, int> _gewinn = [];
    private DateTime? _bis;

    public void Einstellen(JsonElement d)
    {
        if (Zahl(d, "durchgaenge") is { } r) _durchgaenge = Math.Clamp(r, 1, 5);
        if (Zahl(d, "sekunden") is { } s) _sekunden = s <= 0 ? 0 : Math.Clamp(s, 15, 300);
        if (d.TryGetProperty("kategorien", out var k) && k.ValueKind == JsonValueKind.Array)
            _kategorien = [.. k.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!)
                .Where(id => Zettelkasten.Ranglisten.Any(x => x.Id == id))];
    }

    public string? Start(Raum raum)
    {
        if (_kategorien.Count == 0) return "Wähl mindestens ein Thema aus.";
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
        if (_phase == Phase.Sortieren) _dabei.Add(s.Id);
        // Durch Raus und wieder Rein gibt es keine Extrarunde.
        if (!_reihe.Contains(s.Id) && _warDran.GetValueOrDefault(s.Id) < _durchgaenge) _reihe.Add(s.Id);
    }

    private static bool IstDa(Raum raum, string id) => raum.Finde(id) is { Da: true };

    private void NaechsteRunde(Raum raum)
    {
        // Wer gerade kurz weg ist, behält seinen Platz in der Reihe und kommt später dran.
        var i = _reihe.FindIndex(id => IstDa(raum, id));
        if (i < 0) { _phase = Phase.Ende; _bis = null; return; }
        _person = _reihe[i];
        _reihe.RemoveAt(i);
        _warDran[_person] = _warDran.GetValueOrDefault(_person) + 1;
        _runde++;

        var themen = Zettelkasten.Ranglisten.Where(k => _kategorien.Contains(k.Id)).ToArray();
        var thema = ImposterKiste.Ziehen(1, [themen], Schluessel, raum.GespielteFragen)[0];
        raum.GespielteFragen.Add(Schluessel(thema));
        var dinge = thema.Zettel.Select(z => z.Text).ToArray();
        Random.Shared.Shuffle(dinge);
        _thema = thema.Name;
        _dinge = dinge[..Anzahl];

        _fertig.Clear(); _folgen.Clear(); _gewinn.Clear(); _dabei.Clear();
        foreach (var s in raum.Spieler.Where(s => !s.Gegangen)) _dabei.Add(s.Id);
        _phase = Phase.Sortieren;
        _bis = _sekunden == 0 ? null : DateTime.UtcNow.AddSeconds(_sekunden);
    }

    private string Schluessel(ZettelKategorie k) => Id + ":" + k.Id;

    public bool Nachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        switch (_phase, typ)
        {
            case (Phase.Sortieren, "sortiert") when _dabei.Contains(von.Id) && Zahl(d, "runde") == _runde:
                if (Folge(d) is not { } folge) return false;
                _folgen[von.Id] = folge;
                _fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Sortieren, "aendern"):
                return _fertig.Remove(von.Id);

            case (Phase.Aufloesung, "weiter") when von.Id == raum.HostId && Zahl(d, "runde") == _runde:
                NaechsteRunde(raum);
                return true;
        }
        return false;
    }

    /// <summary>Gültig ist nur eine Liste, in der jede Nummer genau einmal vorkommt.</summary>
    private static int[]? Folge(JsonElement d)
    {
        if (!d.TryGetProperty("folge", out var x) || x.ValueKind != JsonValueKind.Array || x.GetArrayLength() != Anzahl) return null;
        var folge = x.EnumerateArray().Select(n => n.ValueKind == JsonValueKind.Number && n.TryGetInt32(out var i) ? i : -1).ToArray();
        return folge.Order().SequenceEqual(Enumerable.Range(0, Anzahl)) ? folge : null;
    }

    public bool Tick(Raum raum)
    {
        // Ist gerade niemand verbunden, bleibt das Spiel stehen statt durchzulaufen.
        if (_phase != Phase.Sortieren || !raum.Spieler.Any(s => s.Da)) return false;
        // Etwas Luft: die Handys schicken bei 0 noch ab, was gerade sortiert ist.
        var um = _bis is { } bis && DateTime.UtcNow > bis.AddSeconds(1.5);
        // Ohne die Person, um die es geht, gibt es nichts aufzulösen.
        if (um || (!IstDa(raum, _person) && !_folgen.ContainsKey(_person))) { Aufloesen(raum); return true; }
        return WeiterWennAlleFertig(raum);
    }

    private bool WeiterWennAlleFertig(Raum raum)
    {
        if (_dabei.Any(id => IstDa(raum, id) && !_fertig.Contains(id))) return false;
        Aufloesen(raum);
        return true;
    }

    private void Aufloesen(Raum raum)
    {
        _phase = Phase.Aufloesung;
        _bis = null;
        if (!_folgen.TryGetValue(_person, out var echt)) return;
        var beste = 0;
        foreach (var (id, folge) in _folgen)
        {
            if (id == _person) continue;
            var treffer = folge.Zip(echt).Count(p => p.First == p.Second);
            var punkte = treffer * PunkteProPlatz + (treffer == Anzahl ? PunkteAllesRichtig : 0);
            Gutschreiben(raum, id, punkte);
            beste = Math.Max(beste, punkte);
        }
        // So lohnt es sich, ehrlich zu sortieren.
        Gutschreiben(raum, _person, beste);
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
            v["einstellungen"] = new { durchgaenge = _durchgaenge, sekunden = _sekunden, kategorien = _kategorien };
            v["kategorien"] = Zettelkasten.Ranglisten.Select(k => new { k.Id, k.Name, anzahl = k.Zettel.Length });
            return v;
        }
        v["partie"] = _partie;
        v["runde"] = _runde;
        v["runden"] = _runde + _reihe.Count(id => raum.Finde(id) is { Gegangen: false });
        v["person"] = _person;
        v["thema"] = _thema;
        v["dinge"] = _dinge;
        v["restMs"] = _bis is { } b ? Math.Max(0, (int)(b - DateTime.UtcNow).TotalMilliseconds) : null;
        if (_phase == Phase.Sortieren)
        {
            v["dabeiIds"] = _dabei;
            v["fertig"] = _fertig;
            v["meine"] = _folgen.GetValueOrDefault(fuer.Id);
        }
        else
        {
            v["echt"] = _folgen.GetValueOrDefault(_person);
            v["tipps"] = _folgen.Where(f => f.Key != _person).Select(f => new { von = f.Key, folge = f.Value });
            v["gewinn"] = _gewinn;
            v["letzte"] = !_reihe.Any(id => IstDa(raum, id));
        }
        return v;
    }

    private static int? Zahl(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.Number && x.TryGetInt32(out var n) ? n : null;
}
