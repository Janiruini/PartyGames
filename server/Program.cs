using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using Krawallkiste;

Console.OutputEncoding = Encoding.UTF8;
var nurLokal = args.Contains("--lokal");
var online = args.Contains("--online");
var port = int.TryParse(Environment.GetEnvironmentVariable("PORT"), out var p) ? p : 5151;

var builder = WebApplication.CreateBuilder();
builder.Logging.SetMinimumLevel(LogLevel.Warning);
builder.WebHost.UseUrls($"http://{(nurLokal ? "localhost" : "0.0.0.0")}:{port}");
var app = builder.Build();

var fragen = new Fragenkiste(Path.Combine(app.Environment.ContentRootPath, "data"));
var raeume = new ConcurrentDictionary<string, Raum>();

app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(10), KeepAliveTimeout = TimeSpan.FromSeconds(15) });
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions { OnPrepareResponse = c => c.Context.Response.Headers.CacheControl = "no-cache" });
app.MapGet("/api/info", () => new
{
    gesamt = fragen.Gesamt,
    kategorien = fragen.Kategorien.Select(k => new { k.Id, k.Name, k.Anzahl }),
});
app.Map("/ws", async (HttpContext http) =>
{
    if (!http.WebSockets.IsWebSocketRequest) { http.Response.StatusCode = 400; return; }
    using var ws = await http.WebSockets.AcceptWebSocketAsync();
    await Bedienen(ws);
});

_ = Task.Run(async () =>
{
    using var takt = new PeriodicTimer(TimeSpan.FromMilliseconds(500));
    while (await takt.WaitForNextTickAsync())
        foreach (var (code, raum) in raeume)
            try
            {
                lock (raum.Sperre)
                {
                    raum.Tick();
                    if (DateTime.UtcNow - raum.LetztesLeben > TimeSpan.FromMinutes(30)) raeume.TryRemove(code, out _);
                }
            }
            catch (Exception e) { Console.WriteLine($"Fehler in Raum {code}: {e}"); }
});

await app.StartAsync();
if (!nurLokal) Zugang.Wlan(port);
Console.WriteLine($"\n  KRAWALLKISTE läuft, {fragen.Gesamt} Fragen geladen.\n");
Console.WriteLine($"  An diesem PC:    http://localhost:{port}");
if (Zugang.Adresse != null) Console.WriteLine($"  Im selben WLAN:  {Zugang.Adresse}");

var tunnel = online ? Zugang.Tunnel(port, () =>
{
    Console.WriteLine($"\n  FÜR ALLE:        {Zugang.Adresse}\n  Diesen Link an die Freunde schicken.\n");
    foreach (var raum in raeume.Values) lock (raum.Sperre) raum.AnAlle();
}) : null;
if (online) Console.WriteLine(tunnel == null ? "\n  Kein Internet-Link: cloudflared ist nicht installiert (siehe LIESMICH.md)." : "  Internet-Link wird geholt ...");
Console.WriteLine("\n  Beenden: dieses Fenster schließen oder Strg+C.\n");

try { await app.WaitForShutdownAsync(); }
finally { if (tunnel is { HasExited: false }) tunnel.Kill(); }

string NeuerCode()
{
    // Ohne 0/O, 1/I/L: die verwechselt man beim Vorlesen.
    const string buchstaben = "ABCDEFGHJKMNPQRSTUVWXYZ", ziffern = "23456789";
    while (true)
    {
        var z = Enumerable.Range(0, 4).Select(_ => (buchstaben + ziffern)[Random.Shared.Next(buchstaben.Length + ziffern.Length)]).ToArray();
        var code = new string(z);
        if (z.Any(char.IsDigit) && z.Any(char.IsLetter) && !raeume.ContainsKey(code)) return code;
    }
}

async Task Bedienen(WebSocket ws)
{
    var leitung = Channel.CreateBounded<string>(new BoundedChannelOptions(100) { FullMode = BoundedChannelFullMode.DropOldest });
    using var ende = new CancellationTokenSource();
    var senden = Task.Run(async () =>
    {
        try
        {
            await foreach (var text in leitung.Reader.ReadAllAsync(ende.Token))
                await ws.SendAsync(Encoding.UTF8.GetBytes(text), WebSocketMessageType.Text, true, ende.Token);
            // Leitung wurde von einem neueren Tab übernommen.
            await ws.CloseOutputAsync((WebSocketCloseStatus)4001, "ersetzt", ende.Token);
        }
        catch (Exception e) when (e is OperationCanceledException or WebSocketException or ObjectDisposedException or InvalidOperationException) { }
    });

    Raum? raum = null;
    Spieler? ich = null;
    var puffer = new byte[4096];
    void Sag(object o) => leitung.Writer.TryWrite(JsonSerializer.Serialize(o, Raum.Json));
    try
    {
        while (ws.State is WebSocketState.Open or WebSocketState.CloseSent)
        {
            var laenge = 0;
            WebSocketReceiveResult teil;
            do
            {
                if (laenge == puffer.Length) return; // so lange Nachrichten schickt kein Spiel
                teil = await ws.ReceiveAsync(new ArraySegment<byte>(puffer, laenge, puffer.Length - laenge), CancellationToken.None);
                laenge += teil.Count;
            } while (!teil.EndOfMessage);
            if (teil.MessageType == WebSocketMessageType.Close) return;

            try
            {
                using var doc = JsonDocument.Parse(puffer.AsMemory(0, laenge));
                var d = doc.RootElement;
                string? Feld(string name) => d.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
                var typ = Feld("t") ?? "";

                if (typ == "ping") { Sag(new { t = "pong" }); continue; }
                if (raum != null && ich != null)
                {
                    lock (raum.Sperre) if (ich.Leitung == leitung) raum.Nachricht(ich, typ, d);
                    if (typ == "gehen") return;
                    continue;
                }

                Raum? ziel = null;
                if (typ == "neu")
                {
                    if (raeume.Count >= 500) { Sag(new { t = "fehler", text = "Gerade sind zu viele Räume offen." }); continue; }
                    if (Raum.Saeubern(Feld("name"), 14).Length == 0) { Sag(new { t = "fehler", text = "Du brauchst noch einen Namen." }); continue; }
                    var code = NeuerCode();
                    ziel = raeume.GetOrAdd(code, c => new Raum(c, fragen));
                }
                else if (typ == "rein" && !raeume.TryGetValue((Feld("code") ?? "").Trim().ToUpperInvariant(), out ziel))
                {
                    Sag(new { t = "fehler", text = "Diesen Raum gibt es nicht. Stimmt der Code?", raumWeg = true });
                    continue;
                }
                if (ziel == null) continue;

                lock (ziel.Sperre)
                {
                    var (spieler, fehler) = ziel.Betreten(Feld("name") ?? "", Feld("geheimnis"));
                    if (spieler == null) { Sag(new { t = "fehler", text = fehler }); continue; }
                    ich = spieler;
                    raum = ziel;
                    raum.Verbinden(ich, leitung);
                    Sag(new { t = "drin", code = raum.Code, geheimnis = ich.Geheimnis, name = ich.Name });
                    raum.AnAlle();
                }
            }
            catch (Exception e) when (e is JsonException or InvalidOperationException) { /* kaputte Nachricht ignorieren */ }
        }
    }
    catch (WebSocketException) { }
    finally
    {
        if (raum != null && ich != null) lock (raum.Sperre) raum.Trennen(ich, leitung);
        ende.Cancel();
        await senden;
    }
}
