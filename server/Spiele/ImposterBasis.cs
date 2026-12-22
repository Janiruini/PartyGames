using System.Text.Json;

namespace Krawallkiste;

/// <summary>
/// Was beide Imposter-Spiele gemeinsam haben: Rollen auslosen, diskutieren, abstimmen, Punkte.
/// Ablauf: Geheim -> (Hinweise) -> Diskussion -> Abstimmung -> (Rettung) -> Aufloesung -> ... -> Ende
/// </summary>
public abstract class ImposterBasis : IPartySpiel
{
    protected const int PunkteErkannt = 100;
    protected const int PunkteEntkommen = 200;

    protected enum Phase { Lobby, Geheim, Hinweise, Diskussion, Abstimmung, Rettung, Aufloesung, Ende }

    public abstract string Id { get; }
    public int MinSpieler => 3;
    public bool Laeuft => Jetzt != Phase.Lobby;
    public bool Vorbei => Jetzt == Phase.Ende;

    // Einstellungen
    protected int Runden = 5;
    protected int ImposterZahl = 1;
    /// <summary>Sekunden zum Diskutieren. 0 schaltet alle Zeitlimits ab.</summary>
    protected int Redezeit = 120;

    // Laufende Partie
    protected Phase Jetzt = Phase.Lobby;
    protected int Runde;
    protected int RundenGesamt;
    protected bool Abgebrochen;
    protected readonly List<string> Dabei = [];
    protected readonly HashSet<string> Imposter = [];
    protected readonly HashSet<string> Fertig = [];
    protected readonly HashSet<string> Angeklagt = [];
    protected readonly Dictionary<string, string[]> Stimmen = [];
    protected readonly Dictionary<string, int> Gewinn = [];
    private DateTime? _bis;
    /// <summary>Zählt jeden Phasenwechsel, damit ein doppelter Tipp auf "Weiter" nicht gleich zwei Phasen überspringt.</summary>
    private int _schritt;

