import { useEffect, useState } from "react";
import type { LocalStardewMod, StardewMod, StardewSyncResult } from "@lootden/shared";
import type { ArcadeDevice, ArcadeGame, ConnectedInputs, ActiveTruckMod, DuplicateModGroup, GameDetail, GlobalLaunchScripts, InstalledTruckMod, LaunchProfile, LocalStoreGame, ModLinkCheck, TruckGame, TruckModFile, TruckProfile } from "@lootden/shared";

export interface Drive {
  path: string;
  label: string;
  freeBytes: number;
  totalBytes: number;
}

export interface InstalledGame {
  gameId: string;
  title: string;
  dir: string;
  installedAt: string;
  executable?: string;
  /** Missing in apps older than emulation support. */
  platform?: string;
  /** The download is still a disc image or installer (missing in older apps). */
  needsSetup?: "disc" | "installer" | null;
  /** Where the installer put the game, once it has been run. */
  installedDir?: string;
  /** The installed version, and the updates and DLC applied to this copy (missing in older apps). */
  version?: string | null;
  updates?: AppliedUpdate[];
  /** The version stamped on the game's executable, when it has one (missing in older apps). */
  exeVersion?: string | null;
}

export interface AppliedUpdate {
  id: string;
  title: string;
  kind: "update" | "dlc";
  previousVersion: string | null;
  version: string | null;
  mode: "files" | "installer";
  appliedAt: string;
  replaced: number;
  added: number;
}

/** A controller setup saved on this PC for one arcade game (the bindings themselves stay in the app). */
export interface ArcadeBindingView {
  id: string;
  profile: string;
  name: string;
  devices: ArcadeDevice[];
  inputApi: string | null;
  savedAt: string;
  lastUsedAt: string | null;
  inputs: number;
}

/** TeknoParrot on this PC and, for one game, its profile and controller setups. */
/** One of the Microsoft runtimes TeknoParrot needs, and whether this PC has it. */
export interface TeknoParrotRuntime {
  id: string;
  name: string;
  installed: boolean;
}

export interface ArcadeLocal {
  supported: boolean;
  tpDir: string | null;
  /** LootDen's own TeknoParrot's version; null when the PC uses one the player installed. Missing in older apps. */
  tpManaged?: string | null;
  tpBusy?: boolean;
  prerequisites?: TeknoParrotRuntime[];
  device: string;
  address: string | null;
  connected: ConnectedInputs;
  bindings: ArcadeBindingView[];
  installed?: boolean;
  profile?: string | null;
  profilePicked?: boolean;
  profiles?: string[];
  known?: ArcadeGame | null;
  pinned?: string | null;
  active?: string | null;
  executable?: string | null;
}

export interface EmulatorSetup {
  id: string;
  installed: { version: string; exe: string; installedAt: string; cores?: string[] } | null;
  bios: Array<{ id: string; present: string | null }>;
}

/** One of a recomp's settings, as its recomplauncher.json describes it, and what it's on. */
export interface RecompSettingView {
  id: string;
  label: string;
  help: string;
  choices: string[];
  current: number;
  disabled: boolean;
}

export interface RecompInstalledMod {
  full: string;
  name: string;
  version: string;
  files: string[];
  dep: boolean;
}

/** A recomp's mods on Thunderstore, and the ones on this PC. */
export interface RecompModsView {
  community: string | null;
  gamebanana: number | null;
  available: Array<{ full: string; name: string; owner: string; description: string; icon: string; version: string; page: string; downloads: number; rating: number }>;
  installed: RecompInstalledMod[];
  others: string[];
}

export interface GameBananaModView {
  id: number;
  name: string;
  owner: string;
  likes: number;
  image: string;
  category: string;
  page: string;
}

/** The look (ReShade filter) picked for a recomp, and whether it can be used on this PC. */
export interface RecompLookView {
  look: string;
  available: boolean;
  reason: string;
}

export interface RecompSetup {
  id: string;
  installed: { version: string; installedAt: string } | null;
}

export interface QueueItem {
  id: string;
  title: string;
  state: "queued" | "waiting" | "running" | "paused";
  note: string | null;
}

export interface DownloadSettings {
  /** KB a second; 0 is no limit. */
  limitKBps: number;
  maxAtOnce: number;
  window: { from: string; to: string } | null;
  /** LAN copies: this PC shares its installed games with the others at home. */
  shareGames?: boolean;
  /** Sharing is running (it can fail if the port is taken). */
  sharing?: boolean;
  /** Copies going to other PCs right now. */
  sharingNow?: number;
}

export interface VerifyResult {
  basis: "install" | "server";
  checked: number;
  missing: string[];
  changed: string[];
}

