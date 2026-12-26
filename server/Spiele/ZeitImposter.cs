using System.Text.Json;

namespace Krawallkiste;

/// <summary>
/// Alle kennen eine Zielzeit und stoppen reihum blind eine Uhr. Der Imposter kennt sie nicht
/// und kann sich nur an den Zeiten der anderen orientieren.
/// </summary>
public class ZeitImposter : ImposterBasis
{
    private const int PunkteGenauester = 50, SekundenProZug = 75;
    private const int MinMs = 300, MaxMs = 60_000;

    /// <summary>Ms null = nicht gestoppt.</summary>
    private record Stopp(string Id, int? Ms, int Durchgang);

    public override string Id => "zeit-imposter";
    protected override string GeheimName => "karte";

    // Einstellungen
    private int _durchgaenge = 1;
    private string _laenge = "kurz"; // kurz, mittel, lang
    /// <summary>False: Der Erste ist nie der Imposter, weil der sonst gar nichts zum Orientieren hätte.</summary>
    private bool _darfAnfangen;

    // Laufende Runde
    private int _ziel, _dran, _durchgang;
    private DateTime? _laeuftSeit;
    private readonly List<Stopp> _zeiten = [];
    private readonly HashSet<string> _naechste = [];

    public override void Einstellen(JsonElement d)
    {
        base.Einstellen(d);
        if (Zahl(d, "durchgaenge") is { } n) _durchgaenge = (int)Math.Clamp(n, 1, 3);
        if (Text(d, "laenge") is "kurz" or "mittel" or "lang") _laenge = Text(d, "laenge")!;
        _darfAnfangen = Schalter(d, "darfAnfangen") ?? _darfAnfangen;
    }

    protected override string? Vorbereiten(Raum raum)
    {
        RundenGesamt = Runden;
        _ziel = 0;
        return null;
    }

    protected override void GeheimStarten(Raum raum)
    {
        var (von, bis) = _laenge switch { "lang" => (10, 25), "mittel" => (5, 15), _ => (3, 9) };
        var vorher = _ziel;
        do _ziel = Random.Shared.Next(von, bis + 1); while (_ziel == vorher);
        _zeiten.Clear();
        _naechste.Clear();
        _laeuftSeit = null;
        _dran = 0;
        _durchgang = 1;
        if (!_darfAnfangen && Imposter.Contains(Dabei[0]))
        {
            // Mit einem zufälligen Ehrlichen tauschen, sonst säße der Imposter auffällig oft auf Platz zwei.
            var ehrliche = Enumerable.Range(0, Dabei.Count).Where(i => !Imposter.Contains(Dabei[i])).ToArray();
            var i = ehrliche[Random.Shared.Next(ehrliche.Length)];
            (Dabei[0], Dabei[i]) = (Dabei[i], Dabei[0]);
        }
        PhaseSetzen(Phase.Geheim, 45);
    }

    protected override void GeheimBeendet(Raum raum)
    {
        PhaseSetzen(Phase.Hinweise, SekundenProZug);
        AbwesendeUeberspringen(raum);
    }

    protected override IEnumerable<string> Erwartet => Jetzt == Phase.Hinweise ? [Dabei[_dran]] : Dabei;

    /// <summary>Der Zug ist vorbei, egal ob gestoppt, abgelaufen oder übersprungen.</summary>
    protected override void HinweiseWeiter(Raum raum)
    {
        ZugBeenden(null);
        AbwesendeUeberspringen(raum);
    }

    private void ZugBeenden(int? ms)
    {
        _zeiten.Add(new(Dabei[_dran], ms, _durchgang));
        _laeuftSeit = null;
        if (++_dran == Dabei.Count) { _dran = 0; _durchgang++; }
        if (_durchgang > _durchgaenge) { _durchgang = _durchgaenge; DiskussionStarten(); }
        else PhaseSetzen(Phase.Hinweise, SekundenProZug);
    }

    private void AbwesendeUeberspringen(Raum raum)
    {
        while (Jetzt == Phase.Hinweise && raum.Spieler.Any(s => s.Da) && raum.Finde(Dabei[_dran]) is not { Da: true }) ZugBeenden(null);
    }

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        switch (Jetzt, typ)
        {
            case (Phase.Geheim, "gesehen"):
                Fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Hinweise, "los") when Dabei[_dran] == von.Id:
                _laeuftSeit = DateTime.UtcNow;
                return true;

            // Gemessen wird auf dem Gerät, sonst zählte die Verzögerung im Netz mit.
            // Länger als hier vergangen (mit etwas Luft) kann es aber nicht gewesen sein.
            case (Phase.Hinweise, "stopp") when Dabei[_dran] == von.Id && _laeuftSeit is { } seit && Zahl(d, "ms") is { } ms:
                var hoechstens = (DateTime.UtcNow - seit).TotalMilliseconds + 1500;
                ZugBeenden((int)Math.Clamp(Math.Min(ms, hoechstens), MinMs, MaxMs));
                AbwesendeUeberspringen(raum);
                return true;
        }
        return false;
    }

    /// <summary>Wer die Zielzeit kannte und am genauesten war, bekommt einen Bonus.</summary>
    protected override void ExtraPunkte(Raum raum)
    {
        var ehrlich = _zeiten.Where(z => z.Ms != null && !Imposter.Contains(z.Id)).ToArray();
        if (ehrlich.Length == 0) return;
        int Daneben(Stopp z) => Math.Abs(z.Ms!.Value - _ziel * 1000);
        var beste = ehrlich.Min(Daneben);
        foreach (var z in ehrlich)
            if (Daneben(z) == beste && _naechste.Add(z.Id)) Gutschreiben(raum, z.Id, PunkteGenauester);
    }

    protected override Dictionary<string, object?> EinstellungenAnsicht() => new()
    {
        ["durchgaenge"] = _durchgaenge,
        ["laenge"] = _laenge,
        ["darfAnfangen"] = _darfAnfangen,
    };

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Raum raum, Spieler fuer)
    {
        var offen = Jetzt == Phase.Aufloesung;
        if (Dabei.Contains(fuer.Id))
        {
            var imposter = Imposter.Contains(fuer.Id);
            v["binImposter"] = imposter;
            v["wort"] = imposter && !offen ? null : $"{_ziel} Sekunden";
            v["kategorie"] = imposter && !offen ? null : "Deine Zielzeit";
        }
        v["durchgang"] = _durchgang;
        v["durchgaenge"] = _durchgaenge;
        v["zeiten"] = _zeiten;
        if (Jetzt == Phase.Hinweise)
        {
            v["dran"] = Dabei[_dran];
            v["laeuft"] = _laeuftSeit != null;
            // Keine Uhr im Zug: An ihr könnte man die Sekunden einfach ablesen.
            v["restMs"] = null;
        }
        if (offen)
        {
            v["wort"] = $"{_ziel} Sekunden";
            v["naechste"] = _naechste;
        }
    }
}
