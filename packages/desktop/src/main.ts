import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, renameSync, statSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { app, BrowserWindow, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeImage, net, Notification, safeStorage, screen, session, shell, Tray, type BaseWindow, type IpcMainInvokeEvent } from "electron";
import {
  isBrowsable,
  addBiosFile,
  adoptFolder,
  findCopies,
  isManifest,
  runLocalSetup,
  saveManifest,
  exeStampOf,
  versionTag,
  biosFromServer,
  emulatorInfo,
  emulatorOverview,
  installEmulator,
  playEmulated,
  installRecomp,
  playRecomp,
  recompInfo,
  recompOverview,
  recompMods,
  installRecompMod,
  recompGameBanana,
  installGameBananaMod,
  recompLook,
  setRecompLook,
  removeRecompMod,
  recompSettings,
  recompUpdates,
  removeRecomp,
  setRecompSetting,
  backupSaves,
  expandSavePath,
  offlineAllowance,
  switchSaveSlot,
  watchPlayTime,
  findExecutable,
  findSevenZip,
  GameServerClient,
  installGame,
  installFromPeer,
  PeerShare,
  DownloadQueue,
  ActivityBoard,
  progressLine,
  StoreGamesCache,
  RateLimiter,
  clockMinutes,
  repairGame,
  verifyGame,
  launchAndTrack,
  listDrives,
  listProcesses,
  pcReport,
  processesIn,
  runningStoreGames,
  streamWithMoonlight,
  syncSunshine,
  firstExisting,
  streamingPaths,
  listInstalled,
  listWorkshopItems,
  downloadWorkshopItem,
  ensureSteamCmd,
  installWorkshopItem,
  removeWorkshopItem,
  prepareGame,
  restoreSaves,
  restoreStoreSaves,
  resolveLauncherLink,
  planStoreUninstall,
  REMOVE_PACKAGE_PS,
  START_UNINSTALLER_PS,
  backupStoreSaves,
  findStoreSaves,
  uploadInstalledFolder,
  type PrepareStep,
  saveExecutable,
  scanStoreGames,
  steamLibraryCover,
  cleanPolicy,
  type BrowserPolicy,
  STORE_SCANNERS,
  isStoreLaunchUrl,
  robloxPlaceOf,
  robloxPlayId,
  trackRoblox,
  setRobloxFullscreen,
  uninstallGame,
  addSteamShortcuts,
  installedRunners,
  installRunner,
  listRunnerReleases,
  listSteamShortcuts,
  preparePrefix,
  removeSteamShortcuts,
  runnerCommand,
  setCompatTool,
  shortcutAppId,
  steamRootOf,
  steamUsers,
  WINE,
  applyUpdate,
  undoUpdate,
  UpdateMismatchError,
  dlcReport,
  dlcToAdd,
  shareDlc,
  type InstallEvent,
  isLaunchUrl,
  launchActionAndTrack,
  runLaunchSteps,
  stepTarget,
  suspendProcesses,
  findLocalScreenshots,
  readTools,
  ArcadeSetupNeeded,
  availableProfiles,
  captureBindings,
  connectedInputs,
  findTeknoParrot,
  installTeknoParrot,
  installTeknoParrotPrerequisites,
  isTeknoParrotDir,
  managedTeknoParrot,
  teknoParrotCandidates,
  teknoParrotPrerequisites,
  lanAddress,
  prepareArcade,
  readArcadeState,
  runTeknoParrot,
  setControlsInTeknoParrot,
  writeArcadeState,
  TEKNOPARROT_EXE,
  type LinkPlan,
  greenlightCommand,
  greenlightState,
  installGreenlight,
  removeGreenlight,
  APP_PICTURE_MAX_BYTES,
  appPictureMime,
  appPictureName,
  cleanAppName,
  cleanAppPictures,
  cleanCustomApps,
  customAppCommand,
  findLaunchers,
  newCustomApp,
  probeThisPc,
  type FoundLauncher,
  cleanHueSyncPath,
  findHueSync,
  HueSyncControl,
} from "@lootden/client";
import {
  ARCADE_PLATFORM,
  arcadeGame,
  arcadeProfileFor,
  pickBindingSet,
  cleanLaunchProfile,
  cleanLaunchSteps,
  effectiveVersion,
  emptyLaunchProfile,
  launchKey,
  programStep,
  splitArgs,
  PRESENCE_INTERVAL_SECONDS,
  storePlayId,
  isXboxConsoleId,
  xboxRemotePlayUrl,
  type Allowance,
  type GlobalLaunchScripts,
  type LaunchAction,
  type LaunchProfile,
  type LaunchStep,
  type LocalStoreGame,
  type PcCommand,
  type PcCopy,
  type PcDlc,
  type PlaySource,
  type RecompInfo,
  type RunningGame,
} from "@lootden/shared";
import { cleanDiscordId, DiscordPresence, showSplash } from "./playextras.js";
import { isExternalLink, isFile, onOrigin, permissionAllowed } from "./links.js";
import { SettingsStore, type DesktopSettings } from "./settings.js";
import { WebBrowser } from "./browser.js";
import { XboxRemote } from "./xbox.js";
import { PadWatcher, padWatchWanted } from "./padwatch.js";
import { TruckMods } from "./truckmods.js";
import { TruckModList } from "./truckmodlist.js";
import { StardewMods } from "./stardewmods.js";
import { downloadUpdate, installKind, launchUpdate, pickUpdate, verifyUpdate, type AvailableUpdate } from "./updater.js";

/** Emulators live in the app's data folder unless the user moved them. */
const toolsDir = () => settings.get().toolsDir || path.join(app.getPath("userData"), "Emulators");

// lootden:// is the current scheme; gamemanager:// still works for links and plugins from before the rename.
const PROTOCOLS = ["lootden", "gamemanager"];
const isDeepLink = (a: string) => PROTOCOLS.some((p) => a.startsWith(`${p}://`));
let win: BrowserWindow | null = null;
let settings: SettingsStore;
const running = new Map<string, AbortController>();
/** LAN copies: this PC shares its installed LootDen games with the others in the house (on unless switched off). */
let peerShare: PeerShare | null = null;
async function applyPeerShare(): Promise<void> {
  const want = settings.get().shareGames !== false;
  if (!want && peerShare) {
    await peerShare.stop();
    peerShare = null;
  } else if (want && !peerShare) {
    const share = new PeerShare({
      key: () => settings.get().peerKey ?? null,
      gameDir: async (gameId) => (await findInstalled(gameId).catch(() => null))?.dir ?? null,
      limiter,
    });
    try {
      await share.start();
      peerShare = share;
    } catch (err) {
      console.warn(`Couldn't share games on the network: ${(err as Error).message}`);
    }
  }
  scheduleHeartbeat(1000);
}
/** The PC's download speed limit, shared by every download (Profile, This computer, Downloads). */
const limiter = new RateLimiter(() => Math.max(0, settings.get().downloads?.limitKBps ?? 0) * 1024);
/** Downloads run in order: so many at once, and only in the download window when there is one. */
const queue = new DownloadQueue({
  maxConcurrent: () => settings.get().downloads?.maxAtOnce ?? 1,
  window: () => settings.get().downloads?.window ?? null,
  onChange: (items) => {
    for (const i of items) if (i.state !== "running") send({ gameId: i.id, type: "queued", message: i.note ?? "Waiting for the downloads ahead of it", state: i.state });
    send({ gameId: "downloads:queue", type: "queue", items });
  },
});
/**
 * Long jobs that aren't downloads in the queue (applying an update or DLC), kept here rather
 * than in the page so they carry on, and stay visible, when you move to another page.
 */
const activity = new ActivityBoard((items) => send({ gameId: "downloads:activity", type: "activity", items }));
let pendingDeepLink: string | null = process.argv.find(isDeepLink) ?? null;
let tray: Tray | null = null;
/** Set once the app is really quitting, so closing the window stops hiding it. */
let quitting = false;
/** Games running now, so the app doesn't update itself in the middle of one. */
const playing = new Set<string>();
/** Started at login: stay in the tray until opened. */
const startHidden = process.argv.includes("--hidden");
/** The "LootDen (full screen)" shortcut, jump list task or a launcher like Steam asked for full screen. */
const launchFullscreen = process.argv.includes("--fullscreen");
/** The "Web browser" jump list task. */
const launchBrowser = process.argv.includes("--browser");
let browser: WebBrowser;
let xbox: XboxRemote;
/** ATS and ETS2 mods: browser downloads into the game's mod folder, shared through the server. */
let truckMods: TruckMods;
let stardewMods: StardewMods;

// Keep settings from before the rename: the app's data folder used to be "Game Manager".
const legacyUserData = path.join(app.getPath("appData"), "Game Manager");
if (existsSync(legacyUserData)) app.setPath("userData", legacyUserData);

if (!app.requestSingleInstanceLock()) app.quit();
for (const p of PROTOCOLS) app.setAsDefaultProtocolClient(p);

/** The bundled page that asks for the server's address. */
const SETUP_PAGE = path.join(__dirname, "..", "setup", "index.html");

const origin = () => {
  try {
    return new URL(settings.get().serverUrl).origin;
  } catch {
    return "";
  }
};

/** IPC is only honoured from the configured server's pages (or the local setup page for setup calls). */
function fromServer(e: IpcMainInvokeEvent): void {
  const url = e.senderFrame?.url ?? "";
  if (!origin() || !url.startsWith(origin() + "/")) throw new Error("Not allowed from this page");
}

const OFFLINE_PAGE = path.join(__dirname, "..", "setup", "offline.html");
/** The built-in browser's toolbar and start page. */
const BROWSER_PAGE = path.join(__dirname, "..", "setup", "browser.html");

/** Links out of LootDen's pages: the built-in browser on a handheld (or when chosen), otherwise the system's. */
function openLink(url: string): void {
  const choice = settings.get().browserLinks ?? "auto";
  const inApp = choice === "on" || (choice === "auto" && handheldActive(settings.get()));
  if (inApp && isBrowsable(url)) void browser.open(url);
  else if (isExternalLink(url)) void shell.openExternal(url);
}
/** The theme colours the offline page uses (see offlineTheme in the web UI's theme.ts). */
const OFFLINE_THEME_KEYS = ["bg", "bg2", "panel", "border", "text", "muted", "accent", "accent2", "accentText"] as const;

/** Whether the call comes from the app's own page, not just any file:// page (one on a network share, say). */
const isAppPage = (e: IpcMainInvokeEvent, page: string) => isFile(e.senderFrame?.url ?? "", page);

/** The offline page, loaded from the app's files. */
function fromLocal(e: IpcMainInvokeEvent): void {
  if (!isAppPage(e, OFFLINE_PAGE)) throw new Error("Not allowed from this page");
}

/** Whether a LootDen server answers at the address, within a few seconds. */
async function serverUp(at = origin()): Promise<boolean> {
  if (!at) return false;
  const health = await net
    .fetch(`${at}/api/health`, { signal: AbortSignal.timeout(5000) })
    .then((r) => r.json() as Promise<{ status?: string }>)
    .catch(() => null);
  return health?.status === "ok";
}

/** The server can't be reached: show the games on this PC, which play without it. */
function showOffline(): void {
  const theme = settings.get().offlineTheme;
  if (customFrame) win?.setTitleBarOverlay({ color: theme?.bg ?? "#0d0820", symbolColor: theme?.text ?? "#f3eeff", height: TITLEBAR_HEIGHT });
  void win?.loadFile(OFFLINE_PAGE).catch(() => {});
}

/** Back online: open the server's pages and send the play time recorded while offline. */
async function goOnline(): Promise<void> {
  await win?.loadURL(origin());
  void flushPendingPlays();
}

/** 7za shipped with the app: in resources/ when packaged, in vendor/<os>/<arch>/ when run from source. */
function bundled7za(): string {
  const platform = process.platform === "win32" ? "win" : "linux";
  const file = process.platform === "win32" ? "7za.exe" : "7za";
  const packaged = path.join(process.resourcesPath ?? "", "7zip", file);
  return app.isPackaged ? packaged : path.join(__dirname, "..", "vendor", "7zip", platform, process.arch, file);
}

/** A full 7-Zip install (handles RAR) wins over the bundled 7za (zip and 7z only). */
async function sevenZipPath(): Promise<string> {
  const system = await findSevenZip("").catch(() => null);
  if (system?.supportsRar) return system.path;
  return existsSync(bundled7za()) ? bundled7za() : (system?.path ?? "");
}

/** Runs an installer with a UAC prompt and waits for it (and anything it starts) to close. */
function runElevated(file: string, args: string[]): Promise<void> {
  const q = (x: string) => `'${x.replace(/'/g, "''")}'`;
  // Inno wants /DIR="C:\a b"; NSIS wants /D=C:\a b unquoted (and last).
  const quoteArg = (a: string) => (a.includes(" ") && !a.startsWith("/D=") ? a.replace(/^([^=]+=)(.*)$/, '$1"$2"') : a);
  const argList = args.length ? ` -ArgumentList ${q(args.map(quoteArg).join(" "))}` : "";
  const script = `Start-Process -FilePath ${q(file)} -WorkingDirectory ${q(path.dirname(file))}${argList} -Verb RunAs -Wait`;
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true });
    let err = "";
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(/canceled by the user/i.test(err) ? "The installer was cancelled" : err.trim() || `Installer exited with ${code}`))));
  });
}

async function sevenZip() {
  const p = await sevenZipPath();
  if (!p) throw new Error("7-Zip is needed for save backups");
  return { path: p, supportsRar: false };
}

/** Uploads the game's saves if it has a save location and the folder exists; null otherwise. */
async function syncSaves(api: GameServerClient, gameId: string, installDir: string) {
  // A game removed from the server has nowhere to back up to.
  const detail = await api.getGame(gameId).catch(() => null);
  if (!detail?.savePath) return null;
  const dir = await expandSavePath(detail.savePath, installDir);
  if (!existsSync(dir)) return { error: `No saves found at ${dir}` };
  const backup = await backupSaves(api, await sevenZip(), gameId, dir, os.hostname());
  return { backupId: backup.id, size: backup.size };
}

/** The session cookie whose person was last checked against the token, so it's asked once per sign-in. */
let checkedSession = "";

/** Who a token or session belongs to; null when the server can't say. */
async function whoIs(headers: Record<string, string>): Promise<number | null> {
  const res = await net.fetch(`${origin()}/api/me`, { headers, signal: AbortSignal.timeout(5000) }).catch(() => null);
  const body = res?.ok ? ((await res.json().catch(() => null)) as { user?: { id: number } | null } | null) : null;
  return body?.user?.id ?? null;
}

/**
 * The device token for whoever is signed in to LootDen's window. Each profile gets its own the
 * first time it's needed, so play time, limits and saves follow the person, not the first one
 * who signed in on this PC. Without a session (offline, signed out) the last token is used.
 */
