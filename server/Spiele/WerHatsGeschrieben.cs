using System.Text.Json;

namespace Krawallkiste;

/// <summary>Alle beantworten anonym eine persönliche Frage. Danach ordnet jeder die Antworten den Leuten zu.</summary>
public class WerHatsGeschrieben : SchreibBasis
{
    private const int PunkteErkannt = 100;
    private const int PunkteGetaeuscht = 50;

    private class Blatt
    {
        public required string Von;
        public required string Text;
        /// <summary>Wer auf wen getippt hat.</summary>
        public Dictionary<string, string> Tipps = [];
    }

    public override string Id => "wer-hats-geschrieben";
    protected override ZettelKategorie[] Kasten => Zettelkasten.Persoenlich;
    protected override int MaxLaenge => 80;

    /// <summary>So viele Antworten kommen pro Frage höchstens dran. 0 heißt alle.</summary>
    private int _hoechstens = 5;
    private List<Blatt> _blaetter = [];
    private string[] _schreiber = [];
    /// <summary>Wie oft jemand schon dran war, damit bei vielen Leuten alle mal vorkommen.</summary>
    private readonly Dictionary<string, int> _warDran = [];

    public WerHatsGeschrieben() { Runden = 5; Sekunden = 90; }

    public override void Einstellen(JsonElement d)
    {
        base.Einstellen(d);
        if (Zahl(d, "hoechstens") is { } n) _hoechstens = n <= 0 ? 0 : Math.Clamp(n, 2, 20);
    }

    protected override void EigeneEinstellungen(Dictionary<string, object?> e) => e["hoechstens"] = _hoechstens;
    protected override void PartieStartet() => _warDran.Clear();

    protected override string? Einwand(Spieler von, string text) =>
        Texte.Any(t => t.Key != von.Id && GlattGelogen.Gleich(t.Value, text))
            ? "Das hat schon jemand geschrieben. Schreib es ein bisschen anders." : null;

    protected override void SchreibenVorbei(Raum raum)
    {
        var alle = Texte.Select(t => new Blatt { Von = t.Key, Text = t.Value }).ToArray();
        Random.Shared.Shuffle(alle);
        _schreiber = [.. Dabei.Where(Texte.ContainsKey)];
        _blaetter = [.. alle.OrderBy(b => _warDran.GetValueOrDefault(b.Von)).Take(_hoechstens == 0 ? alle.Length : _hoechstens)];
        foreach (var b in _blaetter) _warDran[b.Von] = _warDran.GetValueOrDefault(b.Von) + 1;
        // Sonst stünden bei wenig Antworten immer die mit den wenigsten Auftritten vorn.
        var gemischt = _blaetter.ToArray();
        Random.Shared.Shuffle(gemischt);
        _blaetter = [.. gemischt];

        // Mit einer einzigen Antwort gibt es nichts zu raten.
        if (_schreiber.Length < 2) { PhaseSetzen(Phase.Aufloesung, 0); return; }
        PhaseSetzen(Phase.Raten, Math.Max(45, _blaetter.Count * 20));
    }

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        if (Jetzt != Phase.Raten || typ != "raten" || !Dabei.Contains(von.Id) || Fertig.Contains(von.Id)) return false;
        if (!d.TryGetProperty("wahl", out var wahl) || wahl.ValueKind != JsonValueKind.Object) return false;
        // Jeder hat nur einen Zettel geschrieben, also darf auch jeder Name nur einmal vorkommen.
        var vergeben = new HashSet<string>();
        foreach (var w in wahl.EnumerateObject())
        {
            if (!int.TryParse(w.Name, out var nr) || nr < 0 || nr >= _blaetter.Count || w.Value.ValueKind != JsonValueKind.String) continue;
            var wen = w.Value.GetString()!;
            if (_blaetter[nr].Von == von.Id || wen == von.Id || !_schreiber.Contains(wen) || !vergeben.Add(wen)) continue;
            _blaetter[nr].Tipps[von.Id] = wen;
        }
        Fertig.Add(von.Id);
        WeiterWennAlleFertig(raum);
        return true;
    }

    protected override void RatenVorbei(Raum raum)
    {
        foreach (var b in _blaetter)
            foreach (var (wer, wen) in b.Tipps)
                if (wen == b.Von) Gutschreiben(raum, wer, PunkteErkannt);
                else Gutschreiben(raum, b.Von, PunkteGetaeuscht);
        PhaseSetzen(Phase.Aufloesung, 0);
    }

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Spieler fuer)
    {
        if (Jetzt == Phase.Raten)
        {
            v["schreiber"] = _schreiber;
            v["blaetter"] = _blaetter.Select((b, nr) => new { nr, b.Text, meins = b.Von == fuer.Id });
        }
        if (Jetzt == Phase.Aufloesung)
            v["blaetter"] = _blaetter.Select(b => new { b.Text, b.Von, b.Tipps });
    }
}
