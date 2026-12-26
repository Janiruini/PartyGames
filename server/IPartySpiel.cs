using System.Text.Json;

namespace Krawallkiste;

/// <summary>
/// Ein Spiel in der Kiste. Lobby, Spieler, Verbindung und Punkteliste liefert der Raum,
/// das Spiel kümmert sich nur um seine eigenen Phasen.
/// Neues Spiel: Klasse schreiben, in SpieleRegal eintragen, passende Datei in wwwroot/spiele anlegen.
/// Alle Methoden werden unter dem Lock des Raums aufgerufen.
/// </summary>
public interface IPartySpiel
{
    string Id { get; }
    int MinSpieler { get; }
    bool Laeuft { get; }
    /// <summary>Alle Runden sind gespielt, die Siegerehrung ist zu sehen. Laeuft ist dabei noch true.</summary>
    bool Vorbei { get; }

    /// <summary>Einstellungen aus der Lobby übernehmen (nur vom Host).</summary>
    void Einstellen(JsonElement daten);

    /// <summary>Startet eine Partie. Gibt eine Fehlermeldung zurück, wenn das nicht geht.</summary>
    string? Start(Raum raum);

    /// <summary>Nachricht eines Spielers. True, wenn sich etwas geändert hat.</summary>
    bool Nachricht(Raum raum, Spieler von, string typ, JsonElement daten);

    /// <summary>Läuft zweimal pro Sekunde, für Zeitlimits. True, wenn sich etwas geändert hat.</summary>
    bool Tick(Raum raum);

    void SpielerDazu(Spieler spieler);
    void Beenden();

    /// <summary>Was genau dieser Spieler sehen darf. Geheimes gehört hier nicht hinein.</summary>
    object Ansicht(Raum raum, Spieler fuer);
}

public static class SpieleRegal
{
    public static readonly Dictionary<string, Func<Fragenkiste, IPartySpiel>> Alle = new()
    {
        ["glatt-gelogen"] = fragen => new GlattGelogen(fragen),
        ["wort-imposter"] = _ => new WortImposter(),
        ["circa-imposter"] = _ => new CircaImposter(),
        ["zeichen-imposter"] = _ => new ZeichenImposter(),
        ["wer-hats-geschrieben"] = _ => new WerHatsGeschrieben(),
        ["gleicher-gedanke"] = _ => new GleicherGedanke(),
        ["geheimzahl"] = _ => new Geheimzahl(),
        ["schon-gesagt"] = _ => new SchonGesagt(),
        ["ganz-klar-du"] = _ => new GanzKlarDu(),
        ["zeit-imposter"] = _ => new ZeitImposter(),
        ["schlechter-rat"] = _ => new SchlechterRat(),
        ["rangliste"] = _ => new Rangliste(),
    };
}
