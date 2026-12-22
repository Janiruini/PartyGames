using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text.RegularExpressions;

namespace Krawallkiste;

/// <summary>Findet die Adresse, unter der andere mitspielen können: Tunnel-Link oder WLAN-Adresse.</summary>
public static partial class Zugang
{
    public static string? Adresse { get; private set; }

    [GeneratedRegex(@"https://[a-z0-9-]+\.trycloudflare\.com")]
    private static partial Regex TunnelLink();

    public static void Wlan(int port)
    {
        var ip = NetworkInterface.GetAllNetworkInterfaces()
            .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
            .Select(n => n.GetIPProperties())
            // Nur echte Netze mit Router, keine virtuellen Adapter.
            .Where(p => p.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(System.Net.IPAddress.Any)))
            .SelectMany(p => p.UnicastAddresses)
            .FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetwork)?.Address;
        if (ip != null) Adresse = $"http://{ip}:{port}";
    }

    public static Process? Tunnel(int port, Action fertig)
    {
        try
        {
            var p = new Process
            {
                StartInfo = new ProcessStartInfo("cloudflared", $"tunnel --no-autoupdate --url http://localhost:{port}")
                {
                    RedirectStandardError = true, RedirectStandardOutput = true, UseShellExecute = false,
                },
            };
            void Lesen(object _, DataReceivedEventArgs e)
            {
                if (e.Data == null || TunnelLink().Match(e.Data) is not { Success: true } m || m.Value == Adresse) return;
                if (m.Value.Contains("//api.")) return;
                Adresse = m.Value;
                fertig();
            }
            p.ErrorDataReceived += Lesen;
            p.OutputDataReceived += Lesen;
            p.Start();
            p.BeginErrorReadLine();
            p.BeginOutputReadLine();
            return p;
        }
        catch (System.ComponentModel.Win32Exception)
        {
            return null;
        }
    }
}
