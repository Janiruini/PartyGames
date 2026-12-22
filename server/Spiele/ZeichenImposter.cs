using System.Text.Json;

namespace Krawallkiste;

/// <summary>Wie Imposter, aber statt Hinweisen zieht jeder reihum einen Strich am gemeinsamen Bild.</summary>
public class ZeichenImposter : WortImposter
{
    /// <summary>Punkte liegen auf einem Blatt von 0 bis 1000. So viele Zahlen (x, y, x, y ...) darf ein Strich haben.</summary>
    private const int MaxZahlen = 400;

    private record Strich(string Id, int[] P);

    public override string Id => "zeichen-imposter";
    protected override int ZugZeit => 40;

    private readonly List<Strich> _striche = [];

    public ZeichenImposter()
    {
        Runden = 4;
        // Promis und Vereine lassen sich schlecht malen, deshalb fangen nur die zeichenbaren Kategorien an.
        Auswahl.IntersectWith(["tiere", "essen", "haushalt", "kleidung", "natur", "sportarten", "berufe", "fabelwesen",
            "orte", "technik", "bauwerke", "freizeit", "instrumente", "symbole"]);
    }

    public override void Einstellen(JsonElement d)
    {
        base.Einstellen(d);
        Tippen = false;
    }

    protected override void GeheimStarten(Raum raum)
    {
        _striche.Clear();
        base.GeheimStarten(raum);
    }

    protected override bool EigeneNachricht(Raum raum, Spieler von, string typ, JsonElement d)
    {
        if (Jetzt != Phase.Hinweise) return base.EigeneNachricht(raum, von, typ, d);
        if (WerDran != von.Id || typ is not ("strich" or "live")) return false;

        if (Lesen(d) is not { } p) return false;
        if (typ == "live")
        {
            // Nur zum Zuschauen, solange der Finger noch unterwegs ist. Deshalb nicht der ganze Spielstand.
            raum.Funken(new { t = "live", id = von.Id, p }, von.Id);
            return false;
        }
        if (p.Length < 4) { Raum.Fehler(von, "Zeichne erst einen Strich."); return false; }
        _striche.Add(new(von.Id, p));
        HinweiseWeiter(raum);
        return true;
    }

    private static int[]? Lesen(JsonElement d)
    {
        if (!d.TryGetProperty("p", out var liste) || liste.ValueKind != JsonValueKind.Array) return null;
        var n = liste.GetArrayLength();
        if (n > MaxZahlen || n % 2 != 0) return null;
        var p = new int[n];
        var i = 0;
        foreach (var x in liste.EnumerateArray())
        {
            if (x.ValueKind != JsonValueKind.Number || !x.TryGetInt32(out var z)) return null;
            p[i++] = Math.Clamp(z, 0, 1000);
        }
        return p;
    }

    protected override void EigeneAnsicht(Dictionary<string, object?> v, Raum raum, Spieler fuer)
    {
        base.EigeneAnsicht(v, raum, fuer);
        v["striche"] = _striche;
    }
}
