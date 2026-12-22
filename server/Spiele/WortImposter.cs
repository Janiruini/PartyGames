using System.Text.Json;

namespace Krawallkiste;

/// <summary>Alle kennen das geheime Wort, nur der Imposter nicht. Reihum gibt jeder einen Hinweis.</summary>
public class WortImposter : ImposterBasis
{
    private const int PunkteErraten = 100;
    private const int MaxHinweis = 30;

    private record Hinweis(string Id, string? Text, int Durchgang);

    public override string Id => "wort-imposter";
    protected override string GeheimName => "karte";

    // Einstellungen
    protected HashSet<string> Auswahl = [.. ImposterKiste.Kategorien.Select(k => k.Id)];
    private bool _hilfswort = true;
    private bool _kategorieZeigen;
    /// <summary>True: Hinweise werden eingetippt (jeder sitzt woanders). False: laut gesagt.</summary>
    protected bool Tippen;
    private int _durchgaenge = 2;

    // Laufende Runde
    private List<GeheimWort> _woerter = [];
    private string _hilfe = "";
    private int _dran;
    private int _durchgang;
    private readonly List<Hinweis> _hinweise = [];
    private readonly Dictionary<string, string> _tipps = [];
    private readonly HashSet<string> _erraten = [];

    private GeheimWort Aktuell => _woerter[Runde];