async function client(): Promise<GameServerClient> {
  const s = settings.get();
  const [cookie] = await session.defaultSession.cookies.get({ url: s.serverUrl, name: "gm_session" }).catch(() => []);
  const use = (token: string) => new GameServerClient({ serverUrl: s.serverUrl, apiToken: token });
  if (s.apiToken && (!cookie || cookie.value === checkedSession)) return use(s.apiToken);
  if (!cookie) throw new Error("Sign in first");
  const person = await whoIs({ Cookie: `gm_session=${cookie.value}` });
  if (person === null) {
    if (s.apiToken) return use(s.apiToken);
    throw new Error("Sign in first");
  }
  // Tokens from before profile tokens: find out whose it is once.
  const tokenUser = s.apiToken ? (s.apiTokenUser ?? (await whoIs({ Authorization: `Bearer ${s.apiToken}` }))) : null;
  const tokens: Record<string, string> = { ...(s.profileTokens ?? {}), ...(s.apiToken && tokenUser !== null ? { [tokenUser]: s.apiToken } : {}) };
  checkedSession = cookie.value;
  let token = tokens[person];
  if (!token) {
    const res = await net.fetch(`${origin()}/api/me/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `gm_session=${cookie.value}` },
      body: JSON.stringify({ name: `Desktop app (${os.hostname()})` }),
    });
    if (!res.ok) throw new Error(`Could not register this computer (${res.status})`);
    token = ((await res.json()) as { token: string }).token;
    tokens[person] = token;
  }
  if (token !== s.apiToken || s.apiTokenUser !== person) settings.update({ apiToken: token, apiTokenUser: person, profileTokens: tokens, keptAllowance: undefined });
  return use(token);
}

/**
 * The web browser's rules for whoever is signed in to LootDen's window (else this computer's
 * token). The last answer is kept, so a kid profile stays kid-safe while the server is away.
 */
/** The signed-in person's sign-in for calls the app makes to the server itself: the window's session, else this computer's token. */
async function serverAuth(): Promise<Record<string, string>> {
  const s = settings.get();
  const [cookie] = await session.defaultSession.cookies.get({ url: s.serverUrl, name: "gm_session" }).catch(() => []);
  return cookie ? { Cookie: `gm_session=${cookie.value}` } : s.apiToken ? { Authorization: `Bearer ${s.apiToken}` } : {};
}

async function browserPolicy(): Promise<BrowserPolicy | null> {
  const s = settings.get();
  const kept = s.browserPolicy ? cleanPolicy(s.browserPolicy) : null;
  if (!origin()) return kept;
  const headers = await serverAuth();
  if (!Object.keys(headers).length) return kept;
  const res = await net.fetch(`${origin()}/api/me/browser`, { headers, signal: AbortSignal.timeout(4000) }).catch(() => null);
  // A server from before browser rules has none to give.
  if (res?.status === 404) {
    if (kept) settings.update({ browserPolicy: undefined });
    return null;
  }
  if (!res?.ok) return kept;
  const policy = cleanPolicy(await res.json().catch(() => null));
  if (JSON.stringify(policy) !== JSON.stringify(s.browserPolicy)) settings.update({ browserPolicy: policy });
  return policy;
}

/** A magnet or download link from the built-in browser, to the server's torrent client, SABnzbd or Download Manager. */
async function sendToDownloads(url: string, title?: string, kind?: string): Promise<{ title: string; to: string }> {
  if (!origin()) throw new Error("Connect to a LootDen server first");
  const headers = await serverAuth();
  if (!Object.keys(headers).length) throw new Error("Sign in to LootDen first");
  const res = await net
    .fetch(`${origin()}/api/downloads/link`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ url, title, kind }),
      signal: AbortSignal.timeout(60_000),
    })
    .catch(() => null);
  if (!res) throw new Error("Can't reach the LootDen server");
  const data = (await res.json().catch(() => ({}))) as { title?: string; to?: string; error?: string };
  if (res.status === 404) throw new Error("The server is too old for this; update it to send links from the browser");
  if (res.status === 403) throw new Error("Only admins can send downloads");
  if (!res.ok) throw new Error(data.error ?? `The server answered ${res.status}`);
  return { title: data.title ?? title ?? url, to: data.to ?? "downloads" };
}

/**
 * A client even when the server can't be reached to register this computer: calls through
 * it fail, which the offline paths expect.
 */
const clientOrOffline = () => client().catch(() => new GameServerClient({ serverUrl: settings.get().serverUrl, apiToken: "" }));

/** The profile whose token is in use on this PC: who is playing (undefined before profile tokens). */
const currentPlayer = () => settings.get().apiTokenUser;

/** A client with this profile's own token, so play time reaches the person who played. */
function clientFor(userId: number | undefined): GameServerClient | null {
  const s = settings.get();
  const token = userId === undefined ? s.apiToken : (s.profileTokens?.[userId] ?? (s.apiTokenUser === userId ? s.apiToken : undefined));
  return token ? new GameServerClient({ serverUrl: s.serverUrl, apiToken: token }) : null;
}

/**
 * Play time goes to the server; while it's out of reach it waits in the settings, with who
 * played, until the app is back online.
 */
async function recordPlay(api: GameServerClient, gameId: string, seconds: number, userId: number | undefined): Promise<boolean> {
  if (await api.reportActivity({ gameId, device: os.hostname(), event: "played", seconds, endedAt: new Date().toISOString() })) return true;
  settings.update({ pendingPlays: [...settings.get().pendingPlays, { gameId, seconds, playedAt: new Date().toISOString(), userId }] });
  return false;
}

/** The server's answer about today's play time for whoever plays on this PC. */
type TodayInfo = Allowance & { userId?: number; separateSaves?: boolean };

/**
 * Today's play time allowance, kept for when the server can't be reached. Null when the server
 * has no limits to give (an older server, or the service token).
 */
async function todaysAllowance(api: GameServerClient): Promise<TodayInfo | null> {
  try {
    const a = await api.allowance();
    settings.update({ keptAllowance: { allowance: a, limits: a.limits, at: new Date().toISOString() } });
    return a;
  } catch (err) {
    // Only a server from before limits (404) means there are none; anything else (offline, a
    // token that stopped working) goes by the last answer, so limits can't be dodged that way.
    if ((err as { status?: number }).status === 404) return null;
    const s = settings.get();
    if (!s.keptAllowance) return null;
    const kept = s.keptAllowance.allowance as TodayInfo;
    // Only this person's sessions count against their time.
    const mine = s.pendingPlays.filter((p) => p.userId === undefined || p.userId === s.apiTokenUser);
    return { ...offlineAllowance(s.keptAllowance, mine), userId: s.apiTokenUser ?? kept.userId, separateSaves: kept.separateSaves };
  }
}

/**
 * Other stores' games start in their own launchers, out of LootDen's sight: at least nobody
 * starts one when today's play time is used up or it's bedtime.
 */
async function checkPlayTime(url: string): Promise<void> {
  // Store pages, installs and Workshop items aren't playing.
  if (/^steam:\/\/(url|install|store|open)\//i.test(url) || /[?&]action=install\b/i.test(url)) return;
  const today = await todaysAllowance(await clientOrOffline());
  if (today && !today.canPlay) throw new Error(today.reason ?? "No play time left today");
}

/** Play time heads-ups: in the app, and as a Windows notification because the game is in front. */
function playNotice(gameId: string, title: string, body: string): void {
  win?.webContents.send("gm:progress", { gameId, type: "limit", title, message: body });
  if (Notification.isSupported()) new Notification({ title, body, urgency: "critical" }).show();
}

/** Watches a game against today's play time; returns the function that stops watching. */
function guardPlay(api: GameServerClient, gameId: string, title: string, today: TodayInfo | null, stop?: AbortController): () => void {
  if (!today?.limited) return () => {};
  return watchPlayTime({
    allowance: today,
    refresh: () => todaysAllowance(api),
    onWarn: (m) => playNotice(gameId, `${m} minute${m === 1 ? "" : "s"} of play time left`, `Time to find a save point in ${title}.`),
    onTimeUp: (grace) =>
      playNotice(gameId, "Time's up!", grace && stop ? `Save your game now: LootDen closes ${title} in ${grace} seconds.` : `That's today's play time. Save and take a break!`),
    onStop: () => stop?.abort(),
  });
}

/**
 * Save slots: on a PC several profiles share, put whoever played last's saves aside and bring
 * this person's back before the game starts. Needs the server (it says who's playing).
 */
async function useSaveSlot(api: GameServerClient, gameId: string, installDir: string, today: TodayInfo | null): Promise<void> {
  if (!today?.separateSaves || today.userId === undefined) return;
  // Offline, the details kept for the offline page say where the saves are.
  const detail = (await api.getGame(gameId).catch(() => cachedDetails(gameId))) as { savePath?: string | null } | null;
  if (!detail?.savePath) return;
  const dir = await expandSavePath(detail.savePath, installDir);
  const owners = settings.get().saveOwners ?? {};
  const result = await switchSaveSlot({
    saveDir: dir,
    slotsDir: path.join(app.getPath("userData"), "SaveSlots"),
    gameId,
    userId: today.userId,
    owner: owners[gameId] ?? null,
    restoreFromServer: async () => {
      const newest = (await api.listSaves(gameId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!newest) return false;
      await restoreSaves(api, await sevenZip(), gameId, newest.id, dir);
      return true;
    },
  });
  settings.update({ saveOwners: { ...settings.get().saveOwners, [gameId]: today.userId } });
  if (result === "swapped" || result === "restored") send({ gameId, type: "prepare", message: "Your saves are back in place", done: true });
}

let flushing = false;
async function flushPendingPlays(): Promise<void> {
  if (flushing || !settings.get().pendingPlays.length) return;
  flushing = true;
  try {
    const current = await client();
    for (const p of settings.get().pendingPlays) {
      // Each session goes to whoever played it, not whoever is signed in now.
      const api = clientFor(p.userId) ?? current;
      if (!(await api.reportActivity({ gameId: p.gameId, device: os.hostname(), event: "played", seconds: p.seconds, endedAt: p.playedAt }))) return;
      settings.update({ pendingPlays: settings.get().pendingPlays.filter((x) => x.playedAt !== p.playedAt || x.gameId !== p.gameId) });
    }
  } catch {
    // Still offline, or not signed in yet: try again on the next page load.
  } finally {
    flushing = false;
  }
}

// ---- Now Playing and parents' controls ------------------------------------------

/** Games started from LootDen that run now, with how to close them. */
const nowRunning = new Map<string, { game: RunningGame; stop?: AbortController }>();
/** Other launchers' games seen running, and when each was first seen. */
const storeSince = new Map<string, string>();
/** This PC's store games, kept between lookups and runs of the app; set once the app is ready. */
let storeGames: StoreGamesCache;
/** The latest list of this PC's store games, for the places that can't wait for a lookup. */
let lastStoreGames: LocalStoreGame[] = [];
let heartbeatTimer: NodeJS.Timeout | null = null;
let beating = false;
/** Installs a game from the server; set once the IPC handlers exist. */
let installRemote: ((gameId: string) => Promise<unknown>) | null = null;
/** Starts an installed game (lootden://play links, which Sunshine uses); set once the IPC handlers exist. */
let playRemote: ((gameId: string) => Promise<unknown>) | null = null;
/** Uploads this PC's copy of a game as the library copy, when an admin asks; set once the IPC handlers exist. */
let refreshRemote: ((cmd: Extract<PcCommand, { kind: "refresh-copy" }>) => Promise<void>) | null = null;
/** Uploads DLC installed on this PC outside LootDen, when an admin asks; set once the IPC handlers exist. */
let shareDlcRemote: ((cmd: Extract<PcCommand, { kind: "share-dlc" }>) => Promise<void>) | null = null;
/** Adds DLC shared from other PCs to the games installed here; set once the IPC handlers exist. */
let autoAddDlc: (() => Promise<void>) | null = null;
/** Commands already carried out, so a repeat delivery does nothing twice. */
const handledCommands = new Set<string>();

/** A game LootDen started is running: it goes on the family's Now Playing board. */
function markRunning(gameId: string, title: string, source: PlaySource, stop?: AbortController): void {
  nowRunning.set(gameId, { game: { gameId, title, source, startedAt: new Date().toISOString() }, stop });
  lastPlayingNow = [...nowRunning.values()].map((r) => r.game);
  updateScreenshotKey(true);
  // The combo works from the start of the game, not from the next heartbeat (which never comes signed out).
  updatePadWatch();
  updateDiscord();
  updateHueSync();
  scheduleHeartbeat(1000);
}

let copiesCache: { at: number; copies: PcCopy[]; dlc: PcDlc[] } | null = null;

/**
 * The version of each LootDen PC game installed here, for the server to spot copies newer than
 * the library's, and the DLC installed on them outside LootDen, for admins to share with the
 * other PCs (refreshed every ten minutes; reading exe versions isn't free).
 */
async function copiesForPresence(): Promise<{ copies: PcCopy[]; dlc: PcDlc[] }> {
  if (copiesCache && Date.now() - copiesCache.at < 10 * 60_000) return copiesCache;
  const games = await listInstalled(await searchDirs()).catch(() => []);
  const copies = games.flatMap((g) => {
    if (g.platform !== "pc" || (g.needsSetup && !g.installedDir)) return [];
    const { version, fromExe } = effectiveVersion(g);
    return version ? [{ gameId: g.gameId, version, ...(fromExe ? { fromExe } : {}) }] : [];
  });
  const dlc = await dlcReport(games).catch(() => [] as PcDlc[]);
  copiesCache = { at: Date.now(), copies, dlc };
  return copiesCache;
}

// ---- Launch options, Discord, splash and suspend -------------------------------------

/** A game's launch options on this PC, or null when none are set. */
function launchProfile(key: string): LaunchProfile | null {
  return settings.get().launchProfiles?.[key] ?? null;
}

function globalScripts(): GlobalLaunchScripts {
  return settings.get().launchScripts ?? { before: [], after: [] };
}

/** The steps before a game starts: every game's first, then this game's. */
function stepsBefore(p: LaunchProfile | null): LaunchStep[] {
  return [...(p?.skipGlobal ? [] : globalScripts().before), ...(p?.before ?? [])];
}

function stepsAfter(p: LaunchProfile | null): LaunchStep[] {
  return [...(p?.after ?? []), ...(p?.skipGlobal ? [] : globalScripts().after)];
}

/** Which action Play uses: the one asked for ("" is the game's own way), else the profile's default. */
function pickAction(p: LaunchProfile | null, actionId?: string | null): LaunchAction | null {
  if (actionId === "") return null;
  const id = actionId ?? p?.defaultAction ?? null;
  if (!id) return null;
  const a = p?.actions.find((x) => x.id === id);
  if (!a) throw new Error("That way of starting the game isn't set up on this PC any more");
  return a;
}

/** Steps after a game closed: problems are shown but don't matter to the session. */
async function runAfter(gameId: string, steps: LaunchStep[], dir: string): Promise<void> {
  if (!steps.length) return;
  await runLaunchSteps(steps, { gameDir: dir }).catch((err: Error) => send({ gameId, type: "warning", message: `After the game: ${err.message}` }));
}

/** The folders a game's processes run from, for suspend and resume. */
const runningDirs = new Map<string, string[]>();
/** Suspended games: since when, and how long they've been suspended in all (not play time). */
const suspended = new Map<string, { since: number | null; total: number }>();

function runFolders(home: string, extra: string[], action: LaunchAction | null): string[] {
  const fromSteps = (action?.steps ?? []).flatMap((s) => (s.type === "run" && !isLaunchUrl(s.path) ? [path.dirname(stepTarget(s.path, home))] : []));
  return [...new Set([home, ...extra, ...fromSteps])];
}

/** Seconds a game spent suspended, taken off its play time when it closes. */
function takeSuspended(gameId: string): number {
  const s = suspended.get(gameId);
  suspended.delete(gameId);
  if (!s) return 0;
  return Math.round((s.total + (s.since ? Date.now() - s.since : 0)) / 1000);
}

/** Pauses or resumes a running game (the newest one when none is named). */
async function toggleSuspend(gameId?: string): Promise<{ gameId: string; suspended: boolean } | null> {
  const id = gameId ?? [...runningDirs.keys()].pop();
  const dirs = id ? runningDirs.get(id) : undefined;
  if (!id || !dirs) return null;
  const state = suspended.get(id) ?? { since: null, total: 0 };
  const pause = state.since === null;
  await suspendProcesses(processesIn(await listProcesses(), dirs), !pause);
  if (pause) state.since = Date.now();
  else {
    state.total += Date.now() - (state.since ?? Date.now());
    state.since = null;
  }
  suspended.set(id, state);
  const title = nowRunning.get(id)?.game.title ?? "The game";
  if (Notification.isSupported()) new Notification({ title: pause ? `${title} is paused` : `${title} is back`, body: pause ? "Press Ctrl+Shift+P again to carry on." : "Have fun!", silent: true }).show();
  send({ gameId: id, type: pause ? "suspended" : "resumed" });
  return { gameId: id, suspended: pause };
}

const SUSPEND_KEY = "CommandOrControl+Shift+P";
let suspendKeyOn = false;

/** The suspend key only works while a game runs and when switched on in the app's options. */
function updateSuspendKey(): void {
  if (!app.isReady()) return;
  const want = !!settings.get().suspendKey && runningDirs.size > 0;
  if (want === suspendKeyOn) return;
  if (want) suspendKeyOn = globalShortcut.register(SUSPEND_KEY, () => void toggleSuspend().catch(() => {}));
  else {
    globalShortcut.unregister(SUSPEND_KEY);
    suspendKeyOn = false;
  }
}

const discord = new DiscordPresence();

/** Shows the newest running game on Discord, or clears it. */
function updateDiscord(): void {
  const d = settings.get().discord;
  if (!d?.enabled || !d.clientId) return;
  const g = [...nowRunning.values()].pop()?.game;
  void discord.set(d.clientId, g ? { title: g.title, startedAt: Date.parse(g.startedAt), detail: g.source === "store" ? `via ${g.store ?? "LootDen"}` : undefined } : null).catch(() => {});
}

const hueSync = new HueSyncControl();

/** Hue Sync's program on this PC: the one picked, else where the installer puts it. */
function hueSyncExe(): string {
  const h = settings.get().hueSync;
  return cleanHueSyncPath(h?.exe) || findHueSync();
}

/** Hue Sync syncs the lights while any game runs, when switched on (Windows). */
function updateHueSync(): void {
  if (process.platform !== "win32") return;
  const on = !!settings.get().hueSync?.enabled;
  if (!on && !hueSync.active) return;
  void hueSync.update(hueSyncExe(), on && nowRunning.size > 0, (err) => send({ type: "warning", message: `Hue Sync: ${err.message}` }));
}

/** Closes the launch splash when its game stops. */
const splashes = new Map<string, () => void>();

/** The splash picture for a game, when the app is set to show one now. */
function wantsSplash(): boolean {
  const s = settings.get();
  return s.splash === "on" || (s.splash === "handheld" && handheldActive(s));
}

function startSplash(gameId: string, title: string, image: string | null): void {
  if (!wantsSplash()) return;
  try {
    splashes.get(gameId)?.();
    splashes.set(gameId, showSplash(title, image));
  } catch {
    // No splash is fine.
  }
}

/** Programs launch options would start that the person hasn't allowed on this PC yet; asks about them. */
async function allowPrograms(what: string, steps: LaunchStep[]): Promise<void> {
  const allowed = new Set((settings.get().allowedPrograms ?? []).map((p) => p.toLowerCase()));
  const fresh = [...new Set(steps.flatMap((s) => (s.type === "run" ? [s.path] : [])))].filter((p) => !allowed.has(p.toLowerCase()));
  if (!fresh.length) return;
  const { response } = await dialog.showMessageBox(win!, {
    type: "warning",
    buttons: ["Allow", "Cancel"],
    defaultId: 1,
    cancelId: 1,
    message: `Let LootDen start these for ${what}?`,
    detail: `${fresh.join("\n")}\n\nOnly allow programs and scripts you trust. LootDen asks once for each one on this PC.`,
  });
  if (response !== 0) throw new Error("Not saved: the programs weren't allowed");
  settings.update({ allowedPrograms: [...(settings.get().allowedPrograms ?? []), ...fresh].slice(-500) });
}

/**
 * Opens a store launcher link. Rockstar and Riot have no links of their own, so their
 * lootden-launcher:// links become the launcher's command, worked out on this PC.
 */
async function openStoreLink(url: string): Promise<void> {
  const local = await resolveLauncherLink(url, async (addon, id) => (await storeGamesForPresence()).find((g) => g.addon === addon && g.externalId === id));
  if (!local) return void (await shell.openExternal(url));
  const child = spawn(local.cmd, local.args, { detached: true, stdio: "ignore", windowsHide: false });
  child.on("error", () => {});
  child.unref();
}

/**
 * This PC's store games from the cache: the last scan straight away, rescanned in the background
 * once it's older than maxAgeMs (pages hear about changes as a "storeGames" progress event).
 */
async function localStoreGames(maxAgeMs?: number): Promise<LocalStoreGame[]> {
  const { disabled, folders } = settings.get().storeScan;
  lastStoreGames = await storeGames.get({ disabled, folders }, maxAgeMs);
  return lastStoreGames;
}

/** Scans this PC's launchers now (a game was just installed, or the scan settings changed). */
async function rescanStoreGames(): Promise<LocalStoreGame[]> {
  const { disabled, folders } = settings.get().storeScan;
  lastStoreGames = await storeGames.refresh({ disabled, folders });
  return lastStoreGames;
}

async function storeGamesForPresence(): Promise<LocalStoreGame[]> {
  return localStoreGames(10 * 60_000).catch(() => [] as LocalStoreGame[]);
}

/** Runs a PowerShell script with values passed in the environment (never pasted into the script). */
function powershell(script: string, env: Record<string, string>, timeout: number): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], { windowsHide: true, timeout, env: { ...process.env, ...env } }, (err) => (err ? reject(err) : resolve())),
  );
}

/** Store uninstalls being watched, so asking twice doesn't start two watches. */
const uninstallWatches = new Set<string>();

/**
 * After handing an uninstall to a launcher, looks at this PC's launchers every few seconds
 * (for up to 20 minutes) until the game is gone; the rescan tells pages, which drop it.
 */
function watchStoreUninstall(addon: string, externalId: string): void {
  const key = `${addon}:${externalId}`;
  if (uninstallWatches.has(key)) return;
  uninstallWatches.add(key);
  const until = Date.now() + 20 * 60_000;
  const tick = async () => {
    const games = await rescanStoreGames().catch(() => null);
    if ((games && !games.some((g) => g.addon === addon && g.externalId === externalId)) || Date.now() > until) return void uninstallWatches.delete(key);
    setTimeout(() => void tick(), 5_000);
  };
  setTimeout(() => void tick(), 3_000);
}

/** Closes everything running from these folders (games from other launchers). */
async function closeFolders(dirs: string[]): Promise<void> {
  for (const pid of processesIn(await listProcesses(), dirs)) {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }).on("error", () => {});
    else {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        // Already gone.
      }
    }
  }
}

/** A parent's message or "close the game", sent from the Now Playing board. */
function runCommand(cmd: PcCommand): void {
  if (handledCommands.has(cmd.id)) return;
  handledCommands.add(cmd.id);
  if (cmd.kind === "message") {
    playNotice("", `Message from ${cmd.from}`, cmd.text);
    return;
  }
  if (cmd.kind === "install") {
    playNotice(cmd.gameId, `${cmd.from} sent you ${cmd.title}`, "It's downloading now and will be ready to play here.");
    void installRemote?.(cmd.gameId).then(
      () => playNotice(cmd.gameId, `${cmd.title} is ready`, `${cmd.from} sent it to this PC. Have fun!`),
      (err: Error) => {
        if (!/Already install/.test(err.message)) playNotice(cmd.gameId, `Couldn't install ${cmd.title}`, err.message);
      },
    );
    return;
  }
  if (cmd.kind === "refresh-copy") {
    void refreshRemote?.(cmd);
    return;
  }
  if (cmd.kind === "share-dlc") {
    void shareDlcRemote?.(cmd);
    return;
  }
  const mine = nowRunning.get(cmd.gameId);
  const title = mine?.game.title ?? cmd.gameId;
  playNotice(cmd.gameId, `${cmd.from} is closing ${title}`, `${cmd.text ? `${cmd.text} ` : ""}Save your game now: it closes in 60 seconds.`);
  setTimeout(() => {
    if (mine?.stop) return mine.stop.abort();
    const m = /^store:([^:]+):(.+)$/.exec(cmd.gameId);
    const store = m && lastStoreGames.find((g) => g.addon === m[1] && g.externalId === m[2]);
    if (store) void closeFolders([store.installDir]).catch(() => {});
  }, 60_000);
}

/** Tells the server what runs on this PC, about every half minute, and carries out parents' commands. */
async function heartbeat(): Promise<void> {
  if (beating || !settings.get().apiToken) return;
  beating = true;
  try {
    const mine = new Set(nowRunning.keys());
    const stores = await storeGamesForPresence();
    const procs = stores.length ? await listProcesses().catch(() => []) : [];
    const playingNow = [...[...nowRunning.values()].map((r) => r.game), ...runningStoreGames(procs, stores, storeSince, mine)];
    lastPlayingNow = playingNow;
    updatePadWatch();
    updateScreenshotKey(playingNow.length > 0);
    const api = clientFor(currentPlayer()) ?? (await client());
    const answer = await api.presence({
      device: os.hostname(),
      playing: playingNow,
      pc: { ...(await pcReport(app.getVersion())), streamGames: settings.get().sunshine?.streamGames ?? [], ...(await copiesForPresence()), peerPort: peerShare?.port ?? null },
      // Proves this is the PC that holds the name; the server refuses heartbeats without it once sent.
      ...(settings.get().peerKey ? { pcKey: settings.get().peerKey } : {}),
    });
    if (answer.peerKey && answer.peerKey !== settings.get().peerKey) settings.update({ peerKey: answer.peerKey });
    for (const cmd of answer.commands) runCommand(cmd);
    void autoAddDlc?.().catch(() => {});
  } catch {
    // Offline, signed out or an older server: try again next time.
  } finally {
    beating = false;
    scheduleHeartbeat(PRESENCE_INTERVAL_SECONDS * 1000);
  }
}

function scheduleHeartbeat(ms: number): void {
  if (heartbeatTimer) clearTimeout(heartbeatTimer);
  heartbeatTimer = setTimeout(() => void heartbeat(), ms);
  heartbeatTimer.unref?.();
}

// ---- Screenshot wall ------------------------------------------------------------

/** Shares the screen to the family wall. Only taken while a game runs, so it never steals the keys from other programs. */
const SCREENSHOT_KEY = "Ctrl+Shift+S";
let shotKeyOn = false;
/**
 * Opens and closes the in-game menu from the keyboard, for handhelds whose buttons can send keys
 * (a ROG Ally profile, Steam Input) and where the controller combo doesn't get through, like the
 * Xbox full screen experience. A key press also gives LootDen Windows' leave to come to the front.
 */
const OVERLAY_KEY = "Ctrl+Shift+O";
let overlayKeyOn = false;

/** The screenshot and in-game menu keys work while a game runs (LootDen's or another launcher's). */
function updateScreenshotKey(gamesRunning: boolean): void {
  if (!app.isReady()) return;
  if (gamesRunning !== shotKeyOn) {
    if (gamesRunning) shotKeyOn = globalShortcut.register(SCREENSHOT_KEY.replace("Ctrl", "CommandOrControl"), () => void shareScreenshot());
    else {
      globalShortcut.unregister(SCREENSHOT_KEY.replace("Ctrl", "CommandOrControl"));
      shotKeyOn = false;
    }
  }
  // The menu key also works over an Xbox stream in the browser (remote play, cloud gaming).
  const wantMenu = (gamesRunning || !!browser?.streaming) && (settings.get().overlay ?? "view-menu") !== "off";
  if (wantMenu !== overlayKeyOn) {
    if (wantMenu) {
      overlayKeyOn = globalShortcut.register(OVERLAY_KEY.replace("Ctrl", "CommandOrControl"), () => void overlayFromKey());
      overlayLog(overlayKeyOn ? `menu shortcut ${OVERLAY_KEY} on` : `menu shortcut ${OVERLAY_KEY} taken by another program`);
    } else {
      globalShortcut.unregister(OVERLAY_KEY.replace("Ctrl", "CommandOrControl"));
      overlayKeyOn = false;
    }
  }
}

/** The menu shortcut: notes the game's window first, so Resume can put it back in front. */
async function overlayFromKey(): Promise<void> {
  const front = overlayOpen ? 0 : await padWatch.frontWindow();
  toggleOverlay(front || undefined);
}

let lastPlayingNow: RunningGame[] = [];
let shooting = false;

/** Puts a picture on the family screenshot wall, as a JPEG. */
async function uploadScreenshot(image: Electron.NativeImage, gameId: string | null, title: string | null): Promise<void> {
  const jpeg = image.toJPEG(88);
  const q = new URLSearchParams({ width: String(image.getSize().width), height: String(image.getSize().height) });
  if (gameId) q.set("gameId", gameId);
  if (title) q.set("title", title);
  const api = clientFor(currentPlayer()) ?? (await client());
  const res = await net.fetch(`${origin()}/api/screenshots?${q}`, { method: "POST", headers: api.headers({ "content-type": "image/jpeg" }), body: new Uint8Array(jpeg) });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `The server answered ${res.status}`);
}

/** Screenshots found on this PC, by the token the page gets instead of their path. */
const localShots = new Map<string, string>();

/** Takes the screen the mouse is on and puts it on the family screenshot wall, with the game running. */
async function shareScreenshot(): Promise<void> {
  if (shooting) return;
  shooting = true;
  try {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const size = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: size });
    const source = sources.find((x) => x.display_id === String(display.id)) ?? sources[0];
    if (!source || source.thumbnail.isEmpty()) throw new Error("Couldn't capture the screen");
    const game = lastPlayingNow[0];
    await uploadScreenshot(source.thumbnail, game && (game.source === "lootden" || game.source === "emulated") ? game.gameId : null, game?.title ?? null);
    if (Notification.isSupported()) new Notification({ title: "📸 Shared with the family", body: game ? `Your ${game.title} screenshot is on the wall.` : "Your screenshot is on the wall.", silent: true }).show();
  } catch (err) {
    if (Notification.isSupported()) new Notification({ title: "Couldn't share the screenshot", body: (err as Error).message }).show();
  } finally {
    shooting = false;
  }
}

// ---- In-game menu ------------------------------------------------------------------

/**
 * Holding View + Menu (or the Xbox button) while a game runs brings LootDen up over it with the
 * in-game menu: resume, pause, a screenshot for the family wall, Bandit, the browser and
 * closing the game. Works over borderless and windowed games; exclusive full screen games
 * may need Alt+Tab first, as Windows won't put a window over them.
 *
 * The Xbox full screen experience shows one app at a time and ignores always-on-top and
 * minimize, so floating over the game isn't enough there: LootDen is put in front as the app
 * shown, and going back puts the game's window in front again (the window that was in front
 * when the combo was pressed).
 */
let overlayOpen = false;
/** The game's window, to put back in front when the menu closes (Windows; 0 when unknown). */
let overlayGameWindow = 0;
/**
 * When the menu was opened from an Xbox stream in the built-in browser (its 🦝 Bandit button):
 * the menu says what's streaming, opens Bandit straight away, and going back shows the browser.
 */
let overlayStream: { title: string; bandit: boolean } | null = null;
const padWatch = new PadWatcher(
  () => settings.get().overlay ?? "view-menu",
  () => void overlayFromCombo(),
  (msg) => overlayLog(msg),
);

/** The window is the browser showing an Xbox stream (or, with no window to go by, the browser has the focus). */
function streamInFront(front: number): boolean {
  const bw = browser?.window;
  if (!bw || bw.isDestroyed() || !browser.streamShown) return false;
  return front ? front === nativeWindowId(bw) : bw.isFocused();
}

/**
 * The controller combo was held. Over an Xbox stream, View + Menu is the stream menu's own combo:
 * the stream menu opens (the page may miss the press, so LootDen asks for it too) and the in-game
 * menu is one button away there. The Xbox button combo opens the in-game menu straight over the stream.
 */
async function overlayFromCombo(): Promise<void> {
  const front = padWatch.windowAtCombo;
  if (!overlayOpen && (settings.get().overlay ?? "view-menu") === "view-menu" && streamInFront(front)) {
    const opened = await browser.toggleStreamMenu();
    overlayLog(opened ? "combo held over the stream: stream menu toggled" : "combo held over the stream: no stream menu, opening the in-game menu");
    if (opened) return;
  }
  toggleOverlay();
}

/**
 * What the in-game menu did, in overlay.log next to the settings (kept under 256 KB), so a menu
 * that doesn't come up can be traced on the PC where it happens.
 */
function overlayLog(msg: string): void {
  try {
    const file = path.join(app.getPath("userData"), "overlay.log");
    if (existsSync(file) && statSync(file).size > 256 * 1024) renameSync(file, `${file}.old`);
    appendFileSync(file, `${new Date().toISOString()} ${msg}\n`);
  } catch {
    // Logging is best effort.
  }
}

/** The watcher only runs while something is being played (or streamed), so it costs nothing the rest of the time. */
function updatePadWatch(): void {
  const combo = settings.get().overlay ?? "view-menu";
  const want = padWatchWanted({
    gamesRunning: playing.size > 0 || nowRunning.size > 0 || lastPlayingNow.length > 0,
    streaming: !!browser?.streaming,
    combo,
  });
  if (want !== padWatch.wanted) overlayLog(want ? `controller watcher on (combo: ${combo}${browser?.streaming ? ", Xbox stream open" : ""})` : "controller watcher off");
  if (want) padWatch.start();
  else padWatch.stop();
}

function overlayState(open: boolean) {
  return {
    open,
    games: lastPlayingNow,
    paused: [...suspended.entries()].filter(([, v]) => v.since !== null).map(([id]) => id),
    ...(open && overlayStream ? { stream: overlayStream.title, bandit: overlayStream.bandit } : {}),
  };
}

/** The stream's 🦝 Bandit button: the in-game menu over the browser, with Bandit already open. */
function openBanditOverStream(): void {
  const bw = browser.window;
  overlayStream = { title: "Xbox remote play", bandit: true };
  // Already up (and in front): just open Bandit over it.
  if (overlayOpen && win?.isFocused()) {
    win.webContents.send("gm:overlay", overlayState(true));
    return;
  }
  toggleOverlay(bw ? nativeWindowId(bw) : 0);
}

/** The stream menu's In-game menu button: the in-game menu over the browser, Bandit left closed. */
function openMenuOverStream(): void {
  const bw = browser.window;
  overlayStream = { title: "Xbox remote play", bandit: false };
  if (overlayOpen && win?.isFocused()) {
    win.webContents.send("gm:overlay", overlayState(true));
    return;
  }
  toggleOverlay(bw ? nativeWindowId(bw) : 0);
}

function toggleOverlay(frontAtPress?: number): void {
  if (!win || win.isDestroyed()) return;
  if (overlayOpen && win.isFocused()) return closeOverlay(true);
  const mine = nativeWindowId(win);
  const front = frontAtPress ?? padWatch.windowAtCombo;
  if (!overlayOpen && front && front !== mine) overlayGameWindow = front;
  // Opened over an Xbox stream (the shortcut, the Xbox button): going back shows the stream again.
  if (!overlayOpen && !overlayStream && streamInFront(front)) overlayStream = { title: "Xbox remote play", bandit: false };
  overlayOpen = true;
  if (win.isMinimized()) win.restore();
  win.setAlwaysOnTop(true, "screen-saver");
  win.show();
  win.moveTop();
  win.focus();
  // Electron's focus() can be refused while a game has the front; the helper asks Windows properly.
  padWatch.focusWindow(mine);
  win.webContents.focus();
  win.webContents.send("gm:overlay", overlayState(true));
  overlayLog(`menu opened; LootDen window ${mine}, game window ${overlayGameWindow || "unknown"}`);
  setTimeout(() => {
    if (win && !win.isDestroyed()) overlayLog(`menu ${overlayOpen ? "open" : "closed"}; LootDen ${win.isFocused() ? "has" : "doesn't have"} focus, visible: ${win.isVisible()}, minimized: ${win.isMinimized()}`);
  }, 500);
}

