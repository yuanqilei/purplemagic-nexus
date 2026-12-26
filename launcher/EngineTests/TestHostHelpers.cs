using System.Diagnostics;
using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;

internal static class TestHostExecutable
{
    internal static string Path => ResolvePath();

    private static string ResolvePath()
    {
        var candidate = System.IO.Path.Combine(AppContext.BaseDirectory, OperatingSystem.IsWindows() ? "Launcher.EngineTests.exe" : "Launcher.EngineTests");
        if (File.Exists(candidate)) return candidate;
        return Environment.ProcessPath!;
    }
}

internal static class TestPythonCommand
{
    private static readonly Lazy<(string FileName, string[] PrefixArgs)> Resolved = new(Resolve);

    internal static ProcessStartInfo CreateStartInfo(params string[] arguments)
    {
        var (fileName, prefixArgs) = Resolved.Value;
        var start = new ProcessStartInfo(fileName)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8
        };
        foreach (var arg in prefixArgs) start.ArgumentList.Add(arg);
        foreach (var arg in arguments) start.ArgumentList.Add(arg);
        start.Environment["PYTHONIOENCODING"] = "utf-8";
        return start;
    }

    private static (string FileName, string[] PrefixArgs) Resolve()
    {
        var candidates = new List<(string FileName, string[] PrefixArgs)>();
        foreach (var envName in new[] { "PURPLEMAGIC_PYTHON", "PYTHON" })
        {
            var envVal = Environment.GetEnvironmentVariable(envName);
            if (!string.IsNullOrWhiteSpace(envVal)) candidates.Add((envVal.Trim(), []));
        }
        candidates.Add(("python", []));
        candidates.Add(("python3", []));
        if (OperatingSystem.IsWindows()) candidates.Add(("py", ["-3"]));

        foreach (var probeCode in new[]
        {
            "import sys, ssl, jsonschema; print(sys.version_info[0])",
            "import sys, ssl; print(sys.version_info[0])"
        })
        {
            foreach (var candidate in candidates)
            {
                try
                {
                    var probe = new ProcessStartInfo(candidate.FileName)
                    {
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true
                    };
                    foreach (var arg in candidate.PrefixArgs) probe.ArgumentList.Add(arg);
                    probe.ArgumentList.Add("-c");
                    probe.ArgumentList.Add(probeCode);
                    using var process = Process.Start(probe);
                    if (process is null) continue;
                    var output = process.StandardOutput.ReadToEnd().Trim();
                    if (process.WaitForExit(5000) && process.ExitCode == 0 && output == "3")
                        return candidate;
                    try { if (!process.HasExited) process.Kill(true); } catch { }
                }
                catch { }
            }
        }
        return ("python", []);
    }
}

internal sealed class LoopbackTlsServer : IDisposable
{
    private const string ProxyScript = """
import select, socket, ssl, sys, threading

backend_port = int(sys.argv[1])
cert_path = sys.argv[2]
key_path = sys.argv[3]

ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(certfile=cert_path, keyfile=key_path)

s4 = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s4.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s4.bind(("127.0.0.1", 0))
port = s4.getsockname()[1]
s4.listen(32)
listeners = [s4]
try:
    s6 = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
    s6.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s6.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
    s6.bind(("::1", port))
    s6.listen(32)
    listeners.append(s6)
except OSError:
    pass

print(f"READY {port}", flush=True)

def pipe(src, dst, on_eof=None):
    try:
        while True:
            data = src.recv(16384)
            if not data:
                break
            dst.sendall(data)
    except Exception:
        pass
    finally:
        if on_eof is not None:
            try:
                on_eof()
            except Exception:
                pass

def handle(raw_conn):
    tls_conn = None
    backend = None
    try:
        raw_conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        tls_conn = ctx.wrap_socket(raw_conn, server_side=True)
        backend = socket.create_connection(("127.0.0.1", backend_port), timeout=10)
        backend.settimeout(None)
        backend.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        t1 = threading.Thread(target=pipe, args=(tls_conn, backend, lambda: backend.shutdown(socket.SHUT_WR)), daemon=True)
        t2 = threading.Thread(target=pipe, args=(backend, tls_conn, lambda: tls_conn.unwrap()), daemon=True)
        t1.start()
        t2.start()
        t2.join()
        t1.join(timeout=1.0)
    except Exception:
        pass
    finally:
        for s in (backend, tls_conn, raw_conn):
            if s is not None:
                try:
                    s.close()
                except Exception:
                    pass

while True:
    try:
        readable, _, _ = select.select(listeners, [], [], 1.0)
    except OSError:
        break
    for srv in readable:
        try:
            conn, _ = srv.accept()
        except OSError:
            continue
        threading.Thread(target=handle, args=(conn,), daemon=True).start()
""";

