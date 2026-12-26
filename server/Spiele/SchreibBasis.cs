using System.Globalization;
using System.Text.Json;

namespace Krawallkiste;

/// <summary>
/// Was "Wer hat's geschrieben?", "Gleicher Gedanke", "Ganz klar du!" und "Schlechter Rat" gemeinsam haben: Alle antworten gleichzeitig auf dieselbe Aufgabe.
/// Ablauf: Schreiben -> (Raten) -> Aufloesung -> ... -> Ende
/// </summary>
public abstract class SchreibBasis : IPartySpiel
{
    protected enum Phase { Lobby, Schreiben, Raten, Aufloesung, Ende }

    public abstract string Id { get; }
    public int MinSpieler => 3;
    public bool Laeuft => Jetzt != Phase.Lobby;
    public bool Vorbei => Jetzt == Phase.Ende;

    // Einstellungen
    protected int Runden = 8;
    /// <summary>Sekunden zum Schreiben. 0 schaltet alle Zeitlimits ab.</summary>
    protected int Sekunden = 60;
    private HashSet<string> _kategorien;

    // Laufende Partie
    protected Phase Jetzt = Phase.Lobby;
    protected readonly HashSet<string> Dabei = [];
    protected readonly HashSet<string> Fertig = [];
    protected readonly Dictionary<string, string> Texte = [];
    protected readonly Dictionary<string, int> Gewinn = [];
    private readonly HashSet<string> _tippt = [];
    private List<Zettel> _zettel = [];
    private int _runde;
    private DateTime? _bis;

    protected Zettel Aktuell => _zettel[_runde];
    protected int Runde => _runde + 1;