/** A window's HWND as a number, for the controller helper. */
function nativeWindowId(w: BaseWindow): number {
  const h = w.getNativeWindowHandle();
  return h.length >= 8 ? Number(h.readBigUInt64LE(0)) : h.length >= 4 ? h.readUInt32LE(0) : 0;
}

/** Back to the game: LootDen steps out of the way so the game has the screen and the controller again. */
function closeOverlay(backToGame: boolean): void {
  overlayOpen = false;
  const fromStream = !!overlayStream;
  overlayStream = null;
  if (!win || win.isDestroyed()) return;
  win.setAlwaysOnTop(false);
  win.webContents.send("gm:overlay", overlayState(false));
  const game = overlayGameWindow;
  overlayGameWindow = 0;
  if (!backToGame) return;
  // In the Xbox full screen experience minimize does nothing, so the game has to be put in front.
  overlayLog(`menu closed; back to game window ${game || "unknown"}`);
  padWatch.focusWindow(game);
  win.minimize();
  // Back to the stream: the browser comes to the front with the controller on the page again.
  if (fromStream) browser.reveal();
}

/** Closes a running game straight away (the in-game menu's Close game, which asks first). */
function closeRunning(gameId: string): void {
  const mine = nowRunning.get(gameId);
  if (mine?.stop) return mine.stop.abort();
  const m = /^store:([^:]+):(.+)$/.exec(gameId);
  const store = m && lastStoreGames.find((g) => g.addon === m[1] && g.externalId === m[2]);
  if (store) void closeFolders([store.installDir]).catch(() => {});
}

// ---- Game streaming (Sunshine and Moonlight) ------------------------------------

const sunshineAuth = (): { user: string; pass: string } | null => {
  const s = settings.get().sunshine;
  if (!s) return null;
  try {
    return { user: s.user, pass: s.sealed ? safeStorage.decryptString(Buffer.from(s.pass, "base64")) : s.pass };
  } catch {
    return null;
  }
};

/** The LootDen games on this PC that are ready to play (not still installers), for Sunshine. */
async function playableGames(): Promise<Array<{ gameId: string; title: string }>> {
  const games = await listInstalled(await searchDirs());
  return games.filter((g) => !g.needsSetup || g.installedDir).map((g) => ({ gameId: g.gameId, title: g.title }));
}

/** Adds this PC's LootDen games to Sunshine (the ones it doesn't have yet). */
async function sunshineSyncNow(): Promise<string[]> {
  const auth = sunshineAuth();
  if (!auth) throw new Error("Link Sunshine first");
  const games = await playableGames();
  const added = await syncSunshine(games, process.env.PORTABLE_EXECUTABLE_FILE ?? process.execPath, auth);
  settings.update({ sunshine: { ...settings.get().sunshine!, streamGames: games.map((g) => g.gameId) } });
  scheduleHeartbeat(1000);
  return added;
}

async function streamingStatus() {
  const p = streamingPaths();
  return {
    hostname: os.hostname(),
    sunshine: !!(await firstExisting(p.sunshine)),
    moonlight: !!(await firstExisting(p.moonlight)),
    linked: !!settings.get().sunshine,
    streamGames: settings.get().sunshine?.streamGames.length ?? 0,
  };
}

// ---- Covers for the offline page ------------------------------------------------

const coversDir = () => path.join(app.getPath("userData"), "Covers");
const COVER_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };

/** Keeps a copy of each installed game's cover, refreshed weekly, so the offline page has artwork. */
async function cacheCovers(gameIds: string[]): Promise<void> {
  const api = await client().catch(() => null);
  if (!api) return;
  await mkdir(coversDir(), { recursive: true });
  const have = await readdir(coversDir()).catch(() => [] as string[]);
  for (const id of gameIds) {
    const file = have.find((f) => f.startsWith(`${id}.`));
    const age = file ? Date.now() - (await stat(path.join(coversDir(), file))).mtimeMs : Infinity;
    if (age < 7 * 86400_000) continue;
    const res = await net.fetch(`${origin()}/api/games/${encodeURIComponent(id)}/cover`, { headers: api.headers() }).catch(() => null);
    const ext = COVER_TYPES[(res?.headers.get("content-type") ?? "").split(";")[0]!.trim()];
    if (!res?.ok || !ext) continue;
    if (file) await rm(path.join(coversDir(), file), { force: true });
    await writeFile(path.join(coversDir(), `${id}.${ext}`), new Uint8Array(await res.arrayBuffer()));
  }
}

/** A store game's name in the Covers folder, or null when it wouldn't make a safe file name. */
const storeCoverId = (addon: string, externalId: string) => {
  const id = `store-${addon}-${externalId}`.replace(/[^\w.-]/g, "_");
  return cacheable(id) ? id : null;
};

/**
 * Keeps a copy of each store game's cover as LootDen shows it (the person's own art, or the
 * match from IGDB, RAWG or Steam), refreshed weekly, so the offline page has artwork for
 * Steam, Epic, GOG and the rest too.
 */
async function cacheStoreCovers(games: Array<{ addon: string; externalId: string; title: string }>): Promise<void> {
  const api = await client().catch(() => null);
  if (!api) return;
  await mkdir(coversDir(), { recursive: true });
  const have = await readdir(coversDir()).catch(() => [] as string[]);
  for (const g of games) {
    const id = storeCoverId(g.addon, g.externalId);
    if (!id) continue;
    const file = have.find((f) => f.startsWith(`${id}.`));
    const age = file ? Date.now() - (await stat(path.join(coversDir(), file))).mtimeMs : Infinity;
    if (age < 7 * 86400_000) continue;
    const at = `${origin()}/api/store-games/${encodeURIComponent(g.addon)}/${encodeURIComponent(g.externalId)}/cover?title=${encodeURIComponent(g.title)}`;
    let res: Response | null = await fetch(at, { headers: api.headers(), redirect: "manual", signal: AbortSignal.timeout(15_000) }).catch(() => null);
    // Most covers are a redirect to the image's own address, fetched without LootDen's token.
    const to = res && res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (to) {
      const url = new URL(to, origin());
      res = /^https?:$/.test(url.protocol) ? await net.fetch(url.toString(), { signal: AbortSignal.timeout(15_000) }).catch(() => null) : null;
    }
    const ext = COVER_TYPES[(res?.headers.get("content-type") ?? "").split(";")[0]!.trim()];
    if (!res?.ok || !ext) continue;
    const data = new Uint8Array(await res.arrayBuffer());
    if (data.byteLength > 8 * 1024 * 1024) continue;
    if (file) await rm(path.join(coversDir(), file), { force: true });
    await writeFile(path.join(coversDir(), `${id}.${ext}`), data);
  }
}

/** A store game's cover for the offline page: the copy kept from the server, else Steam's own artwork cache. */
async function storeCover(g: { addon: string; externalId: string }, files: string[]): Promise<string | null> {
  const id = storeCoverId(g.addon, g.externalId);
  const kept = id ? await cachedCover(id, files) : null;
  if (kept || g.addon !== "steam") return kept;
  const local = await steamLibraryCover(g.externalId).catch(() => null);
  const data = local ? await readFile(local).catch(() => null) : null;
  return data ? `data:image/jpeg;base64,${data.toString("base64")}` : null;
}

/** Ids that are safe as a file name in the cache folders. */
const cacheable = (id: string) => /^[\w.-]{1,100}$/.test(id) && !id.startsWith(".");
const infoDir = () => path.join(app.getPath("userData"), "GameInfo");

/**
 * Keeps each installed game's page from the server (summary, genres, year...), refreshed
 * weekly, so a game later removed from the server still has its details on this PC. A game
 * the server no longer has keeps the last copy.
 */
async function cacheDetails(gameIds: string[]): Promise<void> {
  const api = await client().catch(() => null);
  if (!api) return;
  await mkdir(infoDir(), { recursive: true });
  for (const id of gameIds.filter(cacheable)) {
    const file = path.join(infoDir(), `${id}.json`);
    const age = await stat(file).then((s) => Date.now() - s.mtimeMs, () => Infinity);
    if (age < 7 * 86400_000) continue;
    const detail = await api.getGame(id).catch(() => null);
    if (detail) await writeFile(file, JSON.stringify(detail));
  }
}

async function cachedDetails(gameId: string): Promise<unknown> {
  if (!cacheable(gameId)) return null;
  return readFile(path.join(infoDir(), `${gameId}.json`), "utf8").then((t) => JSON.parse(t), () => null);
}

async function cachedCover(gameId: string, files: string[]): Promise<string | null> {
  const file = files.find((f) => f.startsWith(`${gameId}.`));
  if (!file) return null;
  const type = Object.entries(COVER_TYPES).find(([, ext]) => file.endsWith(`.${ext}`))?.[0];
  const data = await readFile(path.join(coversDir(), file)).catch(() => null);
  return data && type ? `data:${type};base64,${data.toString("base64")}` : null;
}

/** Every folder installs might be in: the ones used so far, plus a Games folder on each drive. */
async function searchDirs(): Promise<string[]> {
  const drives = await listDrives().catch(() => []);
  const guesses = drives.map((d) => path.join(d.path, "Games")).filter((d) => existsSync(d));
  return [...new Set([...settings.get().libraryDirs, ...guesses])];
}

/** The game on the server, in the shape findCopies needs. */
async function gameRef(gameId: string) {
  const g = await (await client()).getGame(gameId);
  return { id: g.id, title: g.title, source: g.source, platform: g.platform };
}

/** Asks where the installer put the game, suggesting the folder we asked it to use. */
async function askInstalledFolder(suggested: string, action: string): Promise<string | null> {
  const { response } = await dialog.showMessageBox(win!, {
    type: "question",
    buttons: [action, "Choose another folder", "Cancel"],
    defaultId: 0,
    cancelId: 2,
    message: "Is the game installed?",
    detail: `We asked the installer to use:\n${suggested}\n\nIf you picked a different folder in the installer, choose it instead. Start the game once first if it needs to finish setting up.`,
  });
  if (response === 2) return null;
  if (response === 0) return suggested;
  const r = await dialog.showOpenDialog(win!, { title: "Folder the game was installed to", properties: ["openDirectory"] });
  return r.canceled ? null : r.filePaths[0]!;
}

async function findInstalled(gameId: string) {
  const game = (await listInstalled(await searchDirs())).find((g) => g.gameId === gameId);
  if (!game) throw new Error("That game is not installed on this computer");
  return game;
}

/** An ARM handheld running Linux (a Retroid Pocket on Armada OS): x86 Windows games only run through Steam there. */
const ARM_LINUX = process.platform === "linux" && process.arch === "arm64";
const ARM_WINDOWS_GAMES = "On this ARM handheld, Windows games run through Steam's own Proton. Use Add my games to Steam (Settings, This computer), then play them from Steam.";

/** Whether a program is on the PATH (Linux). */
function onPath(cmd: string): boolean {
  return (process.env.PATH ?? "").split(path.delimiter).some((d) => d && existsSync(path.join(d, cmd)));
}

/** Linux: how this game's .exe starts (its Proton build, the PC's default, or Wine), with its own prefix. */
function linuxRunner(gameId: string): ((exe: string) => { cmd: string; args: string[]; env: Record<string, string> }) | undefined {
  if (process.platform !== "linux") return undefined;
  const r = settings.get().linuxRunner ?? { default: "", games: {} };
  const choice = r.games[gameId] ?? r.default ?? "";
  void preparePrefix(toolsDir(), gameId).catch(() => {});
  return (exe) => runnerCommand(toolsDir(), choice || WINE, gameId, exe);
}

/** A path relative to dir when it's inside it, otherwise absolute (games installed elsewhere). */
function relTo(dir: string, file: string): string {
  const rel = path.relative(dir, file);
  return rel.startsWith("..") || path.isAbsolute(rel) ? path.resolve(file) : rel;
}

/** How far each download or install has got (0 to 1), for the taskbar button's progress bar. */
const taskbar = new Map<string, number>();
function showTaskbarProgress(p: { gameId?: string; type?: string; index?: number; count?: number; received?: number; total?: number }): void {
  if (!p.gameId || p.gameId === "lootden-app") return;
  const before = taskbar.size;
  if (p.type === "start") taskbar.set(p.gameId, 0);
  else if (p.type === "download" && p.count && p.total) taskbar.set(p.gameId, Math.min(1, ((p.index ?? 0) + (p.received ?? 0) / p.total) / p.count));
  else if (p.type === "extract" && taskbar.has(p.gameId)) taskbar.set(p.gameId, 1);
  else if (p.type === "prepare" && !(p as { done?: boolean }).done && p.total) taskbar.set(p.gameId, Math.min(1, (p.received ?? 0) / p.total));
  else if (p.type === "prepare" && (p as { done?: boolean }).done) taskbar.delete(p.gameId);
  else if (p.type === "done" || p.type === "error" || p.type === "cancelled") taskbar.delete(p.gameId);
  else return;
  if (!win || win.isDestroyed()) return;
  if (!taskbar.size) {
    if (before) win.setProgressBar(-1);
    return;
  }
  // Unpacking has no percentage: the bar pulses while every game is at that step.
  const values = [...taskbar.values()];
  const unpacking = values.every((v) => v >= 1);
  win.setProgressBar(unpacking ? 2 : values.reduce((a, b) => a + b, 0) / values.length, { mode: unpacking ? "indeterminate" : "normal" });
}

function send(payload: object): void {
  const p = payload as { gameId?: string; type?: string };
  showTaskbarProgress(payload as Parameters<typeof showTaskbarProgress>[0]);
  if (p.gameId && p.type === "playing") playing.add(p.gameId);
  if (p.gameId && (p.type === "stopped" || p.type === "error")) {
    playing.delete(p.gameId);
    if (nowRunning.delete(p.gameId)) scheduleHeartbeat(1000);
    splashes.get(p.gameId)?.();
    splashes.delete(p.gameId);
    if (runningDirs.delete(p.gameId)) updateSuspendKey();
    updateDiscord();
    updateHueSync();
  }
  if (p.type === "playing" || p.type === "stopped") {
    refreshTray();
    updatePadWatch();
  }
  win?.webContents.send("gm:progress", payload);
}

// ---- Tray, closing and quitting ---------------------------------------------------

const icon = () => nativeImage.createFromPath(path.join(__dirname, "..", "build", "icon.png"));

function showWindow(route?: string): void {
  browser?.close();
  if (!win) return void createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (route && origin()) void win.loadURL(`${origin()}${route}`);
}

/** Quits for real; installs a downloaded app update on the way out. */
async function quitApp(): Promise<void> {
  if (running.size) {
    const ask = {
      type: "warning" as const,
      buttons: ["Quit", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      message: "Quit LootDen?",
      detail: `${running.size === 1 ? "An install is" : `${running.size} installs are`} still running and will stop.`,
    };
    const { response } = await (win?.isVisible() ? dialog.showMessageBox(win, ask) : dialog.showMessageBox(ask));
    if (response !== 0) return;
  }
  quitting = true;
  if (update.state === "ready" && update.file) await launchUpdate(installKind(), update.file).catch(() => {});
  app.quit();
}

function refreshTray(): void {
  if (!tray) return;
  const games = playing.size ? ` · playing ${playing.size === 1 ? "a game" : `${playing.size} games`}` : "";
  tray.setToolTip(`LootDen ${app.getVersion()}${games}`);
  const u = update;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open LootDen", click: () => showWindow() },
      { label: "Installed games", click: () => showWindow("/library?tab=installed") },
      { label: "Web browser", click: () => void browser.open() },
      { label: `Share a screenshot (${SCREENSHOT_KEY})`, click: () => void shareScreenshot() },
      { type: "separator" },
      u.state === "ready"
        ? { label: `Restart to update to ${u.version}`, click: () => void installNow() }
        : u.state === "downloading"
          ? { label: `Downloading update ${u.version}…`, enabled: false }
          : { label: "Check for app updates", click: () => void checkForUpdate(true) },
      { type: "separator" },
      { label: "Quit LootDen", click: () => void quitApp() },
    ]),
  );
}

function createTray(): void {
  if (tray) return;
  try {
    tray = new Tray(icon().resize({ width: 16, height: 16 }));
  } catch {
    tray = null; // No tray on this desktop: closing quits instead.
    return;
  }
  tray.on("click", () => showWindow());
  tray.on("double-click", () => showWindow());
  refreshTray();
}

/**
 * The file Windows should start. The portable build runs from a copy it unpacks into the
 * temp folder, which is gone after a restart, so its login item names the portable .exe itself.
 */
const appExe = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
/** The Run key value. Fixed, so the uninstaller can remove it and older entries can be found. */
const LOGIN_ITEM_NAME = "LootDen";
/** A handheld, or full screen chosen, opens LootDen in front at login, like a console's home screen; elsewhere it starts in the tray. */
const loginArgs = (s: DesktopSettings) => (handheldActive(s) || s.fullscreen ? ["--fullscreen"] : ["--hidden"]);

/** `enabled` only when the user changed it here; otherwise keep a choice made in Windows Settings or Task Manager. */
function applyLoginItem(s: DesktopSettings, enabled?: boolean): void {
  if (process.platform === "darwin") return app.setLoginItemSettings({ openAtLogin: s.openAtLogin, args: loginArgs(s) });
  if (process.platform !== "win32") return;
  const items = app.getLoginItemSettings().launchItems ?? [];
  // Entries from older versions: named after the app id, or pointing at a portable copy's temp folder.
  for (const item of items) {
    if (item.scope === "user" && item.name !== LOGIN_ITEM_NAME && /\\lootden\.exe$/i.test(item.path))
      app.setLoginItemSettings({ openAtLogin: false, name: item.name, path: item.path, args: item.args });
  }
  const current = items.find((i) => i.name === LOGIN_ITEM_NAME);
  app.setLoginItemSettings({
    openAtLogin: s.openAtLogin,
    name: LOGIN_ITEM_NAME,
    path: appExe(),
    args: loginArgs(s),
    enabled: enabled ?? current?.enabled ?? true,
  });
}

/** Whether Windows will really start LootDen: false when it was turned off in Settings > Apps > Startup. */
function loginItemEnabled(): boolean {
  if (process.platform !== "win32") return true;
  const item = (app.getLoginItemSettings().launchItems ?? []).find((i) => i.name === LOGIN_ITEM_NAME);
  return item?.enabled ?? true;
}

/** Right-click LootDen on the taskbar or in Start: "Open full screen". */
function setJumpList(): void {
  if (process.platform !== "win32") return;
  app.setUserTasks([
    { program: appExe(), arguments: "--fullscreen", iconPath: appExe(), iconIndex: 0, title: "Open full screen", description: "Open LootDen full screen, for a handheld or TV" },
    { program: appExe(), arguments: "--browser", iconPath: appExe(), iconIndex: 0, title: "Web browser", description: "Open LootDen's web browser" },
  ]);
}

// ---- Handheld mode ------------------------------------------------------------------

/** A small touchscreen PC: ROG Ally and Ally X (1280x720 at 150%), Steam Deck and Legion Go (1280x800), MSI Claw. */
function looksHandheld(): boolean {
  const d = screen.getPrimaryDisplay();
  const long = Math.max(d.size.width, d.size.height);
  const short = Math.min(d.size.width, d.size.height);
  return d.touchSupport === "available" && long <= 1440 && short <= 900;
}

const handheldActive = (s: DesktopSettings) => s.handheld === "on" || (s.handheld === "auto" && looksHandheld());
/**
 * No extra page zoom: Windows already scales a handheld's screen (the Ally runs at 150%), and touch
 * mode adds bigger hit targets on top. Zooming as well made icons, buttons and covers far too large.
 */
const HANDHELD_ZOOM = 1;

function applyHandheld(): void {
  if (!win) return;
  const on = handheldActive(settings.get());
  win.webContents.setZoomFactor(on ? HANDHELD_ZOOM : 1);
  if (on && !win.isFullScreen()) win.setFullScreen(true);
  sendFrame();
}

// ---- App updates from the server --------------------------------------------------

interface UpdateState {
  state: "idle" | "checking" | "none" | "available" | "downloading" | "ready" | "error" | "unsupported";
  version?: string;
  received?: number;
  total?: number;
  error?: string;
  checkedAt?: string;
  /** The downloaded installer or app file, once state is "ready". */
  file?: string;
}
let update: UpdateState = { state: installKind() === "other" ? "unsupported" : "idle" };

function setUpdate(next: UpdateState): void {
  update = next;
  const { file: _f, ...shown } = next;
  win?.webContents.send("gm:progress", { gameId: "lootden-app", type: "appUpdate", current: app.getVersion(), ...shown });
  refreshTray();
}

const busy = () => running.size > 0 || playing.size > 0;

/**
 * Looks on the server's Get the app page for a newer build of this app. When automatic updates
 * are on it downloads it, and installs it straight away if the window is closed and nothing
 * is installing or playing; otherwise it waits for Restart to update (or the next quit).
 */
async function checkForUpdate(manual = false): Promise<UpdateState> {
  const kind = installKind();
  if (kind === "other") return update;
  if (update.state === "downloading" || update.state === "checking") return update;
  if (update.state === "ready" && !manual) return update;
  if (!settings.get().serverUrl) return update;
  setUpdate({ ...update, state: "checking", error: undefined });
  let found: AvailableUpdate | null;
  try {
    const api = await client();
    found = pickUpdate(await api.json<Array<{ name: string; size: number }>>("/api/clients"), app.getVersion(), kind);
  } catch (err) {
    setUpdate({ state: "error", error: (err as Error).message, checkedAt: new Date().toISOString() });
    return update;
  }
  const checkedAt = new Date().toISOString();
  if (!found) {
    setUpdate({ state: "none", checkedAt });
    return update;
  }
  if (update.state === "ready" && update.version === found.version) return update;
  setUpdate({ state: "available", version: found.version, total: found.size, checkedAt });
  if (manual || settings.get().autoUpdate) void fetchUpdate(found);
  return update;
}

async function fetchUpdate(found: AvailableUpdate): Promise<void> {
  const target = path.join(app.getPath("temp"), "lootden-update", found.file);
  try {
    setUpdate({ ...update, state: "downloading", version: found.version, received: 0, total: found.size });
    let last = 0;
    await client(); // makes sure this computer has a token
    await downloadUpdate((u, i) => net.fetch(u, i), `${origin()}/api/clients/${encodeURIComponent(found.file)}`, settings.get().apiToken, target, (received, total) => {
      if (Date.now() - last < 500) return;
      last = Date.now();
      setUpdate({ ...update, state: "downloading", received, total: total || found.size });
    });
    if (!settings.get().allowUnverifiedUpdates) await verifyUpdate((u, i) => net.fetch(u, i), found, target);
    setUpdate({ ...update, state: "ready", version: found.version, file: target, received: found.size });
    if (!win?.isVisible() && !busy() && settings.get().autoUpdate) await installNow();
    else if (Notification.isSupported() && !win?.isVisible()) new Notification({ title: "LootDen update ready", body: `Version ${found.version} installs when you quit, or choose Restart to update.` }).show();
  } catch (err) {
    setUpdate({ state: "error", version: found.version, error: (err as Error).message });
  }
}

async function installNow(): Promise<void> {
  if (update.state !== "ready" || !update.file) return;
  if (busy()) {
    const { response } = await dialog.showMessageBox({
      type: "warning",
      buttons: ["Update now", "Later"],
      defaultId: 1,
      cancelId: 1,
      message: "Update LootDen now?",
      detail: "A game or install is running. Updating closes the app, which stops installs and play time tracking for the running game.",
    });
    if (response !== 0) return;
  }
  quitting = true;
  try {
    await launchUpdate(installKind(), update.file);
  } catch (err) {
    quitting = false;
    setUpdate({ ...update, state: "error", error: (err as Error).message });
    return;
  }
  app.quit();
}