export interface RunnersState {
  platform: string;
  /** "arm64" on ARM handhelds running Linux, where Windows games go through Steam's Proton instead. */
  arch?: string;
  /** Proton builds installed for LootDen, newest first. */
  installed: string[];
  /** What Windows games use unless they pick their own: a Proton build, "wine", or "" (Wine). */
  default: string;
  games: Record<string, string>;
}

export type Progress =
  | { gameId: string; type: "start"; gameDir: string; totalBytes: number }
  | { gameId: string; type: "download"; file: string; index: number; count: number; received: number; total: number }
  | { gameId: string; type: "downloaded"; file: string; skipped: boolean }
  | { gameId: string; type: "extract"; archive: string }
  | { gameId: string; type: "removed"; files: string[] }
  | { gameId: string; type: "warning"; message: string }
  | { gameId: string; type: "done"; gameDir: string }
  | { gameId: string; type: "error" | "cancelled"; message: string }
  /** Waiting in the download queue (behind others, paused, or for the download window). */
  | { gameId: string; type: "queued"; message: string; state: QueueItem["state"] }
  /** The whole download queue changed (gameId is "downloads:queue"). */
  | { gameId: string; type: "queue"; items: QueueItem[] }
  /** Updates and DLC being applied changed (gameId is "downloads:activity"). */
  | { gameId: string; type: "activity"; items: ActivityItem[] }
  /** A background look through this PC's launchers found other store games (gameId is "stores:local"). */
  | { gameId: string; type: "storeGames"; games: LocalStoreGame[] }
  /** The Xbox sign-in finished or failed (gameId is "xbox"). */
  | { gameId: string; type: "xbox"; status: XboxRemoteStatus }
  | { gameId: string; type: "verify"; done: number; total: number }
  | { gameId: string; type: "repair"; step: string; received: number; total: number }
  | { gameId: string; type: "repaired"; files: number }
  /** Copying from another PC in the house instead of the server. */
  | { gameId: string; type: "peer"; device: string }
  /** A Proton build downloading (gameId is "runner"). */
  | { gameId: string; type: "runner"; name: string; received: number; total: number }
  | { gameId: string; type: "playing"; action?: string }
  /** The game was paused or picked up again (suspend). */
  | { gameId: string; type: "suspended" | "resumed" }
  | { gameId: string; type: "stopped"; seconds: number }
  | { gameId: string; type: "workshop"; itemId: string; line: string }
  /** ATS/ETS2 mods being added (gameId is "truck-mods:<game>"). */
  | { gameId: string; type: "truckMods"; game: TruckGame; line: string; done: boolean; error: boolean }
  /** The mod list's page checks (gameId is "truck-mods:<game>"). */
  | { gameId: string; type: "truckModCheck"; game: TruckGame; done: number; total: number; line: string; finished: boolean }
  /** The Stardew Valley Mods folder being matched to the shared set (gameId is "stardew-mods"). */
  | { gameId: string; type: "stardewMods"; line: string; done: boolean; error: boolean }
  | { gameId: string; type: "saves"; backupId?: number; size?: number; error?: string }
  /** A step of a long job on this game (zipping, uploading, deleting); received and total when it can be counted. */
  | { gameId: string; type: "prepare"; message: string; done?: boolean; error?: boolean; newId?: string; received?: number; total?: number }
  /** Play time heads-ups and time's up (shown by FunLayer, not on the game's page). */
  | { gameId: string; type: "limit"; title: string; message: string }
  | ({ gameId: "lootden-app"; type: "appUpdate" } & AppUpdate);

/**
 * A long job the desktop app runs in the background: an update or DLC being applied, an
 * installed game being zipped and uploaded, files being checked or repaired, a game being deleted.
 */
export interface ActivityItem {
  id: string;
  kind: "update" | "dlc" | "upload" | "verify" | "repair" | "uninstall";
  title: string;
  gameId: string | null;
  gameTitle: string | null;
  message: string;
  received: number | null;
  total: number | null;
  /** What received and total count (older apps leave it out: bytes). */
  unit?: "bytes" | "files";
  /** Per second lately, and seconds left; null until known (older apps leave them out). */
  rate?: number | null;
  etaSeconds?: number | null;
  /** It can still be stopped (not once files are being copied in). */
  cancellable: boolean;
  startedAt: string;
}

/** The desktop app's own updates, from the server's Get the app page. */
export interface AppUpdate {
  current: string;
  kind?: "installer" | "portable" | "appimage" | "android" | "other";
  state: "idle" | "checking" | "none" | "available" | "downloading" | "ready" | "error" | "unsupported";
  version?: string;
  received?: number;
  total?: number;
  error?: string;
  checkedAt?: string;
}

