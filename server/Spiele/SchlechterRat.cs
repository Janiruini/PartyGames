using System.Text.Json;

namespace Krawallkiste;

/// <summary>Alle geben anonym den miesesten Rat zu einem Problem. Danach wählt jeder seinen Liebling.</summary>
public class SchlechterRat : SchreibBasis
{
    private const int PunkteProStimme = 100;

    private class Blatt
    {
        public required string Von;
        public required string Text;
        public List<string> Stimmen = [];
    }

    public override string Id => "schlechter-rat";
    protected override ZettelKategorie[] Kasten => Zettelkasten.Probleme;
    protected override int MaxLaenge => 120;

    private Blatt[] _blaetter = [];

    public SchlechterRat() { Runden = 5; Sekunden = 90; }

    protected override string? Einwand(Spieler von, string text) =>
        Texte.Any(t => t.Key != von.Id && GlattGelogen.Gleich(t.Value, text))
            ? "Den Rat gibt schon jemand. Schreib ihn ein bisschen anders." : null;

    protected override void SchreibenVorbei(Raum raum)
    {
        _blaetter = [.. Texte.Select(t => new Blatt { Von = t.Key, Text = t.Value })];
        Random.Shared.Shuffle(_blaetter);
        // Mit einem einzigen Rat gibt es nichts zu wählen.
        if (_blaetter.Length < 2) PhaseSetzen(Phase.Aufloesung, 0);
        else PhaseSetzen(Phase.Raten, Math.Max(40, _blaetter.Length * 10));
    }

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        if (Jetzt != Phase.Raten || typ != "liebling" || !Dabei.Contains(von.Id) || Fertig.Contains(von.Id)) return false;
        if (Zahl(d, "nr") is not { } nr || nr < 0 || nr >= _blaetter.Length || _blaetter[nr].Von == von.Id) return false;
        _blaetter[nr].Stimmen.Add(von.Id);
        Fertig.Add(von.Id);
        WeiterWennAlleFertig(raum);
        return true;
    }

    protected override void RatenVorbei(Raum raum)
    {
        PhaseSetzen(Phase.Aufloesung, 0);
        foreach (var b in _blaetter) Gutschreiben(raum, b.Von, b.Stimmen.Count * PunkteProStimme);
    }

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Spieler fuer)
    {
        if (Jetzt == Phase.Raten)
            v["blaetter"] = _blaetter.Select((b, nr) => new { nr, b.Text, meins = b.Von == fuer.Id });
        if (Jetzt == Phase.Aufloesung)
            v["blaetter"] = _blaetter.OrderByDescending(b => b.Stimmen.Count).Select(b => new { b.Text, b.Von, b.Stimmen });
    }
}
