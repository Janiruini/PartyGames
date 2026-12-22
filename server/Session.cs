namespace Krawallkiste;

/// <summary>
/// Zählt Punkte und Siege über alle Spiele eines Raums zusammen.
/// Die Konten hängen am Namen, damit sie auch bleiben, wenn jemand geht und später oder mit einem anderen Gerät wiederkommt.
/// </summary>
public class Session
{
    private class Konto
    {
        public required string Name;
        public int Figur, Punkte, Siege, Zuletzt;
    }

    private record Partie(string SpielId, string[] Sieger, int Punkte, bool Abgebrochen);

    private readonly Dictionary<string, Konto> _konten = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<Partie> _verlauf = [];

    public int? FigurVon(string name) => _konten.TryGetValue(name, out var k) ? k.Figur : null;

    public void Leeren() { _konten.Clear(); _verlauf.Clear(); }

    /// <summary>Bucht eine Partie. Abgebrochene bringen die Punkte bis dahin, aber keinen Sieg.</summary>
    public void Buchen(string spielId, IReadOnlyCollection<Spieler> spieler, bool abgebrochen)
    {
        if (spieler.All(s => s.Punkte == 0)) return; // gleich wieder abgebrochen, nichts passiert
        foreach (var k in _konten.Values) k.Zuletzt = 0;
        var beste = spieler.Max(s => s.Punkte);
        foreach (var s in spieler)
        {
            if (!_konten.TryGetValue(s.Name, out var k)) _konten[s.Name] = k = new Konto { Name = s.Name };
            k.Figur = s.Figur;
            k.Punkte += s.Punkte;
            k.Zuletzt = s.Punkte;
            if (!abgebrochen && s.Punkte == beste) k.Siege++;
        }
        _verlauf.Add(new(spielId, [.. spieler.Where(s => s.Punkte == beste).Select(s => s.Name)], beste, abgebrochen));
    }

    public object Ansicht(IReadOnlyCollection<Spieler> spieler)
    {
        var da = spieler.Where(s => !s.Gegangen).ToDictionary(s => s.Name, StringComparer.OrdinalIgnoreCase);
        var neue = da.Values.Where(s => !_konten.ContainsKey(s.Name)).Select(s => new Konto { Name = s.Name, Figur = s.Figur });
        return new
        {
            spiele = _verlauf.Count,
            tabelle = _konten.Values.Concat(neue).OrderByDescending(k => k.Punkte).Select(k => new
            {
                k.Name, k.Punkte, k.Siege, k.Zuletzt,
                figur = da.TryGetValue(k.Name, out var s) ? s.Figur : k.Figur,
                da = s != null,
            }),
            verlauf = _verlauf,
        };
    }
}