    // Das unterscheidet die Spiele
    protected abstract ZettelKategorie[] Kasten { get; }
    protected abstract int MaxLaenge { get; }
    /// <summary>Warum diese Antwort nicht geht, oder null.</summary>
    protected abstract string? Einwand(Spieler von, string text);
    protected abstract void SchreibenVorbei(Raum raum);
    protected virtual void RatenVorbei(Raum raum) { }
    protected virtual void PartieStartet() { }
    protected virtual bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d) => false;
    protected virtual void EigeneAnsicht(Dictionary<string, object?> v, Spieler fuer) { }
    protected virtual void EigeneEinstellungen(Dictionary<string, object?> e) { }

    protected SchreibBasis() => _kategorien = [.. Kasten.Select(k => k.Id)];

    public virtual void Einstellen(JsonElement d)
    {
        if (Zahl(d, "runden") is { } r) Runden = Math.Clamp(r, 1, 30);
        if (Zahl(d, "sekunden") is { } s) Sekunden = s <= 0 ? 0 : Math.Clamp(s, 15, 300);
        if (d.TryGetProperty("kategorien", out var k) && k.ValueKind == JsonValueKind.Array)
            _kategorien = [.. k.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!)
                .Where(id => Kasten.Any(x => x.Id == id))];
    }

    public string? Start(Raum raum)
    {
        if (_kategorien.Count == 0) return "Wähl mindestens eine Kategorie aus.";
        _zettel = ImposterKiste.Ziehen(Runden, Kasten.Where(k => _kategorien.Contains(k.Id)).Select(k => k.Zettel), Schluessel, raum.GespielteFragen);
        if (_zettel.Count == 0) return "Dazu gibt es noch keine Aufgaben.";
        _runde = 0;
        PartieStartet();
        RundeStarten(raum);
        return null;
    }

    private string Schluessel(Zettel z) => Id + ":" + z.Text;

    public void Beenden() => Jetzt = Phase.Lobby;

    public void SpielerDazu(Spieler s)
    {
        if (Jetzt == Phase.Schreiben) Dabei.Add(s.Id);
    }

    private void RundeStarten(Raum raum)
    {
        raum.GespielteFragen.Add(Schluessel(Aktuell));
        Dabei.Clear(); Texte.Clear(); Gewinn.Clear();
        foreach (var s in raum.Spieler.Where(s => !s.Gegangen)) Dabei.Add(s.Id);
        PhaseSetzen(Phase.Schreiben, Sekunden);
    }

    protected void PhaseSetzen(Phase phase, int sekunden)
    {
        Jetzt = phase;
        Fertig.Clear();
        _tippt.Clear();
        _bis = Sekunden == 0 || sekunden <= 0 ? null : DateTime.UtcNow.AddSeconds(sekunden);
    }

    public bool Nachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        switch (Jetzt, typ)
        {
            case (Phase.Schreiben, "tippt") when Dabei.Contains(von.Id) && !Fertig.Contains(von.Id):
                var an = d.TryGetProperty("an", out var a) && a.ValueKind == JsonValueKind.True;
                return an ? _tippt.Add(von.Id) : _tippt.Remove(von.Id);

            case (Phase.Schreiben, "antwort") when Dabei.Contains(von.Id):
                var text = Raum.Saeubern(d.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : "", MaxLaenge).TrimEnd('.', ' ');
                if (GlattGelogen.Vergleichbar(text).Length == 0) { Raum.Fehler(von, "Da fehlt noch deine Antwort."); return false; }
                if (Einwand(von, text) is { } einwand) { Raum.Fehler(von, einwand); return false; }
                Texte[von.Id] = char.ToUpper(text[0], CultureInfo.InvariantCulture) + text[1..];
                Fertig.Add(von.Id);
                _tippt.Remove(von.Id);
                WeiterWennAlleFertig(raum);
                return true;

            case (Phase.Schreiben, "aendern"):
                return Fertig.Remove(von.Id);

            case (Phase.Aufloesung, "weiter") when von.Id == raum.HostId && Zahl(d, "runde") == _runde + 1:
                if (_runde + 1 < _zettel.Count) { _runde++; RundeStarten(raum); }
                else PhaseSetzen(Phase.Ende, 0);
                return true;
        }
        return EigeneNachricht(raum, von, typ, d);
    }

    public bool Tick(Raum raum)
    {
        if (Jetzt is not (Phase.Schreiben or Phase.Raten)) return false;
        // Etwas Luft: die Handys schicken bei 0 noch ab, was gerade im Feld steht.
        if (_bis is { } bis && DateTime.UtcNow > bis.AddSeconds(1.5)) { NaechstePhase(raum); return true; }
        return WeiterWennAlleFertig(raum);
    }

    protected bool WeiterWennAlleFertig(Raum raum)
    {
        var offen = raum.Spieler.Any(s => Dabei.Contains(s.Id) && s.Da && !Fertig.Contains(s.Id));
        // Ist gerade niemand verbunden, bleibt das Spiel stehen statt durchzulaufen.
        if (offen || !raum.Spieler.Any(s => s.Da)) return false;
        NaechstePhase(raum);
        return true;
    }

    private void NaechstePhase(Raum raum)
    {
        if (Jetzt == Phase.Schreiben) SchreibenVorbei(raum); else RatenVorbei(raum);
    }

    protected void Gutschreiben(Raum raum, string id, int punkte)
    {
        if (punkte == 0 || raum.Finde(id) is not { } s) return;
        s.Punkte += punkte;
        Gewinn[id] = Gewinn.GetValueOrDefault(id) + punkte;
    }

    public object Ansicht(Raum raum, Spieler fuer)
    {
        var v = new Dictionary<string, object?> { ["phase"] = Jetzt.ToString().ToLowerInvariant() };
        if (Jetzt is Phase.Lobby or Phase.Ende)
        {
            var e = new Dictionary<string, object?> { ["runden"] = Runden, ["sekunden"] = Sekunden, ["kategorien"] = _kategorien };
            EigeneEinstellungen(e);
            v["einstellungen"] = e;
            v["kategorien"] = Kasten.Select(k => new { k.Id, k.Name, anzahl = k.Zettel.Length });
            return v;
        }
        v["runde"] = _runde + 1;
        v["runden"] = _zettel.Count;
        v["frage"] = Aktuell.Text;
        v["kategorie"] = Kasten.First(k => k.Id == Aktuell.Kategorie).Name;
        v["dabei"] = Dabei.Contains(fuer.Id);
        v["dabeiIds"] = Dabei;
        v["fertig"] = Fertig;
        v["meinText"] = Texte.GetValueOrDefault(fuer.Id);
        v["restMs"] = _bis is { } b ? Math.Max(0, (int)(b - DateTime.UtcNow).TotalMilliseconds) : null;
        if (Jetzt == Phase.Schreiben)
        {
            v["tippt"] = _tippt;
            v["maxLaenge"] = MaxLaenge;
        }
        if (Jetzt == Phase.Aufloesung)
        {
            v["gewinn"] = Gewinn;
            v["letzte"] = _runde + 1 == _zettel.Count;
        }
        EigeneAnsicht(v, fuer);
        return v;
    }

    protected static int? Zahl(JsonElement d, string name) =>
        d.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.Number && x.TryGetInt32(out var n) ? n : null;
}
