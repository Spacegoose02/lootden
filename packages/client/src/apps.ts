import { randomBytes } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { riotClientPath } from "./stores/launchers.js";
import { regQuery } from "./stores/windows.js";

/**
 * The Library's Apps: the game launchers found on this PC (Steam, Epic, the Xbox app...) and
 * programs the person added themselves. Nothing else on the PC is listed, so it stays a short
 * list of things worth opening from the couch rather than every program installed.
 */

/** How to start an app: a program and its arguments. */
export interface AppCommand {
  cmd: string;
  args: string[];
}

/** A launcher found on this PC. */
export interface FoundLauncher {
  id: string;
  name: string;
  /** The program that starts it (for its icon); missing for the Xbox app, which Windows starts. */
  exe: string | null;
  command: AppCommand;
}

/** A program the person added: a file they picked, never one a page named. */
export interface CustomApp {
  id: string;
  name: string;
  path: string;
}

/** What the launchers' detection looks at; passed in so tests needn't read a real PC. */
export interface LauncherProbe {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  home: string;
  /** Windows' installed programs (the Uninstall keys' values). */
  uninstall: Array<Record<string, string>>;
  /** Steam's own registry key (SteamExe), and the Riot Client's RiotClientInstalls.json. */
  steamExe?: string;
  riotInstalls?: string;
  exists(p: string): Promise<boolean>;
}

interface LauncherDef {
  id: string;
  name: string;
  /** Where its program might be, best guess first. */
  candidates(p: LauncherProbe): string[];
  /** Started some other way than running its program. */
  command?(exe: string): AppCommand;
}

const strip = (s: string | undefined) => (s ?? "").replace(/^"|"$/g, "").replace(/,\s*-?\d+$/, "").replace(/^"|"$/g, "").trim();

/** Installed programs whose name matches: their InstallLocation joined with rel, and DisplayIcon when it's the same program. */
function fromUninstall(p: LauncherProbe, name: RegExp, rel: string): string[] {
  const out: string[] = [];
  for (const v of p.uninstall) {
    if (!name.test(v.DisplayName ?? "")) continue;
    const dir = strip(v.InstallLocation).replace(/[\\/]+$/, "");
    if (dir) out.push(path.win32.join(dir, rel));
    const icon = strip(v.DisplayIcon);
    if (icon && path.win32.basename(icon).toLowerCase() === path.win32.basename(rel).toLowerCase()) out.push(icon);
  }
  return out;
}

const pf = (p: LauncherProbe) => p.env.ProgramFiles ?? "C:\\Program Files";
const pf86 = (p: LauncherProbe) => p.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
const local = (p: LauncherProbe) => p.env.LOCALAPPDATA ?? path.win32.join(p.home, "AppData", "Local");
const sys = (p: LauncherProbe) => p.env.SystemDrive ?? "C:";
const join = path.win32.join;

/** The Xbox app is a Store app: its program can't be run directly, Windows starts it by its app id. */
const XBOX_PACKAGE = "Microsoft.GamingApp_8wekyb3d8bbwe";
export const XBOX_APP_ID = `shell:AppsFolder\\${XBOX_PACKAGE}!Microsoft.Xbox.App`;

