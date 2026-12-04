// LootDen Home: the app Xbox mode starts when LootDen is chosen as its home app.
//
// It finds the installed LootDen desktop app (the normal NSIS install, so LootDen keeps updating itself as
// before), starts it full screen, and then stays open, without a window, for as long as LootDen runs. Xbox mode
// watches its home app, and this way LootDen closing looks like the home app closing.
//
// Written for the C# 5 compiler that ships with Windows (.NET Framework 4.x), so it builds without an SDK.
//
// Processes started from a packaged app run outside the package by default (no desktop app breakaway policy is
// set), so LootDen keeps its own AppData and registry exactly as when it is started from the Start menu.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32;

namespace LootDenHome
{
    internal static class Program
    {
        private const string ProcessName = "LootDen";
        private static readonly string LogPath = Path.Combine(Path.GetTempPath(), "LootDenHome.log");

        [STAThread]
        private static int Main(string[] args)
        {
            Log("==== start " + string.Join(" ", args));
            string exe = FindLootDen();
            if (exe == null)
            {
                Log("LootDen.exe not found");
                MessageBox(IntPtr.Zero,
                    "LootDen isn't installed on this PC, so it can't open as the Xbox mode home screen.\n\n" +
                    "Install the LootDen desktop app, or choose another home app in Settings > Gaming > Xbox mode.",
                    "LootDen", 0x10 /* MB_ICONERROR */);
                return 1;
            }

            // Xbox mode hands the front to the app it starts, which is this windowless launcher. Pass that on, so the
            // LootDen window (a new one, or the already running copy a second LootDen.exe wakes) may take it.
            // Without it Windows sometimes keeps LootDen behind, and Xbox mode shows a black screen.
            Log("allow foreground: " + AllowSetForegroundWindow(ASFW_ANY));

            Log("starting " + exe);
            try
            {
                // If LootDen is already running, this second copy hands --fullscreen to it and exits at once.
                using (Process.Start(new ProcessStartInfo(exe, "--fullscreen")
                {
                    UseShellExecute = false,
                    WorkingDirectory = Path.GetDirectoryName(exe),
                })) { }
            }
            catch (Exception ex)
            {
                Log("start failed: " + ex);
                MessageBox(IntPtr.Zero, "LootDen couldn't be started:\n\n" + ex.Message, "LootDen", 0x10);
                return 1;
            }

            // Give LootDen time to appear and make sure its window ends up in front, then stay until it's gone.
            var started = Stopwatch.StartNew();
            while (!Running() && started.Elapsed < TimeSpan.FromSeconds(30)) Thread.Sleep(500);
            BringLootDenToFront(TimeSpan.FromSeconds(20));
            while (Running()) Thread.Sleep(2000);
            Log("LootDen closed");
            return 0;
        }

        /// <summary>
        /// Waits for a LootDen window and puts it in front, until LootDen holds the front or time runs out.
        /// LootDen starting full screen behind Xbox mode's own screen is the black screen this guards against.
        /// </summary>
        private static void BringLootDenToFront(TimeSpan timeout)
        {
            var clock = Stopwatch.StartNew();
            int tries = 0;
            while (clock.Elapsed < timeout)
            {
                HashSet<uint> pids = LootDenPids();
                if (pids.Count == 0) { Thread.Sleep(250); continue; }
                uint frontPid;
                GetWindowThreadProcessId(GetForegroundWindow(), out frontPid);
                if (pids.Contains(frontPid))
                {
                    Log("LootDen has the front after " + clock.ElapsedMilliseconds + " ms (" + tries + " tries)");
                    return;
                }
                IntPtr window = LootDenWindow(pids);
                if (window != IntPtr.Zero)
                {
                    tries++;
                    string how = Focus(window);
                    if (tries <= 5 || tries % 10 == 0) Log("bringing LootDen window " + window.ToInt64() + " to the front: " + how);
                }
                Thread.Sleep(250);
            }
            Log("LootDen didn't get the front within " + (int)timeout.TotalSeconds + " s (" + tries + " tries)");
        }

        private static HashSet<uint> LootDenPids()
        {
            var pids = new HashSet<uint>();
            foreach (Process p in Process.GetProcessesByName(ProcessName))
            {
                pids.Add((uint)p.Id);
                p.Dispose();
            }
            return pids;
        }

        /// <summary>LootDen's biggest visible top-level window: the library, or the browser or stream over it.</summary>
        private static IntPtr LootDenWindow(HashSet<uint> pids)
        {
            IntPtr best = IntPtr.Zero;
            long bestArea = 0;
            EnumWindows((h, _) =>
            {
                uint pid;
                GetWindowThreadProcessId(h, out pid);
                if (!pids.Contains(pid) || !IsWindowVisible(h) || GetWindow(h, GW_OWNER) != IntPtr.Zero || GetWindowTextLength(h) == 0) return true;
                RECT r;
                if (!GetWindowRect(h, out r)) return true;
                long area = (long)(r.Right - r.Left) * (r.Bottom - r.Top);
                if (area > bestArea) { best = h; bestArea = area; }
                return true;
            }, IntPtr.Zero);
            return best;
        }

