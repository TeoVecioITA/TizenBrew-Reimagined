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
        private static void Main()
        {
            bool created;
            using (var mutex = new Mutex(true, "Local\\TizenBrewReimaginedLauncher", out created))
            {
                if (!created)
                {
                    try { Process.Start(new ProcessStartInfo("http://127.0.0.1:8091/ui/dist/index.html/desktop") { UseShellExecute = true }); }
                    catch { }
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new LauncherForm());
                GC.KeepAlive(mutex);
            }
        }
    }

    internal sealed class LauncherForm : Form
    {
        private const string InstallerUrl = "http://127.0.0.1:8091/ui/dist/index.html/desktop";
        private const string HealthUrl = "http://127.0.0.1:8091/__tizenbrew_reimagined/health";
        private const string HealthMarker = "tizenbrew-reimagined-service-v5";
        private readonly Label status;
        private readonly Label detail;
        private readonly Button openButton;
        private readonly Button stopButton;
        private readonly System.Windows.Forms.Timer monitor;
        private Process serviceProcess;
        private bool startupInProgress;
        private bool browserOpened;
        private bool shuttingDown;
        private string servicePath;
        private readonly object logLock = new object();
        private readonly string launcherLogPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TizenBrew Reimagined", "launcher.log");

        public LauncherForm()
        {
            Text = "TizenBrew Reimagined";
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
            FormClosed += (s, e) => monitor.Dispose();
        }

        private void StartService()
        {
            if (startupInProgress || shuttingDown) return;
            startupInProgress = true;
            status.Text = "Starting the local installer service…";
            detail.Text = "The browser will open automatically as soon as the service is ready.";
            openButton.Enabled = false;
            stopButton.Enabled = false;
            Task.Run(() =>
            {
                try
                {
                    if (IsServiceReady())
                    {
                        OnReady(false);
                        return;
                    }

                    StopLegacyInstallerProcesses();
                    for (int attempt = 0; attempt < 20 && IsLegacyServiceResponding(); attempt++) Thread.Sleep(250);
                    if (IsLegacyServiceResponding()) throw new InvalidOperationException("An older TizenBrew service is still using port 8091. Close the old TizenBrew Installer from Task Manager, then choose Retry.");

                    servicePath = ExtractService();
                    var start = new ProcessStartInfo
                    {
                        FileName = servicePath,
                        WorkingDirectory = Path.GetDirectoryName(servicePath),
                        UseShellExecute = false,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                        CreateNoWindow = true,
                        WindowStyle = ProcessWindowStyle.Hidden
                    };
                    serviceProcess = Process.Start(start);
                    if (serviceProcess == null) throw new InvalidOperationException("Windows could not start the installer service.");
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
                        if (IsServiceReady())
                        {
                            OnReady(true);
                            return;
                        }
                        Thread.Sleep(500);
                    }
                    throw new TimeoutException("The installer did not start listening on port 8091 within 25 seconds.");
                }
                catch (Exception ex)
                {
                    if (IsHandleCreated) BeginInvoke((Action)(() => OnStartupError(ex)));
                }
            });
        }

        private string ExtractService()
        {
            string directory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TizenBrew Reimagined");
            Directory.CreateDirectory(directory);
            string destination = Path.Combine(directory, "TizenBrewInstallerService.exe");
            using (Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("TizenBrewReimagined.Service.exe"))
            {
                if (resource == null) throw new FileNotFoundException("The installer service is missing from this application.");
                string embeddedHash;
                using (var sha = SHA256.Create()) embeddedHash = BitConverter.ToString(sha.ComputeHash(resource)).Replace("-", "");
                bool needsWrite = !File.Exists(destination);
                if (!needsWrite)
                {
                    using (var sha = SHA256.Create())
                    using (var file = File.OpenRead(destination))
                        needsWrite = !String.Equals(embeddedHash, BitConverter.ToString(sha.ComputeHash(file)).Replace("-", ""), StringComparison.OrdinalIgnoreCase);
                }

                if (needsWrite)
                {
                    resource.Position = 0;
                    string temporary = destination + ".new";
                    using (var output = File.Create(temporary)) resource.CopyTo(output);
                    if (File.Exists(destination)) File.Delete(destination);
                    File.Move(temporary, destination);
                }
            }
            return destination;
        }

        private static bool IsServiceReady()
        {
            try
            {
                var request = (HttpWebRequest)WebRequest.Create(HealthUrl);
                request.Method = "GET";
                request.Timeout = 1200;
                request.ReadWriteTimeout = 1200;
                using (var response = (HttpWebResponse)request.GetResponse())
                using (var reader = new StreamReader(response.GetResponseStream()))
                    return response.StatusCode == HttpStatusCode.OK && reader.ReadToEnd().Trim() == HealthMarker;
            }
            catch { return false; }
        }

        private static bool IsLegacyServiceResponding()
        {
            try
            {
                var request = (HttpWebRequest)WebRequest.Create(InstallerUrl);
                request.Method = "GET";
                request.Timeout = 600;
                using (var response = (HttpWebResponse)request.GetResponse()) return response.StatusCode == HttpStatusCode.OK;
            }
            catch { return false; }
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
                        if (columns.Length < 5 || !String.Equals(columns[0], "TCP", StringComparison.OrdinalIgnoreCase)) continue;
                        if (!columns[1].EndsWith(":" + port, StringComparison.OrdinalIgnoreCase) || !String.Equals(columns[3], "LISTENING", StringComparison.OrdinalIgnoreCase)) continue;
                        int processId;
                        if (Int32.TryParse(columns[columns.Length - 1], out processId)) return processId;
                    }
                }
            }
            catch { }
            return 0;
        }

        private static void StopLegacyInstallerProcesses()
        {
            string[] legacyNames = { "TizenBrewInstaller-win-x64", "TizenBrewInstaller", "TizenBrewInstallerService" };
            foreach (string name in legacyNames)
            {
                Process[] processes;
                try { processes = Process.GetProcessesByName(name); }
                catch { continue; }

                foreach (Process process in processes)
                {
                    try
                    {
                        if (!process.HasExited) process.Kill();
                        process.WaitForExit(3000);
                    }
                    catch { }
                    finally { process.Dispose(); }
                }
            }

            if (!IsLegacyServiceResponding()) return;
            int ownerId = GetListeningProcessId(8091);
            if (ownerId <= 0 || ownerId == Process.GetCurrentProcess().Id) return;
            try
            {
                using (var owner = Process.GetProcessById(ownerId))
                {
                    string processName = owner.ProcessName;
                    bool knownLegacy = processName.StartsWith("TizenBrewInstaller", StringComparison.OrdinalIgnoreCase);
                    bool nodeServer = String.Equals(processName, "node", StringComparison.OrdinalIgnoreCase);
                    if (knownLegacy || nodeServer)
                    {
                        if (!owner.HasExited) owner.Kill();
                        owner.WaitForExit(3000);
                    }
                }
            }
            catch { }
        }

        private void OnReady(bool startedHere)
        {
            if (InvokeRequired)
            {
                if (IsHandleCreated) BeginInvoke((Action)(() => OnReady(startedHere)));
                return;
            }
            if (IsDisposed || shuttingDown) return;
            startupInProgress = false;
            status.Text = "Installer service is ready";
            detail.Text = startedHere ? "The TizenBrew setup page is opening in your browser." : "An installer service was already running. The setup page is opening in your browser.";
            openButton.Enabled = true;
            stopButton.Enabled = startedHere && serviceProcess != null && !serviceProcess.HasExited;
            monitor.Start();
            if (!browserOpened)
            {
                browserOpened = true;
                OpenBrowser();
            }
        }

        private void OpenBrowser()
        {
            try
            {
                Process.Start(new ProcessStartInfo(InstallerUrl) { UseShellExecute = true });
                status.Text = "TizenBrew is open in your browser";
                detail.Text = "Keep this app running while you install apps. You can minimize it at any time.";
            }
            catch (Exception ex)
            {
                status.Text = "The installer is ready, but the browser did not open";
                detail.Text = ex.Message + " Open http://127.0.0.1:8091 manually.";
            }
        }

        private void OnStartupError(Exception ex)
        {
            startupInProgress = false;
            status.Text = "The installer did not start";
            detail.Text = ex.Message + " Check the installer log in your user profile, then choose Retry.";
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
        private void StopClick(object sender, EventArgs e) { StopServiceAndClose(); }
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

            if (!IsServiceReady())
            {
                monitor.Stop();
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

        private void StopServiceAndClose()
        {
            shuttingDown = true;
            monitor.Stop();
            try
            {
                if (serviceProcess != null && !serviceProcess.HasExited) serviceProcess.Kill();
            }
            catch { }
            Close();
        }
    }
}