    public override void Einstellen(JsonElement d)
    {
        base.Einstellen(d);
        _hilfswort = Schalter(d, "hilfswort") ?? _hilfswort;
        _kategorieZeigen = Schalter(d, "kategorieZeigen") ?? _kategorieZeigen;
        Tippen = Schalter(d, "tippen") ?? Tippen;
        if (Zahl(d, "durchgaenge") is { } n) _durchgaenge = (int)Math.Clamp(n, 1, 4);
        if (d.TryGetProperty("kategorien", out var k) && k.ValueKind == JsonValueKind.Array)
            Auswahl = [.. k.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!)
                .Where(id => ImposterKiste.Kategorien.Any(x => x.Id == id))];
    }

    protected override string? Vorbereiten(Raum raum)
    {
        if (Auswahl.Count == 0) return "Wähl mindestens eine Kategorie aus.";
        _woerter = ImposterKiste.Ziehen(Runden,
            ImposterKiste.Kategorien.Where(k => Auswahl.Contains(k.Id)).Select(k => k.Woerter),
            Schluessel, raum.GespielteFragen);
        RundenGesamt = _woerter.Count;
        return _woerter.Count == 0 ? "Zu diesen Kategorien gibt es keine Wörter." : null;
    }

    private static string Schluessel(GeheimWort w) => "wort:" + w.Wort;

    protected override void GeheimStarten(Raum raum)
    {
        raum.GespielteFragen.Add(Schluessel(Aktuell));
        _hilfe = Aktuell.Hilfen[Random.Shared.Next(Aktuell.Hilfen.Length)];
        _hinweise.Clear(); _tipps.Clear(); _erraten.Clear();
        _dran = 0;
        _durchgang = 1;
        // Als Imposter anzufangen ist brutal. Darf passieren, aber seltener als durch puren Zufall.
        if (Imposter.Contains(Dabei[0]) && Random.Shared.Next(2) == 0)
        {
            var i = Dabei.FindIndex(id => !Imposter.Contains(id));
            (Dabei[0], Dabei[i]) = (Dabei[i], Dabei[0]);
        }
        PhaseSetzen(Phase.Geheim, 45);
    }

    protected override void GeheimBeendet(Raum raum)
    {
        PhaseSetzen(Phase.Hinweise, ZugZeit);
        AbwesendeUeberspringen(raum);
    }

    protected virtual int ZugZeit => Tippen ? 60 : 0;
    protected string WerDran => Dabei[_dran];

    protected override IEnumerable<string> Erwartet => Jetzt switch
    {
        Phase.Hinweise => [Dabei[_dran]],
        Phase.Rettung => Imposter.Where(Angeklagt.Contains),
        _ => Dabei,
    };

    /// <summary>Der Zug ist vorbei, egal ob mit Hinweis, durch Ablauf der Zeit oder weil jemand weg ist.</summary>
    protected override void HinweiseWeiter(Raum raum)
    {
        ZugBeenden();
        AbwesendeUeberspringen(raum);
    }

    private void ZugBeenden()
    {
        var id = Dabei[_dran];
        if (Tippen && !_hinweise.Any(h => h.Id == id && h.Durchgang == _durchgang)) _hinweise.Add(new(id, null, _durchgang));
        if (++_dran == Dabei.Count) { _dran = 0; _durchgang++; }
        if (_durchgang > _durchgaenge) { _durchgang = _durchgaenge; DiskussionStarten(); }
        else PhaseSetzen(Phase.Hinweise, ZugZeit);
    }

    private void AbwesendeUeberspringen(Raum raum)
    {
        while (Jetzt == Phase.Hinweise && raum.Spieler.Any(s => s.Da) && raum.Finde(Dabei[_dran]) is not { Da: true }) ZugBeenden();
    }

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        switch (Jetzt, typ)
        {
            case (Phase.Geheim, "gesehen"):
                Fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Hinweise, "gesagt") when !Tippen && Dabei[_dran] == von.Id:
                HinweiseWeiter(raum);
                return true;

            case (Phase.Hinweise, "hinweis") when Tippen && Dabei[_dran] == von.Id:
                var text = Raum.Saeubern(Text(d, "text"), MaxHinweis);
                var x = GlattGelogen.Vergleichbar(text);
                if (x.Length == 0) { Raum.Fehler(von, "Da fehlt noch dein Hinweis."); return false; }
                if (_hinweise.Any(h => h.Text != null && GlattGelogen.Vergleichbar(h.Text) == x))
                { Raum.Fehler(von, "Das hat schon jemand gesagt."); return false; }
                // Beim Imposter nicht meckern, sonst wüsste er, dass er das Wort getroffen hat.
                if (!Imposter.Contains(von.Id) && Verraet(x)) { Raum.Fehler(von, "Das verrät ja das Wort!"); return false; }
                _hinweise.Add(new(von.Id, text, _durchgang));
                HinweiseWeiter(raum);
                return true;

            case (Phase.Rettung, "tipp") when Erwartet.Contains(von.Id) && !Fertig.Contains(von.Id):
                var tipp = Raum.Saeubern(Text(d, "text"), 40);
                if (tipp.Length == 0) return false;
                _tipps[von.Id] = tipp;
                if (IstWort(tipp)) _erraten.Add(von.Id);
                Fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            // "Ronaldo" statt "Cristiano Ronaldo": Der Host darf einen Tipp durchwinken.
            case (Phase.Aufloesung, "gilt") when von.Id == raum.HostId:
                if (Text(d, "id") is not { } id || !_tipps.ContainsKey(id) || !_erraten.Add(id)) return false;
                Gutschreiben(raum, id, PunkteErraten);
                return true;
        }
        return false;
    }

    private bool Verraet(string hinweis)
    {
        var wort = GlattGelogen.Vergleichbar(Aktuell.Wort);
        return hinweis.Contains(wort) || (hinweis.Length >= 4 && wort.Contains(hinweis));
    }

    private bool IstWort(string tipp)
    {
        string a = GlattGelogen.Vergleichbar(tipp), b = GlattGelogen.Vergleichbar(Aktuell.Wort);
        return a.Length > 0 && (a == b || GlattGelogen.FastGleich(a, b));
    }

    protected override void NachAbstimmung(Raum raum)
    {
        if (Imposter.Overlaps(Angeklagt)) PhaseSetzen(Phase.Rettung, 45); else Aufloesen(raum);
    }

    protected override void ExtraPunkte(Raum raum)
    {
        foreach (var id in _erraten) Gutschreiben(raum, id, PunkteErraten);
    }

    protected override Dictionary<string, object?> EinstellungenAnsicht() => new()
    {
        ["kategorien"] = Auswahl,
        ["hilfswort"] = _hilfswort,
        ["kategorieZeigen"] = _kategorieZeigen,
        ["tippen"] = Tippen,
        ["durchgaenge"] = _durchgaenge,
    };

    protected override void LobbyAnsicht(Dictionary<string, object?> v) =>
        v["kategorien"] = ImposterKiste.Kategorien.Select(k => new { k.Id, k.Name, k.Icon, anzahl = k.Woerter.Length });

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Raum raum, Spieler fuer)
    {
        var kategorie = ImposterKiste.Kategorien.First(k => k.Id == Aktuell.Kategorie).Name;
        var offen = Jetzt == Phase.Aufloesung;
        if (Dabei.Contains(fuer.Id))
        {
            var imposter = Imposter.Contains(fuer.Id);
            v["binImposter"] = imposter;
            v["wort"] = imposter && !offen ? null : Aktuell.Wort;
            v["hilfe"] = imposter && _hilfswort ? _hilfe : null;
            v["kategorie"] = imposter && !_kategorieZeigen && !offen ? null : kategorie;
        }
        v["tippen"] = Tippen;
        v["durchgang"] = _durchgang;
        v["durchgaenge"] = _durchgaenge;
        v["hinweise"] = _hinweise;
        if (Jetzt == Phase.Hinweise) v["dran"] = Dabei[_dran];
        if (Jetzt == Phase.Rettung)
        {
            v["erwischt"] = Erwartet;
            v["darfRaten"] = Erwartet.Contains(fuer.Id);
        }
        if (offen)
        {
            v["wort"] = Aktuell.Wort;
            v["kategorie"] = kategorie;
            v["hilfe"] = _hilfswort ? _hilfe : null;
            v["tipps"] = _tipps;
            v["erraten"] = _erraten;
        }
    }
}
