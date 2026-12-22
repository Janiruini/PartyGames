using System.Text.Json;

namespace Krawallkiste;

public record Frage(string Kategorie, string Text, string Antwort, string[] Auch);

public class Fragenkiste
{
    private record Roh(string Q, string A, string[]? Alt);

    private readonly Dictionary<string, List<Frage>> _proKategorie = new();
    public List<(string Id, string Name, int Anzahl)> Kategorien { get; } = new();

    public Fragenkiste(string datenOrdner)
    {
        var optionen = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        var namen = JsonSerializer.Deserialize<Dictionary<string, string>>(
            File.ReadAllText(Path.Combine(datenOrdner, "kategorien.json")))!;

        foreach (var (id, name) in namen)
        {
            var liste = new List<Frage>();
            // Akzeptiert tiere.json ebenso wie tiere-1.json, tiere-2.json ...
            foreach (var datei in Directory.GetFiles(Path.Combine(datenOrdner, "fragen"), id + "*.json").Order())
            {
                var stamm = Path.GetFileNameWithoutExtension(datei);
                if (stamm != id && !stamm.StartsWith(id + "-")) continue;
                try
                {
                    var roh = JsonSerializer.Deserialize<List<Roh>>(File.ReadAllText(datei), optionen)!;
                    liste.AddRange(roh.Where(r => !string.IsNullOrWhiteSpace(r.Q) && !string.IsNullOrWhiteSpace(r.A))
                        .Select(r => new Frage(id, r.Q.Trim(), r.A.Trim(), r.Alt ?? [])));
                }
                catch (JsonException e)
                {
                    Console.WriteLine($"  ! {Path.GetFileName(datei)} übersprungen: {e.Message}");
                }
            }
            if (liste.Count == 0) continue;
            _proKategorie[id] = liste;
            Kategorien.Add((id, name, liste.Count));
        }
    }

    public int Gesamt => _proKategorie.Values.Sum(l => l.Count);
    public string NameVon(string id) => Kategorien.First(k => k.Id == id).Name;

    /// <summary>
    /// Zieht Fragen reihum aus gemischten Kategorien, damit große Kategorien nicht alles dominieren.
    /// Bereits gespielte kommen erst wieder dran, wenn sonst nichts mehr da ist.
    /// </summary>
    public List<Frage> Ziehen(int anzahl, IEnumerable<string> kategorien, HashSet<string> gespielt)
    {
        var ids = kategorien.Where(_proKategorie.ContainsKey).ToArray();
        var ergebnis = new List<Frage>();
        if (ids.Length == 0) return ergebnis;

        if (ids.Sum(id => _proKategorie[id].Count(f => !gespielt.Contains(f.Text))) < anzahl)
            foreach (var id in ids) foreach (var f in _proKategorie[id]) gespielt.Remove(f.Text);

        Random.Shared.Shuffle(ids);
        var stapel = ids.Select(id =>
        {
            var frei = _proKategorie[id].Where(f => !gespielt.Contains(f.Text)).ToArray();
            Random.Shared.Shuffle(frei);
            return new Queue<Frage>(frei);
        }).ToList();

        while (ergebnis.Count < anzahl && stapel.Any(s => s.Count > 0))
            foreach (var s in stapel)
                if (ergebnis.Count < anzahl && s.TryDequeue(out var f)) ergebnis.Add(f);
        return ergebnis;
    }
}