    // Das unterscheidet die Spiele
    protected abstract string GeheimName { get; }
    /// <summary>Zieht die Inhalte der Partie und setzt RundenGesamt. Rückgabe: Fehlermeldung oder null.</summary>
    protected abstract string? Vorbereiten(Raum raum);
    protected abstract void GeheimStarten(Raum raum);
    protected abstract void GeheimBeendet(Raum raum);
    protected abstract bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d);
    protected abstract void EigeneAnsicht(Dictionary<string, object?> v, Raum raum, Spieler fuer);
    protected abstract Dictionary<string, object?> EinstellungenAnsicht();
    protected virtual void HinweiseWeiter(Raum raum) => DiskussionStarten();
    protected virtual void NachAbstimmung(Raum raum) => Aufloesen(raum);
    protected virtual void ExtraPunkte(Raum raum) { }

    public virtual void Einstellen(JsonElement d)
    {
        if (Zahl(d, "runden") is { } r) Runden = (int)Math.Clamp(r, 1, 30);
        if (Zahl(d, "imposter") is { } i) ImposterZahl = (int)Math.Clamp(i, 1, 3);
        if (Zahl(d, "redezeit") is { } s) Redezeit = s <= 0 ? 0 : (int)Math.Clamp(s, 30, 600);
    }

    public string? Start(Raum raum)
    {
        if (Vorbereiten(raum) is { } fehler) return fehler;
        Runde = 0;
        RundeStarten(raum);
        return null;
    }

    public void Beenden() => Jetzt = Phase.Lobby;

    /// <summary>Wer mitten in einer Runde dazukommt, schaut zu und ist ab der nächsten dabei.</summary>
    public void SpielerDazu(Spieler s) { }

    private void RundeStarten(Raum raum)
    {
        Dabei.Clear(); Imposter.Clear(); Fertig.Clear(); Angeklagt.Clear(); Stimmen.Clear(); Gewinn.Clear();
        Abgebrochen = false;

        var ids = raum.Spieler.Where(s => s.Da).Select(s => s.Id).ToArray();
        if (ids.Length < MinSpieler) { PhaseSetzen(Phase.Ende, 0); return; }
        Random.Shared.Shuffle(ids);
        // Die Unwissenden müssen immer in der Mehrheit sein, sonst ist die Abstimmung witzlos.
        foreach (var id in ids.Take(Math.Min(ImposterZahl, (ids.Length - 1) / 2))) Imposter.Add(id);
        Random.Shared.Shuffle(ids);
        Dabei.AddRange(ids);
        GeheimStarten(raum);
    }

    protected void PhaseSetzen(Phase phase, int sekunden)
    {
        Jetzt = phase;
        _schritt++;
        Fertig.Clear();
        UhrStellen(sekunden);
    }

    protected void UhrStellen(int sekunden) =>
        _bis = Redezeit == 0 || sekunden <= 0 ? null : DateTime.UtcNow.AddSeconds(sekunden);

    protected void DiskussionStarten() => PhaseSetzen(Phase.Diskussion, Redezeit);

    public bool Nachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        // Der Host darf jede Phase abkürzen, falls jemand nicht reagiert.
        if (typ == "weiter")
        {
            if (von.Id != raum.HostId || Jetzt == Phase.Ende || Zahl(d, "schritt") != _schritt) return false;
            NaechstePhase(raum);
            return true;
        }
        if (!Dabei.Contains(von.Id)) return false;

        switch (Jetzt, typ)
        {
            case (Phase.Diskussion, "bereit"):
                if (!Fertig.Remove(von.Id)) Fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Abstimmung, "stimme") when !Fertig.Contains(von.Id):
                if (!d.TryGetProperty("ids", out var liste) || liste.ValueKind != JsonValueKind.Array) return false;
                var ids = liste.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String)
                    .Select(x => x.GetString()!).Distinct().ToArray();
                if (ids.Length != Imposter.Count || ids.Contains(von.Id) || !ids.All(Dabei.Contains)) return false;
                Stimmen[von.Id] = ids;
                Fertig.Add(von.Id);
                WeiterWennAlleFertig(raum);
                return true;
        }
        return EigeneNachricht(raum, von, typ, d);
    }

    public bool Tick(Raum raum)
    {
        if (Jetzt is Phase.Lobby or Phase.Aufloesung or Phase.Ende) return false;
        var weg = Dabei.Where(id => raum.Finde(id) is not { Gegangen: false }).ToHashSet();
        if (Imposter.All(weg.Contains) || Dabei.Count - weg.Count < MinSpieler)
        {
            Abgebrochen = true;
            PhaseSetzen(Phase.Aufloesung, 0);
            return true;
        }
        // Etwas Luft: die Handys schicken bei 0 noch ab, was gerade eingestellt ist.
        if (_bis is { } bis && DateTime.UtcNow > bis.AddSeconds(1.5)) { NaechstePhase(raum); return true; }
        return WeiterWennAlleFertig(raum);
    }

    /// <summary>Auf wen in dieser Phase gewartet wird.</summary>
    protected virtual IEnumerable<string> Erwartet => Dabei;

    protected bool WeiterWennAlleFertig(Raum raum)
    {
        var da = Erwartet.Where(id => raum.Finde(id) is { Da: true }).ToArray();
        // Ist gerade niemand verbunden, bleibt das Spiel stehen statt durchzulaufen.
        if (!raum.Spieler.Any(s => s.Da)) return false;
        var fertig = da.Count(Fertig.Contains);
        var genug = Jetzt == Phase.Diskussion ? fertig * 2 > da.Length : fertig == da.Length;
        if (!genug) return false;
        NaechstePhase(raum);
        return true;
    }

    private void NaechstePhase(Raum raum)
    {
        switch (Jetzt)
        {
            case Phase.Geheim: GeheimBeendet(raum); break;
            case Phase.Hinweise: HinweiseWeiter(raum); break;
            case Phase.Diskussion: PhaseSetzen(Phase.Abstimmung, 45); break;
            case Phase.Abstimmung: Auszaehlen(); NachAbstimmung(raum); break;
            case Phase.Rettung: Aufloesen(raum); break;
            case Phase.Aufloesung:
                if (Runde + 1 < RundenGesamt) { Runde++; RundeStarten(raum); }
                else PhaseSetzen(Phase.Ende, 0);
                break;
        }
    }

    /// <summary>Angeklagt ist, wer eindeutig unter den Meistgewählten liegt. Bei Gleichstand kommt man davon.</summary>
    private void Auszaehlen()
    {
        var zahl = Dabei.ToDictionary(id => id, id => Stimmen.Values.Count(s => s.Contains(id)));
        foreach (var (id, n) in zahl)
            if (n > 0 && zahl.Values.Count(m => m >= n) <= Imposter.Count) Angeklagt.Add(id);
    }

    protected void Aufloesen(Raum raum)
    {
        foreach (var (id, wahl) in Stimmen)
            if (!Imposter.Contains(id))
                Gutschreiben(raum, id, wahl.Count(Imposter.Contains) * PunkteErkannt / Imposter.Count);
        foreach (var id in Imposter)
            if (!Angeklagt.Contains(id)) Gutschreiben(raum, id, PunkteEntkommen);
        ExtraPunkte(raum);
        PhaseSetzen(Phase.Aufloesung, 0);
    }

    protected void Gutschreiben(Raum raum, string id, int punkte)
    {
        if (punkte == 0 || raum.Finde(id) is not { } s) return;
        s.Punkte += punkte;
        Gewinn[id] = Gewinn.GetValueOrDefault(id) + punkte;
    }

    public object Ansicht(Raum raum, Spieler fuer)
    {
        var v = new Dictionary<string, object?>
        {
            ["phase"] = Jetzt switch
            {
                Phase.Geheim => GeheimName,
                Phase.Aufloesung => "aufloesung",
                _ => Jetzt.ToString().ToLowerInvariant(),
            },
        };
        if (Jetzt is Phase.Lobby or Phase.Ende)
        {
            var e = EinstellungenAnsicht();
            e["runden"] = Runden;
            e["imposter"] = ImposterZahl;
            e["redezeit"] = Redezeit;
            v["einstellungen"] = e;
            if (Jetzt == Phase.Lobby) LobbyAnsicht(v);
            return v;
        }

        v["schritt"] = _schritt;
        v["runde"] = Runde + 1;
        v["runden"] = RundenGesamt;
        v["dabei"] = Dabei.Contains(fuer.Id);
        v["dabeiIds"] = Dabei;
        v["fertig"] = Fertig;
        v["imposterZahl"] = Imposter.Count;
        v["restMs"] = _bis is { } b ? Math.Max(0, (int)(b - DateTime.UtcNow).TotalMilliseconds) : null;
        if (Jetzt == Phase.Abstimmung) v["meineStimme"] = Stimmen.GetValueOrDefault(fuer.Id);
        if (Jetzt == Phase.Aufloesung)
        {
            v["abgebrochen"] = Abgebrochen;
            v["imposter"] = Imposter;
            v["angeklagt"] = Angeklagt;
            v["stimmen"] = Stimmen;
            v["gewinn"] = Gewinn;
            v["letzte"] = Runde + 1 == RundenGesamt;
        }
        EigeneAnsicht(v, raum, fuer);
        return v;
    }

    protected virtual void LobbyAnsicht(Dictionary<string, object?> v) { }

    protected static long? Zahl(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.Number && x.TryGetInt64(out var n) ? n : null;
    protected static string? Text(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.String ? x.GetString() : null;
    protected static bool? Schalter(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind is JsonValueKind.True or JsonValueKind.False ? x.GetBoolean() : null;
}