/** What the in-game menu shows: whether it's open, the games running and which are paused. */
export interface OverlayState {
  open: boolean;
  games: Array<{ gameId: string; title: string; source: string; store?: string; startedAt: string }>;
  paused: string[];
  /** Opened from a stream in the browser (its Bandit button): what's streaming, and open Bandit straight away. */
  stream?: string;
  bandit?: boolean;
}

export interface AppSettings {
  closeToTray: boolean;
  autoUpdate: boolean;
  openAtLogin: boolean;
  /** False when Windows was told not to start it (Settings > Apps > Startup). Missing in older apps. */
  loginItemEnabled?: boolean;
  /** Always open full screen. Missing in older apps. */
  fullscreen?: boolean;
  /** Handheld mode; missing in older apps. */
  handheld?: "auto" | "on" | "off";
  /** Links open in the built-in browser: "auto" does so in handheld mode (apps with the browser only). */
  browserLinks?: "auto" | "on" | "off";
  handheldActive?: boolean;
  looksHandheld?: boolean;
  trayAvailable: boolean;
  loginItemSupported: boolean;
  /** Launch splash, the suspend key and Discord status (newer apps only). */
  splash?: "off" | "handheld" | "on";
  suspendKey?: boolean;
  /** The controller combo for the in-game menu (newer apps only). */
  overlay?: "view-menu" | "guide" | "off";
  /** Back up other stores' games' saves after playing (newer apps only). */
  storeSaves?: boolean;
  /** Add DLC shared from another PC to the games installed here (newer apps only). */
  autoAddDlc?: boolean;
  discordEnabled?: boolean;
  discordClientId?: string;
  /** Windows, newer apps only: Hue Sync starts with games. `hueSyncExe` is the picked program ("" finds it), `hueSyncFound` where it was found. */
  hueSyncEnabled?: boolean;
  hueSyncExe?: string;
  hueSyncFound?: string;
}

export type AppSettingsPatch = Partial<Pick<AppSettings, "closeToTray" | "autoUpdate" | "openAtLogin" | "handheld" | "fullscreen" | "browserLinks" | "splash" | "suspendKey" | "storeSaves" | "overlay" | "autoAddDlc" | "discordEnabled" | "discordClientId" | "hueSyncEnabled" | "hueSyncExe">>;

export interface StoreSavesState {
  /** The game's name in Ludusavi's list, when found. */
  name: string | null;
  locations: string[];
  /** How many of those places have files on this PC now. */
  found: number;
  installed: boolean;
  /** Backed up after each session started from LootDen. */
  auto: boolean;
}

/** A game's launch options on this PC, with every game's steps and the folder relative paths start in. */
export interface LaunchOptionsState {
  profile: LaunchProfile | null;
  global: GlobalLaunchScripts;
  /** Null when the game isn't installed here. */
  dir: string | null;
  suspendKey: boolean;
  platform: string;
  /** A LootDen game: the program ▶ Play starts when none is picked here (apps from 0.48). */
  usual?: string | null;
}

/** An installed game as this PC knows it: its manifest, the server's details last time it had them, and its cached cover. */
export interface LocalGameCopy {
  game: InstalledGame;
  detail: GameDetail | null;
  /** A data: URL. */
  cover: string | null;
}

/** An app with a home screen icon on the Android handheld (the Android app's On this handheld page). */
export interface DeviceApp {
  package: string;
  label: string;
  /** In Games: the player's choice, else what Android says (detectedGame). */
  game: boolean;
  detectedGame: boolean;
  /** Came with the handheld (Settings, Camera), not installed later. */
  system: boolean;
  version: string | null;
  installedAt: string | null;
  updatedAt: string | null;
  sizeBytes: number;
  /** The LootDen game it was installed from, when LootDen installed it. */
  gameId: string | null;
  /** A data: URL. */
  icon: string | null;
}

/** A screenshot found on this PC: a token stands in for its path. */
export interface LocalShot {
  token: string;
  from: "steam" | "captures";
  takenAt: string;
  bytes: number;
  /** A small data: URL, null when the picture couldn't be read. */
  thumb: string | null;
  name: string;
}