const WINDOWS_LAUNCHERS: LauncherDef[] = [
  { id: "steam", name: "Steam", candidates: (p) => [strip(p.steamExe), join(pf86(p), "Steam", "steam.exe"), join(pf(p), "Steam", "steam.exe"), ...fromUninstall(p, /^Steam$/i, "steam.exe")] },
  {
    id: "epic",
    name: "Epic Games Launcher",
    candidates: (p) => {
      const rel = join("Launcher", "Portal", "Binaries", "Win64", "EpicGamesLauncher.exe");
      return [join(pf86(p), "Epic Games", rel), join(pf(p), "Epic Games", rel), ...fromUninstall(p, /^Epic Games Launcher$/i, rel)];
    },
  },
  { id: "gog", name: "GOG Galaxy", candidates: (p) => [join(pf86(p), "GOG Galaxy", "GalaxyClient.exe"), join(pf(p), "GOG Galaxy", "GalaxyClient.exe"), ...fromUninstall(p, /^GOG GALAXY$/i, "GalaxyClient.exe")] },
  {
    id: "xbox",
    name: "Xbox app",
    candidates: (p) => [join(local(p), "Packages", XBOX_PACKAGE)],
    command: () => ({ cmd: "explorer.exe", args: [XBOX_APP_ID] }),
  },
  {
    id: "ubisoft",
    name: "Ubisoft Connect",
    candidates: (p) => {
      const dir = join(pf86(p), "Ubisoft", "Ubisoft Game Launcher");
      return [join(dir, "UbisoftConnect.exe"), join(dir, "upc.exe"), ...fromUninstall(p, /^Ubisoft (Connect|Game Launcher)$/i, "UbisoftConnect.exe")];
    },
  },
  {
    id: "ea",
    name: "EA app",
    candidates: (p) => {
      const rel = join("EA Desktop", "EADesktop.exe");
      return [join(pf(p), "Electronic Arts", "EA Desktop", rel), ...fromUninstall(p, /^EA app$/i, rel), ...fromUninstall(p, /^EA app$/i, "EADesktop.exe")];
    },
  },
  { id: "battlenet", name: "Battle.net", candidates: (p) => [join(pf86(p), "Battle.net", "Battle.net Launcher.exe"), join(pf(p), "Battle.net", "Battle.net Launcher.exe"), ...fromUninstall(p, /^Battle\.net$/i, "Battle.net Launcher.exe")] },
  { id: "amazon", name: "Amazon Games", candidates: (p) => [join(local(p), "Amazon Games", "App", "Amazon Games.exe"), ...fromUninstall(p, /^Amazon Games$/i, "Amazon Games.exe")] },
  { id: "rockstar", name: "Rockstar Games Launcher", candidates: (p) => [join(pf(p), "Rockstar Games", "Launcher", "Launcher.exe"), ...fromUninstall(p, /^Rockstar Games Launcher$/i, "Launcher.exe")] },
  {
    id: "riot",
    name: "Riot Client",
    candidates: (p) => [...(p.riotInstalls ? [riotClientPath(p.riotInstalls) ?? ""] : []), join(sys(p) + "\\", "Riot Games", "Riot Client", "RiotClientServices.exe")],
  },
  { id: "playnite", name: "Playnite", candidates: (p) => [join(local(p), "Playnite", "Playnite.DesktopApp.exe"), ...fromUninstall(p, /^Playnite$/i, "Playnite.DesktopApp.exe")] },
  { id: "heroic", name: "Heroic Games Launcher", candidates: (p) => [join(local(p), "Programs", "heroic", "Heroic.exe"), ...fromUninstall(p, /^Heroic( Games Launcher)?/i, "Heroic.exe")] },
  { id: "itch", name: "itch", candidates: (p) => [join(local(p), "itch", "itch.exe")] },
];

/** Linux: on the PATH, or a Flatpak (run through `flatpak run`). */
const flatpakDirs = (p: LauncherProbe, id: string) => [path.posix.join(p.home, ".local", "share", "flatpak", "app", id), path.posix.join("/var/lib/flatpak/app", id)];
const onPath = (p: LauncherProbe, name: string) => (p.env.PATH ?? "/usr/local/bin:/usr/bin:/bin").split(":").filter(Boolean).map((d) => path.posix.join(d, name));
const FLATPAK = "flatpak:";

function linux(id: string, name: string, bin: string, flatpak: string): LauncherDef {
  return {
    id,
    name,
    candidates: (p) => [...onPath(p, bin), ...flatpakDirs(p, flatpak).map((d) => `${FLATPAK}${flatpak}:${d}`)],
    command: (exe) => (exe.startsWith(FLATPAK) ? { cmd: "flatpak", args: ["run", flatpak] } : { cmd: exe, args: [] }),
  };
}

const LINUX_LAUNCHERS: LauncherDef[] = [
  linux("steam", "Steam", "steam", "com.valvesoftware.Steam"),
  linux("heroic", "Heroic Games Launcher", "heroic", "com.heroicgameslauncher.hgl"),
  linux("lutris", "Lutris", "lutris", "net.lutris.Lutris"),
  linux("bottles", "Bottles", "bottles", "com.usebottles.bottles"),
  { id: "itch", name: "itch", candidates: (p) => [path.posix.join(p.home, ".itch", "itch")] },
];

/** The ids of every launcher LootDen can find on this kind of PC. */
export function launcherIds(platform: NodeJS.Platform): string[] {
  return (platform === "win32" ? WINDOWS_LAUNCHERS : platform === "linux" ? LINUX_LAUNCHERS : []).map((d) => d.id);
}

