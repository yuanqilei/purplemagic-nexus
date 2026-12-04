# 仙人90 Windows 通用登录器

通用成品不绑定任何服主。发行 ZIP 仅含登录器运行文件、运行库、素材及说明；内置的 `https://example.invalid` 是不可路由的占位地址。**没有外置配置时拒绝启动，不会使用占位地址连接。**

1. 将完整 ZIP 解压到本地可写目录，保持 `DNF90Launcher.exe` 和 `app/` 的相对位置。
2. 使用本服批准的客户端、TLS 证书及更新**公钥**，按 [LAUNCHER_INPUTS.md](LAUNCHER_INPUTS.md) 生成 `profile.json`。不要将签名私钥、管理 Token 或数据库密码写入配置。
3. 把 `profile.json` 放在 **`DNF90Launcher.exe` 同目录**，再启动。即使使用单文件便携入口 `PurpleMagic.exe`，也放在该外层 EXE 同目录，而非 `.purplemagic/rt/.../app/` 缓存目录。文件存在但无效时会报错，不回退到内置配置。
4. 每个服主应使用自己的 `ApiUrl`、`GameHost`、`BootstrapPort`、`ChannelServerId`、`MinimumLauncherVersion`、`CertificateSha256`、`UpdatePublicKey`、`ExeSha256`、`PvfSha256` 和 `SettingsUrl`。签名资源、证书和客户端哈希须与本服实际部署相匹配。

通用构建命令（Windows，已安装 Flutter、Visual Studio C++ 构建工具和 .NET 8 SDK）：

```powershell
py deploy/windows/build_flutter_launcher.py --universal --flutter C:/flutter-sdk-3.50.0 --dotnet dotnet --runtime-version 8.0.34 --output dist/XianRen90-Launcher-1.2.0-Universal
```

`--runtime-version` 应选用已修补的 .NET 8 版本；构建失败时不要关闭 NuGet 安全审计。产物为完整目录 ZIP 和 APP 更新 ZIP。发布给服主的应是完整目录 ZIP，不是仅含 `app/` 的更新包。发布前验证 ZIP CRC、内部 SHA256SUMS、EXE 的启动行为，并扫描确保不含真实服务器私有配置。

核心 `DNF90.Core.exe` 使用 `dotnet publish -r win-x64 --self-contained true -p:PublishAot=false -p:PublishSingleFile=false` 发布。`app/` 内必须同时保留 `DNF90.Core.dll`、`.deps.json`、`.runtimeconfig.json`、`coreclr.dll`、`hostfxr.dll`、`hostpolicy.dll` 等所有发布输出。玩家无需另装 .NET 8 Runtime，启动时也无需向 `%TEMP%` 解压原生 DLL。`DNF90Launcher.exe` 直接启动同包 `app/DNF90.exe`，后者从 `app/` 启动同目录的 Core。
