using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace TizenBrewReimaginedLauncher
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var mutex = new Mutex(false, "Local\\TizenBrewReimaginedLauncher" + Service.TestSuffix))
            {
                // The service starts the downloaded version with the file that it has to replace. That file is then
                // started again, so that the app stays where the user put it.
                bool isUpdate = args.Length == 2 && args[0] == "--update";
                bool isUpdated = isUpdate || args.Length == 1 && args[0] == "--updated";
                bool replacesOther = isUpdate;
                if (isUpdate)
                {
                    if (!Update.CloseOther(() => Wait(mutex, 1000)))
                    {
                        Service.Say("The update could not be finished, because the other version is still open. Close its window, then open TizenBrew Reimagined again.");
                        return;
                    }
                    string problem = Update.ReplaceFile(args[1]);
                    if (problem == null)
                    {
                        mutex.ReleaseMutex();
                        Process.Start(new ProcessStartInfo(args[1], "--updated") { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(args[1]) });
                        return;
                    }
                    Service.Say("The new version starts now, but it could not replace the file " + args[1] + ".\n\n" + problem + "\n\nDownload the new version from GitHub to keep it.");
                }
                else if (!Wait(mutex, isUpdated ? 15000 : 0))
                {
                    // The app is already open. Only when it is another version there is something to do.
                    var running = Service.ReadRunning();
                    if (running == null || running.Build == Service.EmbeddedHash)
                    {
                        Service.OpenPage();
                        return;
                    }
                    if (running.IsBusy)
                    {
                        Service.Say("Another version of TizenBrew Reimagined is installing an app. Wait until it has finished, then open this one again.");
                        return;
                    }
                    if (!Service.Ask("Another version of TizenBrew Reimagined is open. Close it and use this one?" + (running.Build == null ? Service.OldVersionHint : "")))
                    {
                        Service.OpenPage();
                        return;
                    }
                    Service.CloseOtherWindows();
                    if (!Wait(mutex, 10000))
                    {
                        Service.Say("The other version is still open. Close its window, then open this one again.");
                        return;
                    }
                    replacesOther = true;
                }

                try { Application.Run(new LauncherForm(replacesOther, isUpdated)); }
                finally { mutex.ReleaseMutex(); }
            }
        }

        private static bool Wait(Mutex mutex, int milliseconds)
        {
            try { return mutex.WaitOne(milliseconds); }
            catch (AbandonedMutexException) { return true; }
        }
    }

    /// <summary>The steps of an update that the user started on the page.</summary>
    internal static class Update
    {
        /// <summary>Closes the version that is running, but only after it finished what it is installing.</summary>
        public static bool CloseOther(Func<bool> takeOver)
        {
            for (int attempt = 0; attempt < 600; attempt++)
            {
                var running = Service.ReadRunning();
                if (running == null || !running.IsBusy) break;
                Thread.Sleep(1000);
            }
            for (int attempt = 0; attempt < 20; attempt++)
            {
                Service.CloseOtherWindows();
                if (takeOver()) return true;
            }
            return false;
        }

        /// <summary>Puts this file in the place of the old one. Returns what went wrong, or null.</summary>
        public static string ReplaceFile(string target)
        {
            string next = target + ".new";
            string previous = target + ".old";
            try
            {
                File.Copy(Assembly.GetExecutingAssembly().Location, next, true);
                Retry(() => { if (File.Exists(previous)) File.Delete(previous); });
                // The old program may need a moment to end.
                Retry(() => { if (File.Exists(target)) File.Move(target, previous); });
                try { Retry(() => File.Move(next, target)); }
                catch
                {
                    if (File.Exists(previous)) File.Move(previous, target);
                    throw;
                }
            }
            catch (Exception ex)
            {
                try { File.Delete(next); } catch { }
                return ex.Message;
            }
            try { Retry(() => File.Delete(previous)); } catch { }
            return null;
        }

        private static void Retry(Action action)
        {
            for (int attempt = 0; ; attempt++)
            {
                try { action(); return; }
                catch (Exception ex)
                {
                    if (attempt >= 40 || !(ex is IOException || ex is UnauthorizedAccessException)) throw;
                    Thread.Sleep(250);
                }
            }
        }
    }

    /// <summary>What is known about the service that is answering now.</summary>
    internal sealed class RunningService
    {
        // The hash of its file, empty when a launcher did not start it, and null before version 2.2, which did not tell.
        public string Build;
        public bool IsBusy;
        // How many pages are connected to it.
        public int Pages;
    }

    internal sealed class BusyException : Exception
    {
        public BusyException(string message) : base(message) { }
    }

    internal static class Service
    {
        // TBI_PORT, TBI_DATA_DIR and TBI_OPEN_BROWSER are for tests next to an app that is in use.
        private static readonly string TestPort = Environment.GetEnvironmentVariable("TBI_PORT");
        public static readonly string TestSuffix = String.IsNullOrEmpty(TestPort) ? "" : "-" + TestPort;
        public static readonly int Port = String.IsNullOrEmpty(TestPort) ? 8091 : Int32.Parse(TestPort);
        public static readonly string WindowTitle = "TizenBrew Reimagined" + TestSuffix;
        public static readonly string Address = "http://127.0.0.1:" + Port;
        public static readonly string PageUrl = Address + "/ui/dist/index.html/desktop";
        public static readonly string DataDirectory = Environment.GetEnvironmentVariable("TBI_DATA_DIR")
            ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TizenBrew Reimagined");
        public static readonly string FilePath = Path.Combine(DataDirectory, "TizenBrewInstallerService.exe");
        public const string OldVersionHint = "\n\nIf it is installing an app right now, choose No and wait until it has finished.";
        private const string HealthMarker = "tizenbrew-reimagined-service-v5";
        private static readonly Lazy<string> embeddedHash = new Lazy<string>(() => { using (var resource = OpenEmbedded()) return Hash(resource); });

        /// <summary>Tells this version from every other one, also from a build with the same version number.</summary>
        public static string EmbeddedHash { get { return embeddedHash.Value; } }

        private static Stream OpenEmbedded()
        {
            Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("TizenBrewReimagined.Service.exe");
            if (resource == null) throw new FileNotFoundException("The installer service is missing from this application.");
            return resource;
        }

        private static string Hash(Stream stream)
        {
            using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
        }

        public static void Extract()
        {
            Directory.CreateDirectory(DataDirectory);
            if (File.Exists(FilePath))
            {
                using (var file = File.OpenRead(FilePath)) if (Hash(file) == EmbeddedHash) return;
            }
            string temporary = FilePath + ".new";
            using (var resource = OpenEmbedded())
            using (var output = File.Create(temporary)) resource.CopyTo(output);
            for (int attempt = 0; ; attempt++)
            {
                try
                {
                    if (File.Exists(FilePath)) File.Delete(FilePath);
                    File.Move(temporary, FilePath);
                    return;
                }
                catch (Exception ex)
                {
                    // Windows and antivirus programs hold the file of a stopped program for a moment.
                    if (attempt >= 20 || !(ex is IOException || ex is UnauthorizedAccessException)) throw;
                    Thread.Sleep(250);
                }
            }
        }

        private static string Read(string path, int timeout)
        {
            try
            {
                var request = (HttpWebRequest)WebRequest.Create(Address + path);
                request.Proxy = null;
                request.Timeout = timeout;
                request.ReadWriteTimeout = timeout;
                using (var response = (HttpWebResponse)request.GetResponse())
                using (var reader = new StreamReader(response.GetResponseStream()))
                    return response.StatusCode == HttpStatusCode.OK ? reader.ReadToEnd() : null;
            }
            catch { return null; }
        }

        public static bool IsReady()
        {
            string answer = Read("/__tizenbrew_reimagined/health", 1200);
            return answer != null && answer.Trim() == HealthMarker;
        }

        /// <summary>Whether anything serves the page, which can also be the original TizenBrew Installer.</summary>
        public static bool IsPageServed() { return Read("/ui/dist/index.html/desktop", 600) != null; }

        /// <summary>Null when no service of this app is running.</summary>
        public static RunningService ReadRunning()
        {
            if (!IsReady()) return null;
            string answer = Read("/__tizenbrew_reimagined/info", 1200);
            if (answer == null) return new RunningService();
            // Four lines: version, build, "busy" or "idle", and the number of open pages.
            string[] lines = answer.Split('\n');
            int pages = 0;
            if (lines.Length > 3) Int32.TryParse(lines[3].Trim(), out pages);
            return new RunningService { Pages = pages, Build = lines.Length > 1 ? lines[1].Trim() : "", IsBusy = lines.Length > 2 && lines[2].Trim() == "busy" };
        }

        /// <summary>Stops the service of this app, and an older installer that uses the same port.</summary>
        public static void StopRunning()
        {
            foreach (Process process in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(FilePath)))
            {
                using (process)
                {
                    try { if (String.Equals(process.MainModule.FileName, FilePath, StringComparison.OrdinalIgnoreCase)) Stop(process); }
                    catch { }
                }
            }

            if (!IsPageServed()) return;
            int ownerId = GetListeningProcessId(Port);
            if (ownerId <= 0) return;
            try
            {
                using (var owner = Process.GetProcessById(ownerId))
                {
                    if (owner.ProcessName.StartsWith("TizenBrewInstaller", StringComparison.OrdinalIgnoreCase)
                        || String.Equals(owner.ProcessName, "node", StringComparison.OrdinalIgnoreCase)) Stop(owner);
                }
            }
            catch { }
        }

        private static void Stop(Process process)
        {
            if (!process.HasExited) process.Kill();
            process.WaitForExit(3000);
        }

        private static int GetListeningProcessId(int port)
        {
            try
            {
                var start = new ProcessStartInfo
                {
                    FileName = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "netstat.exe"),
                    Arguments = "-ano -p tcp",
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    RedirectStandardOutput = true
                };
                using (var netstat = Process.Start(start))
                {
                    if (netstat == null) return 0;
                    string output = netstat.StandardOutput.ReadToEnd();
                    netstat.WaitForExit(2000);
                    foreach (string line in output.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
                    {
                        string[] columns = line.Trim().Split((char[])null, StringSplitOptions.RemoveEmptyEntries);
                        if (columns.Length < 5 || columns[0] != "TCP" || !columns[1].EndsWith(":" + port)) continue;
                        // The word for "listening" depends on the language of Windows, the remote port 0 does not.
                        if (!columns[2].EndsWith(":0")) continue;
                        int processId;
                        if (Int32.TryParse(columns[columns.Length - 1], out processId)) return processId;
                    }
                }
            }
            catch { }
            return 0;
        }

        public static void CloseOtherWindows()
        {
            int ownId = Process.GetCurrentProcess().Id;
            foreach (Process process in Process.GetProcesses())
            {
                using (process)
                {
                    try
                    {
                        // A folder with the same name has this title too.
                        if (process.Id != ownId && process.ProcessName.StartsWith("TizenBrew", StringComparison.OrdinalIgnoreCase)
                            && process.MainWindowTitle == WindowTitle) process.CloseMainWindow();
                    }
                    catch { }
                }
            }
        }

        public static void OpenPage()
        {
            if (Environment.GetEnvironmentVariable("TBI_OPEN_BROWSER") == "0") return;
            try { Process.Start(new ProcessStartInfo(PageUrl) { UseShellExecute = true }); }
            catch (Exception ex) { Say("The browser did not open. " + ex.Message + " Open " + PageUrl + " yourself."); }
        }

        public static void Say(string text) { MessageBox.Show(text, WindowTitle, MessageBoxButtons.OK, MessageBoxIcon.Information); }

        public static bool Ask(string text)
        {
            return MessageBox.Show(text, WindowTitle, MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes;
        }
    }

    internal sealed class LauncherForm : Form
    {
        private readonly Label status;
        private readonly Label detail;
        private readonly Button openButton;
        private readonly Button stopButton;
        private readonly System.Windows.Forms.Timer monitor;
        private Process serviceProcess;
        private bool startupInProgress;
        private bool browserOpened;
        private bool shuttingDown;
        private bool replacesOther;
        // Started by an update: the page that is still open connects again by itself.
        private bool isUpdated;
        // The user chose to go on with a service of an older version. It is not stopped with this window.
        private bool keepsOldService;
        // Only a service of this version is stopped when the window closes.
        private bool isReady;
        private readonly object logLock = new object();
        private readonly string launcherLogPath = Path.Combine(Service.DataDirectory, "launcher.log");

        public LauncherForm(bool replacesOther, bool isUpdated)
        {
            this.replacesOther = replacesOther;
            this.isUpdated = isUpdated;
            Text = Service.WindowTitle;
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            MinimizeBox = true;
            ClientSize = new Size(540, 330);
            BackColor = Color.FromArgb(15, 23, 42);
            ForeColor = Color.FromArgb(235, 242, 255);
            Font = new Font("Segoe UI", 9F, FontStyle.Regular, GraphicsUnit.Point);
            try { Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location); } catch { }

            var brand = new Label { Text = "TIZENBREW  /  REIMAGINED", AutoSize = true, Location = new Point(32, 25), ForeColor = Color.FromArgb(103, 232, 249), Font = new Font("Segoe UI Semibold", 9F, FontStyle.Bold) };
            var title = new Label { Text = "Your installer is starting", AutoSize = false, Location = new Point(32, 61), Size = new Size(470, 43), ForeColor = Color.White, Font = new Font("Segoe UI Semibold", 23F, FontStyle.Bold) };
            status = new Label { Text = "Starting the local installer service…", AutoSize = false, Location = new Point(34, 123), Size = new Size(470, 25), ForeColor = Color.FromArgb(191, 219, 254), Font = new Font("Segoe UI Semibold", 11F, FontStyle.Bold) };
            detail = new Label { Text = "The browser will open automatically as soon as the service is ready.", AutoSize = false, Location = new Point(34, 154), Size = new Size(470, 50), ForeColor = Color.FromArgb(148, 163, 184), Font = new Font("Segoe UI", 9.5F, FontStyle.Regular), };
            openButton = new Button { Text = "Open installer", Location = new Point(34, 231), Size = new Size(160, 42), FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(8, 145, 178), ForeColor = Color.White, Enabled = false, Font = new Font("Segoe UI Semibold", 9.5F, FontStyle.Bold) };
            openButton.FlatAppearance.BorderSize = 0;
            openButton.Click += OpenClick;
            stopButton = new Button { Text = "Stop service", Location = new Point(208, 231), Size = new Size(134, 42), FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(30, 41, 59), ForeColor = Color.FromArgb(203, 213, 225), Enabled = false, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            stopButton.FlatAppearance.BorderColor = Color.FromArgb(71, 85, 105);
            stopButton.Click += StopClick;
            var footer = new Label { Text = "You can minimize this window while you use the browser.", AutoSize = true, Location = new Point(34, 292), ForeColor = Color.FromArgb(100, 116, 139), Font = new Font("Segoe UI", 8F, FontStyle.Regular) };

            Controls.Add(brand);
            Controls.Add(title);
            Controls.Add(status);
            Controls.Add(detail);
            Controls.Add(openButton);
            Controls.Add(stopButton);
            Controls.Add(footer);
            AcceptButton = openButton;

            monitor = new System.Windows.Forms.Timer { Interval = 2000 };
            monitor.Tick += (s, e) => CheckServiceState();
            Shown += (s, e) => StartService();
            FormClosing += OnClosing;
            FormClosed += (s, e) => monitor.Dispose();
        }

        private void StartService()
        {
            if (startupInProgress || shuttingDown) return;
            startupInProgress = true;
            isReady = false;
            status.Text = "Starting the local installer service…";
            detail.Text = "The browser will open automatically as soon as the service is ready.";
            openButton.Enabled = false;
            stopButton.Enabled = false;
            Task.Run(() =>
            {
                try
                {
                    var running = Service.ReadRunning();
                    if (running != null && running.Build == Service.EmbeddedHash)
                    {
                        OnReady();
                        return;
                    }
                    if (running != null && running.IsBusy) throw new BusyException("Another version is still running and is installing an app. Wait until it has finished, then choose Retry.");
                    // An older version does not tell whether it is installing something.
                    if (running != null && running.Build == null && !replacesOther && !AskToReplace())
                    {
                        keepsOldService = true;
                        OnReady();
                        return;
                    }

                    Service.StopRunning();
                    for (int attempt = 0; attempt < 20 && Service.IsPageServed(); attempt++) Thread.Sleep(250);
                    if (Service.IsPageServed()) throw new InvalidOperationException("Another TizenBrew installer is still using port " + Service.Port + ". Close it from Task Manager, then choose Retry.");

                    Service.Extract();
                    if (shuttingDown) return;
                    var start = new ProcessStartInfo
                    {
                        FileName = Service.FilePath,
                        WorkingDirectory = Service.DataDirectory,
                        UseShellExecute = false,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                        CreateNoWindow = true,
                        WindowStyle = ProcessWindowStyle.Hidden
                    };
                    start.EnvironmentVariables["TBI_BUILD"] = Service.EmbeddedHash;
                    // The file that an update replaces.
                    start.EnvironmentVariables["TBI_LAUNCHER"] = Assembly.GetExecutingAssembly().Location;
                    // Set when an update started this program. It would make the service behave like Node.js.
                    start.EnvironmentVariables.Remove("PKG_EXECPATH");
                    serviceProcess = Process.Start(start);
                    if (serviceProcess == null) throw new InvalidOperationException("Windows could not start the installer service.");
                    if (shuttingDown)
                    {
                        serviceProcess.Kill();
                        return;
                    }
                    serviceProcess.OutputDataReceived += (s, e) => { if (!String.IsNullOrEmpty(e.Data)) WriteLauncherLog("INFO", e.Data); };
                    serviceProcess.ErrorDataReceived += (s, e) => { if (!String.IsNullOrEmpty(e.Data)) WriteLauncherLog("ERROR", e.Data); };
                    serviceProcess.BeginOutputReadLine();
                    serviceProcess.BeginErrorReadLine();
                    serviceProcess.EnableRaisingEvents = true;
                    serviceProcess.Exited += (s, e) =>
                    {
                        if (!shuttingDown && IsHandleCreated) BeginInvoke((Action)(() => OnServiceExited()));
                    };

                    for (int attempt = 0; attempt < 50 && !shuttingDown; attempt++)
                    {
                        if (serviceProcess.HasExited) throw new InvalidOperationException("The installer service closed during startup (exit code " + serviceProcess.ExitCode + "). Details: " + launcherLogPath);
                        if (Service.IsReady())
                        {
                            OnReady();
                            return;
                        }
                        Thread.Sleep(500);
                    }
                    throw new TimeoutException("The installer did not start listening on port " + Service.Port + " within 25 seconds.");
                }
                catch (Exception ex)
                {
                    if (IsHandleCreated) BeginInvoke((Action)(() => OnStartupError(ex)));
                }
            });
        }

        private bool AskToReplace()
        {
            if (!IsHandleCreated) return false;
            return (bool)Invoke((Func<bool>)(() => Service.Ask("An older version of TizenBrew Reimagined is still running in the background. Stop it and use this one?" + Service.OldVersionHint)));
        }

        private void WriteLauncherLog(string level, string message)
        {
            try
            {
                lock (logLock)
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(launcherLogPath));
                    File.AppendAllText(launcherLogPath, DateTime.UtcNow.ToString("o") + " [" + level + "] " + message + Environment.NewLine);
                }
            }
            catch { }
        }

        private void OnReady()
        {
            if (InvokeRequired)
            {
                if (IsHandleCreated) BeginInvoke((Action)(() => OnReady()));
                return;
            }
            if (IsDisposed || shuttingDown) return;
            startupInProgress = false;
            status.Text = "Installer service is ready";
            detail.Text = keepsOldService ? "The older version is still in use. To change to this one, close this window and open it again."
                : "The TizenBrew setup page is opening in your browser.";
            openButton.Enabled = true;
            isReady = !keepsOldService;
            stopButton.Enabled = isReady;
            monitor.Start();
            if (!browserOpened)
            {
                browserOpened = true;
                if (isUpdated) WaitForPage();
                else OpenBrowser();
            }
        }

        // Only when no page came back within 15 seconds the browser is opened.
        private void WaitForPage()
        {
            isUpdated = false;
            detail.Text = "TizenBrew Reimagined was updated.";
            Task.Run(() =>
            {
                for (int attempt = 0; attempt < 15 && !shuttingDown; attempt++)
                {
                    Thread.Sleep(1000);
                    var running = Service.ReadRunning();
                    if (running != null && running.Pages > 0) return;
                }
                if (!shuttingDown && IsHandleCreated) BeginInvoke((Action)(() => { if (!shuttingDown) OpenBrowser(); }));
            });
        }

        private void OpenBrowser()
        {
            Service.OpenPage();
            status.Text = "TizenBrew is open in your browser";
            if (!keepsOldService) detail.Text = "Keep this window open while you install apps. You can minimize it. Closing it stops the installer.";
        }

        private void OnStartupError(Exception ex)
        {
            startupInProgress = false;
            status.Text = "The installer did not start";
            detail.Text = ex is BusyException ? ex.Message : ex.Message + " Check the installer log in your user profile, then choose Retry.";
            openButton.Text = "Retry";
            openButton.Enabled = true;
            openButton.Click -= OpenClick;
            openButton.Click -= RetryClick;
            openButton.Click += RetryClick;
            stopButton.Text = "Close";
            stopButton.Enabled = true;
            stopButton.Click -= StopClick;
            stopButton.Click -= CloseClick;
            stopButton.Click += CloseClick;
        }

        private void RetryClick(object sender, EventArgs e)
        {
            browserOpened = false;
            openButton.Click -= RetryClick;
            openButton.Click += OpenClick;
            stopButton.Click -= CloseClick;
            stopButton.Click += StopClick;
            openButton.Text = "Open installer";
            StartService();
        }

        private void OpenClick(object sender, EventArgs e) { OpenBrowser(); }
        private void StopClick(object sender, EventArgs e) { Close(); }
        private void CloseClick(object sender, EventArgs e) { Close(); }

        private void CheckServiceState()
        {
            if (serviceProcess != null)
            {
                if (serviceProcess.HasExited)
                {
                    monitor.Stop();
                    serviceProcess = null;
                    OnServiceExited();
                }
                return;
            }

            if (!Service.IsReady())
            {
                monitor.Stop();
                keepsOldService = false;
                browserOpened = false;
                StartService();
            }
        }

        private void OnServiceExited()
        {
            if (IsDisposed || shuttingDown) return;
            status.Text = "Installer service stopped";
            detail.Text = "Choose Retry to start it again and reopen the browser.";
            openButton.Text = "Retry";
            openButton.Enabled = true;
            openButton.Click -= OpenClick;
            openButton.Click -= RetryClick;
            openButton.Click += RetryClick;
            stopButton.Text = "Close";
            stopButton.Enabled = true;
            stopButton.Click -= StopClick;
            stopButton.Click -= CloseClick;
            stopButton.Click += CloseClick;
        }

        // Closing the window also stops the service. Otherwise it stays in the background, where nobody sees it,
        // and answers instead of the next version.
        private void OnClosing(object sender, FormClosingEventArgs e)
        {
            if (shuttingDown) return;
            if (e.CloseReason == CloseReason.UserClosing && isReady)
            {
                var running = Service.ReadRunning();
                if (running != null && running.IsBusy && !Service.Ask("An app is still being installed on the TV. Stop anyway?"))
                {
                    e.Cancel = true;
                    return;
                }
            }
            shuttingDown = true;
            monitor.Stop();
            try { if (serviceProcess != null && !serviceProcess.HasExited) serviceProcess.Kill(); }
            catch { }
            if (serviceProcess == null && isReady) Service.StopRunning();
        }
    }
}