/** The launchers installed on this PC, in a fixed order. */
export async function findLaunchers(p: LauncherProbe): Promise<FoundLauncher[]> {
  const defs = p.platform === "win32" ? WINDOWS_LAUNCHERS : p.platform === "linux" ? LINUX_LAUNCHERS : [];
  const out: FoundLauncher[] = [];
  for (const d of defs) {
    for (const c of d.candidates(p)) {
      if (!c) continue;
      const real = c.startsWith(FLATPAK) ? c.slice(c.indexOf(":", FLATPAK.length) + 1) : c;
      if (!(await p.exists(real))) continue;
      const flat = c.startsWith(FLATPAK);
      const isProgram = !flat && d.id !== "xbox";
      out.push({ id: d.id, name: d.name, exe: isProgram ? c : null, command: d.command ? d.command(c) : { cmd: c, args: [] } });
      break;
    }
  }
  return out;
}

const UNINSTALL = ["HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall"];

/** Looks at this PC: the registry on Windows, the PATH and Flatpaks on Linux. */
export async function probeThisPc(): Promise<LauncherProbe> {
  const exists = (p: string) => access(p).then(() => true, () => false);
  const base = { platform: process.platform, env: process.env, home: os.homedir(), uninstall: [] as Array<Record<string, string>>, exists };
  if (process.platform !== "win32") return base;
  const uninstall: Array<Record<string, string>> = [];
  for (const k of UNINSTALL) for (const v of (await regQuery(k, true)).values()) uninstall.push(v);
  const steamExe = [...(await regQuery("HKCU\\Software\\Valve\\Steam", false)).values()][0]?.SteamExe?.replace(/\//g, "\\");
  const programData = process.env.ProgramData ?? process.env.PROGRAMDATA ?? "C:\\ProgramData";
  const riotInstalls = await readFile(path.join(programData, "Riot Games", "RiotClientInstalls.json"), "utf8").catch(() => undefined);
  return { ...base, uninstall, steamExe, riotInstalls };
}

// ---- Apps the person added ----------------------------------------------------------------

/** A name for a picked file: its name without the extension. */
export function appNameFor(file: string): string {
  const base = path.win32.basename(file.replace(/\//g, "\\"));
  return (base.replace(/\.(exe|lnk|url|bat|cmd|appimage|desktop|sh)$/i, "").trim() || base).slice(0, 60);
}

/** A new app from a picked file. */
export function newCustomApp(file: string, name?: string): CustomApp {
  return { id: `app-${randomBytes(6).toString("hex")}`, name: cleanAppName(name) || appNameFor(file), path: file };
}

export function cleanAppName(name: unknown): string {
  return typeof name === "string" ? name.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60) : "";
}

/** Apps from the settings file: well formed, no duplicate ids. */
export function cleanCustomApps(list: unknown): CustomApp[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: CustomApp[] = [];
  for (const a of list) {
    if (typeof a?.id !== "string" || typeof a?.path !== "string" || !a.path || seen.has(a.id)) continue;
    seen.add(a.id);
    out.push({ id: a.id, name: cleanAppName(a.name) || appNameFor(a.path), path: a.path });
  }
  return out;
}

// ---- Pictures picked for apps -------------------------------------------------------------

/** Image files an app's picture can be, by extension. */
export const APP_PICTURE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".ico": "image/x-icon",
};

/** Pictures bigger than this aren't taken: they're shown as data: URLs on every visit. */
export const APP_PICTURE_MAX_BYTES = 8 * 1024 * 1024;

/** The picture's type, or null when the file isn't an image an app can have. */
export function appPictureMime(file: string): string | null {
  return APP_PICTURE_TYPES[path.extname(file).toLowerCase()] ?? null;
}

/** The file name a picture is kept under in the app's pictures folder. */
export function appPictureName(file: string): string {
  return `${randomBytes(8).toString("hex")}${path.extname(file).toLowerCase()}`;
}

/**
 * Pictures from the settings file: app id to a plain file name in the pictures folder. Anything
 * else (a path, a folder, a file that isn't an image) is dropped, so the settings file can never
 * point the app at a file outside that folder.
 */
export function cleanAppPictures(map: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!map || typeof map !== "object" || Array.isArray(map)) return out;
  for (const [id, name] of Object.entries(map)) {
    if (typeof name === "string" && /^[a-z0-9_-]+\.[a-z]+$/i.test(name) && appPictureMime(name)) out[id] = name;
  }
  return out;
}

/**
 * How an added app starts: programs run directly from their own folder; shortcuts, links and
 * anything else open the way double-clicking them would (null: hand it to the shell).
 */
export function customAppCommand(app: CustomApp, platform: NodeJS.Platform = process.platform): AppCommand | null {
  const ext = path.extname(app.path).toLowerCase();
  if (platform === "win32") return ext === ".exe" ? { cmd: app.path, args: [] } : null;
  return ext === "" || ext === ".appimage" || ext === ".sh" ? { cmd: app.path, args: [] } : null;
}