function registerIpc(): void {
  ipcMain.handle("gm:setServer", async (e, url: string) => {
    // Only the bundled setup page: any other file:// page (say, one on a network share) could repoint the app.
    if (!isFile(e.senderFrame?.url ?? "", SETUP_PAGE)) throw new Error("Not allowed from this page");
    const parsed = new URL(/^https?:\/\//.test(url) ? url : `http://${url}`);
    const health = await net.fetch(`${parsed.origin}/api/health`).then((r) => r.json() as Promise<{ status?: string }>).catch(() => null);
    if (health?.status !== "ok") throw new Error(`No LootDen server answered at ${parsed.origin}`);
    settings.update({ serverUrl: parsed.origin, apiToken: "", apiTokenUser: undefined, profileTokens: {}, keptAllowance: undefined, saveOwners: {} });
    await win?.loadURL(parsed.origin);
    return true;
  });

  ipcMain.handle("gm:info", (e) => {
    fromServer(e);
    const s = settings.get();
    return { platform: process.platform, version: app.getVersion(), installDir: s.installDir, libraryDirs: s.libraryDirs, hostname: os.hostname(), installing: [...running.keys()] };
  });
  ipcMain.handle("gm:drives", (e) => {
    fromServer(e);
    return listDrives();
  });
  ipcMain.handle("gm:chooseFolder", async (e) => {
    fromServer(e);
    const r = await dialog.showOpenDialog(win!, { title: "Install games to", properties: ["openDirectory", "createDirectory"], defaultPath: settings.get().installDir });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle("gm:setInstallDir", (e, dir: string) => {
    fromServer(e);
    return settings.update({ installDir: dir }).installDir;
  });
  ipcMain.handle("gm:installed", async (e) => {
    fromServer(e);
    const games = await listInstalled(await searchDirs());
    void cacheCovers(games.map((g) => g.gameId)).catch(() => {});
    void cacheDetails(games.map((g) => g.gameId)).catch(() => {});
    return games;
  });

  /**
   * One game installed on this PC, with its last known details and cover, for its page when
   * the server no longer has it (or can't be reached). Null when it isn't installed here.
   */
  ipcMain.handle("gm:localGame", async (e, gameId: string) => {
    fromServer(e);
    const game = (await listInstalled(await searchDirs())).find((g) => g.gameId === gameId);
    if (!game) return null;
    return { game, detail: await cachedDetails(gameId), cover: await cachedCover(gameId, await readdir(coversDir()).catch(() => [] as string[])) };
  });

  /**
   * Copies of a game already on this computer: an install of it (relinked when the server
   * gave it a new id), or folders named after it with no manifest, to use instead of downloading.
   */
  ipcMain.handle("gm:locate", async (e, gameId: string) => {
    fromServer(e);
    return findCopies(await searchDirs(), await gameRef(gameId));
  });

  ipcMain.handle("gm:adopt", async (e, gameId: string, dir: string) => {
    fromServer(e);
    const ref = await gameRef(gameId);
    // Only folders locate offered, never an arbitrary path from the page.
    const { loose } = await findCopies(await searchDirs(), ref);
    if (!loose.includes(dir)) throw new Error(`${dir} isn't a copy of ${ref.title} this app found`);
    const game = await adoptFolder(dir, ref);
    const root = path.dirname(dir);
    const s = settings.get();
    if (!s.libraryDirs.includes(root)) settings.update({ libraryDirs: [...s.libraryDirs, root] });
    return game;
  });

  ipcMain.handle("gm:install", async (e, gameId: string, dir?: string) => {
    fromServer(e);
    return installFromServer(gameId, dir);
  });
  installRemote = (gameId) => installFromServer(gameId);
  playRemote = (gameId) => play(gameId);

  /** Downloads and installs a game from the server (the Install button, or Send to PC from another device). */
  async function installFromServer(gameId: string, dir?: string) {
    if (running.has(gameId)) throw new Error("Already installing");
    // Never download a second copy of something already on this computer.
    const existing = await findCopies(await searchDirs(), await gameRef(gameId));
    if (existing.installed) throw new Error(`Already installed in ${existing.installed.dir}`);
    const s = settings.get();
    const installDir = dir || s.installDir;
    if (dir) settings.update({ libraryDirs: [...new Set([...s.libraryDirs, dir])] });
    const controller = new AbortController();
    running.set(gameId, controller);
    let last = 0;
    try {
      const ref = await gameRef(gameId);
      const gameDir = (await queue.add(gameId, ref.title, async (queueSignal) => {
        const api = await client();
        const signal = AbortSignal.any([controller.signal, queueSignal]);
        // Another PC at home with the game: copy it from there (faster, and already unpacked).
        const source = await api.peerSource(gameId, os.hostname()).catch(() => null);
        if (source) {
          try {
            return await installFromPeer(api, gameId, source, {
              installDir,
              device: os.hostname(),
              signal,
              limiter,
              onEvent: (ev) => {
                if (ev.type === "download") {
                  const now = Date.now();
                  if (now - last < 250 && ev.received < ev.total) return;
                  last = now;
                }
                send({ gameId, ...(ev.type === "start" ? { type: "start", gameDir: ev.gameDir, totalBytes: ev.game.sizeBytes } : ev) });
              },
            });
          } catch (err) {
            if (signal.aborted) throw err;
            send({ gameId, type: "warning", message: `Couldn't copy from ${source.device} (${(err as Error).message}); downloading from the server instead.` });
          }
        }
        return installGame(api, gameId, {
        installDir,
        keepArchives: s.keepArchives,
        sevenZipPath: await sevenZipPath(),
        device: os.hostname(),
        signal,
        limiter,
        onEvent: (ev: InstallEvent) => {
          if (ev.type === "download") {
            const now = Date.now();
            if (now - last < 250 && ev.received < ev.total) return;
            last = now;
          }
          send({ gameId, ...(ev.type === "start" ? { type: "start", gameDir: ev.gameDir, totalBytes: ev.game.sizeBytes } : ev) });
        },
      });
      })) as string;
      void cacheDetails([gameId]).catch(() => {});
      // A streaming PC gets the new game in Sunshine too.
      if (settings.get().sunshine) void sunshineSyncNow().catch(() => {});
      return { gameDir };
    } catch (err) {
      send({ gameId, type: controller.signal.aborted ? "cancelled" : "error", message: (err as Error).message });
      throw err;
    } finally {
      running.delete(gameId);
    }
  }

  ipcMain.handle("gm:cancel", (e, gameId: string) => {
    fromServer(e);
    // A background job's Cancel names the job ("upload:<game>"); the work is keyed by its game.
    const job = activity.get(gameId);
    running.get(job && job.kind !== "update" && job.kind !== "dlc" && job.gameId ? job.gameId : gameId)?.abort();
    queue.cancel(gameId);
  });

  // ---- Download queue, speed limit and window, verify and repair ----------------------------

  ipcMain.handle("gm:queue", (e, action?: { id: string; do: "up" | "down" | "top" | "pause" | "resume" }) => {
    fromServer(e);
    if (action?.id) {
      if (action.do === "pause") queue.pause(action.id);
      else if (action.do === "resume") queue.resume(action.id);
      else if (["up", "down", "top"].includes(action.do)) queue.move(action.id, action.do as "up" | "down" | "top");
    }
    return queue.list();
  });

  ipcMain.handle("gm:downloadSettings", async (e, patch?: { limitKBps?: number; maxAtOnce?: number; window?: { from: string; to: string } | null; shareGames?: boolean }) => {
    fromServer(e);
    if (patch && typeof patch.shareGames === "boolean") {
      settings.update({ shareGames: patch.shareGames });
      await applyPeerShare();
    }
    if (patch && (patch.limitKBps !== undefined || patch.maxAtOnce !== undefined || patch.window !== undefined)) {
      const cur = settings.get().downloads ?? { limitKBps: 0, maxAtOnce: 1, window: null };
      const limit = patch.limitKBps === undefined ? cur.limitKBps : Math.max(0, Math.min(10_000_000, Math.round(Number(patch.limitKBps) || 0)));
      const max = patch.maxAtOnce === undefined ? cur.maxAtOnce : Math.max(1, Math.min(5, Math.round(Number(patch.maxAtOnce) || 1)));
      let window = cur.window;
      if (patch.window !== undefined) {
        if (patch.window === null) window = null;
        else {
          if (clockMinutes(patch.window.from) === null || clockMinutes(patch.window.to) === null) throw new Error("Times look like 23:00");
          window = { from: patch.window.from, to: patch.window.to };
        }
      }
      settings.update({ downloads: { limitKBps: limit, maxAtOnce: max, window } });
      queue.pump();
    }
    return { ...(settings.get().downloads ?? { limitKBps: 0, maxAtOnce: 1, window: null }), shareGames: settings.get().shareGames !== false, sharing: !!peerShare, sharingNow: peerShare?.busy() ?? 0 };
  });

  /** Verify files: checks an installed game against the list made when it was installed. */
  ipcMain.handle("gm:verify", async (e, gameId: string) => {
    fromServer(e);
    const game = await findInstalled(gameId);
    const api = await client().catch(() => null);
    const id = `verify:${gameId}`;
    if (activity.get(id)) throw new Error("Already checking this game's files");
    activity.start(id, { kind: "verify", title: game.title, gameId, gameTitle: game.title, message: "Checking files", cancellable: false, unit: "files" });
    let last = 0;
    try {
      return await verifyGame(api, gameId, game.dir, (done, total) => {
        if (Date.now() - last < 250 && done < total) return;
        last = Date.now();
        activity.update(id, { received: done, total });
        const job = activity.get(id);
        activity.update(id, { message: progressLine("Checking files", { done, total, unit: "files", rate: job?.rate, etaSeconds: job?.etaSeconds }) });
        send({ gameId, type: "verify", done, total });
      });
    } finally {
      activity.end(id);
    }
  });

  /** Repair: downloads the broken files again (or unpacks them to one side), under the speed limit. */
  ipcMain.handle("gm:repair", async (e, gameId: string, files: string[]) => {
    fromServer(e);
    if (running.has(gameId)) throw new Error("Already busy with this game");
    const game = await findInstalled(gameId);
    const controller = new AbortController();
    running.set(gameId, controller);
    const id = `repair:${gameId}`;
    activity.start(id, { kind: "repair", title: game.title, gameId, gameTitle: game.title, message: "Repairing" });
    try {
      let last = 0;
      const n = await repairGame(await client(), gameId, game.dir, (Array.isArray(files) ? files : []).map(String), {
        sevenZipPath: await sevenZipPath(),
        limiter,
        signal: controller.signal,
        onProgress: (step, received, total) => {
          if (Date.now() - last < 250) return;
          last = Date.now();
          activity.update(id, { received: total ? (received ?? 0) : null, total: total || null });
          const job = activity.get(id);
          activity.update(id, { message: total ? progressLine(step, { done: received ?? 0, total, rate: job?.rate, etaSeconds: job?.etaSeconds }) : step });
          send({ gameId, type: "repair", step, received: received ?? 0, total: total ?? 0 });
        },
      });
      send({ gameId, type: "repaired", files: n });
      return { repaired: n };
    } finally {
      activity.end(id);
      running.delete(gameId);
    }
  });

  ipcMain.handle("gm:play", async (e, gameId: string, actionId?: string | null) => {
    fromServer(e);
    return play(gameId, typeof actionId === "string" ? actionId : undefined);
  });

  // ---- Windows games on Linux: Proton-GE builds and Wine, per game --------------------------

  ipcMain.handle("gm:runners", async (e) => {
    fromServer(e);
    const r = settings.get().linuxRunner ?? { default: "", games: {} };
    return { platform: process.platform, arch: process.arch, installed: await installedRunners(toolsDir()), default: r.default, games: r.games };
  });
  ipcMain.handle("gm:runnerReleases", async (e) => {
    fromServer(e);
    return listRunnerReleases();
  });
  ipcMain.handle("gm:installRunner", async (e, name: string) => {
    fromServer(e);
    if (process.platform !== "linux") throw new Error("Proton is for Linux PCs");
    if (ARM_LINUX) throw new Error(ARM_WINDOWS_GAMES);
    const release = (await listRunnerReleases()).find((x) => x.name === name);
    if (!release) throw new Error("That Proton-GE release isn't on GitHub any more");
    let last = 0;
    const installed = await installRunner(toolsDir(), release, {
      onProgress: (received, total) => {
        if (Date.now() - last < 250 && received < total) return;
        last = Date.now();
        send({ gameId: "runner", type: "runner", name, received, total });
      },
    });
    const r = settings.get().linuxRunner ?? { default: "", games: {} };
    // The first Proton installed becomes the one games use.
    if (!r.default) settings.update({ linuxRunner: { ...r, default: installed } });
    return installed;
  });
  ipcMain.handle("gm:setRunner", async (e, patch: { gameId?: string; runner: string | null }) => {
    fromServer(e);
    const r = settings.get().linuxRunner ?? { default: "", games: {} };
    const runner = patch.runner === null ? null : String(patch.runner);
    if (runner && runner !== WINE && !(await installedRunners(toolsDir())).includes(runner)) throw new Error("That Proton build isn't installed");
    if (patch.gameId) {
      const games = { ...r.games };
      if (runner === null) delete games[patch.gameId];
      else games[patch.gameId] = runner;
      settings.update({ linuxRunner: { ...r, games } });
    } else settings.update({ linuxRunner: { ...r, default: runner ?? "" } });
    return settings.get().linuxRunner;
  });

  // ---- Add to Steam (non-Steam games for Big Picture and the Steam Deck) ----------------------

  const steamUser = async () => {
    const users = await steamUsers();
    const want = settings.get().steamUser;
    return users.find((u) => u.id === want) ?? users[0] ?? null;
  };
  ipcMain.handle("gm:steam:status", async (e) => {
    fromServer(e);
    const users = await steamUsers();
    const user = await steamUser();
    return { users: users.map((u) => u.id), user: user?.id ?? null, added: user ? [...(await listSteamShortcuts(user)).keys()] : [] };
  });
  ipcMain.handle("gm:steam:add", async (e, ids?: string[], userId?: string) => {
    fromServer(e);
    if (userId) settings.update({ steamUser: String(userId) });
    const user = await steamUser();
    if (!user) throw new Error("Steam hasn't been signed in on this PC");
    const games = (await playableGames()).filter((g) => !ids?.length || ids.includes(g.gameId));
    const api = await client().catch(() => null);
    const appPath = process.env.APPIMAGE ?? process.env.PORTABLE_EXECUTABLE_FILE ?? process.execPath;
    const picture = async (url: string | null | undefined) => {
      if (!url || !api) return undefined;
      try {
        const res = await fetch(/^https?:/.test(url) ? url : api.urlFor(url), { headers: /^https?:/.test(url) ? {} : api.headers() });
        if (!res.ok) return undefined;
        const type = res.headers.get("content-type") ?? "";
        const ext = /png/.test(type) ? ("png" as const) : /jpe?g/.test(type) ? ("jpg" as const) : null;
        return ext ? { data: Buffer.from(await res.arrayBuffer()), ext } : undefined;
      } catch {
        return undefined;
      }
    };
    // On ARM Linux, Windows games go to Steam as their own .exe so Steam's Proton (with FEX) runs them.
    const installed = ARM_LINUX ? await listInstalled(await searchDirs()) : [];
    const windowsExe = async (gameId: string): Promise<string | undefined> => {
      const g = installed.find((x) => x.gameId === gameId);
      if (!g || g.platform !== "pc") return undefined;
      const home = g.installedDir ?? g.dir;
      const rel = g.executable ?? (await findExecutable(home, g.title).then((x) => x && relTo(g.dir, path.join(home, x))));
      return rel && /\.exe$/i.test(rel) ? path.resolve(g.dir, rel) : undefined;
    };
    const shortcuts = [];
    for (const g of games) {
      const d = api ? await api.getGame(g.gameId).catch(() => null) : null;
      const directExe = await windowsExe(g.gameId);
      shortcuts.push({ gameId: g.gameId, title: g.title, appPath, directExe, art: { cover: await picture(d?.coverUrl), hero: await picture(d?.backgroundUrl) } });
    }
    const n = await addSteamShortcuts(user, shortcuts);
    const direct = shortcuts.filter((s) => s.directExe).map((s) => shortcutAppId(`"${s.directExe}"`, s.title));
    if (direct.length) await setCompatTool(steamRootOf(user), direct);
    return { added: n, restartSteam: true, proton: direct.length };
  });
  ipcMain.handle("gm:steam:remove", async (e, ids?: string[]) => {
    fromServer(e);
    const user = await steamUser();
    if (!user) return { removed: 0 };
    return { removed: await removeSteamShortcuts(user, ids?.length ? ids : undefined) };
  });

  /** Games between Play and running: a second press while the first is still starting. */
  const launching = new Set<string>();

  /** Starts an installed game, once: a second Play while it starts or runs does nothing new. */
  async function play(gameId: string, actionId?: string) {
    if (playing.has(gameId) || launching.has(gameId)) throw new Error("That game is already running");
    launching.add(gameId);
    try {
      return await startGame(gameId, actionId);
    } finally {
      launching.delete(gameId);
    }
  }

  /**
   * Starts an installed game, its own way or with one of its launch options (a mod loader).
   * Works offline: play time waits until the server is back.
   */
  async function startGame(gameId: string, actionId?: string) {
    const game = await findInstalled(gameId);
    if (game.platform === ARCADE_PLATFORM) {
      const link = arcadeLinks.get(gameId) ?? null;
      arcadeLinks.delete(gameId);
      return playArcadeGame(gameId, game.dir, game.title, game.executable ?? null, link);
    }
    if (game.platform && game.platform !== "pc") {
      // "recomp:<id>": a native PC version of the console game, handed the library ROM.
      if (actionId?.startsWith("recomp:")) return playRecompGame(gameId, game.dir, actionId.slice(7));
      return playEmulatedGame(gameId, game.dir, game.platform);
    }
    if (game.needsSetup && !game.installedDir) throw new Error(`${game.title} is still ${game.needsSetup === "disc" ? "a disc image" : "an installer"}. Use Run installer first.`);
    const home = game.installedDir ?? game.dir;
    const profile = launchProfile(launchKey({ gameId }));
    let action = pickAction(profile, actionId);
    let exe = game.executable ?? null;
    let args: string[] = [];
    // The program picked on the game's page, in place of the one LootDen found.
    const program = action ? null : (profile?.program ?? null);
    if (program && isLaunchUrl(stepTarget(program.path, home))) action = { id: "program", name: game.title, steps: [programStep(program)] };
    else if (program) {
      const target = stepTarget(program.path, home);
      if (!existsSync(target)) throw new Error(`${target} isn't there any more. Pick the program again under Launch options.`);
      exe = relTo(game.dir, target);
      args = splitArgs(program.args ?? "");
      if (ARM_LINUX && /\.exe$/i.test(exe) && !onPath("wine")) throw new Error(ARM_WINDOWS_GAMES);
    } else if (!action) {
      exe ??= await findExecutable(home, game.title).then((x) => x && relTo(game.dir, path.join(home, x)));
      if (!exe) {
        const r = await dialog.showOpenDialog(win!, { title: `Which file starts ${game.title}?`, defaultPath: home, properties: ["openFile"] });
        if (r.canceled) return null;
        exe = relTo(game.dir, r.filePaths[0]!);
      }
      if (exe !== game.executable) await saveExecutable(game.dir, exe);
      // LootDen's Proton-GE is x86, so on ARM only Steam (or a Wine set up for ARM) can start a .exe.
      if (ARM_LINUX && /\.exe$/i.test(exe) && !onPath("wine")) throw new Error(ARM_WINDOWS_GAMES);
    }
    // Play time limits and bedtime, then this person's own saves.
    const live = await clientOrOffline();
    const player = currentPlayer();
    const today = await todaysAllowance(live);
    if (today && !today.canPlay) throw new Error(today.reason ?? "No play time left today");
    await useSaveSlot(live, gameId, game.dir, today).catch((err: Error) => send({ gameId, type: "warning", message: `Couldn't switch saves: ${err.message}` }));
    const detail = (await cachedDetails(gameId)) as { backgroundUrl?: string | null; coverUrl?: string | null } | null;
    const art = detail?.backgroundUrl ?? detail?.coverUrl ?? null;
    startSplash(gameId, game.title, art ? new URL(art, origin() || "http://localhost").toString() : null);
    // Stardew Valley: the Mods folder matches the household's shared mod set before it starts.
    await stardewMods.beforePlay(game.title, home, (message) => send({ gameId, type: "warning", message }));
    // Steps before the game: a failure stops here, before anything is counted.
    const before = stepsBefore(profile);
    if (before.length) {
      send({ gameId, type: "prepare", message: "Getting things ready…" });
      try {
        await runLaunchSteps(before, { gameDir: home });
      } catch (err) {
        send({ gameId, type: "error", message: `Before the game: ${(err as Error).message}` });
        throw err;
      }
    }
    const stop = new AbortController();
    const unwatch = guardPlay(live, gameId, game.title, today, today?.hardStop ? stop : undefined);
    markRunning(gameId, game.title, "lootden", stop);
    runningDirs.set(gameId, runFolders(home, [game.dir], action));
    updateSuspendKey();
    send({ gameId, type: "playing", action: action?.id === "program" ? undefined : action?.name });
    const session = action
      ? launchActionAndTrack(action, { gameDir: home, watchDirs: [game.dir], signal: stop.signal, onStep: (step) => step.type === "wait" && send({ gameId, type: "prepare", message: `Waiting ${step.seconds} s…` }) })
      : launchAndTrack(game.dir, exe!, process.platform, stop.signal, { watchDirs: [home], runner: linuxRunner(gameId), args });
    void session.then(
      async (total) => {
        unwatch();
        const seconds = Math.max(0, total - takeSuspended(gameId));
        send({ gameId, type: "stopped", seconds });
        await runAfter(gameId, stepsAfter(profile), home);
        const api = clientFor(player) ?? (await clientOrOffline());
        // Offline: no save backup this time; the next session online backs the folder up.
        if (!(await recordPlay(api, gameId, seconds, player))) return;
        // Save sync: back up after every session when the game has a save location.
        const saved = await syncSaves(api, gameId, game.dir).catch((err: Error) => ({ error: err.message }));
        if (saved) send({ gameId, type: "saves", ...saved });
        // A missing save folder is normal (nothing saved yet); anything else is worth an alert.
        if (saved && "error" in saved && saved.error && !saved.error.startsWith("No saves found")) void api.reportSaveFailure(gameId, os.hostname(), saved.error);
      },
      (err: Error) => {
        unwatch();
        takeSuspended(gameId);
        send({ gameId, type: "error", message: err.message });
        void runAfter(gameId, stepsAfter(profile), home);
      },
    );
    return { executable: action ? action.name : exe! };
  }

  /**
   * Another store's game with launch options on this PC: steps before, the store's own launch
   * link or one of its options, steps after, with Now Playing, limits and suspend like LootDen's.
   */
  async function playStore(addon: string, externalId: string, url: string, actionId?: string) {
    if (!isStoreLaunchUrl(url)) throw new Error("That isn't a store launcher link");
    const gameId = storePlayId(addon, externalId);
    if (playing.has(gameId) || launching.has(gameId)) throw new Error("That game is already running");
    let local = (await storeGamesForPresence()).find((g) => g.addon === addon && g.externalId === externalId);
    if (!local) {
      local = (await rescanStoreGames().catch(() => [] as LocalStoreGame[])).find((g) => g.addon === addon && g.externalId === externalId);
    }
    if (!local?.installDir) throw new Error("That game isn't installed on this PC, so its launch options can't run");
    const profile = launchProfile(launchKey({ addon, externalId }));
    const viaLauncher = await resolveLauncherLink(url, async () => local);
    const quote = (a: string) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, "")}"` : a);
    const storeStep: LaunchStep = viaLauncher ? { type: "run", path: viaLauncher.cmd, args: viaLauncher.args.map(quote).join(" ") } : { type: "run", path: url };
    // A program picked on the game's page replaces the store's link (the game's own .exe, say).
    const ownStep = profile?.program ? programStep(profile.program) : storeStep;
    const action = pickAction(profile, actionId) ?? { id: "store", name: local.title, steps: [ownStep] };
    await checkPlayTime(url);
    const live = await clientOrOffline();
    const today = await todaysAllowance(live);
    launching.add(gameId);
    try {
      startSplash(gameId, local.title, null);
      await stardewMods.beforePlay(local.title, local.installDir, (message) => send({ gameId, type: "warning", message }));
      const before = stepsBefore(profile);
      if (before.length) await runLaunchSteps(before, { gameDir: local.installDir });
    } catch (err) {
      launching.delete(gameId);
      send({ gameId, type: "error", message: `Before the game: ${(err as Error).message}` });
      throw err;
    }
    launching.delete(gameId);
    const stop = new AbortController();
    const unwatch = guardPlay(live, gameId, local.title, today, today?.hardStop ? stop : undefined);
    markRunning(gameId, local.title, "store", stop);
    runningDirs.set(gameId, runFolders(local.installDir, [], action));
    updateSuspendKey();
    send({ gameId, type: "playing", action: action.id === "store" ? undefined : action.name });
    const home = local.installDir;
    void launchActionAndTrack(action, { gameDir: home, signal: stop.signal, graceMs: 120_000 }).then(
      async (total) => {
        unwatch();
        send({ gameId, type: "stopped", seconds: Math.max(0, total - takeSuspended(gameId)) });
        if (settings.get().storeSaves !== false) {
          void backupStoreGame(addon, externalId, local.title, home).then(
            (r) => r && send({ gameId, type: "saves", backupId: r.id, size: r.size }),
            (err: Error) => send({ gameId, type: "saves", error: err.message }),
          );
        }
        await runAfter(gameId, stepsAfter(profile), home);
      },
      (err: Error) => {
        unwatch();
        takeSuspended(gameId);
        send({ gameId, type: "error", message: err.message });
        void runAfter(gameId, stepsAfter(profile), home);
      },
    );
  }

  /** Where a store game is installed here, if it is. */
  async function storeInstallDir(addon: string, externalId: string): Promise<string | null> {
    const local = (await storeGamesForPresence()).find((g) => g.addon === addon && g.externalId === externalId);
    return local?.installDir ?? null;
  }

  /** Backs up a store game's saves from the places Ludusavi's list names; null when it lists none. */
  async function backupStoreGame(addon: string, externalId: string, title: string, installDir: string | null) {
    const api = await client();
    const { locations } = await api.storeSavePaths(addon, externalId, title);
    if (!locations.length) return null;
    return backupStoreSaves(api, await sevenZip(), `store:${addon}:${externalId}`, locations, installDir, os.hostname());
  }

  const storeArgs = (addon: unknown, externalId: unknown, title: unknown) => {
    if (typeof addon !== "string" || typeof externalId !== "string" || !/^[a-z0-9-]{1,40}$/.test(addon) || !externalId || externalId.length > 200) throw new Error("Pick a game");
    return { addon, externalId, title: typeof title === "string" ? title.slice(0, 200) : externalId };
  };

  /** What a store game's saves look like on this PC: where Ludusavi says they are, and how many exist. */
  ipcMain.handle("gm:storeSaves", async (e, addon: unknown, externalId: unknown, title: unknown) => {
    fromServer(e);
    const a = storeArgs(addon, externalId, title);
    const api = await client();
    const { name, locations } = await api.storeSavePaths(a.addon, a.externalId, a.title);
    const dir = await storeInstallDir(a.addon, a.externalId);
    const found = locations.length ? await findStoreSaves(locations, dir) : [];
    return { name, locations: locations.map((l) => l.template), found: found.length, installed: !!dir, auto: settings.get().storeSaves !== false };
  });

  ipcMain.handle("gm:backupStoreSaves", async (e, addon: unknown, externalId: unknown, title: unknown) => {
    fromServer(e);
    const a = storeArgs(addon, externalId, title);
    const r = await backupStoreGame(a.addon, a.externalId, a.title, await storeInstallDir(a.addon, a.externalId));
    if (!r) throw new Error("Ludusavi's list doesn't know where this game keeps its saves");
    return { backupId: r.id, size: r.size, files: r.files };
  });

  ipcMain.handle("gm:restoreStoreSaves", async (e, addon: unknown, externalId: unknown, title: unknown, saveId: unknown) => {
    fromServer(e);
    const a = storeArgs(addon, externalId, title);
    if (typeof saveId !== "number") throw new Error("Pick a backup");
    const { response } = await dialog.showMessageBox(win!, {
      type: "question",
      buttons: ["Restore", "Cancel"],
      defaultId: 0,
      cancelId: 1,
      message: `Put this backup of ${a.title}'s saves back?`,
      detail: "The saves on this PC now are copied to LootDen's Save restores folder first. Close the game before restoring.",
    });
    if (response !== 0) return null;
    const api = await client();
    const { locations } = await api.storeSavePaths(a.addon, a.externalId, a.title);
    const dir = await storeInstallDir(a.addon, a.externalId);
    return restoreStoreSaves(api, await sevenZip(), `store:${a.addon}:${a.externalId}`, saveId, locations, dir, path.join(app.getPath("userData"), "Save restores"));
  });

  ipcMain.handle("gm:playStore", async (e, addon: string, externalId: string, url: string, actionId?: string | null) => {
    fromServer(e);
    if (typeof addon !== "string" || typeof externalId !== "string" || typeof url !== "string") throw new Error("Pick a game");
    return playStore(addon, externalId, url, typeof actionId === "string" ? actionId : undefined);
  });

  /** The folder a game's relative paths start from: its install here. */
  async function launchHome(key: string): Promise<string> {
    const m = /^lootden:(.+)$/.exec(key);
    if (m) {
      const g = await findInstalled(m[1]!);
      return g.installedDir ?? g.dir;
    }
    const s = /^store:([^:]+):(.+)$/.exec(key);
    const local = s && (await storeGamesForPresence()).find((g) => g.addon === s[1] && g.externalId === s[2]);
    if (!local?.installDir) throw new Error("That game isn't installed on this PC");
    return local.installDir;
  }

  ipcMain.handle("gm:launchOptions", async (e, key: string) => {
    fromServer(e);
    if (typeof key !== "string") throw new Error("Pick a game");
    const dir = await launchHome(key).catch(() => null);
    const s = settings.get();
    // A LootDen game: the program ▶ Play starts when none is picked (found, or picked when it was set up).
    const id = /^lootden:(.+)$/.exec(key)?.[1];
    const g = id && dir ? await findInstalled(id).catch(() => null) : null;
    const usual = g?.executable ? path.resolve(g.dir, g.executable) : null;
    return { profile: launchProfile(key), global: globalScripts(), dir, suspendKey: !!s.suspendKey, platform: process.platform, usual };
  });

  ipcMain.handle("gm:setLaunchOptions", async (e, key: string, input: unknown, title?: string) => {
    fromServer(e);
    if (typeof key !== "string" || !/^(lootden|store):/.test(key)) throw new Error("Pick a game");
    const all = { ...settings.get().launchProfiles };
    if (input === null) delete all[key];
    else {
      const p = cleanLaunchProfile(input);
      await allowPrograms(typeof title === "string" && title ? title.slice(0, 100) : "this game", [...p.before, ...p.after, ...p.actions.flatMap((a) => a.steps), ...(p.program ? [programStep(p.program)] : [])]);
      if (emptyLaunchProfile(p)) delete all[key];
      else all[key] = p;
    }
    settings.update({ launchProfiles: all });
    return launchProfile(key);
  });

  ipcMain.handle("gm:setLaunchScripts", async (e, input: { before?: unknown; after?: unknown }) => {
    fromServer(e);
    const scripts = { before: cleanLaunchSteps(input?.before), after: cleanLaunchSteps(input?.after) };
    await allowPrograms("every game", [...scripts.before, ...scripts.after]);
    settings.update({ launchScripts: scripts });
    return scripts;
  });

  /** Picks a program or script for a launch option; inside the game's folder it's kept relative. */
  ipcMain.handle("gm:pickProgram", async (e, key: string) => {
    fromServer(e);
    const dir = typeof key === "string" ? await launchHome(key).catch(() => undefined) : undefined;
    const filters = process.platform === "win32" ? [{ name: "Programs and scripts", extensions: ["exe", "bat", "cmd", "ps1", "lnk", "url"] }, { name: "All files", extensions: ["*"] }] : [];
    const r = await dialog.showOpenDialog(win!, { title: "Program or script to start", defaultPath: dir, properties: ["openFile"], filters });
    if (r.canceled || !r.filePaths[0]) return null;
    return dir ? relTo(dir, r.filePaths[0]) : r.filePaths[0];
  });

  /** Picks Hue Sync's program when it isn't where the installer usually puts it. */
  ipcMain.handle("gm:pickHueSync", async (e) => {
    fromServer(e);
    const r = await dialog.showOpenDialog(win!, { title: "Where is Hue Sync? (HueSync.exe)", defaultPath: hueSyncExe() || undefined, properties: ["openFile"], filters: [{ name: "Programs", extensions: ["exe"] }] });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  });

  ipcMain.handle("gm:suspend", async (e, gameId?: string) => {
    fromServer(e);
    return toggleSuspend(typeof gameId === "string" ? gameId : undefined);
  });

  /** Emulated games: restore newer saves, run the emulator, back up what changed. */
  async function playEmulatedGame(gameId: string, dir: string, platform: string) {
    const api = await clientOrOffline();
    const player = currentPlayer();
    const today = await todaysAllowance(api);
    if (today && !today.canPlay) throw new Error(today.reason ?? "No play time left today");
    // Emulators can't be closed from here, so limits only warn.
    let unwatch = () => {};
    let started: (v: { executable: string }) => void = () => {};
    const ready = new Promise<{ executable: string }>((resolve) => (started = resolve));
    const session = playEmulated(api, gameId, dir, platform, {
      toolsDir: toolsDir(),
      sevenZip: await sevenZip(),
      device: os.hostname(),
      onEvent: (ev) => send({ gameId, type: "prepare", message: ev.message }),
      onStarted: (plan) => {
        unwatch = guardPlay(api, gameId, path.basename(plan.rom), today);
        markRunning(gameId, path.basename(plan.rom, path.extname(plan.rom)), "emulated");
        send({ gameId, type: "playing" });
        started({ executable: `${plan.emulator.name}: ${path.basename(plan.rom)}` });
      },
    });
    session.then(
      async (r) => {
        unwatch();
        send({ gameId, type: "stopped", seconds: r.seconds });
        await recordPlay(api, gameId, r.seconds, player);
        if (r.backup) send({ gameId, type: "saves", backupId: r.backup.id, size: r.backup.size });
      },
      (err: Error) => {
        unwatch();
        send({ gameId, type: "error", message: err.message });
      },
    );
    // Errors before the emulator starts (missing BIOS, no emulator yet) go straight back to the page.
    return Promise.race([ready, session.then(() => ({ executable: "" }))]);
  }

  /** Recomps an admin added on the server; none when it can't be reached (set-up ones still play offline). */
  async function addedRecomps(): Promise<RecompInfo[]> {
    try {
      return (await (await client()).recomps()).added;
    } catch {
      return [];
    }
  }

  /** Console games played with a recomp: ROM in place, newer saves in, play, back up what changed. */
  async function playRecompGame(gameId: string, dir: string, recompId: string) {
    const added = await addedRecomps();
    const info = recompInfo(recompId, added) ?? (await readTools(toolsDir())).recomps[recompId]?.info;
    if (!info) throw new Error("Unknown recomp");
    const api = await clientOrOffline();
    const player = currentPlayer();
    const today = await todaysAllowance(api);
    if (today && !today.canPlay) throw new Error(today.reason ?? "No play time left today");
    let unwatch = () => {};
    let started: (v: { executable: string }) => void = () => {};
    const ready = new Promise<{ executable: string }>((resolve) => (started = resolve));
    const session = playRecomp(api, gameId, dir, recompId, {
      added,
      toolsDir: toolsDir(),
      sevenZip: await sevenZip(),
      device: os.hostname(),
      onEvent: (ev) => send({ gameId, type: "prepare", message: ev.message }),
      onStarted: (plan) => {
        unwatch = guardPlay(api, gameId, info.game, today);
        markRunning(gameId, info.game, "emulated");
        send({ gameId, type: "playing" });
        started({ executable: info.name });
      },
    });
    session.then(
      async (r) => {
        unwatch();
        send({ gameId, type: "stopped", seconds: r.seconds });
        await recordPlay(api, gameId, r.seconds, player);
        if (r.backup) send({ gameId, type: "saves", backupId: r.backup.id, size: r.backup.size });
        if (r.problem) send({ gameId, type: "error", message: r.problem });
      },
      (err: Error) => {
        unwatch();
        send({ gameId, type: "error", message: err.message });
      },
    );
    // Errors before it starts (not set up, wrong ROM) go straight back to the page.
    return Promise.race([ready, session.then(() => ({ executable: "" }))]);
  }

  // ---- Arcade: TeknoParrot games -------------------------------------------------

  /** A linked race's settings for the next start of a game, set by the Race linked button. */
  const arcadeLinks = new Map<string, LinkPlan>();

  /**
   * Arcade games: fill in the TeknoParrot profile (game path, the controls for what's plugged in,
   * link settings) and start the game through it, without TeknoParrot's window.
   */
  async function playArcadeGame(gameId: string, dir: string, title: string, executable: string | null, link: LinkPlan | null) {
    const api = await clientOrOffline();
    const player = currentPlayer();
    const today = await todaysAllowance(api);
    if (today && !today.canPlay) throw new Error(today.reason ?? "No play time left today");
    const onEvent = (ev: { message: string }) => send({ gameId, type: "prepare", message: ev.message });
    let plan;
    try {
      plan = await prepareArcade(gameId, dir, title, { toolsDir: toolsDir(), executable, link, onEvent, installTeknoParrot: () => setUpTeknoParrot(onEvent) });
    } catch (err) {
      if (!(err instanceof ArcadeSetupNeeded) || err.need !== "executable") throw err;
      // LootDen couldn't tell which program is the game: ask once, then it's remembered.
      const r = await dialog.showOpenDialog(win!, { title: `Which program starts ${title}?`, defaultPath: dir, properties: ["openFile"], filters: [{ name: "Programs", extensions: ["exe"] }] });
      if (r.canceled) return null;
      plan = await prepareArcade(gameId, dir, title, { toolsDir: toolsDir(), executable: relTo(dir, r.filePaths[0]!), link, onEvent });
    }
    if (plan.gameExe !== executable) await saveExecutable(dir, plan.gameExe);
    if (plan.linkSteps.length) send({ gameId, type: "prepare", message: `Linked race, cabinet ${link?.cabinet} of ${link?.total}: ${plan.linkSteps.join(" ")}` });
    const unwatch = guardPlay(api, gameId, title, today);
    markRunning(gameId, title, "emulated");
    send({ gameId, type: "playing" });
    runTeknoParrot(plan.exe, plan.args).then(
      async (seconds) => {
        unwatch();
        send({ gameId, type: "stopped", seconds });
        await recordPlay(api, gameId, seconds, player);
      },
      (err: Error) => {
        unwatch();
        send({ gameId, type: "error", message: err.message });
      },
    );
    return { executable: `TeknoParrot: ${plan.profile}`, profile: plan.profile, bindings: plan.bindings?.name ?? null, linkFields: plan.linkFields, linkSteps: plan.linkSteps };
  }

  /**
   * Downloads TeknoParrot into the tools folder (or updates LootDen's copy), then installs any of
   * Microsoft's runtimes it needs that this PC is missing. Returns TeknoParrot's folder.
   */
  async function setUpTeknoParrot(onEvent: (ev: { message: string; received?: number; total?: number }) => void) {
    if (process.platform !== "win32") throw new Error("TeknoParrot runs on Windows only");
    const key = "emu:teknoparrot";
    if (running.has(key)) throw new Error("TeknoParrot is already being set up");
    const controller = new AbortController();
    running.set(key, controller);
    let last = 0;
    const emit = (ev: { message: string; received?: number; total?: number }) => {
      const now = Date.now();
      if (ev.total && now - last < 300) return;
      last = now;
      onEvent({ message: ev.total ? `${ev.message} (${Math.floor(((ev.received ?? 0) / ev.total) * 100)}%)` : ev.message });
    };
    try {
      const done = await installTeknoParrot({ toolsDir: toolsDir(), sevenZip: await sevenZip(), signal: controller.signal, onEvent: emit });
      // The runtimes need administrator rights: Windows asks once for all of them.
      await installTeknoParrotPrerequisites({ toolsDir: toolsDir(), signal: controller.signal, onEvent: emit }).catch((err: Error) => emit({ message: `TeknoParrot is set up, but its runtimes weren't installed: ${err.message}` }));
      return done.dir;
    } finally {
      running.delete(key);
    }
  }

  /** The TeknoParrot profile a game uses here: the player's pick, else the one LootDen recognises. */
  async function arcadeProfile(gameId: string) {
    const game = await findInstalled(gameId);
    const state = await readArcadeState(toolsDir());
    const tpDir = await findTeknoParrot(state.tpDir, teknoParrotCandidates(process.env, toolsDir()));
    const profiles = tpDir ? await availableProfiles(tpDir) : [];
    const profile = state.games[gameId]?.profile ?? arcadeProfileFor(game.dir, game.title, tpDir ? profiles : undefined);
    return { game, state, tpDir, profiles, profile };
  }

  // Everything the Arcade panels show: TeknoParrot here, the game's profile, controller setups and what's plugged in.
  ipcMain.handle("gm:arcade", async (e, gameId?: string) => {
    fromServer(e);
    const state = await readArcadeState(toolsDir());
    const tpDir = await findTeknoParrot(state.tpDir, teknoParrotCandidates(process.env, toolsDir()));
    const connected = await connectedInputs();
    const windows = process.platform === "win32";
    const base = {
      supported: windows,
      tpDir,
      /** LootDen's own TeknoParrot's version; null when it uses one the player installed (or none). */
      tpManaged: await managedTeknoParrot(toolsDir(), tpDir),
      tpBusy: running.has("emu:teknoparrot"),
      prerequisites: windows ? await teknoParrotPrerequisites() : [],
      device: os.hostname(),
      address: lanAddress(),
      connected,
    };
    const strip = (b: (typeof state.bindings)[number]) => ({ id: b.id, profile: b.profile, name: b.name, devices: b.devices, inputApi: b.inputApi, savedAt: b.savedAt, lastUsedAt: b.lastUsedAt ?? null, inputs: Object.keys(b.buttons).length });
    if (typeof gameId !== "string" || !gameId) return { ...base, bindings: state.bindings.map(strip) };
    const installed = await findInstalled(gameId).catch(() => null);
    if (!installed) return { ...base, installed: false, bindings: [] };
    const r = await arcadeProfile(gameId);
    const sets = r.profile ? state.bindings.filter((b) => b.profile.toLowerCase() === r.profile!.toLowerCase()) : [];
    const active = r.profile ? pickBindingSet(state.bindings, r.profile, connected, state.games[gameId]?.pinned) : null;
    return {
      ...base,
      installed: true,
      profile: r.profile,
      profilePicked: Boolean(state.games[gameId]?.profile),
      profiles: r.profiles,
      known: r.profile ? (arcadeGame(r.profile) ?? null) : null,
      pinned: state.games[gameId]?.pinned ?? null,
      active: active?.id ?? null,
      executable: installed.executable ?? null,
      bindings: sets.map(strip),
    };
  });

  // Downloads TeknoParrot (or updates LootDen's copy) and its runtimes; progress goes out as "emu:teknoparrot".
  ipcMain.handle("gm:arcade:install", async (e) => {
    fromServer(e);
    const dir = await setUpTeknoParrot((ev) => send({ gameId: "emu:teknoparrot", type: "prepare", message: ev.message }));
    return { dir, version: await managedTeknoParrot(toolsDir(), dir) };
  });

  // Installs whichever of TeknoParrot's Microsoft runtimes are missing (one Windows permission prompt).
  ipcMain.handle("gm:arcade:installRuntimes", async (e) => {
    fromServer(e);
    if (process.platform !== "win32") throw new Error("TeknoParrot runs on Windows only");
    return installTeknoParrotPrerequisites({ toolsDir: toolsDir(), onEvent: (ev) => send({ gameId: "emu:teknoparrot", type: "prepare", message: ev.message }) });
  });

  ipcMain.handle("gm:arcade:locate", async (e) => {
    fromServer(e);
    const r = await dialog.showOpenDialog(win!, { title: "Where is TeknoParrot? (the folder with TeknoParrotUi.exe)", properties: ["openDirectory"] });
    if (r.canceled) return null;
    const dir = r.filePaths[0]!;
    if (!(await isTeknoParrotDir(dir))) throw new Error(`${TEKNOPARROT_EXE} isn't in that folder`);
    const state = await readArcadeState(toolsDir());
    state.tpDir = dir;
    await writeArcadeState(toolsDir(), state);
    return dir;
  });

  ipcMain.handle("gm:arcade:setProfile", async (e, gameId: string, profile: string | null) => {
    fromServer(e);
    const r = await arcadeProfile(String(gameId));
    if (profile && !r.profiles.some((p) => p.toLowerCase() === String(profile).toLowerCase())) throw new Error("TeknoParrot has no such profile");
    const state = await readArcadeState(toolsDir());
    const entry = (state.games[gameId] ??= {});
    if (profile) entry.profile = r.profiles.find((p) => p.toLowerCase() === String(profile).toLowerCase())!;
    else delete entry.profile;
    await writeArcadeState(toolsDir(), state);
    return true;
  });

  ipcMain.handle("gm:arcade:pin", async (e, gameId: string, setId: string | null) => {
    fromServer(e);
    const state = await readArcadeState(toolsDir());
    (state.games[String(gameId)] ??= {}).pinned = typeof setId === "string" && setId ? setId : null;
    await writeArcadeState(toolsDir(), state);
    return true;
  });

  // Opens TeknoParrot's own window to bind controls; when it closes, they're saved for the devices used.
  ipcMain.handle("gm:arcade:setControls", async (e, gameId: string) => {
    fromServer(e);
    const r = await arcadeProfile(String(gameId));
    if (!r.tpDir) throw new Error("Set up TeknoParrot first");
    if (!r.profile) throw new Error("Pick the game's TeknoParrot profile first");
    const set = await setControlsInTeknoParrot(toolsDir(), r.profile);
    return { id: set.id, name: set.name };
  });

  // Saves the controls already in the game's TeknoParrot profile, for the devices they use.
  ipcMain.handle("gm:arcade:capture", async (e, gameId: string, name?: string) => {
    fromServer(e);
    const r = await arcadeProfile(String(gameId));
    if (!r.tpDir) throw new Error("Set up TeknoParrot first");
    if (!r.profile) throw new Error("Pick the game's TeknoParrot profile first");
    const set = await captureBindings(toolsDir(), r.tpDir, r.profile, typeof name === "string" ? name : undefined);
    return { id: set.id, name: set.name };
  });

  ipcMain.handle("gm:arcade:removeBinding", async (e, id: string) => {
    fromServer(e);
    const state = await readArcadeState(toolsDir());
    state.bindings = state.bindings.filter((b) => b.id !== id);
    for (const g of Object.values(state.games)) if (g.pinned === id) g.pinned = null;
    await writeArcadeState(toolsDir(), state);
    return true;
  });

  ipcMain.handle("gm:arcade:renameBinding", async (e, id: string, name: string) => {
    fromServer(e);
    const state = await readArcadeState(toolsDir());
    const set = state.bindings.find((b) => b.id === id);
    if (!set || typeof name !== "string" || !name.trim()) throw new Error("No such controller setup");
    set.name = name.trim().slice(0, 80);
    await writeArcadeState(toolsDir(), state);
    return true;
  });

  // Starts the game for a linked race: this PC's cabinet number and how many are racing.
  ipcMain.handle("gm:arcade:play", async (e, gameId: string, link: { cabinet: number; total: number } | null) => {
    fromServer(e);
    const cabinet = Math.floor(Number(link?.cabinet));
    const total = Math.floor(Number(link?.total));
    if (link && (!(cabinet >= 1) || !(total >= cabinet) || total > 8)) throw new Error("That cabinet number doesn't fit the race");
    if (link) arcadeLinks.set(String(gameId), { cabinet, total, address: lanAddress() });
    try {
      return await play(String(gameId));
    } finally {
      arcadeLinks.delete(String(gameId));
    }
  });

  ipcMain.handle("gm:arcade:openTeknoParrot", async (e) => {
    fromServer(e);
    const tpDir = await findTeknoParrot((await readArcadeState(toolsDir())).tpDir, teknoParrotCandidates(process.env, toolsDir()));
    if (!tpDir) throw new Error("Set up TeknoParrot first");
    void runTeknoParrot(path.join(tpDir, TEKNOPARROT_EXE), []).catch(() => {});
    return true;
  });

  // ---- Recomps ---------------------------------------------------------------------

  ipcMain.handle("gm:recomps", async (e) => {
    fromServer(e);
    return { toolsDir: toolsDir(), recomps: await recompOverview(toolsDir(), await addedRecomps()) };
  });

  ipcMain.handle("gm:recompUpdates", async (e) => {
    fromServer(e);
    return recompUpdates({ toolsDir: toolsDir(), added: await addedRecomps() });
  });

  ipcMain.handle("gm:recompMods", async (e, id: string) => {
    fromServer(e);
    return recompMods(String(id), { toolsDir: toolsDir(), added: await addedRecomps() });
  });

  ipcMain.handle("gm:installRecompMod", async (e, id: string, full: string) => {
    fromServer(e);
    return installRecompMod(String(id), String(full), { toolsDir: toolsDir(), sevenZip: await sevenZip(), added: await addedRecomps() });
  });

  ipcMain.handle("gm:removeRecompMod", async (e, id: string, full: string) => {
    fromServer(e);
    return removeRecompMod(String(id), String(full), { toolsDir: toolsDir(), added: await addedRecomps() });
  });

  ipcMain.handle("gm:gamebananaMods", async (e, id: string, query: string) => {
    fromServer(e);
    return recompGameBanana(String(id), String(query ?? ""), { toolsDir: toolsDir(), added: await addedRecomps() });
  });

  ipcMain.handle("gm:installGamebananaMod", async (e, id: string, modId: number) => {
    fromServer(e);
    return installGameBananaMod(String(id), Number(modId), { toolsDir: toolsDir(), sevenZip: await sevenZip(), added: await addedRecomps() });
  });

  ipcMain.handle("gm:recompLook", async (e, id: string) => {
    fromServer(e);
    return recompLook(String(id), { toolsDir: toolsDir() });
  });

  ipcMain.handle("gm:setRecompLook", async (e, id: string, look: string) => {
    fromServer(e);
    await setRecompLook(String(id), String(look), { toolsDir: toolsDir() });
    return recompLook(String(id), { toolsDir: toolsDir() });
  });

  ipcMain.handle("gm:recompSettings", async (e, id: string) => {
    fromServer(e);
    return recompSettings(String(id), { toolsDir: toolsDir() });
  });

  ipcMain.handle("gm:setRecompSetting", async (e, id: string, settingId: string, choice: number) => {
    fromServer(e);
    if (!Number.isInteger(choice) || choice < 0) throw new Error("Unknown choice");
    return setRecompSetting(String(id), String(settingId), choice, { toolsDir: toolsDir() });
  });

  ipcMain.handle("gm:installRecomp", async (e, id: string) => {
    fromServer(e);
    const key = `recomp:${id}`;
    if (running.has(key)) throw new Error("Already downloading");
    const controller = new AbortController();
    running.set(key, controller);
    let last = 0;
    try {
      const r = await installRecomp(id, {
        added: await addedRecomps(),
        api: await client().catch(() => undefined),
        toolsDir: toolsDir(),
        sevenZip: await sevenZip(),
        signal: controller.signal,
        onEvent: (ev) => {
          const now = Date.now();
          if (ev.total && now - last < 300) return;
          last = now;
          send({ gameId: key, type: "prepare", message: ev.total ? `${ev.message} (${Math.floor(((ev.received ?? 0) / ev.total) * 100)}%)` : ev.message });
        },
      });
      return { version: r.version, updated: r.updated };
    } finally {
      running.delete(key);
    }
  });

  ipcMain.handle("gm:removeRecomp", async (e, id: string) => {
    fromServer(e);
    if (!(await readTools(toolsDir())).recomps[id]) throw new Error("That recomp isn't set up on this PC");
    return removeRecomp(id, toolsDir());
  });

  // ---- Emulators ------------------------------------------------------------------

  ipcMain.handle("gm:emulators", async (e) => {
    fromServer(e);
    return { toolsDir: toolsDir(), emulators: await emulatorOverview(toolsDir()) };
  });

  ipcMain.handle("gm:installEmulator", async (e, id: string) => {
    fromServer(e);
    const key = `emu:${id}`;
    if (running.has(key)) throw new Error("Already downloading");
    const controller = new AbortController();
    running.set(key, controller);
    let last = 0;
    try {
      const done = await installEmulator(id, {
        toolsDir: toolsDir(),
        sevenZip: await sevenZip(),
        signal: controller.signal,
        onEvent: (ev) => {
          const now = Date.now();
          if (ev.total && now - last < 300) return;
          last = now;
          send({ gameId: key, type: "prepare", message: ev.total ? `${ev.message} (${Math.floor(((ev.received ?? 0) / ev.total) * 100)}%)` : ev.message });
        },
      });
      // The server's BIOS files for it go in now, into the folder this copy uses (a Flatpak's
      // differs from an AppImage's). PS3 firmware waits for the button: RPCS3 opens to install it.
      // Switch keys and firmware go straight into Eden's folder.
      send({ gameId: key, type: "prepare", message: "Getting its BIOS files from the server" });
      const bios = await biosFromServer(await client(), toolsDir(), undefined, { only: id, firmware: false, sevenZip: await sevenZip() }).catch(() => null);
      return { ...done, bios };
    } finally {
      running.delete(key);
    }
  });

  ipcMain.handle("gm:addBios", async (e, id: string) => {
    fromServer(e);
    const info = emulatorInfo(id);
    if (!info) throw new Error("Unknown emulator");
    const r = await dialog.showOpenDialog(win!, {
      title: `BIOS or firmware for ${info.name}`,
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "BIOS, keys and firmware", extensions: ["bin", "rom0", "pup", "qcow2", "keys", "zip", "BIN", "PUP"] }, { name: "All files", extensions: ["*"] }],
    });
    if (r.canceled) return [];
    const added: string[] = [];
    for (const f of r.filePaths) added.push((await addBiosFile(toolsDir(), info, f, undefined, await sevenZip())).label);
    return added;
  });

  ipcMain.handle("gm:biosFromServer", async (e) => {
    fromServer(e);
    return biosFromServer(await client(), toolsDir(), undefined, { sevenZip: await sevenZip() });
  });

  ipcMain.handle("gm:openTools", async (e) => {
    fromServer(e);
    await shell.openPath(toolsDir());
  });

  ipcMain.handle("gm:backupSaves", async (e, gameId: string) => {
    fromServer(e);
    const game = await findInstalled(gameId);
    const r = await syncSaves(await client(), gameId, game.dir);
    if (!r) throw new Error("No save location is set for this game yet");
    return r;
  });

  ipcMain.handle("gm:restoreSaves", async (e, gameId: string, saveId: number) => {
    fromServer(e);
    const game = await findInstalled(gameId);
    const api = await client();
    const detail = await api.getGame(gameId);
    if (!detail.savePath) throw new Error("No save location is set for this game yet");
    const dir = await expandSavePath(detail.savePath, game.dir);
    const { response } = await dialog.showMessageBox(win!, {
      type: "question",
      buttons: ["Restore", "Cancel"],
      defaultId: 0,
      cancelId: 1,
      message: `Replace the saves in ${dir}?`,
      detail: "Your current saves are kept beside it in a .gm-backup folder.",
    });
    if (response !== 0) return null;
    return restoreSaves(api, await sevenZip(), gameId, saveId, dir);
  });

  // ---- Disc and installer games: install once here, upload the installed folder -------

  /**
   * Zipping and uploading an installed game. Each step goes to the game's page (a status line
   * and bar) and onto the activity board, so it also shows on every other page and in
   * Downloads, and is there again when you come back to the game's page. Call end() when done.
   */
  const prepareJob = (gameId: string, title: string, cancellable = true) => {
    const id = `upload:${gameId}`;
    activity.start(id, { kind: "upload", title, gameId, gameTitle: title, message: "Starting…", cancellable });
    let last = 0;
    let lastStep = "";
    const show = (message: string, done: number | null, total: number | null, extra: { files?: number; totalFiles?: number } = {}) => {
      const now = Date.now();
      // Counting steps are paced; a new step, or the end of one, always goes through.
      const stepKey = message.split(":")[0]!;
      if (done !== null && total && done < total && stepKey === lastStep && now - last < 500) return;
      last = now;
      lastStep = stepKey;
      activity.update(id, { message, received: done, total });
      const job = activity.get(id);
      const line = done !== null && total ? progressLine(message, { done, total, rate: job?.rate, etaSeconds: job?.etaSeconds, ...extra }) : message;
      activity.update(id, { message: line });
      send({ gameId, type: "prepare", message: line, received: done ?? undefined, total: total ?? undefined });
    };
    const onStep = (st: PrepareStep) => {
      if (st.step === "download") {
        if (st.event.type === "download") show(`Downloading ${st.event.file}`, st.event.received, Math.max(st.event.total, 1));
        else if (st.event.type === "extract") show(`Unpacking ${st.event.archive}`, null, null);
      } else if (st.step === "unpack-disc") show(`Unpacking ${st.file}`, null, null);
      else if (st.step === "install") {
        show("Running the installer. Finish it, then come back here.", null, null);
        activity.update(id, { cancellable: false });
      } else if (st.step === "zip") {
        activity.update(id, { cancellable });
        if (st.total === undefined) show("Zipping the installed game (counting its files)", null, null);
        else show("Zipping the installed game", st.done ?? 0, Math.max(st.total, 1), { files: st.files, totalFiles: st.totalFiles });
      } else if (st.step === "upload") show("Uploading to the server", st.sent ?? 0, Math.max(st.bytes, 1));
    };
    return { onStep, end: () => activity.end(id) };
  };

  /** Full 7-Zip (reads ISOs) when installed, else the bundled 7za. */
  const prepSevenZip = async () => (await findSevenZip("").catch(() => null)) ?? (await sevenZip());

  ipcMain.handle("gm:prepare", async (e, gameId: string) => {
    fromServer(e);
    if (process.platform !== "win32") throw new Error("Running installers needs the Windows app. On Linux, install it with Wine yourself, then use Upload an installed folder.");
    if (running.has(gameId)) throw new Error("Already working on this game");
    const controller = new AbortController();
    running.set(gameId, controller);
    const workDir = path.join(settings.get().installDir, `.prepare-${gameId}`);
    let job: ReturnType<typeof prepareJob> | null = null;
    try {
      const api = await client();
      job = prepareJob(gameId, (await api.getGame(gameId).catch(() => null))?.title ?? "Installed game");
      const game = await prepareGame(api, gameId, {
        workDir,
        sevenZip: await prepSevenZip(),
        signal: controller.signal,
        onStep: job.onStep,
        runInstaller: (setup, target, args) => runElevated(setup, args),
        confirmInstalled: (suggested) => askInstalledFolder(suggested, "Upload this folder"),
      });
      send({ gameId, type: "prepare", message: game ? "Uploaded. Everyone now gets the installed version." : "Cancelled", done: true, newId: game?.id });
      return game;
    } catch (err) {
      send({ gameId, type: "prepare", message: (err as Error).message, done: true, error: true });
      throw err;
    } finally {
      job?.end();
      running.delete(gameId);
    }
  });

  ipcMain.handle("gm:uploadFolder", async (e, gameId: string) => {
    fromServer(e);
    if (running.has(gameId)) throw new Error("Already working on this game");
    const r = await dialog.showOpenDialog(win!, { title: "Folder with the installed game", properties: ["openDirectory"] });
    if (r.canceled) return null;
    const workDir = path.join(settings.get().installDir, `.prepare-${gameId}`);
    const controller = new AbortController();
    running.set(gameId, controller);
    let job: ReturnType<typeof prepareJob> | null = null;
    try {
      const api = await client();
      job = prepareJob(gameId, (await api.getGame(gameId).catch(() => null))?.title ?? path.basename(r.filePaths[0]!));
      const game = await uploadInstalledFolder(api, gameId, r.filePaths[0]!, { workDir, sevenZip: await prepSevenZip(), signal: controller.signal, onStep: job.onStep });
      send({ gameId, type: "prepare", message: "Uploaded. Everyone now gets the installed version.", done: true, newId: game.id });
      return game;
    } catch (err) {
      send({ gameId, type: "prepare", message: (err as Error).message, done: true, error: true });
      throw err;
    } finally {
      job?.end();
      running.delete(gameId);
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  /**
   * A downloaded installer: run it once on this PC, installing into a folder inside the game's
   * folder, then remember where the game went so Play starts it.
   */
  ipcMain.handle("gm:runSetup", async (e, gameId: string) => {
    fromServer(e);
    if (process.platform !== "win32") throw new Error("Running installers needs the Windows app. On Linux, run it with Wine yourself from Open folder.");
    if (running.has(gameId)) throw new Error("Already working on this game");
    const game = await findInstalled(gameId);
    running.set(gameId, new AbortController());
    const step = (message: string, extra: object = {}) => send({ gameId, type: "prepare", message, ...extra });
    try {
      const target = path.join(game.dir, "Installed");
      const how = await runLocalSetup(game.dir, target, { sevenZip: await prepSevenZip(), runInstaller: (setup, _target, args) => runElevated(setup, args), onStep: step });
      const folder = how === "copied" ? target : await askInstalledFolder(target, "Use this folder");
      if (!folder || !existsSync(folder) || !(await readdir(folder)).length) {
        step(folder ? `${folder} is empty; the installer didn't finish` : "Cancelled", { done: true, error: !!folder });
        return null;
      }
      let exe = await findExecutable(folder, game.title).then((x) => x && relTo(game.dir, path.join(folder, x)));
      if (!exe) {
        const r = await dialog.showOpenDialog(win!, { title: `Which file starts ${game.title}?`, defaultPath: folder, properties: ["openFile"] });
        if (!r.canceled) exe = relTo(game.dir, r.filePaths[0]!);
      }
      await saveManifest(game.dir, { installedDir: folder, executable: exe ?? undefined, exeStamp: null, setupAt: new Date().toISOString() });
      // The setup files aren't needed to play; offer the space back when the game went inside the folder.
      const rel = path.relative(game.dir, folder);
      if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) {
        const top = rel.split(path.sep)[0]!;
        const leftovers = (await readdir(game.dir)).filter((n) => n !== top && !isManifest(n));
        const { response } = await dialog.showMessageBox(win!, {
          type: "question",
          buttons: ["Delete installer files", "Keep them"],
          defaultId: 0,
          cancelId: 1,
          message: "Delete the installer files?",
          detail: `${game.title} is installed in ${folder}. The ${leftovers.length} installer files beside it aren't needed to play.`,
        });
        if (response === 0) for (const n of leftovers) await rm(path.join(game.dir, n), { recursive: true, force: true });
      }
      step(`Installed in ${folder}. Press Play to start it.`, { done: true });
      return { installedDir: folder, executable: exe };
    } catch (err) {
      step((err as Error).message, { done: true, error: true });
      throw err;
    } finally {
      running.delete(gameId);
    }
  });

  /**
   * The game is already installed (by hand, or before LootDen knew about it): pick its folder and
   * the program that starts it, so Play works without running an installer. Also changes them for
   * a game that is set up already.
   */
  ipcMain.handle("gm:setLocation", async (e, gameId: string) => {
    fromServer(e);
    if (running.has(gameId)) throw new Error("Already working on this game");
    const game = await findInstalled(gameId);
    const start = game.installedDir && existsSync(game.installedDir) ? game.installedDir : game.dir;
    const r = await dialog.showOpenDialog(win!, { title: `Folder ${game.title} is installed in`, defaultPath: start, properties: ["openDirectory"] });
    if (r.canceled) return null;
    const folder = r.filePaths[0]!;
    if (!(await readdir(folder).catch(() => [])).length) throw new Error(`${folder} is empty or missing`);
    const current = game.executable ? (path.isAbsolute(game.executable) ? game.executable : path.join(game.dir, game.executable)) : null;
    const found = await findExecutable(folder, game.title).then((x) => x && path.join(folder, x));
    const suggested = current && existsSync(current) && !path.relative(folder, current).startsWith("..") ? current : found;
    const pick = await dialog.showOpenDialog(win!, {
      title: `Which file starts ${game.title}?`,
      defaultPath: suggested ?? folder,
      properties: ["openFile"],
      filters: process.platform === "win32" ? [{ name: "Programs", extensions: ["exe", "bat", "cmd", "lnk"] }, { name: "All files", extensions: ["*"] }] : [],
    });
    if (pick.canceled) return null;
    const exe = relTo(game.dir, pick.filePaths[0]!);
    await saveManifest(game.dir, { installedDir: folder, executable: exe, exeStamp: null, setupAt: new Date().toISOString() });
    send({ gameId, type: "prepare", message: `Set to ${pick.filePaths[0]}. Press Play to start it.`, done: true });
    return { installedDir: folder, executable: exe };
  });

  /**
   * Applies an update or DLC from the server to its installed game. Files are copied over the
   * game with a backup (undo restores it); a setup program is run against the game's folder.
   * When the versions don't line up, the player decides whether to go ahead.
   */
  ipcMain.handle("gm:applyUpdate", async (e, updateId: string) => {
    fromServer(e);
    if (running.has(updateId)) throw new Error("Already applying this update");
    const api = await client();
    const update = await api.getGame(updateId);
    if (!update.baseGameId) throw new Error(`${update.title}'s game isn't on the server, so there's nothing to apply it to`);
    const game = await findInstalled(update.baseGameId).catch(() => {
      throw new Error(`Install ${update.baseGame?.title ?? "the game"} first`);
    });
    const controller = new AbortController();
    running.set(updateId, controller);
    activity.start(updateId, { kind: update.kind === "dlc" ? "dlc" : "update", title: update.title, gameId: update.baseGameId, gameTitle: game.title });
    const step = (message: string, extra: object = {}) => {
      activity.update(updateId, { message, received: null, total: null });
      send({ gameId: updateId, type: "prepare", message, ...extra });
    };
    let last = 0;
    const sevenZip = await sevenZipPath();
    const options = (force: boolean) => ({
      workDir: path.join(path.dirname(game.dir), `.update-${updateId}`),
      sevenZipPath: sevenZip,
      force,
      signal: controller.signal,
      runInstaller: async (setup: string, target: string, args: string[]) => {
        if (process.platform !== "win32") throw new Error("This update is a setup program, which needs the Windows app. On Linux, run it with Wine yourself.");
        step(`Running ${path.basename(setup)}. Point it at ${target} if it asks where the game is.`);
        await runElevated(setup, args);
      },
      onEvent: (ev: InstallEvent | { type: "apply"; mode: string; target: string }) => {
        if (ev.type === "apply") {
          // Files are being copied in: stopping now would leave the game half updated.
          activity.update(updateId, { cancellable: false });
          return step(ev.mode === "files" ? `Copying the update into ${ev.target}` : "Running the update's setup program");
        }
        if (ev.type === "download") {
          const now = Date.now();
          if (now - last < 250 && ev.received < ev.total) return;
          last = now;
          activity.update(updateId, { message: "Downloading", received: ev.received, total: ev.total });
        }
        if (ev.type === "extract") activity.update(updateId, { message: `Unpacking ${ev.archive}`, received: null, total: null });
        send({ gameId: updateId, ...(ev.type === "start" ? { type: "start", gameDir: ev.gameDir, totalBytes: ev.game.sizeBytes } : ev) });
      },
    });
    try {
      let applied;
      try {
        applied = await applyUpdate(api, updateId, game, options(false));
      } catch (err) {
        if (!(err instanceof UpdateMismatchError)) throw err;
        activity.update(updateId, { message: "Waiting for you to choose whether to apply it anyway" });
        const { response } = await dialog.showMessageBox(win!, {
          type: "warning",
          buttons: ["Apply anyway", "Cancel"],
          defaultId: 1,
          cancelId: 1,
          message: `Apply ${update.title} to ${game.title}?`,
          detail: `${err.message}. Applying an update made for another version can break the game; files it replaces are backed up so you can undo it.`,
        });
        if (response !== 0) {
          step("Cancelled", { done: true });
          return null;
        }
        applied = await applyUpdate(api, updateId, game, options(true));
      }
      step(
        applied.mode === "files"
          ? `Applied: ${applied.replaced} files replaced (backed up), ${applied.added} added${applied.version ? `. ${game.title} is now v${applied.version}` : ""}.`
          : `Done${applied.version ? `. ${game.title} is now recorded as v${applied.version}` : ""}.`,
        { done: true },
      );
      return applied;
    } catch (err) {
      step(controller.signal.aborted ? "Cancelled" : (err as Error).message, { done: true, error: !controller.signal.aborted });
      throw err;
    } finally {
      running.delete(updateId);
      activity.end(updateId);
    }
  });

  /** Updates and DLC being applied on this PC now, so any page can show them. */
  ipcMain.handle("gm:activity", (e) => {
    fromServer(e);
    return activity.list();
  });

  ipcMain.handle("gm:undoUpdate", async (e, updateId: string) => {
    fromServer(e);
    const game = (await listInstalled(await searchDirs())).find((g) => g.updates?.some((u) => u.id === updateId));
    if (!game) throw new Error("That update isn't applied on this computer");
    const record = game.updates!.find((u) => u.id === updateId)!;
    const { response } = await dialog.showMessageBox(win!, {
      type: "question",
      buttons: ["Undo update", "Cancel"],
      defaultId: 0,
      cancelId: 1,
      message: `Undo ${record.title}?`,
      detail: `The ${record.replaced} files it replaced in ${game.title} are put back and the ${record.added} it added are removed.`,
    });
    if (response !== 0) return null;
    return undoUpdate(game, updateId);
  });

  /** Admin: zip the game the installer put on this PC and upload it in place of the installer. */
  ipcMain.handle("gm:uploadInstalled", async (e, gameId: string) => {
    fromServer(e);
    const local = await findInstalled(gameId);
    if (!local.installedDir) throw new Error("Run the installer first");
    if (running.has(gameId)) throw new Error("Already working on this game");
    const controller = new AbortController();
    running.set(gameId, controller);
    const workDir = path.join(path.dirname(local.dir), `.prepare-${gameId}`);
    const job = prepareJob(gameId, local.title);
    try {
      const game = await uploadInstalledFolder(await client(), gameId, local.installedDir, { workDir, sevenZip: await prepSevenZip(), signal: controller.signal, onStep: job.onStep });
      // The server game has a new id now; keep this PC's copy linked to it.
      await saveManifest(local.dir, { gameId: game.id, title: game.title, source: game.source, needsSetup: null });
      send({ gameId, type: "prepare", message: "Uploaded. Everyone now gets the installed version.", done: true, newId: game.id });
      return game;
    } catch (err) {
      send({ gameId, type: "prepare", message: (err as Error).message, done: true, error: true });
      throw err;
    } finally {
      job.end();
      running.delete(gameId);
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  /**
   * An admin asked for this PC's copy as the new library copy (it's newer than the server's):
   * zip it, upload it with the request's ticket, then link this copy to the new library entry.
   */
  refreshRemote = async (cmd) => {
    const api = await client();
    const fail = (message: string) => {
      playNotice(cmd.gameId, `Couldn't upload ${cmd.title}`, message);
      void api.failRefresh(cmd.ticket, message).catch(() => {});
    };
    if (nowRunning.has(cmd.gameId)) return fail(`${cmd.title} is being played on this PC. Ask again once it's closed.`);
    if (running.has(cmd.gameId)) return fail(`This PC is already working on ${cmd.title}.`);
    const local = (await listInstalled(await searchDirs())).find((g) => g.gameId === cmd.gameId);
    if (!local) return fail(`${cmd.title} isn't installed on this PC any more.`);
    const controller = new AbortController();
    running.set(cmd.gameId, controller);
    const workDir = path.join(path.dirname(local.dir), `.refresh-${cmd.gameId}`);
    const job = prepareJob(cmd.gameId, cmd.title);
    playNotice(cmd.gameId, `Uploading ${cmd.title} to the library`, `${cmd.from} asked for this PC's copy (v${cmd.version}). It's zipped and uploaded in the background.`);
    try {
      const game = await uploadInstalledFolder(api, cmd.gameId, local.installedDir ?? local.dir, { workDir, sevenZip: await prepSevenZip(), version: cmd.version, ticket: cmd.ticket, signal: controller.signal, onStep: job.onStep });
      // The library entry has a new id now; this copy is it, at the version that was uploaded.
      await saveManifest(local.dir, { gameId: game.id, title: game.title, source: game.source, needsSetup: null, version: cmd.version, versionSetBy: versionTag("update"), exeStamp: await exeStampOf(local) });
      copiesCache = null;
      send({ gameId: cmd.gameId, type: "prepare", message: "Uploaded. The library copy is now this PC's.", done: true, newId: game.id });
      playNotice(game.id, `${cmd.title} is in the library`, `Everyone now gets v${cmd.version}.`);
    } catch (err) {
      send({ gameId: cmd.gameId, type: "prepare", message: (err as Error).message, done: true, error: true });
      fail((err as Error).message);
    } finally {
      job.end();
      running.delete(cmd.gameId);
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  };

  /**
   * An admin asked for the DLC this PC installed outside LootDen (the store's own DLC installer
   * for a DRM-free game): zip the files it added to the game and upload them as a DLC package,
   * so the other PCs can add it.
   */
  shareDlcRemote = async (cmd) => {
    const api = await client();
    const fail = (message: string) => {
      playNotice(cmd.gameId, `Couldn't share ${cmd.title}'s DLC`, message);
      void api.failDlcShare(cmd.ticket, message).catch(() => {});
    };
    if (nowRunning.has(cmd.gameId)) return fail(`${cmd.title} is being played on this PC. Ask again once it's closed.`);
    if (running.has(cmd.gameId)) return fail(`This PC is already working on ${cmd.title}.`);
    const local = (await listInstalled(await searchDirs())).find((g) => g.gameId === cmd.gameId);
    if (!local) return fail(`${cmd.title} isn't installed on this PC any more.`);
    const controller = new AbortController();
    running.set(cmd.gameId, controller);
    const workDir = path.join(path.dirname(local.dir), `.dlc-${cmd.gameId}`);
    const id = `share-dlc:${cmd.gameId}`;
    activity.start(id, { kind: "upload", title: `${cmd.title} DLC`, gameId: cmd.gameId, gameTitle: cmd.title, message: "Finding the DLC's files" });
    playNotice(cmd.gameId, `Sharing ${cmd.title}'s DLC`, `${cmd.from} asked for ${cmd.names.join(", ")}. It's zipped and uploaded in the background.`);
    try {
      const pkg = await shareDlc(api, local, {
        workDir,
        sevenZip: await prepSevenZip(),
        ticket: cmd.ticket,
        names: cmd.names,
        signal: controller.signal,
        onStep: (message, sent, total) => activity.update(id, { message, received: sent ?? null, total: total ?? null }),
      });
      copiesCache = null;
      send({ gameId: cmd.gameId, type: "prepare", message: `Shared ${pkg.title}. The other PCs can add it now.`, done: true });
      playNotice(cmd.gameId, `${cmd.title}'s DLC is on the server`, "The other PCs with the game will add it.");
    } catch (err) {
      fail((err as Error).message);
    } finally {
      activity.end(id);
      running.delete(cmd.gameId);
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  };

  /**
   * Adds DLC that another PC shared to the games installed here, unless this PC is set not to.
   * Only file packages: a DLC setup program needs someone at the PC, so it waits for Add to
   * game. Games being played or worked on are left until next time.
   */
  let dlcCheckedAt = 0;
  let addingDlc = false;
  autoAddDlc = async () => {
    if (settings.get().autoAddDlc === false || addingDlc || Date.now() - dlcCheckedAt < 30 * 60_000) return;
    addingDlc = true;
    dlcCheckedAt = Date.now();
    try {
      const api = await client();
      const sevenZip = await sevenZipPath();
      for (const game of await listInstalled(await searchDirs())) {
        if (game.platform !== "pc" || game.needsSetup || nowRunning.has(game.gameId) || running.has(game.gameId)) continue;
        const server = await api.getGame(game.gameId).catch(() => null);
        if (!server) continue;
        for (const pkg of await dlcToAdd(game, server)) {
          if (running.has(pkg.id)) continue;
          const controller = new AbortController();
          running.set(pkg.id, controller);
          activity.start(pkg.id, { kind: "dlc", title: pkg.title, gameId: game.gameId, gameTitle: game.title, message: "Adding DLC shared from another PC" });
          try {
            const fresh = (await listInstalled(await searchDirs())).find((g) => g.gameId === game.gameId) ?? game;
            await applyUpdate(api, pkg.id, fresh, {
              workDir: path.join(path.dirname(game.dir), `.update-${pkg.id}`),
              sevenZipPath: sevenZip,
              signal: controller.signal,
              runInstaller: async () => {
                throw new Error("setup program");
              },
            });
            copiesCache = null;
            playNotice(game.gameId, `Added ${pkg.title}`, `Shared from another PC in the house. It's in ${game.title} now.`);
          } catch (err) {
            if (!/setup program/.test((err as Error).message)) send({ gameId: pkg.id, type: "warning", message: `Couldn't add ${pkg.title}: ${(err as Error).message}` });
          } finally {
            running.delete(pkg.id);
            activity.end(pkg.id);
          }
        }
      }
    } finally {
      addingDlc = false;
    }
  };

  ipcMain.handle("gm:uninstall", async (e, gameId: string) => {
    fromServer(e);
    const game = await findInstalled(gameId);
    const { response } = await dialog.showMessageBox(win!, {
      type: "warning",
      buttons: ["Delete", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      message: `Delete ${game.title}?`,
      detail:
        `This removes ${game.dir} and everything in it, including saves stored there.` +
        (game.installedDir && path.relative(game.dir, game.installedDir).startsWith("..") ? `\n\nThe game the installer put in ${game.installedDir} stays; remove it with Windows' Apps settings.` : ""),
    });
    if (response !== 0) return false;
    // Deleting a big game takes a while: count it down on the page and the activity board.
    const id = `uninstall:${gameId}`;
    activity.start(id, { kind: "uninstall", title: game.title, gameId, gameTitle: game.title, message: "Counting files", cancellable: false });
    let last = 0;
    try {
      await uninstallGame(game.dir, (p) => {
        if (Date.now() - last < 300 && p.files < p.totalFiles) return;
        last = Date.now();
        activity.update(id, { received: p.done, total: p.total });
        const job = activity.get(id);
        const message = progressLine("Deleting", { ...p, rate: job?.rate, etaSeconds: job?.etaSeconds });
        activity.update(id, { message });
        send({ gameId, type: "prepare", message, received: p.done, total: p.total });
      });
      send({ gameId, type: "prepare", message: `Deleted ${game.title}`, done: true });
    } catch (err) {
      send({ gameId, type: "prepare", message: (err as Error).message, done: true, error: true });
      throw err;
    } finally {
      activity.end(id);
    }
    // Offline, or a game the server no longer has: the files are gone either way.
    await (await clientOrOffline()).reportActivity({ gameId, device: os.hostname(), event: "uninstalled" }).catch(() => false);
    return true;
  });

  // ---- Library add-ons: games from other stores ------------------------------------

  /** Store games installed on this PC, found by each add-on's scanner. */
  /**
   * Steam Workshop items for an installed game: the ones LootDen put in its mods folder, and
   * downloading one with SteamCMD (fetched from Valve on first use) to copy in. The app id and
   * mods folder come from the server, never the page.
   */
  const workshopFor = async (gameId: string) => {
    const game = await findInstalled(gameId);
    const w = await (await client()).json<{ appId: string | null; modsPath: string }>(`/api/games/${encodeURIComponent(gameId)}/workshop`);
    return { gameDir: game.installedDir ?? game.dir, w };
  };
  ipcMain.handle("gm:workshop:list", async (e, gameId: string) => {
    fromServer(e);
    const game = (await listInstalled(await searchDirs())).find((g) => g.gameId === gameId);
    if (!game) return [];
    const w = await (await client()).json<{ appId: string | null; modsPath: string }>(`/api/games/${encodeURIComponent(gameId)}/workshop`).catch(() => null);
    return w?.modsPath ? listWorkshopItems(game.installedDir ?? game.dir, w.modsPath) : [];
  });
  ipcMain.handle("gm:workshop:install", async (e, gameId: string, itemId: string, title: string) => {
    fromServer(e);
    const { gameDir, w } = await workshopFor(gameId);
    if (!w.appId) throw new Error("This game has no Steam app id set");
    if (!w.modsPath) throw new Error("Set this game's mods folder first");
    const progress = (line: string) => send({ gameId, type: "workshop", itemId, line: line.slice(0, 200) });
    const steamcmd = await ensureSteamCmd(path.join(toolsDir(), "steamcmd"), { sevenZip: await sevenZip().catch(() => null), fetchImpl: (u, i) => net.fetch(String(u), i) });
    const work = path.join(app.getPath("userData"), "workshop");
    const content = await downloadWorkshopItem(steamcmd, work, w.appId, itemId, progress);
    const item = await installWorkshopItem(content, gameDir, w.modsPath, { id: itemId, title: String(title || itemId) });
    await rm(content, { recursive: true, force: true }).catch(() => {});
    return item;
  });
  ipcMain.handle("gm:workshop:remove", async (e, gameId: string, itemId: string) => {
    fromServer(e);
    const { gameDir, w } = await workshopFor(gameId);
    await removeWorkshopItem(gameDir, w.modsPath, itemId);
  });
  ipcMain.handle("gm:storeGames", async (e) => {
    fromServer(e);
    // From the cache: only the first look on this PC waits for the launchers to be read.
    const games = await localStoreGames();
    void cacheStoreCovers(games).catch(() => {});
    return games;
  });
  /**
   * This PC's scanner settings: which launchers to look in, and folders picked to look in too.
   * The page can switch launchers and drop folders; a new folder only comes from the folder picker.
   */
  const storeScanView = () => {
    const s = settings.get().storeScan;
    return { stores: STORE_SCANNERS.filter((x) => x.platforms.includes(process.platform)).map((x) => ({ id: x.addon, name: x.name, enabled: !s.disabled.includes(x.addon) })), folders: s.folders };
  };
  /**
   * Uninstalls a game another launcher installed on this PC. LootDen asks first, then hands the
   * job to the launcher (Steam, Ubisoft Connect, Epic's library), Windows (Xbox app games) or the
   * uninstaller the game registered with Windows, and rescans until the game is gone so pages
   * drop it. The game is looked up on this PC by its store and id: the page never names a program.
   */
  ipcMain.handle("gm:uninstallStore", async (e, addon: unknown, externalId: unknown) => {
    fromServer(e);
    if (typeof addon !== "string" || typeof externalId !== "string") throw new Error("No such game");
    const find = (l: LocalStoreGame[]) => l.find((g) => g.addon === addon && g.externalId === externalId);
    const game = find(await storeGamesForPresence()) ?? find(await rescanStoreGames().catch(() => [] as LocalStoreGame[]));
    if (!game) throw new Error("That game isn't installed on this PC any more");
    if (playing.has(storePlayId(addon, externalId))) throw new Error("Close the game before uninstalling it");
    const store = game.store ?? addon;
    const plan = await planStoreUninstall(game);
    if (!plan) throw new Error(`LootDen can't uninstall this one for you: uninstall it from ${store}`);
    const { response } = await dialog.showMessageBox(win!, {
      type: "warning",
      buttons: ["Uninstall", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      message: `Uninstall ${game.title}?`,
      detail: `${plan.how}\n\nIt's installed in ${game.installDir}. Saves kept in the game's folder go with it.`,
    });
    if (response !== 0) return false;
    if (plan.kind === "link") await shell.openExternal(plan.url);
    else if (plan.kind === "program") await powershell(START_UNINSTALLER_PS, { LOOTDEN_EXE: plan.exe, LOOTDEN_ARGS: plan.args }, 60_000);
    else {
      const id = `uninstall:store:${addon}:${externalId}`;
      activity.start(id, { kind: "uninstall", title: game.title, gameTitle: game.title, message: "Uninstalling", cancellable: false });
      try {
        await powershell(REMOVE_PACKAGE_PS, { LOOTDEN_DIR: game.installDir }, 60 * 60_000);
      } catch (err) {
        // No package in that folder (or Windows refused): Settings' Installed apps can still remove it.
        if ((err as { code?: unknown }).code !== 3) console.warn("Removing the Xbox package failed:", (err as Error).message);
        await shell.openExternal("ms-settings:appsfeatures");
        return true;
      } finally {
        activity.end(id);
      }
    }
    watchStoreUninstall(addon, externalId);
    return true;
  });
  ipcMain.handle("gm:storeScan", (e, patch?: { disabled?: unknown; folders?: unknown }) => {
    fromServer(e);
    if (patch) {
      const cur = settings.get().storeScan;
      const known = new Set(STORE_SCANNERS.map((x) => x.addon));
      const disabled = Array.isArray(patch.disabled) ? patch.disabled.filter((d): d is string => typeof d === "string" && known.has(d)) : cur.disabled;
      const folders = Array.isArray(patch.folders) ? cur.folders.filter((f) => (patch.folders as unknown[]).includes(f)) : cur.folders;
      settings.update({ storeScan: { disabled: [...new Set(disabled)], folders } });
      void rescanStoreGames().catch(() => {});
    }
    return storeScanView();
  });
  ipcMain.handle("gm:addStoreFolder", async (e) => {
    fromServer(e);
    const r = await dialog.showOpenDialog(win!, { title: "Look for store games in", properties: ["openDirectory"] });
    const dir = r.canceled ? null : r.filePaths[0];
    if (dir) {
      const cur = settings.get().storeScan;
      if (!cur.folders.includes(dir)) {
        settings.update({ storeScan: { ...cur, folders: [...cur.folders, dir] } });
        void rescanStoreGames().catch(() => {});
      }
    }
    return storeScanView();
  });
  ipcMain.handle("gm:streaming", async (e) => {
    fromServer(e);
    return streamingStatus();
  });

  // ---- Xbox remote play ----------------------------------------------------------------

  /** Greenlight on this PC: LootDen's own copy, a Flatpak, or one the person installed. */
  ipcMain.handle("gm:greenlight", async (e) => {
    fromServer(e);
    return greenlightState({ toolsDir: toolsDir() });
  });

  /** Downloads Greenlight, or updates LootDen's copy; progress goes out as "tool:greenlight". */
  ipcMain.handle("gm:greenlight:install", async (e) => {
    fromServer(e);
    const key = "tool:greenlight";
    if (running.has(key)) throw new Error("Greenlight is already being set up");
    const controller = new AbortController();
    running.set(key, controller);
    let last = 0;
    try {
      await installGreenlight({
        toolsDir: toolsDir(),
        sevenZip: await sevenZip(),
        signal: controller.signal,
        onEvent: (ev) => {
          const now = Date.now();
          if (ev.total && now - last < 300) return;
          last = now;
          send({ gameId: key, type: "prepare", message: ev.total ? `${ev.message} (${Math.floor(((ev.received ?? 0) / ev.total) * 100)}%)` : ev.message });
        },
      });
    } finally {
      running.delete(key);
    }
    return greenlightState({ toolsDir: toolsDir() });
  });

  ipcMain.handle("gm:greenlight:remove", async (e) => {
    fromServer(e);
    await removeGreenlight(toolsDir());
    return greenlightState({ toolsDir: toolsDir() });
  });

  /**
   * Starts remote play from the person's own Xbox: in LootDen's own player once a Microsoft
   * account is signed in here (or when asked for), in Greenlight when asked for, else on Xbox's
   * own page in the built-in browser, full screen.
   */
  ipcMain.handle("gm:remotePlay", async (e, opts?: { consoleId?: string | null; app?: string }) => {
    fromServer(e);
    const consoleId = typeof opts?.consoleId === "string" && isXboxConsoleId(opts.consoleId) ? opts.consoleId : null;
    if (opts?.app === "player" || (opts?.app !== "browser" && opts?.app !== "greenlight" && xbox.live.signedIn)) {
      const o = opts as { productId?: unknown; title?: unknown };
      await xbox.play({ consoleId, productId: typeof o.productId === "string" ? o.productId.replace(/[^A-Z0-9]/gi, "").slice(0, 32) : null, title: typeof o.title === "string" ? o.title.slice(0, 200) : null });
      return { app: "player" as const };
    }
    if (opts?.app === "greenlight") {
      const state = await greenlightState({ toolsDir: toolsDir() });
      if (!state.exe) throw new Error("Greenlight isn't set up on this PC yet. Set it up under Profile, This computer");
      const { cmd, args } = greenlightCommand(state.exe, consoleId);
      const child = spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: false });
      child.on("error", () => {});
      child.unref();
      return { app: "greenlight" as const };
    }
    win?.setAlwaysOnTop(false);
    await browser.open(xboxRemotePlayUrl(consoleId), { fullscreen: true });
    return { app: "browser" as const };
  });
  /** Saves Sunshine's web login (checked first) and adds this PC's games to it. */
  ipcMain.handle("gm:linkSunshine", async (e, user: string, pass: string) => {
    fromServer(e);
    if (typeof user !== "string" || typeof pass !== "string" || !user.trim() || !pass) throw new Error("Type Sunshine's username and password");
    const sealed = safeStorage.isEncryptionAvailable();
    const prev = settings.get().sunshine;
    settings.update({ sunshine: { user: user.trim(), pass: sealed ? safeStorage.encryptString(pass).toString("base64") : pass, sealed, streamGames: prev?.streamGames ?? [] } });
    try {
      return { ...(await streamingStatus()), added: await sunshineSyncNow() };
    } catch (err) {
      settings.update({ sunshine: prev });
      throw err;
    }
  });
  ipcMain.handle("gm:syncSunshine", async (e) => {
    fromServer(e);
    const added = await sunshineSyncNow();
    return { ...(await streamingStatus()), added };
  });
  ipcMain.handle("gm:unlinkSunshine", async (e) => {
    fromServer(e);
    settings.update({ sunshine: undefined });
    scheduleHeartbeat(1000);
    return streamingStatus();
  });
  /** Streams a game from another PC with Moonlight. */
  ipcMain.handle("gm:streamGame", async (e, host: string, title: string) => {
    fromServer(e);
    if (typeof host !== "string" || typeof title !== "string") throw new Error("Pick a PC to stream from");
    await streamWithMoonlight(host, title);
  });

  /** Starts (or installs) a store game through its launcher. Only store launcher links open. */
  // ---- The Library's Apps: game launchers found here, and programs added by hand ----------

  /** Found launchers, looked for again at most once a minute. */
  let launchersSeen: { at: number; list: Promise<FoundLauncher[]> } | null = null;
  const foundLaunchers = (fresh = false) => {
    if (fresh || !launchersSeen || Date.now() - launchersSeen.at > 60_000) launchersSeen = { at: Date.now(), list: probeThisPc().then(findLaunchers).catch(() => []) };
    return launchersSeen.list;
  };
  const appIcons = new Map<string, string | null>();
  const iconOf = async (file: string | null): Promise<string | null> => {
    if (!file) return null;
    if (!appIcons.has(file)) {
      const icon = await app.getFileIcon(file, { size: "large" }).then((i) => (i.isEmpty() ? null : i.toDataURL()), () => null);
      appIcons.set(file, icon);
    }
    return appIcons.get(file) ?? null;
  };
  const appSettings = () => {
    const a = settings.get().apps;
    return {
      custom: cleanCustomApps(a?.custom),
      hidden: Array.isArray(a?.hidden) ? a.hidden.filter((h): h is string => typeof h === "string") : [],
      pictures: cleanAppPictures(a?.pictures),
    };
  };
  /** Pictures picked for apps are copied here, so moving or deleting the original doesn't lose them. */
  const appPicturesDir = () => path.join(app.getPath("userData"), "AppPictures");
  const appPictures = new Map<string, string | null>();
  const pictureOf = async (name: string | undefined): Promise<string | null> => {
    if (!name) return null;
    if (!appPictures.has(name)) {
      const data = await readFile(path.join(appPicturesDir(), name)).catch(() => null);
      appPictures.set(name, data ? `data:${appPictureMime(name)};base64,${data.toString("base64")}` : null);
    }
    return appPictures.get(name) ?? null;
  };
  /** An app's picture: the one picked for it, else its program's icon. */
  const appPicture = async (id: string, file: string | null, pictures: Record<string, string>) => {
    const picked = await pictureOf(pictures[id]);
    return picked ? { icon: picked, customPicture: true } : { icon: await iconOf(file), customPicture: false };
  };
  const dropAppPicture = async (name: string | undefined) => {
    if (!name) return;
    appPictures.delete(name);
    await rm(path.join(appPicturesDir(), name), { force: true }).catch(() => {});
  };
  const appsView = async (fresh = false) => {
    const { custom, hidden, pictures } = appSettings();
    const launchers = await foundLaunchers(fresh);
    return [
      ...(await Promise.all(
        launchers.map(async (l) => ({ id: `launcher:${l.id}`, name: l.name, kind: "launcher" as const, ...(await appPicture(`launcher:${l.id}`, l.exe, pictures)), hidden: hidden.includes(`launcher:${l.id}`) })),
      )),
      ...(await Promise.all(
        custom.map(async (c) => ({ id: c.id, name: c.name, kind: "custom" as const, path: c.path, ...(await appPicture(c.id, c.path, pictures)), missing: !existsSync(c.path), hidden: hidden.includes(c.id) })),
      )),
    ];
  };
  const saveApps = (patch: Partial<ReturnType<typeof appSettings>>) => settings.update({ apps: { ...appSettings(), ...patch } });
  const startDetached = (cmd: string, args: string[], cwd?: string) =>
    new Promise<void>((resolve, reject) => {
      const child = spawn(cmd, args, { cwd, detached: true, stdio: "ignore", windowsHide: false });
      child.once("error", reject);
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
    });

  ipcMain.handle("gm:apps", async (e, fresh?: boolean) => {
    fromServer(e);
    return appsView(fresh === true);
  });
  /** Adding an app only takes a file picked in the file picker here, never a path from the page. */
  ipcMain.handle("gm:addApp", async (e) => {
    fromServer(e);
    const filters = process.platform === "win32" ? [{ name: "Programs and shortcuts", extensions: ["exe", "lnk", "url", "bat", "cmd"] }, { name: "All files", extensions: ["*"] }] : [];
    const r = await dialog.showOpenDialog(win!, { title: "Add an app to the Library", properties: ["openFile"], filters });
    const file = r.canceled ? null : r.filePaths[0];
    if (file) {
      const { custom } = appSettings();
      if (!custom.some((c) => c.path.toLowerCase() === file.toLowerCase())) saveApps({ custom: [...custom, newCustomApp(file)] });
    }
    return appsView();
  });
  ipcMain.handle("gm:editApp", async (e, id: unknown, patch: { name?: unknown; hidden?: unknown } = {}) => {
    fromServer(e);
    if (typeof id !== "string") throw new Error("No such app");
    const cur = appSettings();
    const name = cleanAppName(patch?.name);
    const custom = name ? cur.custom.map((c) => (c.id === id ? { ...c, name } : c)) : cur.custom;
    const hidden = typeof patch?.hidden === "boolean" ? (patch.hidden ? [...new Set([...cur.hidden, id])] : cur.hidden.filter((h) => h !== id)) : cur.hidden;
    saveApps({ custom, hidden });
    return appsView();
  });
  ipcMain.handle("gm:removeApp", async (e, id: unknown) => {
    fromServer(e);
    const cur = appSettings();
    const pictures = { ...cur.pictures };
    const picture = typeof id === "string" ? pictures[id] : undefined;
    if (typeof id === "string") delete pictures[id];
    saveApps({ custom: cur.custom.filter((c) => c.id !== id), hidden: cur.hidden.filter((h) => h !== id), pictures });
    await dropAppPicture(picture);
    return appsView();
  });
  /** Picks a picture for an app. Like adding an app, the file only comes from the file picker here. */
  ipcMain.handle("gm:setAppPicture", async (e, id: unknown) => {
    fromServer(e);
    if (typeof id !== "string" || !(await appsView()).some((a) => a.id === id)) throw new Error("No such app");
    const r = await dialog.showOpenDialog(win!, {
      title: "Pick a picture for the app",
      properties: ["openFile"],
      filters: [{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "webp", "gif", "bmp", "ico"] }],
    });
    const file = r.canceled ? null : r.filePaths[0];
    if (!file) return appsView();
    if (!appPictureMime(file)) throw new Error("Pick a PNG, JPEG, WebP, GIF, BMP or ICO picture");
    if ((await stat(file)).size > APP_PICTURE_MAX_BYTES) throw new Error("That picture is too big: pick one under 8 MB");
    const name = appPictureName(file);
    await mkdir(appPicturesDir(), { recursive: true });
    await writeFile(path.join(appPicturesDir(), name), await readFile(file));
    const cur = appSettings();
    const old = cur.pictures[id];
    saveApps({ pictures: { ...cur.pictures, [id]: name } });
    await dropAppPicture(old);
    return appsView();
  });
  /** Goes back to the program's own icon. */
  ipcMain.handle("gm:resetAppPicture", async (e, id: unknown) => {
    fromServer(e);
    if (typeof id !== "string") throw new Error("No such app");
    const cur = appSettings();
    const pictures = { ...cur.pictures };
    const old = pictures[id];
    delete pictures[id];
    saveApps({ pictures });
    await dropAppPicture(old);
    return appsView();
  });
  /** Starts an app by its id: the page never names a program to run. */
  ipcMain.handle("gm:launchApp", async (e, id: unknown) => {
    fromServer(e);
    if (typeof id !== "string") throw new Error("No such app");
    if (id.startsWith("launcher:")) {
      const l = (await foundLaunchers()).find((x) => `launcher:${x.id}` === id);
      if (!l) throw new Error("That launcher isn't on this PC any more");
      // Game launchers start games, so they keep to today's play time like games do.
      const today = await todaysAllowance(await clientOrOffline());
      if (today && !today.canPlay) throw new Error(today.reason ?? "No play time left today");
      await startDetached(l.command.cmd, l.command.args, l.exe ? path.dirname(l.exe) : undefined);
      return;
    }
    const c = appSettings().custom.find((x) => x.id === id);
    if (!c) throw new Error("No such app");
    if (!existsSync(c.path)) throw new Error(`${c.name} isn't at ${c.path} any more`);
    const command = customAppCommand(c);
    if (command) return startDetached(command.cmd, command.args, path.dirname(c.path));
    const failed = await shell.openPath(c.path);
    if (failed) throw new Error(failed);
  });

  ipcMain.handle("gm:launchStore", async (e, url: string) => {
    fromServer(e);
    if (typeof url !== "string" || !isStoreLaunchUrl(url)) throw new Error("That isn't a store launcher link");
    const place = robloxPlaceOf(url);
    if (place) return playRoblox(url, place);
    await checkPlayTime(url);
    await openStoreLink(url);
  });

  /**
   * A Roblox game an admin picked: unlike other stores, the Roblox player is one program that
   * runs one game, so LootDen can count its play time and close it when the time is up.
   */
  async function playRoblox(url: string, place: string) {
    const gameId = robloxPlayId(place);
    if (playing.has(gameId) || launching.has(gameId)) throw new Error("Roblox is already starting that game");
    const live = await clientOrOffline();
    const player = currentPlayer();
    const today = await todaysAllowance(live);
    if (today && !today.canPlay) throw new Error(today.reason ?? "No play time left today");
    // A Den Duty time-out can lock Roblox alone.
    if (today?.robloxLock) throw new Error(today.robloxLock);
    // Straight into full screen, like a game started from the couch should.
    await setRobloxFullscreen().catch(() => {});
    await shell.openExternal(url);
    launching.add(gameId);
    const stop = new AbortController();
    let unwatch = () => {};
    void trackRoblox({
      stop: stop.signal,
      onStarted: () => {
        launching.delete(gameId);
        unwatch = guardPlay(live, gameId, "Roblox", today, today?.hardStop ? stop : undefined);
        markRunning(gameId, "Roblox", "roblox", stop);
        send({ gameId, type: "playing" });
      },
    }).then(
      async (seconds) => {
        launching.delete(gameId);
        unwatch();
        if (!playing.has(gameId)) return;
        send({ gameId, type: "stopped", seconds });
        await recordPlay(clientFor(player) ?? (await clientOrOffline()), gameId, seconds, player);
      },
      () => {
        launching.delete(gameId);
        unwatch();
        playing.delete(gameId);
        if (nowRunning.delete(gameId)) scheduleHeartbeat(1000);
      },
    );
  }

  /** A game's screenshots already on this PC (Steam's and Xbox Game Bar's), as thumbnails. */
  ipcMain.handle("gm:localScreenshots", async (e, q: { steamAppId?: unknown; title?: unknown }) => {
    fromServer(e);
    const title = typeof q?.title === "string" ? q.title.slice(0, 200) : "";
    const steamAppId = typeof q?.steamAppId === "string" && /^\d{1,10}$/.test(q.steamAppId) ? q.steamAppId : null;
    const found = (await findLocalScreenshots({ steamAppId, title })).slice(0, 60);
    return found.map((f) => {
      const token = randomBytes(9).toString("hex");
      localShots.set(token, f.path);
      const img = nativeImage.createFromPath(f.path);
      const thumb = img.isEmpty() ? null : img.resize({ width: 360 }).toDataURL();
      return { token, from: f.from, takenAt: f.takenAt, bytes: f.bytes, thumb, name: path.basename(f.path) };
    });
  });

  /** Shares one of those screenshots to the family wall. */
  ipcMain.handle("gm:shareLocalScreenshot", async (e, token: string, gameId?: string | null, title?: string | null) => {
    fromServer(e);
    const file = typeof token === "string" ? localShots.get(token) : undefined;
    if (!file) throw new Error("That screenshot isn't on this PC any more");
    let img = nativeImage.createFromPath(file);
    if (img.isEmpty()) throw new Error("Couldn't read that picture");
    // 4K and up is shrunk to keep the wall quick.
    if (img.getSize().width > 3840) img = img.resize({ width: 3840 });
    await uploadScreenshot(img, typeof gameId === "string" && gameId ? gameId : null, typeof title === "string" ? title.slice(0, 200) : null);
  });

  ipcMain.handle("gm:openLocalScreenshot", async (e, token: string) => {
    fromServer(e);
    const file = typeof token === "string" ? localShots.get(token) : undefined;
    if (file) await shell.openPath(file);
  });

  /** The in-game menu's buttons. */
  ipcMain.handle("gm:overlay", async (e, action: string, gameId?: string) => {
    fromServer(e);
    if (action === "state") return overlayState(overlayOpen);
    if (action === "resume") return closeOverlay(true);
    if (action === "dismiss") return closeOverlay(false);
    if (action === "pause") return toggleSuspend(typeof gameId === "string" ? gameId : undefined);
    if (action === "screenshot") {
      // Out of the way first, so the picture is of the game and not the menu.
      closeOverlay(true);
      await new Promise((r) => setTimeout(r, 600));
      return shareScreenshot();
    }
    if (action === "close" && typeof gameId === "string") {
      closeRunning(gameId);
      return closeOverlay(false);
    }
    if (action === "browser") {
      // The browser opens in its own window, over LootDen.
      win?.setAlwaysOnTop(false);
      return browser.open();
    }
    throw new Error("Unknown in-game menu action");
  });

  /** The built-in web browser, on its start page or a web page. */
  ipcMain.handle("gm:openBrowser", (e, url?: string) => {
    fromServer(e);
    return browser.open(typeof url === "string" && isBrowsable(url) ? url : undefined);
  });

  ipcMain.handle("gm:openFolder", async (e, gameId: string) => {
    fromServer(e);
    await shell.openPath((await findInstalled(gameId)).dir);
  });

  ipcMain.handle("gm:appSettings", (e, patch?: Partial<Pick<DesktopSettings, "closeToTray" | "autoUpdate" | "openAtLogin" | "handheld" | "fullscreen" | "browserLinks" | "splash" | "suspendKey" | "storeSaves" | "overlay" | "autoAddDlc">> & { discordEnabled?: boolean; discordClientId?: string; hueSyncEnabled?: boolean; hueSyncExe?: string }) => {
    fromServer(e);
    if (patch) {
      const clean: Partial<DesktopSettings> = {};
      if (patch.splash && ["off", "handheld", "on"].includes(patch.splash)) clean.splash = patch.splash;
      if (typeof patch.suspendKey === "boolean") clean.suspendKey = patch.suspendKey;
      if (patch.overlay && ["view-menu", "guide", "off"].includes(patch.overlay)) clean.overlay = patch.overlay;
      if (typeof patch.storeSaves === "boolean") clean.storeSaves = patch.storeSaves;
      if (typeof patch.autoAddDlc === "boolean") clean.autoAddDlc = patch.autoAddDlc;
      if (typeof patch.discordEnabled === "boolean" || typeof patch.discordClientId === "string") {
        const was = settings.get().discord ?? { enabled: false, clientId: "" };
        clean.discord = {
          enabled: typeof patch.discordEnabled === "boolean" ? patch.discordEnabled : was.enabled,
          clientId: typeof patch.discordClientId === "string" ? cleanDiscordId(patch.discordClientId) : was.clientId,
        };
        if (typeof patch.discordClientId === "string" && patch.discordClientId.trim() && !clean.discord.clientId) throw new Error("A Discord application id is a long number, from discord.com/developers");
      }
      if (typeof patch.hueSyncEnabled === "boolean" || typeof patch.hueSyncExe === "string") {
        const was = settings.get().hueSync ?? { enabled: false, exe: "" };
        clean.hueSync = {
          enabled: typeof patch.hueSyncEnabled === "boolean" ? patch.hueSyncEnabled : was.enabled,
          exe: typeof patch.hueSyncExe === "string" ? cleanHueSyncPath(patch.hueSyncExe) : was.exe,
        };
        if (typeof patch.hueSyncExe === "string" && patch.hueSyncExe.trim() && !clean.hueSync.exe) throw new Error("Pick HueSync.exe, the Hue Sync program");
      }
      for (const k of ["closeToTray", "autoUpdate", "openAtLogin", "fullscreen"] as const) if (typeof patch[k] === "boolean") clean[k] = patch[k];
      if (patch.handheld && ["auto", "on", "off"].includes(patch.handheld)) clean.handheld = patch.handheld;
      if (patch.browserLinks && ["auto", "on", "off"].includes(patch.browserLinks)) clean.browserLinks = patch.browserLinks;
      const s = settings.update(clean);
      // Ticking the box here also turns the entry back on if it was switched off in Windows.
      if ("openAtLogin" in clean) applyLoginItem(s, s.openAtLogin);
      else if (clean.handheld || "fullscreen" in clean) applyLoginItem(s);
      if ("fullscreen" in clean && win && win.isFullScreen() !== (s.fullscreen || handheldActive(s))) win.setFullScreen(s.fullscreen || handheldActive(s));
      if (clean.handheld) {
        // Turning it off leaves full screen too, unless full screen was chosen on its own.
        if (!handheldActive(s) && win?.isFullScreen() && !s.fullscreen) win.setFullScreen(false);
        applyHandheld();
      }
      if (clean.autoUpdate) void checkForUpdate();
      if (clean.discord) {
        if (!clean.discord.enabled || !clean.discord.clientId) discord.close();
        else updateDiscord();
      }
      if (clean.hueSync) updateHueSync();
      if ("suspendKey" in clean) updateSuspendKey();
      if (clean.overlay) {
        padWatch.stop();
        updatePadWatch();
        updateScreenshotKey(lastPlayingNow.length > 0 || nowRunning.size > 0);
      }
    }
    const s = settings.get();
    return {
      splash: s.splash ?? "handheld",
      suspendKey: !!s.suspendKey,
      overlay: s.overlay ?? "view-menu",
      storeSaves: s.storeSaves !== false,
      autoAddDlc: s.autoAddDlc !== false,
      discordEnabled: !!s.discord?.enabled,
      discordClientId: s.discord?.clientId ?? "",
      ...(process.platform === "win32" ? { hueSyncEnabled: !!s.hueSync?.enabled, hueSyncExe: s.hueSync?.exe ?? "", hueSyncFound: findHueSync() } : {}),
      closeToTray: s.closeToTray,
      autoUpdate: s.autoUpdate,
      openAtLogin: s.openAtLogin,
      loginItemEnabled: loginItemEnabled(),
      fullscreen: s.fullscreen,
      handheld: s.handheld,
      handheldActive: handheldActive(s),
      looksHandheld: looksHandheld(),
      browserLinks: s.browserLinks ?? "auto",
      trayAvailable: !!tray,
      loginItemSupported: process.platform === "win32" || process.platform === "darwin",
    };
  });

  ipcMain.handle("gm:appUpdate", async (e, action: "status" | "check" | "install" = "status") => {
    fromServer(e);
    if (action === "check") await checkForUpdate(true);
    if (action === "install") await installNow();
    const { file: _f, ...shown } = update;
    return { current: app.getVersion(), kind: installKind(), ...shown };
  });

  ipcMain.handle("gm:quit", async (e) => {
    fromServer(e);
    await quitApp();
  });

  ipcMain.handle("gm:changeServer", async (e) => {
    if (!isAppPage(e, OFFLINE_PAGE)) fromServer(e);
    settings.update({ serverUrl: "", apiToken: "", apiTokenUser: undefined, profileTokens: {}, keptAllowance: undefined, saveOwners: {} });
    if (customFrame) win?.setTitleBarOverlay({ color: "#0d0820", symbolColor: "#f3eeff", height: TITLEBAR_HEIGHT });
    await win?.loadFile(SETUP_PAGE);
  });

  // ---- Offline: the server can't be reached --------------------------------------

  /** The server's pages ask for this when their requests stop getting through. */
  ipcMain.handle("gm:goOffline", async (e) => {
    fromServer(e);
    if (await serverUp()) return false;
    showOffline();
    return true;
  });
  ipcMain.handle("gm:offline:library", async (e) => {
    fromLocal(e);
    const covers = await readdir(coversDir()).catch(() => [] as string[]);
    const games = await listInstalled(await searchDirs());
    // Steam, Epic, GOG and the other launchers' games play offline too, through the launcher.
    const stores = await localStoreGames().catch(() => [] as LocalStoreGame[]);
    return {
      server: origin(),
      pendingPlays: settings.get().pendingPlays.length,
      theme: settings.get().offlineTheme ?? null,
      stores: await Promise.all(
        stores
          .filter((g) => g.launchUrl && isStoreLaunchUrl(g.launchUrl))
          .map(async (g) => ({ addon: g.addon, store: g.store ?? g.addon, externalId: g.externalId, title: g.title, launchUrl: g.launchUrl!, cover: await storeCover(g, covers) })),
      ),
      games: await Promise.all(
        games.map(async (g) => ({
          gameId: g.gameId,
          title: g.title,
          platform: g.platform,
          version: g.version ?? null,
          installedAt: g.installedAt,
          needsSetup: g.needsSetup && !g.installedDir ? g.needsSetup : null,
          cover: await cachedCover(g.gameId, covers),
        })),
      ),
    };
  });
  ipcMain.handle("gm:offline:play", async (e, gameId: string) => {
    fromLocal(e);
    return play(gameId);
  });
  /** A store game from the offline page, through its launcher. Only store launcher links open. */
  ipcMain.handle("gm:offline:launchStore", async (e, url: string) => {
    fromLocal(e);
    if (typeof url !== "string" || !isStoreLaunchUrl(url)) throw new Error("That isn't a store launcher link");
    await checkPlayTime(url);
    await openStoreLink(url);
  });
  ipcMain.handle("gm:offline:openFolder", async (e, gameId: string) => {
    fromLocal(e);
    await shell.openPath((await findInstalled(gameId)).dir);
  });
  ipcMain.handle("gm:offline:retry", async (e) => {
    fromLocal(e);
    if (!(await serverUp())) return false;
    await goOnline();
    return true;
  });

  // The page draws the title bar; it asks how, and passes its theme's colours for the buttons.
  ipcMain.handle("gm:frame", () => frameState());
  // The theme's colours, kept for the offline page. Only known keys and #hex values are stored.
  ipcMain.handle("gm:offlineTheme", (e, colors: Record<string, unknown>) => {
    fromServer(e);
    const clean: Record<string, string> = {};
    for (const key of OFFLINE_THEME_KEYS) {
      const v = colors?.[key];
      if (typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v)) clean[key] = v;
    }
    if (!clean.bg || !clean.text) return;
    if (JSON.stringify(clean) !== JSON.stringify(settings.get().offlineTheme)) settings.update({ offlineTheme: clean });
  });
  ipcMain.handle("gm:titleBarColors", (e, color: string, symbolColor: string) => {
    fromServer(e);
    if (!customFrame || !win) return;
    const css = /^#[0-9a-f]{3,8}$/i;
    if (css.test(color) && css.test(symbolColor)) win.setTitleBarOverlay({ color, symbolColor, height: TITLEBAR_HEIGHT });
  });

  ipcMain.handle("gm:toggleFullscreen", (e) => {
    fromServer(e);
    const full = !win?.isFullScreen();
    win?.setFullScreen(full);
    applyLoginItem(settings.update({ fullscreen: full }));
    return full;
  });
}

/**
 * lootden://install/<id> from a browser opens the game page with the install panel.
 * lootden://play/<id> starts an installed game (Sunshine's apps use it for streaming).
 * lootden://auth?code=... finishes a single sign-on the app started in the browser.
 */
async function openDeepLink(link: string): Promise<void> {
  // lootden://play/<id>: Sunshine (game streaming) starts games this way. No window needed.
  const playLink = link.match(/^lootden:\/\/play\/([\w-]+)/);
  if (playLink) {
    void playRemote?.(playLink[1]!).catch((err: Error) => playNotice(playLink[1]!, "Couldn't start the game", err.message));
    return;
  }
  const install = link.match(/^(?:lootden|gamemanager):\/\/install\/([\w-]+)/);
  const auth = link.match(/^(?:lootden|gamemanager):\/\/auth\/?\?code=([\w-]+)/);
  if (!(install || auth) || !win || !origin()) return;
  browser.close();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (install) await win.loadURL(`${origin()}/games/${install[1]}?install=1`);
  else if (auth && signInNonce) {
    const nonce = signInNonce;
    signInNonce = null;
    await win.loadURL(`${origin()}/api/auth/oidc/app?code=${auth[1]}&app=${nonce}`);
  }
}

/** Proves to the server that a sign-in handed back from the browser is the one this app started. */
let signInNonce: string | null = null;

/**
 * Google and other providers refuse to sign in inside an app window, so single sign-on runs
 * in the system browser and comes back through lootden://auth. Servers from before 0.12.2
 * can't hand back, so the sign-in stays in the window for them.
 */
async function startSignIn(url: string): Promise<void> {
  let handoff = false;
  try {
    const res = await net.fetch(`${origin()}/api/auth/providers`);
    handoff = !!((await res.json()) as { oidc?: { appHandoff?: boolean } }).oidc?.appHandoff;
  } catch {
    // Unreachable or old server: fall back to the window.
  }
  if (!handoff) return void win?.loadURL(url);
  signInNonce = randomBytes(32).toString("base64url");
  const target = new URL(url);
  target.searchParams.set("app", signInNonce);
  await shell.openExternal(target.toString());
}

// Windows and Linux: no system title bar. The page's top bar is the drag area, and the
// system draws minimize, maximize and close over its right end in the theme's colours, so
// snapping and double-click to maximize keep working. macOS keeps its own title bar.
const customFrame = process.platform !== "darwin";
const TITLEBAR_HEIGHT = 40;
const frameState = () => ({ custom: customFrame, fullscreen: !!win?.isFullScreen(), height: TITLEBAR_HEIGHT, handheld: handheldActive(settings.get()) });
const sendFrame = () => win?.webContents.send("gm:frame", frameState());

/** The window is on another site than the server, which only a sign-in redirect leads to. */
function onSignInPages(): boolean {
  const current = win?.webContents.getURL() ?? "";
  return !!origin() && /^https?:\/\//.test(current) && !current.startsWith(origin() + "/");
}

let mainRepaints: NodeJS.Timeout[] = [];

/** Has LootDen's page draw a fresh frame, now and again once the window has settled on screen. */
function repaintMain(): void {
  const draw = (wake: boolean) => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    win.webContents.invalidate();
    // Capturing a frame makes Chromium treat a page it still thinks is hidden as shown and draw it.
    if (wake) void win.webContents.capturePage().catch(() => {});
  };
  draw(false);
  for (const t of mainRepaints) clearTimeout(t);
  mainRepaints = [150, 500, 1200].map((ms, i) => setTimeout(() => draw(i === 0), ms));
}

async function createWindow(): Promise<void> {
  const s = settings.get();
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 560,
    backgroundColor: "#0d0820",
    fullscreen: s.fullscreen || handheldActive(s) || launchFullscreen,
    show: launchFullscreen || !(startHidden && tray && !handheldActive(s)),
    autoHideMenuBar: true,
    title: "LootDen",
    ...(customFrame ? { titleBarStyle: "hidden" as const, titleBarOverlay: { color: "#0d0820", symbolColor: "#f3eeff", height: TITLEBAR_HEIGHT } } : {}),
    icon: path.join(__dirname, "..", "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true },
  });
  Menu.setApplicationMenu(null);
  // Links to other sites (news, screenshots) open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openLink(url);
    return { action: "deny" };
  });
  win.webContents.session.setPermissionRequestHandler((_wc, permission, callback, details) => callback(permissionAllowed(permission, details.requestingUrl, origin())));
  win.webContents.on("will-navigate", (event, url) => {
    if (origin() && url.startsWith(`${origin()}/api/auth/oidc/login`)) {
      event.preventDefault();
      void startSignIn(url);
      return;
    }
    if (isFile(url, SETUP_PAGE) || onOrigin(url, origin())) return;
    // Single sign-on: the server redirects the window to the identity provider, which may
    // hand on to another (TinyAuth to Google). Those pages keep their cookies in this
    // window, so they stay here until the provider sends the window back to the server.
    if (onSignInPages() && /^https?:\/\//.test(url)) return;
    event.preventDefault();
    openLink(url);
  });
  // Closing hides the window to the tray: the app keeps tracking play time and installs.
  win.on("close", (event) => {
    if (quitting || !tray || !settings.get().closeToTray) return;
    event.preventDefault();
    win?.hide();
    if (!settings.get().trayHintShown) {
      settings.update({ trayHintShown: true });
      if (Notification.isSupported())
        new Notification({ title: "LootDen is still running", body: "It keeps tracking play time and installs from the tray. Right-click the tray icon to quit, or change this in your profile." }).show();
    }
    // Closed with an update waiting: a good moment to install it.
    if (update.state === "ready" && !busy() && settings.get().autoUpdate) void installNow();
  });
  win.on("closed", () => (win = null));
  // LootDen hides behind the built-in browser. The Xbox full screen experience can still bring
  // this hidden window up when switching back to LootDen, as a blank grey screen in front of the
  // browser: put the browser back in front instead. (Everything that means to show LootDen
  // closes the browser first; the in-game menu is the one thing that shows it over the browser.)
  win.on("show", () => {
    if (!browser?.isOpen || browser.parked || overlayOpen) return;
    browser.reveal();
    setImmediate(() => {
      if (browser?.isOpen && !browser.parked && !overlayOpen && win && !win.isDestroyed()) win.hide();
    });
  });
  // LootDen's window spends the browser's time hidden, and Windows (the Xbox full screen
  // experience above all) can show it again without the page drawing a new frame: a blank grey
  // window in front while the task switcher's thumbnail looks fine. Have it draw on the way back.
  win.on("show", repaintMain);
  win.on("restore", repaintMain);
  win.on("focus", repaintMain);
  // Zoom is kept per page load, and the server's address can change.
  win.webContents.on("did-finish-load", () => win?.webContents.setZoomFactor(handheldActive(settings.get()) ? HANDHELD_ZOOM : 1));
  win.on("enter-full-screen", sendFrame);
  win.on("leave-full-screen", sendFrame);
  win.webContents.on("before-input-event", (_e, input) => {
    if (input.type === "keyDown" && input.key === "F11") win?.setFullScreen(!win.isFullScreen());
    // The provider's pages have no LootDen title bar; Escape backs out of a sign-in.
    if (input.type === "keyDown" && input.key === "Escape" && onSignInPages()) void win?.loadURL(origin());
  });
  // The server's pages failing to load (it's off, or this PC is away from home) shows the
  // offline library instead of an error page. Aborted loads (-3) are just navigations replaced by others.
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
    if (isMainFrame && code !== -3 && onOrigin(url, origin())) showOffline();
  });
  win.webContents.on("did-finish-load", () => {
    if (onOrigin(win?.webContents.getURL() ?? "", origin())) void flushPendingPlays();
  });
  if (!s.serverUrl) await win.loadFile(SETUP_PAGE);
  // A reverse proxy answers with its own error page when the server behind it is down, so ask the server itself first.
  else if (!(await serverUp())) showOffline();
  else await win.loadURL(s.serverUrl).catch(() => {});
  // Started full screen (Xbox mode's home app, a handheld at login), the window was shown before the page
  // loaded, sometimes while Windows was still switching screens: make sure the loaded page gets drawn.
  if (launchFullscreen) repaintMain();
  if (pendingDeepLink) {
    await openDeepLink(pendingDeepLink);
    pendingDeepLink = null;
  }
}