/** Bridge the desktop app injects (packages/desktop/src/preload.ts). Absent in a normal browser. */
export interface DesktopBridge {
  version: number;
  /** The Android app (packages/android): console games and emulators, no PC games. */
  android?: boolean;
  info(): Promise<{ platform: string; version: string; installDir: string; libraryDirs: string[]; hostname: string; installing: string[] }>;
  drives(): Promise<Drive[]>;
  chooseFolder(): Promise<string | null>;
  setInstallDir(dir: string): Promise<string>;
  installed(): Promise<InstalledGame[]>;
  install(gameId: string, dir?: string): Promise<{ gameDir: string }>;
  cancel(gameId: string): Promise<void>;
  /** The download queue, after moving, pausing or resuming one (newer apps only). */
  queue?(action?: { id: string; do: "up" | "down" | "top" | "pause" | "resume" }): Promise<QueueItem[]>;
  downloadSettings?(patch?: Partial<DownloadSettings>): Promise<DownloadSettings>;
  verify?(gameId: string): Promise<VerifyResult>;
  repair?(gameId: string, files: string[]): Promise<{ repaired: number }>;
  /** Linux: Proton builds and which one each game uses (newer apps only). */
  runners?(): Promise<RunnersState>;
  runnerReleases?(): Promise<Array<{ name: string; publishedAt: string; size: number }>>;
  installRunner?(name: string): Promise<string>;
  setRunner?(patch: { gameId?: string; runner: string | null }): Promise<unknown>;
  /** Add to Steam (newer apps only). */
  steamStatus?(): Promise<{ users: string[]; user: string | null; added: string[] }>;
  addToSteam?(ids?: string[], userId?: string): Promise<{ added: number; restartSteam: boolean; proton?: number }>;
  removeFromSteam?(ids?: string[]): Promise<{ removed: number }>;
  /** actionId picks one of the game's launch options; "" is the game's own way (apps from 0.25 take it). */
  play(gameId: string, actionId?: string): Promise<{ executable: string } | null>;
  /** Launch options on this PC: extra ways to start a game and steps before and after it (apps from 0.25). */
  launchOptions?(key: string): Promise<LaunchOptionsState>;
  setLaunchOptions?(key: string, profile: LaunchProfile | null, title?: string): Promise<LaunchProfile | null>;
  setLaunchScripts?(scripts: GlobalLaunchScripts): Promise<GlobalLaunchScripts>;
  pickProgram?(key: string): Promise<string | null>;
  /** Another store's game started with its launch options (steps before and after, Now Playing). */
  playStore?(addon: string, externalId: string, url: string, actionId?: string): Promise<void>;
  /** Pauses or resumes a running game (the newest when none is named). */
  suspend?(gameId?: string): Promise<{ gameId: string; suspended: boolean } | null>;
  uninstall(gameId: string): Promise<boolean>;
  openFolder(gameId: string): Promise<void>;
  /** A game installed on this PC with its last known details and cover, for when the server no longer has it. Newer apps only. */
  localGame?(gameId: string): Promise<LocalGameCopy | null>;
  /** Library add-ons: store games installed on this PC, and starting one through its launcher (apps from 0.14.0). */
  storeGames?(): Promise<LocalStoreGame[]>;
  /** Android app: the games and apps on this handheld (On this handheld), opening one, and sorting it into Games or Apps. */
  deviceApps?(): Promise<DeviceApp[]>;
  setDeviceAppKind?(pkg: string, kind: "game" | "app" | null): Promise<DeviceApp[]>;
  launchApp?(pkg: string): Promise<void>;
  /** Android's own page for the app: storage, permissions, uninstall. */
  appDetails?(pkg: string): Promise<void>;
  uninstallApp?(pkg: string): Promise<void>;
  /** A game's screenshots already on this PC (Steam's and Xbox Game Bar's), sharing one to the family wall, and opening one (newer apps only). */
  localScreenshots?(q: { steamAppId?: string | null; title: string }): Promise<LocalShot[]>;
  shareLocalScreenshot?(token: string, gameId?: string | null, title?: string | null): Promise<void>;
  openLocalScreenshot?(token: string): Promise<void>;
  launchStore?(url: string): Promise<void>;
  /** Uninstalls a game another launcher installed on this PC, through that launcher or Windows; false when the person said no (newer apps only). */
  uninstallStore?(addon: string, externalId: string): Promise<boolean>;
  /** Steam Workshop items in an installed game's mods folder, and adding or removing one (newer apps only). */
  workshopItems?(gameId: string): Promise<InstalledWorkshopItem[]>;
  installWorkshopItem?(gameId: string, itemId: string, title: string): Promise<InstalledWorkshopItem>;
  removeWorkshopItem?(gameId: string, itemId: string): Promise<void>;
  /** ATS and ETS2 mods on this PC (newer apps only): the mod folder, what's in it, and adding or removing mods. */
  truckModsLocal?(game: TruckGame): Promise<TruckModsLocal>;
  installTruckMod?(game: TruckGame, id: number): Promise<InstalledTruckMod>;
  removeTruckMod?(game: TruckGame, key: string): Promise<void>;
  addTruckModFile?(game: TruckGame, share: boolean): Promise<InstalledTruckMod | null>;
  openTruckModFolder?(game: TruckGame): Promise<void>;
  pickTruckModFolder?(game: TruckGame, reset?: boolean): Promise<string>;
  /** The truck mod list's work on this PC: folder scan, page checks, updates, load order (newer apps only). */
  truckModScan?(game: TruckGame): Promise<TruckModScan>;
  checkTruckModLinks?(game: TruckGame, items: Array<{ id: number; url: string; name: string }>): Promise<Array<{ id: number; check: ModLinkCheck }>>;
  stopTruckModCheck?(): Promise<void>;
  updateTruckMod?(game: TruckGame, url: string, files: string[]): Promise<void>;
  retireTruckModFiles?(game: TruckGame, files: string[]): Promise<string[]>;
  applyTruckLoadOrder?(game: TruckGame, profileDir: string, mods: ActiveTruckMod[]): Promise<{ backup: string; profile: TruckProfile }>;
  enableTruckTextSaves?(game: TruckGame): Promise<boolean>;
  /** Stardew Valley's Mods folder kept the same as the shared mod set (newer apps only). */
  stardewModsLocal?(): Promise<StardewModsLocal>;
  syncStardewMods?(): Promise<StardewSyncResult>;
  stardewModOptions?(patch: { autoSync?: boolean; strict?: boolean }): Promise<{ autoSync: boolean; strict: boolean }>;
  addStardewModFile?(): Promise<StardewMod | null>;
  openStardewModFolder?(): Promise<void>;
  pickStardewFolder?(reset?: boolean): Promise<string | null>;
  /** The built-in web browser, over LootDen, on its start page or a web page (newer apps only). */
  openBrowser?(url?: string): Promise<void>;
  /**
   * Xbox remote play from the person's own console: LootDen's own player once a Microsoft account
   * is signed in (apps from 0.44), Xbox's page in the built-in browser, or Greenlight (apps from 0.43).
   * With no app, the desktop app picks: its own player when signed in, else the browser.
   */
  remotePlay?(opts?: { consoleId?: string | null; app?: RemotePlayApp; productId?: string | null; title?: string | null }): Promise<{ app: RemotePlayApp }>;
  /** LootDen's own Xbox remote play: the Microsoft sign-in, consoles and their games (apps from 0.44). */
  xbox?: XboxBridge;
  /** Greenlight (the open-source Xbox streaming app) on this PC, and setting it up (apps from 0.43). */
  greenlight?(): Promise<GreenlightState>;
  installGreenlight?(): Promise<GreenlightState>;
  removeGreenlight?(): Promise<GreenlightState>;
  /** Android (apps from 0.34): plays a PS2 game in the browser player on a secure, isolated page of the app's own. */
  playInBrowser?(gameId: string): Promise<void>;
  /** This PC's store scanner settings, and adding a folder to it through the folder picker (newer apps only). */
  storeScan?(patch?: { disabled?: string[]; folders?: string[] }): Promise<StoreScanSettings>;
  /** Game streaming on this PC: Sunshine (host) and Moonlight (player). Apps from before 0.24 lack these. */
  streaming?(): Promise<StreamingStatus>;
  linkSunshine?(user: string, pass: string): Promise<StreamingStatus & { added: string[] }>;
  syncSunshine?(): Promise<StreamingStatus & { added: string[] }>;
  unlinkSunshine?(): Promise<StreamingStatus>;
  /** The Android app opens Moonlight and answers { opened: "moonlight" }: the player picks the PC and game there. */
  streamGame?(host: string, title: string): Promise<void | { opened?: string }>;
  addStoreFolder?(): Promise<StoreScanSettings>;
  /** The Library's Apps on this PC: game launchers found here and apps added by hand (apps from 0.45). */
  apps?(fresh?: boolean): Promise<LibraryApp[]>;
  addApp?(): Promise<LibraryApp[]>;
  editApp?(id: string, patch: { name?: string; hidden?: boolean }): Promise<LibraryApp[]>;
  removeApp?(id: string): Promise<LibraryApp[]>;
  /** Asks for a picture in the file picker and shows it on the app's tile instead of its icon. */
  setAppPicture?(id: string): Promise<LibraryApp[]>;
  resetAppPicture?(id: string): Promise<LibraryApp[]>;
  launchApp?(id: string): Promise<void>;
  /** Disc/installer games: install once on this PC and upload the result. Missing in older apps. */
  prepare?(gameId: string): Promise<GameDetailLike | null>;
  uploadFolder?(gameId: string): Promise<GameDetailLike | null>;
  /** Copies already on this PC, so nothing is downloaded twice. Missing in older apps. */
  locate?(gameId: string): Promise<{ installed: InstalledGame | null; relinked: boolean; loose: string[] }>;
  adopt?(gameId: string, dir: string): Promise<InstalledGame>;
  /** Downloaded installers: run the setup on this PC, and (admins) upload the installed game. */
  runSetup?(gameId: string): Promise<{ installedDir: string; executable?: string } | null>;
  /** Already installed: pick the game's folder and the program that starts it. Missing in older apps. */
  setLocation?(gameId: string): Promise<{ installedDir: string; executable: string } | null>;
  uploadInstalled?(gameId: string): Promise<GameDetailLike | null>;
  /** Updates and DLC: apply one to its installed game (with a backup), or undo the latest. Missing in older apps. */
  applyUpdate?(updateId: string): Promise<AppliedUpdate | null>;
  /** Updates and DLC being applied now. Missing in older apps. */
  activity?(): Promise<ActivityItem[]>;
  undoUpdate?(updateId: string): Promise<AppliedUpdate | null>;
  /** Missing in desktop apps older than save sync. */
  backupSaves?(gameId: string): Promise<{ backupId: number; size: number } | { error: string }>;
  /** Another store's game's saves on this PC, through Ludusavi's list (newer apps only). */
  storeSaves?(addon: string, externalId: string, title: string): Promise<StoreSavesState>;
  backupStoreSaves?(addon: string, externalId: string, title: string): Promise<{ backupId: number; size: number; files: number }>;
  restoreStoreSaves?(addon: string, externalId: string, title: string, saveId: number): Promise<{ restored: number; previous: string } | null>;
  restoreSaves?(gameId: string, saveId: number): Promise<{ previous: string | null } | null>;
  /** Arcade games through TeknoParrot (Windows): missing in apps older than arcade support. */
  arcade?(gameId?: string): Promise<ArcadeLocal>;
  arcadeLocate?(): Promise<string | null>;
  /** Downloads TeknoParrot and its runtimes, or updates LootDen's copy (apps from 0.40). */
  arcadeInstall?(): Promise<{ dir: string; version: string | null }>;
  arcadeInstallRuntimes?(): Promise<TeknoParrotRuntime[]>;
  arcadeSetProfile?(gameId: string, profile: string | null): Promise<boolean>;
  arcadePin?(gameId: string, setId: string | null): Promise<boolean>;
  arcadeSetControls?(gameId: string): Promise<{ id: string; name: string }>;
  arcadeCapture?(gameId: string, name?: string): Promise<{ id: string; name: string }>;
  arcadeRemoveBinding?(id: string): Promise<boolean>;
  arcadeRenameBinding?(id: string, name: string): Promise<boolean>;
  arcadePlay?(gameId: string, link: { cabinet: number; total: number } | null): Promise<{ executable: string; profile?: string; bindings?: string | null; linkFields?: string[]; linkSteps?: string[] } | null>;
  arcadeOpenTeknoParrot?(): Promise<boolean>;
  /** Emulators: missing in apps older than emulation support. */
  emulators?(): Promise<{ toolsDir: string; emulators: EmulatorSetup[] }>;
  installEmulator?(id: string): Promise<{ version: string; bios?: BiosPull | null }>;
  addBios?(id: string): Promise<string[]>;
  /** The server's BIOS files into place: the desktop app's emulators, or the Android app's BIOS folder. */
  biosFromServer?(): Promise<BiosPull>;
  openTools?(): Promise<void>;
  /** Recomps (native PC versions of console games): missing in older apps. */
  recomps?(): Promise<{ toolsDir: string; recomps: RecompSetup[] }>;
  installRecomp?(id: string): Promise<{ version: string; updated: boolean }>;
  removeRecomp?(id: string): Promise<{ keptSaves: boolean }>;
  recompUpdates?(): Promise<Array<{ id: string; installed: string; latest: string }>>;
  recompSettings?(id: string): Promise<RecompSettingView[]>;
  recompMods?(id: string): Promise<RecompModsView | null>;
  installRecompMod?(id: string, full: string): Promise<RecompInstalledMod[]>;
  removeRecompMod?(id: string, full: string): Promise<RecompInstalledMod[]>;
  setRecompSetting?(id: string, settingId: string, choice: number): Promise<RecompSettingView[]>;
  gamebananaMods?(id: string, query: string): Promise<GameBananaModView[]>;
  installGamebananaMod?(id: string, modId: number): Promise<RecompInstalledMod[]>;
  recompLook?(id: string): Promise<RecompLookView>;
  setRecompLook?(id: string, look: string): Promise<RecompLookView>;
  /** Android: which emulator plays each system on this handheld, picking one, and its store page. */
  androidEmulators?(): Promise<AndroidEmulatorChoice[]>;
  setAndroidEmulator?(platform: string, id: string | null): Promise<AndroidEmulatorChoice[]>;
  openStore?(pkg: string): Promise<void>;
  changeServer(): Promise<void>;
  /** Switches to the app's offline library when the server really can't be reached (apps from 0.13.2). */
  goOffline?(): Promise<boolean>;
  toggleFullscreen(): Promise<boolean>;
  /** Tray, start-up and update options (missing in apps before 0.9.1). */
  appSettings?(patch?: AppSettingsPatch): Promise<AppSettings>;
  /** Picks Hue Sync's program (newer Windows apps only). */
  pickHueSync?(): Promise<string | null>;
  /** The in-game menu over a running game (apps from 0.29): its buttons, and being told when it opens or closes. */
  overlay?(action: "state" | "resume" | "dismiss" | "pause" | "screenshot" | "close" | "browser", gameId?: string): Promise<OverlayState | { gameId: string; suspended: boolean } | null | void>;
  onOverlay?(cb: (s: OverlayState) => void): () => void;
  appUpdate?(action?: "status" | "check" | "install"): Promise<AppUpdate>;
  /** Quits the app for real (closing the window only hides it to the tray). */
  quit?(): Promise<void>;
  /** Colours of the window buttons drawn over the top bar (apps from 0.11.2; older ones keep the system title bar). */
  titleBarColors?(color: string, symbolColor: string): Promise<void>;
  /** Keeps the theme's colours for the offline page (newer apps only). */
  offlineTheme?(colors: Record<string, string>): Promise<void>;
  onProgress(cb: (p: Progress) => void): () => void;
}

