using System.Text.Json;
using ServerS5A3;

namespace Dnf90.Launcher;

public static class LauncherProfileLoader
{
    public static PlayerProfile Load(Stream embedded, string appDirectory)
    {
        var root = LauncherPaths.ResolveFromAppDirectory(appDirectory, LauncherBuild.Flavor).LauncherRoot;
        var external = Path.Combine(root, "profile.json");
        if (File.Exists(external))
        {
            SafeFiles.NoLinks(external);
            using var file = File.OpenRead(external);
            using var document = JsonDocument.Parse(file);
            if (document.RootElement.ValueKind != JsonValueKind.Object)
                throw new InvalidDataException("外置 profile.json 必须是 JSON 对象。");
            foreach (var field in new[] { "ApiUrl", "GameHost", "BootstrapPort", "ChannelServerId",
                         "MinimumLauncherVersion", "CertificateSha256", "UpdatePublicKey", "ExeSha256",
                         "PvfSha256", "SettingsUrl" })
                if (!document.RootElement.TryGetProperty(field, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
                    throw new InvalidDataException("外置 profile.json 缺少配置项：" + field);
            var profile = document.RootElement.Deserialize(CoreJson.Default.PlayerProfile)
                ?? throw new InvalidDataException("外置 profile.json 无效。");
            if (!Uri.TryCreate(profile.ApiUrl, UriKind.Absolute, out var api) || api.Scheme != Uri.UriSchemeHttps ||
                string.IsNullOrWhiteSpace(profile.GameHost) || profile.BootstrapPort is < 1 or > 65535 ||
                string.IsNullOrWhiteSpace(profile.UpdatePublicKey))
                throw new InvalidDataException("外置 profile.json 的服务器地址、端口或更新公钥无效。");
            return profile;
        }
        var fallback = JsonSerializer.Deserialize(embedded, CoreJson.Default.PlayerProfile)
            ?? throw new InvalidDataException("内置 profile.json 无效。");
        if (fallback.ApiUrl == "https://example.invalid")
            throw new InvalidDataException("通用登录器缺少同目录 profile.json，请服主先生成并放置配置文件。");
        return fallback;
    }
}
