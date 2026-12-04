using System.Text;
using System.Text.Json;
using Dnf90.Launcher;
using ServerS5A3;

internal static class ProfileLoaderChecks
{
    internal static void Run(string temp, PlayerProfile embedded, Action<bool, string> check, Action<Action, string> reject)
    {
        var root = Path.Combine(temp, "universal-profile");
        var app = Path.Combine(root, "app");
        Directory.CreateDirectory(app);
        File.WriteAllText(Path.Combine(root, "launcher.id"), "DNF90-Flutter-bundle-v1\n");
        byte[] Bytes(PlayerProfile profile) => Encoding.UTF8.GetBytes(JsonSerializer.Serialize(profile, CoreJson.Default.PlayerProfile));
        PlayerProfile Load(byte[] bytes) { using var stream = new MemoryStream(bytes); return LauncherProfileLoader.Load(stream, app); }

        check(Load(Bytes(embedded)).ApiUrl == embedded.ApiUrl, "embedded profile remains available for private builds");
        var external = embedded with { ApiUrl = "https://other.example.test", GameHost = "198.51.100.4",
            BootstrapPort = 11001, CertificateSha256 = new('d', 64), UpdatePublicKey = "external-public-key",
            SettingsUrl = "https://other.example.test/settings", ExeSha256 = new('e', 64),
            PvfSha256 = new('f', 64), MinimumLauncherVersion = "1.2.0", ChannelServerId = 12 };
        File.WriteAllBytes(Path.Combine(root, "profile.json"), Bytes(external));
        var selected = Load(Bytes(embedded));
        check(selected.ApiUrl == external.ApiUrl && selected.GameHost == external.GameHost &&
              selected.BootstrapPort == external.BootstrapPort && selected.ChannelServerId == external.ChannelServerId &&
              selected.MinimumLauncherVersion == external.MinimumLauncherVersion &&
              selected.CertificateSha256 == external.CertificateSha256 && selected.UpdatePublicKey == external.UpdatePublicKey &&
              selected.ExeSha256 == external.ExeSha256 && selected.PvfSha256 == external.PvfSha256 &&
              selected.SettingsUrl == external.SettingsUrl, "same-directory profile overrides all server fields");
        var portableApp = Path.Combine(root, "portable", ".purplemagic", "rt", LauncherBuild.Flavor, "0123456789abcdef", "app");
        Directory.CreateDirectory(portableApp);
        File.WriteAllText(Path.Combine(Path.GetDirectoryName(portableApp)!, ".portable.json"), "{}");
        File.WriteAllBytes(Path.Combine(root, "portable", "profile.json"), Bytes(external));
        using (var stream = new MemoryStream(Bytes(embedded)))
            check(LauncherProfileLoader.Load(stream, portableApp).ApiUrl == external.ApiUrl,
                "single-file portable resolves profile beside outer exe");
        File.WriteAllText(Path.Combine(root, "profile.json"), "{}");
        reject(() => Load(Bytes(embedded)), "incomplete external profile cannot silently fall back");
        File.Delete(Path.Combine(root, "profile.json"));
        var universal = embedded with { ApiUrl = "https://example.invalid" };
        reject(() => Load(Bytes(universal)), "universal build requires external profile");
    }
}