    private readonly TcpListener _listener;
    private readonly X509Certificate2? _nativeCert;
    private readonly Process? _proxyProcess;
    private readonly string? _tempDir;

    internal int Port { get; }
    internal byte[] CertificateRawData { get; }

    internal LoopbackTlsServer(X509Certificate2 generated)
    {
        CertificateRawData = generated.RawData;
        _listener = new TcpListener(IPAddress.Loopback, 0);
        _listener.Start();

        try
        {
            _nativeCert = new X509Certificate2(generated.Export(X509ContentType.Pfx));
            Port = ((IPEndPoint)_listener.LocalEndpoint).Port;
            return;
        }
        catch (CryptographicException) when (OperatingSystem.IsWindows())
        {
            // Restricted Windows environments may deny access to the CryptoAPI/CNG PFX key store
            // while Schannel forbids ephemeral keys. Fall back to a local OpenSSL/Python TLS
            // terminator fronting our loopback TcpListener with the exact same certificate.
        }

        var backendPort = ((IPEndPoint)_listener.LocalEndpoint).Port;
        _tempDir = Path.Combine(Path.GetTempPath(), "pm-tls-fixture-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(_tempDir);
        var certPath = Path.Combine(_tempDir, "cert.pem");
        var keyPath = Path.Combine(_tempDir, "key.pem");
        var scriptPath = Path.Combine(_tempDir, "proxy.py");
        File.WriteAllText(certPath, generated.ExportCertificatePem(), Encoding.ASCII);
        using var rsa = generated.GetRSAPrivateKey() ?? throw new InvalidOperationException("TLS test certificate requires an RSA private key");
        File.WriteAllText(keyPath, rsa.ExportPkcs8PrivateKeyPem(), Encoding.ASCII);
        File.WriteAllText(scriptPath, ProxyScript, Encoding.UTF8);

        var start = TestPythonCommand.CreateStartInfo("-u", scriptPath, backendPort.ToString(), certPath, keyPath);
        _proxyProcess = Process.Start(start) ?? throw new InvalidOperationException("Failed to start local TLS proxy fixture");
        var readyLine = _proxyProcess.StandardOutput.ReadLine();
        if (readyLine is null || !readyLine.StartsWith("READY ", StringComparison.Ordinal))
        {
            var err = _proxyProcess.StandardError.ReadToEnd();
            Dispose();
            throw new InvalidOperationException($"Local TLS proxy fixture failed to start: {readyLine} {err}");
        }
        Port = int.Parse(readyLine[6..].Trim());
    }

    internal async Task<AcceptedConnection> AcceptAsync(CancellationToken cancellationToken)
    {
        var tcp = await _listener.AcceptTcpClientAsync(cancellationToken);
        if (_nativeCert is not null)
        {
            var tls = new SslStream(tcp.GetStream());
            try
            {
                await tls.AuthenticateAsServerAsync(new SslServerAuthenticationOptions { ServerCertificate = _nativeCert }, cancellationToken);
                return new AcceptedConnection(tcp, tls);
            }
            catch
            {
                tls.Dispose();
                tcp.Dispose();
                throw;
            }
        }
        return new AcceptedConnection(tcp, tcp.GetStream());
    }

    public void Dispose()
    {
        try { _listener.Stop(); } catch { }
        if (_proxyProcess is not null)
        {
            try { if (!_proxyProcess.HasExited) _proxyProcess.Kill(true); } catch { }
            try { _proxyProcess.WaitForExit(2000); } catch { }
            _proxyProcess.Dispose();
        }
        _nativeCert?.Dispose();
        if (_tempDir is not null)
        {
            try { Directory.Delete(_tempDir, true); } catch { }
        }
    }

    internal sealed class AcceptedConnection(TcpClient tcp, Stream stream) : IDisposable
    {
        internal Stream Stream => stream;

        public void Dispose()
        {
            try { stream.Flush(); } catch { }
            if (!ReferenceEquals(stream, tcp.GetStream()))
            {
                try { stream.Dispose(); } catch { }
            }
            try { tcp.Dispose(); } catch { }
        }
    }
}
