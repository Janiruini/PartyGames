using System.Text.Json;

namespace Krawallkiste;

/// <summary>Alle schätzen dieselbe Zahl, nur der Imposter hatte eine andere Frage (oder bloß einen Hinweis).</summary>
public class CircaImposter : ImposterBasis
{
    private const int PunkteNaechster = 50;

    public override string Id => "circa-imposter";
    protected override string GeheimName => "schaetzen";

    // Einstellungen
    /// <summary>True: Der Imposter bekommt heimlich eine andere Frage und weiß nichts davon.
    /// False: Er weiß Bescheid und sieht nur Einheit und Hinweis.</summary>
    private bool _andereFrage = true;
    private string _fragenart = "alle"; // alle, fakten, meinung
    private int _schaetzzeit = 60;

    // Laufende Runde
    private List<Schaetzfrage> _fragen = [];
    private readonly Dictionary<string, long> _zahlen = [];
    private readonly HashSet<string> _naechste = [];

    private Schaetzfrage Aktuell => _fragen[Runde];

    public override void Einstellen(JsonElement d)
    {
        base.Einstellen(d);
        _andereFrage = Schalter(d, "andereFrage") ?? _andereFrage;
        if (Text(d, "fragenart") is "alle" or "fakten" or "meinung") _fragenart = Text(d, "fragenart")!;
        if (Zahl(d, "schaetzzeit") is { } s) _schaetzzeit = (int)Math.Clamp(s, 15, 300);
    }

    protected override string? Vorbereiten(Raum raum)
    {
        var fakten = ImposterKiste.Schaetzfragen.Where(f => f.A != null).ToArray();
        var meinung = ImposterKiste.Schaetzfragen.Where(f => f.A == null).ToArray();
        Schaetzfrage[][] stapel = _fragenart switch
        {
            "fakten" => [fakten],
            "meinung" => [meinung],
            _ => [fakten, meinung],
        };
        _fragen = ImposterKiste.Ziehen(Runden, stapel, Schluessel, raum.GespielteFragen);
        RundenGesamt = _fragen.Count;
        return _fragen.Count == 0 ? "Es sind keine Schätzfragen da." : null;
    }

    private static string Schluessel(Schaetzfrage f) => "circa:" + f.Q;

    protected override void GeheimStarten(Raum raum)
    {
        raum.GespielteFragen.Add(Schluessel(Aktuell));
        _zahlen.Clear();
        _naechste.Clear();
        PhaseSetzen(Phase.Geheim, _schaetzzeit);
    }

    protected override void GeheimBeendet(Raum raum) => DiskussionStarten();

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        switch (Jetzt, typ)
        {
            case (Phase.Geheim, "zahl"):
                if (Zahl(d, "wert") is not { } wert) return false;
                _zahlen[von.Id] = Math.Clamp(wert, Aktuell.Min, Aktuell.Max);
                Fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;
            case (Phase.Geheim, "aendern"):
                return Fertig.Remove(von.Id);
        }
        return false;
    }

    /// <summary>Wer die echte Frage hatte und am nächsten dran war, bekommt einen Bonus.</summary>
    protected override void ExtraPunkte(Raum raum)
    {
        if (Aktuell.A is not { } a) return;
        var ehrlich = _zahlen.Where(z => !Imposter.Contains(z.Key)).ToArray();
        if (ehrlich.Length == 0) return;
        var beste = ehrlich.Min(z => Math.Abs(z.Value - a));
        foreach (var (id, wert) in ehrlich)
            if (Math.Abs(wert - a) == beste && _naechste.Add(id)) Gutschreiben(raum, id, PunkteNaechster);
    }

    protected override Dictionary<string, object?> EinstellungenAnsicht() => new()
    {
        ["andereFrage"] = _andereFrage,
        ["fragenart"] = _fragenart,
        ["schaetzzeit"] = _schaetzzeit,
    };

    protected override void LobbyAnsicht(Dictionary<string, object?> v) => v["anzahl"] = ImposterKiste.Schaetzfragen.Length;

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Raum raum, Spieler fuer)
    {
        var f = Aktuell;
        v["andereFrage"] = _andereFrage;
        v["einheit"] = f.Unit;
        v["min"] = f.Min;
        v["max"] = f.Max;
        v["meineZahl"] = _zahlen.TryGetValue(fuer.Id, out var z) ? z : null;

        if (Jetzt == Phase.Geheim)
        {
            if (!Dabei.Contains(fuer.Id)) return;
            var imposter = Imposter.Contains(fuer.Id);
            // Bei "andere Frage" darf die Ansicht nichts enthalten, was den Imposter warnt.
            if (_andereFrage) { v["frage"] = imposter ? f.Imp : f.Q; return; }
            v["binImposter"] = imposter;
            v["frage"] = imposter ? null : f.Q;
            v["hinweis"] = imposter ? f.Hint : null;
            return;
        }

        v["frage"] = f.Q;
        v["zahlen"] = _zahlen;
        if (Dabei.Contains(fuer.Id))
        {
            var imposter = Imposter.Contains(fuer.Id);
            v["binImposter"] = imposter;
            if (imposter && _andereFrage) v["meineFrage"] = f.Imp;
        }
        if (Jetzt == Phase.Aufloesung)
        {
            v["antwort"] = f.A;
            v["imposterFrage"] = _andereFrage ? f.Imp : null;
            v["imposterAntwort"] = _andereFrage ? f.ImpA : null;
            v["hinweis"] = _andereFrage ? null : f.Hint;
            v["naechste"] = _naechste;
        }
    }
}
