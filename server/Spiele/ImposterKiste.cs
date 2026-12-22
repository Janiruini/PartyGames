using System.Text.Json;

namespace Krawallkiste;

public record GeheimWort(string Kategorie, string Wort, string[] Hilfen);
public record WortKategorie(string Id, string Name, string Icon, GeheimWort[] Woerter);

/// <summary>Eine Schätzfrage samt der abweichenden Frage für den Imposter. Antwort null = Meinungsfrage.</summary>
public record Schaetzfrage(string Q, long? A, string Unit, string Imp, long? ImpA, string Hint, long Min, long Max);

/// <summary>Wörter und Schätzfragen für beide Imposter-Spiele, einmal beim ersten Zugriff geladen.</summary>
public static class ImposterKiste
{
    private record RohWort(string W, string[] H);
    private record RohKategorie(string Id, string Name, string Icon, List<RohWort> Words);

    private static readonly JsonSerializerOptions Optionen = new(JsonSerializerDefaults.Web);
    private static readonly string Ordner =
        new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory }
            .Select(o => Path.Combine(o, "data"))
            .FirstOrDefault(o => Directory.Exists(Path.Combine(o, "woerter"))) ?? "data";

    public static readonly WortKategorie[] Kategorien = [.. Dateien("woerter")
        .Select(Lesen<RohKategorie>).OfType<RohKategorie>()
        .Select(k => new WortKategorie(k.Id, k.Name, k.Icon,
            [.. k.Words.Select(w => new GeheimWort(k.Id, w.W.Trim(), w.H))]))
        .OrderBy(k => k.Name, StringComparer.OrdinalIgnoreCase)];

    public static readonly Schaetzfrage[] Schaetzfragen =
        [.. Dateien("schaetzen").SelectMany(d => Lesen<List<Schaetzfrage>>(d) ?? [])];

    private static IEnumerable<string> Dateien(string unterordner)
    {
        var pfad = Path.Combine(Ordner, unterordner);
        return Directory.Exists(pfad) ? Directory.GetFiles(pfad, "*.json").Order() : [];
    }

    private static T? Lesen<T>(string datei) where T : class
    {
        try { return JsonSerializer.Deserialize<T>(File.ReadAllText(datei), Optionen); }
        catch (JsonException e)
        {
            Console.WriteLine($"  ! {Path.GetFileName(datei)} übersprungen: {e.Message}");
            return null;
        }
    }

    /// <summary>
    /// Zieht zufällig, aber reihum aus den Stapeln. Schon Gespieltes kommt erst wieder, wenn der Rest nicht reicht.
    /// </summary>
    public static List<T> Ziehen<T>(int anzahl, IEnumerable<T[]> stapel, Func<T, string> schluessel, HashSet<string> gespielt)
    {
        var alle = stapel.Where(s => s.Length > 0).ToArray();
        if (alle.Sum(s => s.Count(x => !gespielt.Contains(schluessel(x)))) < anzahl)
            foreach (var x in alle.SelectMany(s => s)) gespielt.Remove(schluessel(x));

        Random.Shared.Shuffle(alle);
        var schlangen = alle.Select(s =>
        {
            var frei = s.Where(x => !gespielt.Contains(schluessel(x))).ToArray();
            Random.Shared.Shuffle(frei);
            return new Queue<T>(frei);
        }).ToArray();

        var ergebnis = new List<T>();
        while (ergebnis.Count < anzahl && schlangen.Any(s => s.Count > 0))
            foreach (var s in schlangen)
                if (ergebnis.Count < anzahl && s.TryDequeue(out var x)) ergebnis.Add(x);
        return ergebnis;
    }
}
