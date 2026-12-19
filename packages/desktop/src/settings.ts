import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Bookmark, BrowserPolicy, CustomApp, KeptAllowance, SearchEngine } from "@lootden/client";
import type { GlobalLaunchScripts, LaunchProfile, StreamFit } from "@lootden/shared";

export interface DesktopSettings {
  serverUrl: string;
  /** Personal API token for this computer, created after the first sign-in. */
  apiToken: string;
  /** Whose profile apiToken belongs to, and every profile's own token on this PC, so play time goes to whoever is signed in. */
  apiTokenUser?: number;
  profileTokens?: Record<string, string>;
  /** Today's play time allowance as the server last gave it, for limits while offline. */
  keptAllowance?: KeptAllowance;
  /** Whose saves are in each game's save folder now (game id to profile id), for save slots. */
  saveOwners?: Record<string, number>;
  /** Where games go by default. */
  installDir: string;
  /** Every folder games have been installed to, so they can be found again. */
  libraryDirs: string[];
  keepArchives: boolean;
  /** Start in fullscreen "couch" mode (handhelds, TVs). */
  fullscreen: boolean;
  /** Handheld mode: full screen, larger UI, opens in front at login. "auto" turns it on for small touchscreen PCs (ROG Ally, Steam Deck, Legion Go). */
  handheld: "auto" | "on" | "off";
  /** Emulators, their BIOS files and saves. Empty means the app's data folder. */
  toolsDir: string;
  /** Closing the window keeps the app in the system tray, tracking play time and installs. */
  closeToTray: boolean;
  /** Download new app versions from the server and install them when the app is idle. */
  autoUpdate: boolean;
  /** Install app updates that don't match a GitHub release's SHA256SUMS (your own builds, PCs without internet). Settings file only. */
  allowUnverifiedUpdates?: boolean;
  /** Start with the computer (in the tray). */
  openAtLogin: boolean;
  /** The "still running in the tray" hint was shown once. */
  trayHintShown: boolean;
  /** Play time recorded while the server couldn't be reached, with whose profile played it, sent when the app is back online. */
  pendingPlays: Array<{ gameId: string; seconds: number; playedAt: string; userId?: number }>;
  /** Other stores' games on this PC: launchers not to look in, and extra folders to look in (picked in Profile, This computer). */
  storeScan: { disabled: string[]; folders: string[] };
  /** The web UI's theme colours (#hex), so the offline page looks like the app. Missing until the app has been online. */
  offlineTheme?: Record<string, string>;
  /** The built-in browser's start page sites. Missing means the defaults. */
  browserBookmarks?: Bookmark[];
  browserSearch?: SearchEngine;
  /** The browser's ad and tracker blocker (on unless switched off), and the sites it's paused on. Kid-safe browsing always blocks. */
  browserAdblock?: boolean;
  browserAdblockPaused?: string[];
  /** The browser rules the server last gave for the person signed in here, for when it can't be reached. */
  browserPolicy?: BrowserPolicy;
  /** How Xbox streams (remote play, cloud gaming) fill the screen: "fit", "zoom" or "stretch". */
  streamFit?: StreamFit;
  /** The Microsoft account signed in for LootDen's own Xbox remote play (refresh token JSON, sealed with the OS keychain when it can be). */
  xboxSignIn?: { data: string; sealed: boolean };
  /** The console Play remotely streams when none is named. */
  xboxConsole?: string;
  /** Links from LootDen's pages open in the built-in browser instead of the system one. "auto" does so in handheld mode. */
  browserLinks?: "auto" | "on" | "off";
  /** ATS and ETS2 mod folders picked on this PC (a custom -homedir); missing means the usual one in Documents. */
  truckModFolders?: Partial<Record<"ats" | "ets2", string>>;
  /** Stardew Valley's folder picked on this PC; missing means LootDen finds it (its install, Steam, GOG). */
  stardewGameDir?: string;
  /** Match the Mods folder to the shared Stardew mod set before the game starts (on unless switched off). */
  stardewAutoSync?: boolean;
  /** Add DLC that another PC shared to the games installed here (on unless switched off). */
  autoAddDlc?: boolean;
  /** Also switch off Stardew mods that aren't in the shared set, so every PC loads the same mods (on unless switched off). */
  stardewStrict?: boolean;
  /** Sunshine's web login on this PC (the password sealed with the OS keychain when it can be), and the LootDen games added to it. */
  sunshine?: { user: string; pass: string; sealed: boolean; streamGames: string[] };
  /** Launch options per game on this PC (keyed by launchKey): extra ways to start it and steps before and after. */
  launchProfiles?: Record<string, LaunchProfile>;
  /** Steps every game runs before it starts and after it closes. */
  launchScripts?: GlobalLaunchScripts;
  /** Programs the person allowed launch options to start, so changing a profile only asks about new ones. */
  allowedPrograms?: string[];
  /** "Playing …" on Discord, through a Discord application's id. */
  discord?: { enabled: boolean; clientId: string };
  /** Windows: start Philips Hue Sync (the PC app) when a game starts and close it when the last game closes. "" exe means found by itself. */
  hueSync?: { enabled: boolean; exe: string };
  /** A full-screen picture of the game while it loads: "handheld" only in handheld mode. */
  splash?: "off" | "handheld" | "on";
  /** Ctrl+Shift+P (or the game page) pauses and resumes the running game. */
  suspendKey?: boolean;
  /** The controller combo that brings up the in-game menu over a running game. Missing means View + Menu. */
  overlay?: "view-menu" | "guide" | "off";
  /** Back up other stores' games' saves (found through Ludusavi's list) after playing them. Off only when false. */
  storeSaves?: boolean;
  /** Downloads on this PC: a speed limit in KB/s (0 is none), how many at once, and an optional daily window ("23:00" to "07:00"). */
  downloads?: { limitKBps: number; maxAtOnce: number; window: { from: string; to: string } | null };
  /** LAN copies: share installed LootDen games with the other PCs at home (off only when false). */
  shareGames?: boolean;
  /** The key the server signs LAN copy tickets for this PC with. */
  peerKey?: string;
  /** Linux: the Proton build (a folder under the tools folder's runners), or "wine", Windows games start with: for every game, and per game. */
  linuxRunner?: { default: string; games: Record<string, string> };
  /** Add to Steam: which Steam account's library LootDen's games go in (its userdata id). */
  steamUser?: string;
  /** The Library's Apps on this PC: programs added by hand, and apps (found launchers or added ones) hidden from the list. */
  apps?: { custom: CustomApp[]; hidden: string[] };
}

