using System.Text.Json;

namespace Krawallkiste;

public record Zettel(string Kategorie, string Text);
public record ZettelKategorie(string Id, string Name, Zettel[] Zettel);

/// <summary>Einfache Aufgabenlisten aus data/zettel: pro Kategorie ein Name und lauter Texte.</summary>
public static class Zettelkasten
{
    private record Roh(string Id, string Name, string[] Texte);

    public static readonly ZettelKategorie[] Persoenlich = Lesen("persoenlich.json");
    public static readonly ZettelKategorie[] Gedanken = Lesen("gedanken.json");
    public static readonly ZettelKategorie[] Skalen = Lesen("skalen.json");
    public static readonly ZettelKategorie[] Aufzaehlen = Lesen("aufzaehlen.json");
    public static readonly ZettelKategorie[] Leute = Lesen("leute.json");
    public static readonly ZettelKategorie[] Probleme = Lesen("probleme.json");
    public static readonly ZettelKategorie[] Ranglisten = Lesen("ranglisten.json");

    private static ZettelKategorie[] Lesen(string datei)
    {
        var pfad = new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory }
            .Select(o => Path.Combine(o, "data", "zettel", datei)).FirstOrDefault(File.Exists);
        if (pfad == null) { Console.WriteLine($"  ! {datei} fehlt"); return []; }
        var roh = JsonSerializer.Deserialize<Roh[]>(File.ReadAllText(pfad), new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        return [.. roh.Select(k => new ZettelKategorie(k.Id, k.Name, [.. k.Texte.Select(t => new Zettel(k.Id, t))]))];
    }
}