app.on("second-instance", (_e, argv) => {
  const link = argv.find(isDeepLink);
  if (link) {
    browser.close();
    win?.show();
    void openDeepLink(link);
  } else if (!argv.includes("--browser")) showWindow();
  if (argv.includes("--fullscreen") && win && !win.isFullScreen()) win.setFullScreen(true);
  if (argv.includes("--browser")) void browser.open();
  // Xbox mode starting LootDen as its home app lands here when LootDen already runs (from the tray, or
  // from before Xbox mode). Electron's focus() can be refused then, leaving Xbox mode's black screen in
  // front: ask Windows properly too, and have the page draw once it's on screen.
  if (argv.includes("--fullscreen") && win && !win.isDestroyed() && !link && !argv.includes("--browser")) {
    padWatch.focusWindow(nativeWindowId(win));
    repaintMain();
  }
});
let streamEnded = false;
app.on("before-quit", (e) => {
  quitting = true;
  // Tell Xbox the console stream is over before going: a session left open can leave the console
  // streaming sound with no picture next time.
  if (!streamEnded && xbox?.hasSession) {
    streamEnded = true;
    e.preventDefault();
    void xbox.shutdown().finally(() => app.quit());
  }
});
// The graphics process restarting (a driver hiccup, a full screen change) can leave windows blank until something redraws them.
app.on("child-process-gone", (_e, details) => {
  if (details.type !== "GPU") return;
  if (win && !win.isDestroyed()) win.webContents.invalidate();
  // A stream's video decoder went with it: sound would carry on over a black picture.
  browser?.recoverVideo();
  xbox?.recoverVideo();
});
app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  padWatch.stop();
});
app.on("open-url", (e, url) => {
  e.preventDefault();
  void openDeepLink(url);
});
app.on("window-all-closed", () => {
  if (quitting || !tray || !settings.get().closeToTray) app.quit();
});

