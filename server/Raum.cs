using System.Text.Json;
using System.Threading.Channels;

namespace Krawallkiste;

public class Spieler
{
    public required string Id { get; init; }
    public required string Geheimnis { get; init; }
    public required string Name { get; set; }
    public int Figur { get; set; }
    public int Punkte { get; set; }
    public bool Gegangen { get; set; }
    public Channel<string>? Leitung { get; set; }
    public DateTime WegSeit { get; set; } = DateTime.UtcNow;

    public bool Online => Leitung != null;
    /// <summary>Kurz gesperrte Handys zählen noch als da, damit die Runde nicht ohne sie weiterläuft.</summary>
    public bool Da => !Gegangen && (Online || DateTime.UtcNow - WegSeit < TimeSpan.FromSeconds(20));
}

public class Raum(string code, Fragenkiste fragen)
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public readonly object Sperre = new();
    public string Code { get; } = code;
    public List<Spieler> Spieler { get; } = [];
    public string HostId { get; private set; } = "";
    public IPartySpiel Spiel { get; private set; } = SpieleRegal.Alle["glatt-gelogen"](fragen);
    public HashSet<string> GespielteFragen { get; } = [];
    public DateTime LetztesLeben { get; private set; } = DateTime.UtcNow;

    public Spieler? Finde(string id) => Spieler.FirstOrDefault(s => s.Id == id);

    public (Spieler? spieler, string? fehler) Betreten(string name, string? geheimnis)
    {
        var bekannt = geheimnis == null ? null : Spieler.FirstOrDefault(s => s.Geheimnis == geheimnis);
        if (bekannt != null) { bekannt.Gegangen = false; return (bekannt, null); }

        name = Saeubern(name, 14);
        if (name.Length == 0) return (null, "Du brauchst noch einen Namen.");
        var gleich = Spieler.FirstOrDefault(s => s.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
        if (gleich != null)
        {
            if (gleich.Online) return (null, $"{name} gibt es hier schon. Nimm einen anderen Namen.");
            gleich.Gegangen = false;
            return (gleich, null);
        }

        var neu = new Spieler
        {
            Id = Guid.NewGuid().ToString("N")[..8],
            Geheimnis = Guid.NewGuid().ToString("N"),
            Name = name,
            Figur = FreieFigur(),
        };
        Spieler.Add(neu);
        if (HostId == "") HostId = neu.Id;
        if (Spiel.Laeuft) Spiel.SpielerDazu(neu);
        return (neu, null);
    }

    private int FreieFigur()
    {
        // Erst neue Farben (8 Stück), dann beliebige freie Figuren.
        var farben = Spieler.Select(s => s.Figur % 8).ToHashSet();
        for (var i = 0; i < 60; i++)
        {
            var f = Random.Shared.Next(120);
            if (farben.Count >= 8 ? Spieler.All(s => s.Figur != f) : !farben.Contains(f % 8)) return f;
        }
        return Random.Shared.Next(120);
    }

    public static string Saeubern(string? text, int max)
    {
        var s = string.Join(' ', (text ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        s = new string(s.Where(c => !char.IsControl(c)).ToArray());
        if (s.Length <= max) return s;
        if (char.IsHighSurrogate(s[max - 1])) max--;
        return s[..max].Trim();
    }

    public void Verbinden(Spieler s, Channel<string> leitung)
    {
        s.Leitung?.Writer.TryComplete();
        s.Leitung = leitung;
    }

    public void Trennen(Spieler s, Channel<string> leitung)
    {
        if (s.Leitung != leitung) return; // schon durch neue Verbindung ersetzt
        s.Leitung = null;
        s.WegSeit = DateTime.UtcNow;
        AnAlle();
    }

    public void Nachricht(Spieler von, string typ, JsonElement daten)
    {
        var host = von.Id == HostId;
        switch (typ)
        {
            case "figur" when !Spiel.Laeuft:
                von.Figur = FreieFigur();
                break;
            case "gehen":
                von.Gegangen = true;
                if (!Spiel.Laeuft) Spieler.Remove(von);
                HostPruefen();
                break;
            case "spiel" when host && !Spiel.Laeuft:
                if (daten.TryGetProperty("id", out var id) && SpieleRegal.Alle.TryGetValue(id.GetString() ?? "", out var bauen))
                    Spiel = bauen(fragen);
                break;
            case "einstellen" when host && !Spiel.Laeuft:
                Spiel.Einstellen(daten);
                break;
            case "start" when host && !Spiel.Laeuft:
                if (Spieler.Count(s => s.Da) < Spiel.MinSpieler) { Fehler(von, $"Ihr braucht mindestens {Spiel.MinSpieler} Leute."); return; }
                foreach (var s in Spieler) s.Punkte = 0;
                if (Spiel.Start(this) is { } fehler) { Fehler(von, fehler); return; }
                break;
            case "lobby" when host && Spiel.Laeuft:
                Spiel.Beenden();
                Spieler.RemoveAll(s => s.Gegangen);
                foreach (var s in Spieler) s.Punkte = 0;
                break;
            default:
                if (!Spiel.Laeuft || !Spiel.Nachricht(this, von, typ, daten)) return;
                break;
        }
        AnAlle();
    }

    public void Tick()
    {
        var geaendert = HostPruefen();
        if (Spiel.Laeuft) geaendert |= Spiel.Tick(this);
        else geaendert |= Spieler.RemoveAll(s => !s.Online && DateTime.UtcNow - s.WegSeit > TimeSpan.FromMinutes(2)) > 0;
        if (Spieler.Any(s => s.Online)) LetztesLeben = DateTime.UtcNow;
        if (geaendert) AnAlle();
    }

    private bool HostPruefen()
    {
        if (Finde(HostId) is { Da: true }) return false;
        var neu = Spieler.FirstOrDefault(s => s.Online && !s.Gegangen);
        if (neu == null || neu.Id == HostId) return false;
        HostId = neu.Id;
        return true;
    }

    public static void Fehler(Spieler s, string text) =>
        s.Leitung?.Writer.TryWrite(JsonSerializer.Serialize(new { t = "fehler", text }, Json));

    /// <summary>Kurze Meldung an alle anderen, ohne den ganzen Spielstand neu zu schicken.</summary>
    public void Funken(object nachricht, string ausser)
    {
        var text = JsonSerializer.Serialize(nachricht, Json);
        foreach (var s in Spieler.Where(s => s.Id != ausser && s.Online && !s.Gegangen)) s.Leitung!.Writer.TryWrite(text);
    }

    public void AnAlle()
    {
        var liste = Spieler.Where(s => !s.Gegangen || Spiel.Laeuft)
            .Select(s => new { s.Id, s.Name, s.Figur, s.Punkte, online = s.Da && s.Online, weg = s.Gegangen }).ToArray();
        foreach (var s in Spieler.Where(s => s.Online && !s.Gegangen))
            s.Leitung!.Writer.TryWrite(JsonSerializer.Serialize(new
            {
                t = "stand",
                code = Code,
                ich = s.Id,
                host = HostId,
                teilen = Zugang.Adresse,
                spieler = liste,
                laeuft = Spiel.Laeuft,
                minSpieler = Spiel.MinSpieler,
                spielId = Spiel.Id,
                spiel = Spiel.Ansicht(this, s),
            }, Json));
    }
}