type GameDetailLike = { id: string };

/** One system on the Android app's Emulators panel. */
/** What getting the server's BIOS files did. Older apps only send added and skipped. */
export interface BiosPull {
  added: string[];
  already?: string[];
  skipped: string[];
  problems?: Array<{ name: string; reason: string }>;
  /** Android: the folder they went to, and what to set in each emulator. */
  folder?: string;
  notes?: string[];
}

/** One line on what happened, with why for anything that wasn't put in place. */
export function biosPullMessage(r: BiosPull): string {
  const parts: string[] = [];
  if (r.added.length) parts.push(`Added ${r.added.join(", ")}${r.folder ? ` to ${r.folder}` : ""}.`);
  if (r.already?.length) parts.push(`Already here: ${r.already.join(", ")}.`);
  const reasons = r.problems?.length ? r.problems.map((p) => `${p.name}: ${p.reason}`) : r.skipped.map((n) => `${n} wasn't added`);
  if (reasons.length) parts.push(`Not added: ${reasons.join("; ")}.`);
  if (!parts.length) parts.push("There are no BIOS files on the server yet.");
  if (r.notes?.length) parts.push(...r.notes);
  return parts.join(" ");
}

export interface AndroidEmulatorChoice {
  platform: string;
  name: string;
  /** The emulator picked under Settings, "ask" for Android's Open with…, or null for the best one installed. */
  picked: string | null;
  /** The emulator games start in now; null opens Android's Open with…. */
  using: string | null;
  /** RetroArch's core for the system, when RetroArch plays it. */
  core: string | null;
  /** package and version say which build is on the handheld (apps from 0.34). */
  options: Array<{ id: string; name: string; installed: boolean; store: string | null; package?: string | null; version?: string | null }>;
}

