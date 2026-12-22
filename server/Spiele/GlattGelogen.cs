using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Krawallkiste;

/// <summary>Alle beantworten dieselbe Frage, danach wird die echte Antwort zwischen den Lügen gesucht.</summary>
public class GlattGelogen(Fragenkiste fragen) : IPartySpiel
{
    private const int PunkteRichtig = 100;
    private const int PunkteReingelegt = 50;
    private const int MaxLaenge = 50;

    private enum Phase { Lobby, Schreiben, Waehlen, Aufloesung, Ende }

    private class Antwort
    {
        public required string Text;
        public bool Echt;
        public List<string> Von = [];
        public List<string> Stimmen = [];
    }

    public string Id => "glatt-gelogen";
    public int MinSpieler => 2;
    public bool Laeuft => _phase != Phase.Lobby;
    public bool Vorbei => _phase == Phase.Ende;

    // Einstellungen
    private int _runden = 8;
    private int _sekunden = 90;
    private HashSet<string> _kategorien = fragen.Kategorien.Select(k => k.Id).ToHashSet();

    // Laufende Partie
    private Phase _phase = Phase.Lobby;
    private List<Frage> _fragen = [];
    private int _runde;
    private DateTime? _bis;
    private readonly HashSet<string> _dabei = [];
    private readonly HashSet<string> _tippt = [];
    private readonly HashSet<string> _fertig = [];
    private readonly Dictionary<string, string> _texte = [];
    private readonly Dictionary<string, int> _gewinn = [];
    private List<Antwort> _antworten = [];

    private Frage Aktuell => _fragen[_runde];

