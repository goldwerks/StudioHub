using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Studio Hub")]
[assembly: AssemblyDescription("Artist-first desktop & mobile command center for ChatGPT Codex and Antigravity")]
[assembly: AssemblyCompany("goldwerks")]
[assembly: AssemblyProduct("Studio Hub")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Dmitriy Golovinov (goldwerks)")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

namespace StudioHub
{
    internal static class Win32Job
    {
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);

        [DllImport("kernel32.dll")]
        private static extern bool SetInformationJobObject(IntPtr hJob, int infoType, IntPtr lpJobObjectInfo, uint cbJobObjectInfoLength);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }

        private static IntPtr _jobHandle = IntPtr.Zero;

        public static void AttachKillOnClose(Process child)
        {
            try
            {
                if (_jobHandle == IntPtr.Zero)
                {
                    _jobHandle = CreateJobObject(IntPtr.Zero, null);
                    if (_jobHandle != IntPtr.Zero)
                    {
                        JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
                        info.BasicLimitInformation.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                        int len = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
                        IntPtr ptr = Marshal.AllocHGlobal(len);
                        try
                        {
                            Marshal.StructureToPtr(info, ptr, false);
                            SetInformationJobObject(_jobHandle, 9, ptr, (uint)len);
                        }
                        finally
                        {
                            Marshal.FreeHGlobal(ptr);
                        }
                    }
                }
                if (_jobHandle != IntPtr.Zero && child != null && !child.HasExited)
                {
                    AssignProcessToJobObject(_jobHandle, child.Handle);
                }
            }
            catch
            {
                // Ignore if already inside a restricted Windows Job on older builds
            }
        }
    }

    internal static class Program
    {
        private const string AppVersion = "0.1.0";
        private const string ResourceName = "StudioHub.Payload.zip";
        private static Process _serverProc = null;
        private static NotifyIcon _tray = null;

        [STAThread]
        private static int Main(string[] args)
        {
            bool smokeTest = false;
            if (args != null)
            {
                for (int i = 0; i < args.Length; i++)
                {
                    if (string.Equals(args[i], "--smoke-test", StringComparison.OrdinalIgnoreCase))
                    {
                        smokeTest = true;
                    }
                }
            }

            if (smokeTest)
            {
                return RunSmokeTest();
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            int port = 8820;
            string envPort = Environment.GetEnvironmentVariable("STUDIO_HUB_PORT");
            int parsedPort;
            if (!string.IsNullOrEmpty(envPort) && int.TryParse(envPort, out parsedPort) && parsedPort > 0 && parsedPort < 65536)
            {
                port = parsedPort;
            }

            string url = string.Format("http://127.0.0.1:{0}", port);
            bool createdNew = false;
            Mutex mutex = new Mutex(true, string.Format("Local\\GoldwerksStudioHub_{0}", port), out createdNew);
            if (!createdNew)
            {
                OpenAppWindow(url);
                return 0;
            }

            try
            {
                string runtimeDir = EnsureRuntimeExtracted();
                if (!IsServerAlive(port))
                {
                    _serverProc = StartNodeServer(runtimeDir, port, "0.0.0.0", null);
                    WaitForServer(port, 8000);
                }

                OpenAppWindow(url);

                Icon appIcon = null;
                try
                {
                    appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                }
                catch { }
                if (appIcon == null) appIcon = SystemIcons.Application;

                ContextMenu menu = new ContextMenu();
                MenuItem openItem = new MenuItem("Open Studio Hub", delegate { OpenAppWindow(url); });
                openItem.DefaultItem = true;
                menu.MenuItems.Add(openItem);

                menu.MenuItems.Add(new MenuItem("Copy Mobile Wi-Fi URL", delegate
                {
                    string lanUrl = string.Format("http://{0}:{1}", GetLanIp(), port);
                    try
                    {
                        Clipboard.SetText(lanUrl);
                        if (_tray != null)
                        {
                            _tray.ShowBalloonTip(2500, "Studio Hub Mobile URL Copied", lanUrl, ToolTipIcon.Info);
                        }
                    }
                    catch { }
                }));

                menu.MenuItems.Add(new MenuItem("Open Local Data Folder", delegate
                {
                    string dataDir = GetUserDataDir();
                    try
                    {
                        if (!Directory.Exists(dataDir)) Directory.CreateDirectory(dataDir);
                        Process.Start("explorer.exe", dataDir);
                    }
                    catch { }
                }));

                menu.MenuItems.Add("-");

                menu.MenuItems.Add(new MenuItem("Quit Studio Hub", delegate
                {
                    Shutdown();
                    Application.Exit();
                }));

                _tray = new NotifyIcon();
                _tray.Icon = appIcon;
                _tray.Text = string.Format("Studio Hub (port {0})", port);
                _tray.ContextMenu = menu;
                _tray.Visible = true;
                _tray.DoubleClick += delegate { OpenAppWindow(url); };

                Application.ApplicationExit += delegate { Shutdown(); };
                Application.Run();
                return 0;
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Studio Hub failed to launch:\r\n\r\n" + ex.Message,
                    "Studio Hub",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                Shutdown();
                return 1;
            }
            finally
            {
                GC.KeepAlive(mutex);
            }
        }

        private static int RunSmokeTest()
        {
            int testPort = 18820;
            string tempData = Path.Combine(Path.GetTempPath(), "studio-hub-smoke-" + Guid.NewGuid().ToString("N").Substring(0, 8));
            Process proc = null;
            try
            {
                string runtimeDir = EnsureRuntimeExtracted();
                Directory.CreateDirectory(tempData);
                proc = StartNodeServer(runtimeDir, testPort, "127.0.0.1", tempData);
                if (!WaitForServer(testPort, 9000))
                {
                    Console.Error.WriteLine("SMOKE_FAIL: Server did not respond in time");
                    return 2;
                }

                string overview = HttpGetString(string.Format("http://127.0.0.1:{0}/api/overview", testPort), 5000);
                if (string.IsNullOrEmpty(overview) || overview.IndexOf("\"ok\":true", StringComparison.Ordinal) < 0)
                {
                    Console.Error.WriteLine("SMOKE_FAIL: /api/overview invalid payload");
                    return 3;
                }

                Console.WriteLine("SMOKE_TEST_OK");
                return 0;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("SMOKE_FAIL: " + ex.ToString());
                return 1;
            }
            finally
            {
                try
                {
                    if (proc != null && !proc.HasExited) proc.Kill();
                }
                catch { }
                try
                {
                    if (Directory.Exists(tempData)) Directory.Delete(tempData, true);
                }
                catch { }
            }
        }

        private static string EnsureRuntimeExtracted()
        {
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string baseDir = Path.Combine(localAppData, "StudioHub");
            string exePath = Assembly.GetExecutingAssembly().Location;
            long exeTicks = File.Exists(exePath) ? File.GetLastWriteTimeUtc(exePath).Ticks : 0L;
            string stampValue = string.Format("{0}-{1}", AppVersion, exeTicks);

            string runtimeDir = Path.Combine(baseDir, "runtime-" + AppVersion);
            string markerFile = Path.Combine(runtimeDir, ".extracted");
            string nodeExe = Path.Combine(runtimeDir, "node.exe");
            string serverMjs = Path.Combine(runtimeDir, "server.mjs");

            if (File.Exists(markerFile) && File.Exists(nodeExe) && File.Exists(serverMjs))
            {
                string existingStamp = File.ReadAllText(markerFile).Trim();
                if (string.Equals(existingStamp, stampValue, StringComparison.Ordinal))
                {
                    return runtimeDir;
                }
            }

            if (Directory.Exists(runtimeDir))
            {
                try
                {
                    Directory.Delete(runtimeDir, true);
                }
                catch
                {
                    runtimeDir = Path.Combine(baseDir, "runtime-" + AppVersion + "-" + Guid.NewGuid().ToString("N").Substring(0, 6));
                    markerFile = Path.Combine(runtimeDir, ".extracted");
                }
            }

            Directory.CreateDirectory(runtimeDir);

            using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(ResourceName))
            {
                if (stream == null)
                {
                    throw new InvalidOperationException("Embedded StudioHub payload resource is missing.");
                }
                using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    archive.ExtractToDirectory(runtimeDir);
                }
            }

            File.WriteAllText(markerFile, stampValue, Encoding.UTF8);
            return runtimeDir;
        }

        private static Process StartNodeServer(string runtimeDir, int port, string host, string customDataDir)
        {
            string nodePath = Path.Combine(runtimeDir, "node.exe");
            string serverPath = Path.Combine(runtimeDir, "server.mjs");

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = nodePath;
            psi.Arguments = "\"" + serverPath + "\"";
            psi.WorkingDirectory = runtimeDir;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            psi.EnvironmentVariables["STUDIO_HUB_PORT"] = port.ToString();
            psi.EnvironmentVariables["STUDIO_HUB_HOST"] = host;
            if (!string.IsNullOrEmpty(customDataDir))
            {
                psi.EnvironmentVariables["STUDIO_HUB_DATA_DIR"] = customDataDir;
            }

            Process proc = Process.Start(psi);
            Win32Job.AttachKillOnClose(proc);
            return proc;
        }

        private static bool IsServerAlive(int port)
        {
            string res = HttpGetString(string.Format("http://127.0.0.1:{0}/api/ping", port), 900);
            return !string.IsNullOrEmpty(res) && res.IndexOf("\"ok\":true", StringComparison.Ordinal) >= 0;
        }

        private static bool WaitForServer(int port, int timeoutMs)
        {
            Stopwatch sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < timeoutMs)
            {
                if (IsServerAlive(port)) return true;
                Thread.Sleep(150);
            }
            return IsServerAlive(port);
        }

        private static string HttpGetString(string url, int timeoutMs)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "GET";
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                req.Proxy = null;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    if ((int)resp.StatusCode != 200) return null;
                    using (Stream s = resp.GetResponseStream())
                    {
                        if (s == null) return null;
                        using (StreamReader sr = new StreamReader(s, Encoding.UTF8))
                        {
                            return sr.ReadToEnd();
                        }
                    }
                }
            }
            catch
            {
                return null;
            }
        }

        private static string GetUserDataDir()
        {
            string envDir = Environment.GetEnvironmentVariable("STUDIO_HUB_DATA_DIR");
            if (!string.IsNullOrEmpty(envDir)) return envDir;
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            return Path.Combine(Path.Combine(home, ".config"), "studio-hub");
        }

        private static void OpenAppWindow(string url)
        {
            try
            {
                string profileDir = Path.Combine(GetUserDataDir(), "chrome-profile");
                string defaultDir = Path.Combine(profileDir, "Default");
                if (!Directory.Exists(defaultDir)) Directory.CreateDirectory(defaultDir);
                string prefsFile = Path.Combine(defaultDir, "Preferences");
                if (!File.Exists(prefsFile))
                {
                    File.WriteAllText(
                        prefsFile,
                        "{\"browser\":{\"theme\":{\"color_scheme2\":2,\"follows_system_colors\":false}}}",
                        Encoding.UTF8
                    );
                }

                string browserExe = FindChromiumBrowser();
                if (!string.IsNullOrEmpty(browserExe))
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = browserExe;
                    psi.Arguments = string.Format(
                        "--app={0} --user-data-dir=\"{1}\" --window-size=1540,960 --force-dark-mode --no-first-run --no-default-browser-check",
                        url,
                        profileDir
                    );
                    psi.UseShellExecute = false;
                    Process.Start(psi);
                    return;
                }
            }
            catch { }

            try
            {
                Process.Start(url);
            }
            catch { }
        }

        private static string FindChromiumBrowser()
        {
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

            string[] candidates = new string[]
            {
                Path.Combine(pf, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(pf86, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(local, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(pf86, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe")
            };

            for (int i = 0; i < candidates.Length; i++)
            {
                if (!string.IsNullOrEmpty(candidates[i]) && File.Exists(candidates[i]))
                {
                    return candidates[i];
                }
            }
            return null;
        }

        private static string GetLanIp()
        {
            try
            {
                NetworkInterface[] nics = NetworkInterface.GetAllNetworkInterfaces();
                string fallback = "127.0.0.1";
                for (int i = 0; i < nics.Length; i++)
                {
                    NetworkInterface nic = nics[i];
                    if (nic.OperationalStatus != OperationalStatus.Up) continue;
                    if (nic.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    IPInterfaceProperties props = nic.GetIPProperties();
                    for (int j = 0; j < props.UnicastAddresses.Count; j++)
                    {
                        IPAddress addr = props.UnicastAddresses[j].Address;
                        if (addr.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(addr))
                        {
                            string ip = addr.ToString();
                            if (ip.StartsWith("169.254.")) continue;
                            if (nic.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ||
                                nic.NetworkInterfaceType == NetworkInterfaceType.Ethernet)
                            {
                                return ip;
                            }
                            if (fallback == "127.0.0.1") fallback = ip;
                        }
                    }
                }
                return fallback;
            }
            catch
            {
                return "127.0.0.1";
            }
        }

        private static void Shutdown()
        {
            try
            {
                if (_tray != null)
                {
                    _tray.Visible = false;
                    _tray.Dispose();
                    _tray = null;
                }
            }
            catch { }

            try
            {
                if (_serverProc != null && !_serverProc.HasExited)
                {
                    _serverProc.Kill();
                    _serverProc = null;
                }
            }
            catch { }
        }
    }
}