// Desktop apps from before the rename to LootDen expose the bridge as window.gameManager.
const w = window as unknown as { lootden?: DesktopBridge; gameManager?: DesktopBridge };
export const desktop: DesktopBridge | undefined = w.lootden ?? w.gameManager;

/** Inside the Android app (Retroid Pocket, AYN Odin and other Android handhelds, or a phone). */
export const androidApp = desktop?.android === true;

/** Electron prefixes errors from the main process; keep just the message. */
export const bridgeError = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

/**
 * Background jobs the desktop app is running now (updates, DLC, uploads, file checks, deletes).
 * They run in the app, not the page, so this picks them up again on any page, including after
 * leaving the one they were started from.
 */
export function useActivity(): ActivityItem[] {
  const [items, setItems] = useState<ActivityItem[]>([]);
  useEffect(() => {
    if (!desktop?.activity) return;
    let live = true;
    void desktop.activity().then((x) => live && setItems(x), () => {});
    const off = desktop.onProgress((p) => {
      if (p.type === "activity") setItems(p.items);
    });
    return () => {
      live = false;
      off();
    };
  }, []);
  return items;
}

/** Live install/play state for one game in the desktop app. */
export function useDesktopGame(gameId: string) {
  const [installed, setInstalled] = useState<InstalledGame | null>(null);
  const [loose, setLoose] = useState<string[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);

  /** Also finds this game installed under an old id or title, and copies made by hand. */
  const refresh = async () => {
    if (!desktop) return;
    if (desktop.locate) {
      const found = await desktop.locate(gameId).catch(() => null);
      if (found) {
        setInstalled(found.installed);
        setLoose(found.loose);
        return;
      }
    }
    setInstalled((await desktop.installed()).find((g) => g.gameId === gameId) ?? null);
  };

  useEffect(() => {
    if (!desktop) return;
    void refresh();
    return desktop.onProgress((p) => {
      if (p.gameId !== gameId || p.type === "limit") return;
      setProgress(p);
      if (p.type === "done" || p.type === "stopped" || (p.type === "prepare" && p.done)) void refresh();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  return { installed, loose, progress, refresh, setProgress };
}

/** One of the Library's Apps: a game launcher found on this PC, or an app added by hand. */
export interface LibraryApp {
  id: string;
  name: string;
  kind: "launcher" | "custom";
  /** The picture picked for the app, else the program's icon, as a data: URL (null: neither). */
  icon: string | null;
  /** The icon is a picture picked for the app (older desktop apps leave this out). */
  customPicture?: boolean;
  hidden: boolean;
  /** Added apps: the file, and whether it's gone. */
  path?: string;
  missing?: boolean;
}

/** Which launchers the desktop app looks in for store games, and the folders picked on this PC. */
export interface StoreScanSettings {
  stores: Array<{ id: string; name: string; enabled: boolean }>;
  folders: string[];
}

/** What the desktop app finds for a truck game on this PC, for the mod list and load order. */
export interface TruckModScan {
  modFolder: string;
  gameFolder: string;
  gameVersion: string | null;
  files: TruckModFile[];
  duplicates: DuplicateModGroup[];
  /** Workshop items Steam has downloaded for the game (the subscriptions). */
  workshop: Array<{ id: string; updatedAt: string | null; sizeBytes: number }>;
  profiles: TruckProfile[];
}

/** Stardew Valley on this PC, as the desktop app sees it. */
export interface StardewModsLocal {
  /** null when LootDen couldn't find the game. */
  gameDir: string | null;
  modsDir: string | null;
  /** The folder was picked on this PC. */
  custom: boolean;
  /** Sync before the game starts. */
  autoSync: boolean;
  /** Switch off mods that aren't in the set. */
  strict: boolean;
  mods: LocalStardewMod[];
}

/** A truck game's mod folder on this PC, as the desktop app sees it. */
export interface TruckModsLocal {
  folder: string;
  /** The folder was picked on this PC (not the usual one in Documents). */
  custom: boolean;
  /** From the game's game.log.txt; null until the game has run once. */
  gameVersion: string | null;
  installed: InstalledTruckMod[];
  files: TruckModFile[];
}

export interface InstalledWorkshopItem {
  id: string;
  title: string;
  installedAt: string;
  dir: string;
}

/** Game streaming on this PC. */
export type RemotePlayApp = "player" | "browser" | "greenlight";

/** An Xbox console on the signed-in Microsoft account. */
export interface XboxConsoleInfo {
  id: string;
  name: string;
  consoleType: string;
  /** "On", "ConnectedStandby" (asleep, can be woken) or "Off". */
  powerState: string;
  streamingEnabled: boolean;
  remoteManagementEnabled: boolean;
}

export interface XboxInstalledGame {
  titleId: string;
  name: string;
  productId: string | null;
  sizeBytes: number;
  lastActiveTime: string | null;
}

export interface XboxRemoteStatus {
  signedIn: boolean;
  gamertag: string | null;
  /** A sign-in waiting for the code to be entered at microsoft.com/link. */
  pending: { userCode: string; verificationUri: string; expiresAt: number } | null;
  error: string | null;
  defaultConsole: string | null;
  fit: "fit" | "zoom" | "stretch";
  streaming: boolean;
}

export interface XboxBridge {
  status(): Promise<XboxRemoteStatus>;
  signIn(): Promise<XboxRemoteStatus>;
  cancelSignIn(): Promise<XboxRemoteStatus>;
  openSignInPage(): Promise<void>;
  signOut(): Promise<XboxRemoteStatus>;
  consoles(refresh?: boolean): Promise<XboxConsoleInfo[]>;
  installed(consoleId: string): Promise<XboxInstalledGame[]>;
  wake(consoleId: string): Promise<void>;
  setDefault(consoleId: string | null): Promise<XboxRemoteStatus>;
  setFit(fit: string): Promise<XboxRemoteStatus>;
  play(req: { consoleId?: string | null; productId?: string | null; title?: string | null }): Promise<void>;
}

/** Greenlight (Xbox remote play) on this PC, as the app reports it. */
export interface GreenlightState {
  /** False on macOS, where LootDen has no download for it. */
  supported: boolean;
  /** The program that would run, when there is one. */
  exe: string | null;
  version: string | null;
  /** Whether that's LootDen's own copy (it can be updated and removed from here). */
  managed: boolean;
}

export interface StreamingStatus {
  hostname: string;
  sunshine: boolean;
  moonlight: boolean;
  /** Sunshine's login is saved, so LootDen keeps its games in Sunshine. */
  linked: boolean;
  streamGames: number;
}