    public void Einstellen(JsonElement d)
    {
        if (d.TryGetProperty("runden", out var r) && r.TryGetInt32(out var runden)) _runden = Math.Clamp(runden, 1, 50);
        if (d.TryGetProperty("sekunden", out var s) && s.TryGetInt32(out var sek)) _sekunden = sek <= 0 ? 0 : Math.Clamp(sek, 15, 300);
        if (d.TryGetProperty("kategorien", out var k) && k.ValueKind == JsonValueKind.Array)
        {
            var gueltig = fragen.Kategorien.Select(x => x.Id).ToHashSet();
            _kategorien = k.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String)
                .Select(x => x.GetString()!).Where(gueltig.Contains).ToHashSet();
        }
    }

    public string? Start(Raum raum)
    {
        if (_kategorien.Count == 0) return "Wähl mindestens eine Kategorie aus.";
        _fragen = fragen.Ziehen(_runden, _kategorien, raum.GespielteFragen);
        if (_fragen.Count == 0) return "Zu diesen Kategorien gibt es keine Fragen.";
        _runde = 0;
        RundeStarten(raum);
        return null;
    }

    public void Beenden() => _phase = Phase.Lobby;

    public void SpielerDazu(Spieler s)
    {
        if (_phase == Phase.Schreiben) _dabei.Add(s.Id);
    }

    private void RundeStarten(Raum raum)
    {
        raum.GespielteFragen.Add(Aktuell.Text);
        _phase = Phase.Schreiben;
        _dabei.Clear(); _tippt.Clear(); _fertig.Clear(); _texte.Clear(); _gewinn.Clear();
        _antworten = [];
        foreach (var s in raum.Spieler.Where(s => !s.Gegangen)) _dabei.Add(s.Id);
        UhrStellen(_sekunden);
    }

    private void UhrStellen(int sekunden) => _bis = _sekunden == 0 ? null : DateTime.UtcNow.AddSeconds(sekunden);

    public bool Nachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        switch (_phase, typ)
        {
            case (Phase.Schreiben, "tippt") when _dabei.Contains(von.Id) && !_fertig.Contains(von.Id):
                var an = d.TryGetProperty("an", out var a) && a.ValueKind == JsonValueKind.True;
                return an ? _tippt.Add(von.Id) : _tippt.Remove(von.Id);

            case (Phase.Schreiben, "antwort") when _dabei.Contains(von.Id):
                var text = Raum.Saeubern(d.TryGetProperty("text", out var t) ? t.GetString() : "", MaxLaenge).TrimEnd('.', ' ');
                if (Vergleichbar(text).Length == 0) { Raum.Fehler(von, "Da fehlt noch eine Antwort."); return false; }
                if (SchonVergeben(von.Id, text))
                {
                    // Für beide Fälle derselbe Text: er soll nicht verraten, ob es die echte Antwort war.
                    Raum.Fehler(von, "Die Antwort gibt es schon. Formulier sie um, zum Beispiel mit der, die oder das davor.");
                    return false;
                }
                // Einheitlich großschreiben, sonst verrät sich die echte Antwort durch ihre Schreibweise.
                _texte[von.Id] = char.ToUpper(text[0], CultureInfo.InvariantCulture) + text[1..];
                _fertig.Add(von.Id);
                _tippt.Remove(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Schreiben, "aendern"):
                return _fertig.Remove(von.Id);

            case (Phase.Waehlen, "stimme") when _dabei.Contains(von.Id) && !_fertig.Contains(von.Id):
                if (!d.TryGetProperty("nr", out var n) || !n.TryGetInt32(out var nr) || nr < 0 || nr >= _antworten.Count) return false;
                if (_antworten[nr].Von.Contains(von.Id)) return false;
                _antworten[nr].Stimmen.Add(von.Id);
                _fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Aufloesung, "weiter") when von.Id == raum.HostId:
                if (_runde + 1 < _fragen.Count) { _runde++; RundeStarten(raum); }
                else { _phase = Phase.Ende; _bis = null; }
                return true;
        }
        return false;
    }

    public bool Tick(Raum raum)
    {
        if (_phase is not (Phase.Schreiben or Phase.Waehlen)) return false;
        // Etwas Luft: die Handys schicken bei 0 noch ab, was gerade im Feld steht.
        if (_bis is { } bis && DateTime.UtcNow > bis.AddSeconds(1.5)) { NaechstePhase(raum); return true; }
        return WeiterWennAlleFertig(raum);
    }

    private bool WeiterWennAlleFertig(Raum raum)
    {
        var offen = raum.Spieler.Any(s => _dabei.Contains(s.Id) && s.Da && !_fertig.Contains(s.Id));
        // Ist gerade niemand verbunden, bleibt das Spiel stehen statt durchzulaufen.
        if (offen || !raum.Spieler.Any(s => s.Da)) return false;
        NaechstePhase(raum);
        return true;
    }

    private void NaechstePhase(Raum raum)
    {
        if (_phase == Phase.Schreiben) AbstimmungStarten(raum); else Aufloesen(raum);
    }

    private void AbstimmungStarten(Raum raum)
    {
        var alle = _texte.Select(x => new Antwort { Text = x.Value, Von = [x.Key] })
            .Append(new Antwort { Text = Aktuell.Antwort, Echt = true }).ToArray();
        Random.Shared.Shuffle(alle);
        _antworten = [.. alle];

        _phase = Phase.Waehlen;
        _fertig.Clear();
        _tippt.Clear();
        // Wer nur noch eine Antwort zur Auswahl hätte, setzt aus.
        foreach (var id in _dabei)
            if (_antworten.Count(x => !x.Von.Contains(id)) < 2) _fertig.Add(id);
        UhrStellen(Math.Max(30, _sekunden / 2));
        WeiterWennAlleFertig(raum);
    }

    private void Aufloesen(Raum raum)
    {
        foreach (var a in _antworten)
        {
            if (a.Echt) foreach (var id in a.Stimmen) Gutschreiben(raum, id, PunkteRichtig);
            else foreach (var id in a.Von) Gutschreiben(raum, id, PunkteReingelegt * a.Stimmen.Count);
        }
        _phase = Phase.Aufloesung;
        _bis = null;
    }

    private void Gutschreiben(Raum raum, string id, int punkte)
    {
        if (punkte == 0 || raum.Finde(id) is not { } s) return;
        s.Punkte += punkte;
        _gewinn[id] = _gewinn.GetValueOrDefault(id) + punkte;
    }

    /// <summary>Steht dieselbe Antwort schon bei jemand anderem oder ist es die echte? Ein Artikel davor macht sie zu einer neuen.</summary>
    private bool SchonVergeben(string id, string text)
    {
        return _texte.Where(t => t.Key != id).Select(t => t.Value).Append(Aktuell.Antwort).Concat(Aktuell.Auch)
            .Any(y => Gleich(y, text));
    }

    /// <summary>Strenger als Vergleichbar: Artikel zählen mit, nur Groß/Klein, Umlaute und Satzzeichen sind egal.</summary>
    internal static bool Gleich(string a, string b) => string.Concat(Woerter(a)) == string.Concat(Woerter(b));

    /// <summary>Kleinschreibung, Umlaute, Satzzeichen und Artikel sollen keinen Unterschied machen.</summary>
    internal static string Vergleichbar(string text)
    {
        var woerter = Woerter(text);
        string[] artikel = ["der", "die", "das", "dem", "den", "ein", "eine", "einen", "einem", "einer"];
        var ohne = woerter.Where(w => !artikel.Contains(w)).ToArray();
        return string.Concat(ohne.Length > 0 ? ohne : woerter);
    }

    private static string[] Woerter(string text)
    {
        var klein = text.ToLowerInvariant().Replace("ä", "ae").Replace("ö", "oe").Replace("ü", "ue").Replace("ß", "ss");
        var sb = new StringBuilder();
        foreach (var c in klein.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            sb.Append(char.IsLetterOrDigit(c) || char.IsSurrogate(c) || c == '%' ? c : ' ');
        }
        return sb.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries);
    }

    /// <summary>Ein Tippfehler ist erlaubt, aber nur bei längeren Wörtern und nie bei Zahlen.</summary>
    internal static bool FastGleich(string a, string b)
    {
        if (Math.Min(a.Length, b.Length) < 6 || Math.Abs(a.Length - b.Length) > 1) return false;
        if (a.Any(char.IsDigit) || b.Any(char.IsDigit)) return false;
        var i = 0;
        while (i < a.Length && i < b.Length && a[i] == b[i]) i++;
        return a.Length == b.Length ? a[(i + 1)..] == b[(i + 1)..]
            : a.Length > b.Length ? a[(i + 1)..] == b[i..] : a[i..] == b[(i + 1)..];
    }

    public object Ansicht(Raum raum, Spieler fuer)
    {
        var einstellungen = new { runden = _runden, sekunden = _sekunden, kategorien = _kategorien };
        if (_phase == Phase.Lobby) return new { phase = "lobby", einstellungen };
        if (_phase == Phase.Ende) return new { phase = "ende", einstellungen };

        var basis = new Dictionary<string, object?>
        {
            ["phase"] = _phase switch { Phase.Schreiben => "schreiben", Phase.Waehlen => "waehlen", _ => "aufloesung" },
            ["runde"] = _runde + 1,
            ["runden"] = _fragen.Count,
            ["frage"] = Aktuell.Text,
            ["kategorie"] = fragen.NameVon(Aktuell.Kategorie),
            ["dabei"] = _dabei.Contains(fuer.Id),
            ["fertig"] = _fertig,
            ["restMs"] = _bis is { } b ? Math.Max(0, (int)(b - DateTime.UtcNow).TotalMilliseconds) : null,
            ["meinText"] = _texte.GetValueOrDefault(fuer.Id),
        };
        switch (_phase)
        {
            case Phase.Schreiben:
                basis["dabeiIds"] = _dabei;
                basis["tippt"] = _tippt;
                basis["maxLaenge"] = MaxLaenge;
                break;
            case Phase.Waehlen:
                basis["dabeiIds"] = _dabei;
                basis["antworten"] = _antworten.Select((a, nr) => new { nr, a.Text, meine = a.Von.Contains(fuer.Id) });
                basis["meineStimme"] = _antworten.FindIndex(a => a.Stimmen.Contains(fuer.Id));
                break;
            case Phase.Aufloesung:
                basis["antworten"] = _antworten.OrderBy(a => a.Echt).ThenBy(a => a.Stimmen.Count)
                    .Select(a => new { a.Text, a.Echt, a.Von, a.Stimmen });
                basis["gewinn"] = _gewinn;
                basis["letzte"] = _runde + 1 == _fragen.Count;
                break;
        }
        return basis;
    }
}