        /// <summary>Puts a window in front: plainly first, then after an Alt tap, which lifts Windows' foreground lock.</summary>
        private static string Focus(IntPtr h)
        {
            if (IsIconic(h)) ShowWindow(h, SW_RESTORE);
            BringWindowToTop(h);
            if (SetForegroundWindow(h) && GetForegroundWindow() == h) return "plain";
            keybd_event(VK_MENU, 0, 0, UIntPtr.Zero);
            keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            SetForegroundWindow(h);
            return GetForegroundWindow() == h ? "alt" : "refused";
        }

        private static bool Running()
        {
            Process[] all = Process.GetProcessesByName(ProcessName);
            foreach (Process p in all) p.Dispose();
            return all.Length > 0;
        }

        /// <summary>Where LootDen.exe is: its lootden:// link handler, then its uninstall entry, then the usual folders.</summary>
        private static string FindLootDen()
        {
            string fromProtocol = ExeFromCommand(ReadValue(Registry.CurrentUser, @"Software\Classes\lootden\shell\open\command", null))
                ?? ExeFromCommand(ReadValue(Registry.LocalMachine, @"Software\Classes\lootden\shell\open\command", null));
            if (IsLootDen(fromProtocol)) return fromProtocol;

            foreach (RegistryKey hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
            {
                string location = UninstallLocation(hive);
                if (location == null) continue;
                string exe = Path.Combine(location, "LootDen.exe");
                if (IsLootDen(exe)) return exe;
            }

            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string[] guesses =
            {
                Path.Combine(local, @"Programs\LootDen\LootDen.exe"),
                Path.Combine(local, @"Programs\@lootdendesktop\LootDen.exe"),
                Path.Combine(programFiles, @"LootDen\LootDen.exe"),
            };
            return guesses.FirstOrDefault(IsLootDen);
        }

        private static bool IsLootDen(string path)
        {
            return path != null && File.Exists(path)
                && string.Equals(Path.GetFileName(path), "LootDen.exe", StringComparison.OrdinalIgnoreCase);
        }

        /// <summary>The program in a command line like "C:\...\LootDen.exe" "%1".</summary>
        private static string ExeFromCommand(string command)
        {
            if (string.IsNullOrWhiteSpace(command)) return null;
            command = command.Trim();
            if (command.StartsWith("\""))
            {
                int end = command.IndexOf('"', 1);
                return end > 1 ? command.Substring(1, end - 1) : null;
            }
            int exe = command.IndexOf(".exe", StringComparison.OrdinalIgnoreCase);
            return exe > 0 ? command.Substring(0, exe + 4) : null;
        }

        private static string UninstallLocation(RegistryKey hive)
        {
            try
            {
                using (RegistryKey uninstall = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall"))
                {
                    if (uninstall == null) return null;
                    foreach (string name in uninstall.GetSubKeyNames())
                        using (RegistryKey app = uninstall.OpenSubKey(name))
                        {
                            if (app == null) continue;
                            string display = app.GetValue("DisplayName") as string;
                            if (display == null || !display.StartsWith("LootDen", StringComparison.OrdinalIgnoreCase)) continue;
                            string location = app.GetValue("InstallLocation") as string;
                            if (!string.IsNullOrWhiteSpace(location)) return location.Trim('"');
                        }
                }
            }
            catch (Exception ex) { Log("uninstall lookup failed: " + ex.Message); }
            return null;
        }

        private static string ReadValue(RegistryKey hive, string path, string name)
        {
            try
            {
                using (RegistryKey key = hive.OpenSubKey(path)) return key == null ? null : key.GetValue(name) as string;
            }
            catch { return null; }
        }

        private static void Log(string line)
        {
            try { File.AppendAllText(LogPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + line + Environment.NewLine); }
            catch { }
        }

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int MessageBox(IntPtr owner, string text, string caption, uint type);

        private const int ASFW_ANY = -1;
        private const int SW_RESTORE = 9;
        private const uint GW_OWNER = 4;
        private const byte VK_MENU = 0x12;
        private const uint KEYEVENTF_KEYUP = 2;

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT { public int Left, Top, Right, Bottom; }

        private delegate bool EnumWindowsProc(IntPtr h, IntPtr param);

        [DllImport("user32.dll")] private static extern bool AllowSetForegroundWindow(int processId);
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr h);
        [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr h, int command);
        [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr h, uint command);
        [DllImport("user32.dll")] private static extern int GetWindowTextLength(IntPtr h);
        [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr h, out RECT rect);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out uint processId);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr param);
        [DllImport("user32.dll")] private static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    }
}
