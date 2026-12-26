using System.Text.Json;

namespace Krawallkiste;

/// <summary>Zu einer Frage wie "Wer isst am meisten Kekse?" wählt jeder jemanden aus der Runde. Punkte gibt es für gleiche Wahl.</summary>
public class GanzKlarDu : SchreibBasis
{
    private const int PunkteProKopf = 50;

    public override string Id => "ganz-klar-du";
    protected override ZettelKategorie[] Kasten => Zettelkasten.Leute;
    protected override int MaxLaenge => 1;

    public GanzKlarDu() { Runden = 10; Sekunden = 30; }

    // Hier wird nicht geschrieben: In Texte steht statt einer Antwort die ID der gewählten Person.
    protected override string? Einwand(Spieler von, string text) => "Tipp eine Person an.";

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        if (Jetzt != Phase.Schreiben || typ != "waehlen" || !Dabei.Contains(von.Id)) return false;
        // Die Rundennummer verhindert, dass ein verspäteter Tipp bei der nächsten Frage landet.
        if (Zahl(d, "runde") != Runde) return false;
        if (!d.TryGetProperty("wen", out var x) || x.ValueKind != JsonValueKind.String || !Dabei.Contains(x.GetString()!)) return false;
        Texte[von.Id] = x.GetString()!;
        Fertig.Add(von.Id);
        WeiterWennAlleFertig(raum);
        return true;
    }

    protected override void SchreibenVorbei(Raum raum)
    {
        PhaseSetzen(Phase.Aufloesung, 0);
        foreach (var g in Gruppen())
            foreach (var id in g) Gutschreiben(raum, id, (g.Count() - 1) * PunkteProKopf);
    }

    private IEnumerable<IGrouping<string, string>> Gruppen() =>
        Texte.GroupBy(t => t.Value, t => t.Key).OrderByDescending(g => g.Count());

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Spieler fuer)
    {
        if (Jetzt == Phase.Aufloesung) v["gruppen"] = Gruppen().Select(g => new { wen = g.Key, von = g });
    }
}