// Google refuses sign-in from browsers that name themselves Electron, so the app presents as
// the Chrome it is built on. Nothing on the server depends on the app's user agent.
app.userAgentFallback = app.userAgentFallback.replace(/ (?:Electron|LootDen|@lootden\/desktop)\/\S+/gi, "");

void app.whenReady().then(async () => {
  settings = new SettingsStore(path.join(app.getPath("userData"), "settings.json"));
  storeGames = new StoreGamesCache({
    file: path.join(app.getPath("userData"), "store-games.json"),
    scan: (o) => scanStoreGames(STORE_SCANNERS, process.platform, o),
    onUpdate: (games) => {
      lastStoreGames = games;
      send({ gameId: "stores:local", type: "storeGames", games });
      void cacheStoreCovers(games).catch(() => {});
    },
  });
  // Brings the saved list up to date in the background, so the first page that shows store games doesn't wait.
  void localStoreGames(0).catch(() => {});
  registerIpc();
  void applyPeerShare();
  truckMods = new TruckMods({ settings: () => settings, client, send, fromServer }, () => (existsSync(bundled7za()) ? bundled7za() : ""));
  truckMods.registerIpc();
  stardewMods = new StardewMods({
    settings: () => settings,
    client,
    send,
    fromServer,
    sevenZip,
    installs: async () => [
      ...(await listInstalled(await searchDirs()).catch(() => [])).map((g) => ({ title: g.title, dir: g.installedDir ?? g.dir })),
      ...(await storeGamesForPresence()).map((g) => ({ title: g.title, dir: g.installDir })),
    ],
  });
  stardewMods.registerIpc();
  new TruckModList(
    { send, fromServer, openBrowser: (url) => browser.open(url), bundled7za: () => (existsSync(bundled7za()) ? bundled7za() : "") },
    truckMods,
  ).registerIpc();
  browser = new WebBrowser({
    settings: () => settings,
    mainWindow: () => win,
    handheld: () => handheldActive(settings.get()),
    customFrame,
    titlebarHeight: TITLEBAR_HEIGHT,
    zoom: HANDHELD_ZOOM,
    shellPage: BROWSER_PAGE,
    blockedPage: path.join(__dirname, "..", "setup", "blocked.html"),
    policy: browserPolicy,
    preload: path.join(__dirname, "browser-preload.cjs"),
    icon: path.join(__dirname, "..", "build", "icon.png"),
    onDownload: (item, wc, owner) => stardewMods.handleDownload(item, wc, owner) || truckMods.handleDownload(item, wc, owner),
    sendToDownloads,
    openBandit: () => openBanditOverStream(),
    openMenu: () => openMenuOverStream(),
    onStreaming: (on) => {
      overlayLog(on ? "Xbox stream open in the browser" : "Xbox stream closed");
      updatePadWatch();
      updateScreenshotKey(lastPlayingNow.length > 0 || nowRunning.size > 0);
    },
    openDownloads: () => {
      browser.close();
      if (!win || !origin()) return;
      win.show();
      win.focus();
      void win.loadURL(`${origin()}/downloads`);
    },
    openLibrary: () => {
      browser.park();
      if (!win || win.isDestroyed()) return;
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      // The offline library is already the library; on the server's pages go to the Library page.
      if (origin() && onOrigin(win.webContents.getURL(), origin())) void win.loadURL(`${origin()}/library`).catch(() => {});
    },
  });
  browser.registerIpc();
  xbox = new XboxRemote({
    settings: () => settings,
    mainWindow: () => win,
    page: path.join(__dirname, "..", "setup", "xstream.html"),
    preload: path.join(__dirname, "xstream-preload.cjs"),
    icon: path.join(__dirname, "..", "build", "icon.png"),
    notify: (status) => send({ gameId: "xbox", type: "xbox", ...status }),
    fromServer,
  });
  xbox.registerIpc();
  createTray();
  applyLoginItem(settings.get());
  setJumpList();
  await createWindow();
  if (launchBrowser) void browser.open();
  // The copy replaced by the last update.
  const self = process.env.PORTABLE_EXECUTABLE_FILE ?? process.env.APPIMAGE;
  if (self) void rm(`${self}.old`, { force: true }).catch(() => {});
  void rm(path.join(app.getPath("temp"), "lootden-update"), { recursive: true, force: true }).catch(() => {});
  // Look for app updates shortly after start, then every few hours.
  setTimeout(() => void checkForUpdate(), 30_000);
  setInterval(() => void checkForUpdate(), 4 * 3600_000);
  // Now Playing: tell the server what runs here, and pick up parents' messages.
  scheduleHeartbeat(10_000);
});