export function defaultSettings(): DesktopSettings {
  const installDir = process.platform === "win32" ? "C:\\Games" : path.join(os.homedir(), "Games");
  return { serverUrl: "", apiToken: "", installDir, libraryDirs: [installDir], keepArchives: false, fullscreen: false, handheld: "auto", toolsDir: "", closeToTray: true, autoUpdate: true, openAtLogin: false, trayHintShown: false, pendingPlays: [], storeScan: { disabled: [], folders: [] } };
}

export class SettingsStore {
  private value: DesktopSettings;

  constructor(private readonly file: string) {
    try {
      this.value = { ...defaultSettings(), ...JSON.parse(readFileSync(file, "utf8")) };
    } catch {
      this.value = defaultSettings();
    }
  }

  get(): DesktopSettings {
    const scan = this.value.storeScan ?? { disabled: [], folders: [] };
    return { ...this.value, libraryDirs: [...this.value.libraryDirs], pendingPlays: [...this.value.pendingPlays], storeScan: { disabled: [...(scan.disabled ?? [])], folders: [...(scan.folders ?? [])] } };
  }

  update(patch: Partial<DesktopSettings>): DesktopSettings {
    this.value = { ...this.value, ...patch };
    if (!this.value.libraryDirs.includes(this.value.installDir)) this.value.libraryDirs.push(this.value.installDir);
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.value, null, 2));
    return this.get();
  }
}
