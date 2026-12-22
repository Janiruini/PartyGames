using System.Text.Json;

namespace Krawallkiste;

/// <summary>Alle schreiben ein Wort zum selben Begriff. Punkte gibt es nur, wenn andere dasselbe haben.</summary>
public class GleicherGedanke : SchreibBasis
{
    private const int PunkteProKopf = 50;

    private record Gruppe(List<string> Woerter, List<string> Von);

    public override string Id => "gleicher-gedanke";
    protected override ZettelKategorie[] Kasten => Zettelkasten.Gedanken;
    protected override int MaxLaenge => 30;

    private List<Gruppe> _gruppen = [];

    public GleicherGedanke() => Sekunden = 30;

    protected override string? Einwand(Spieler von, string text) =>
        GlattGelogen.Vergleichbar(text) == GlattGelogen.Vergleichbar(Aktuell.Text) ? "Das steht doch schon da. Nimm ein anderes Wort." : null;

    protected override void SchreibenVorbei(Raum raum)
    {
        _gruppen = [.. Texte.GroupBy(t => GlattGelogen.Vergleichbar(t.Value))
            .Select(g => new Gruppe([g.First().Value], [.. g.Select(t => t.Key)]))];
        PhaseSetzen(Phase.Aufloesung, 0);
        Werten(raum);
    }

    /// <summary>Zählt die Runde neu. Nötig, weil der Host Wörter nachträglich zusammenlegen darf.</summary>
    private void Werten(Raum raum)
    {
        foreach (var (id, punkte) in Gewinn) if (raum.Finde(id) is { } s) s.Punkte -= punkte;
        Gewinn.Clear();
        foreach (var g in _gruppen)
            foreach (var id in g.Von) Gutschreiben(raum, id, (g.Von.Count - 1) * PunkteProKopf);
        _gruppen = [.. _gruppen.OrderByDescending(g => g.Von.Count)];
    }

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        // "Palme" und "Palmen": Ob das dasselbe ist, entscheidet der Host. Es zählt das Wort, nicht der Platz in der Liste,
        // sonst träfe ein doppelter Tipp die falsche Gruppe.
        if (Jetzt != Phase.Aufloesung || typ != "gleich" || von.Id != raum.HostId) return false;
        if (Finde(d, "a") is not { } a || Finde(d, "b") is not { } b || a == b) return false;
        a.Woerter.AddRange(b.Woerter);
        a.Von.AddRange(b.Von);
        _gruppen.Remove(b);
        Werten(raum);
        return true;
    }

    private Gruppe? Finde(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.String
            ? _gruppen.FirstOrDefault(g => g.Woerter[0] == x.GetString()) : null;

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Spieler fuer)
    {
        if (Jetzt == Phase.Aufloesung) v["gruppen"] = _gruppen.Select(g => new { g.Woerter, g.Von });
    }
}
