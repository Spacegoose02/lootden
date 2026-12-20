// Everything a front end (CLI, desktop app, Playnite bridge) needs from the client.
export { ApiError, GameServerClient } from "./api.js";
export { CONFIG_KEYS, configDir, configPath, defaults, loadConfig, saveConfigValue, type ClientConfig } from "./config.js";
export { listDrives, type Drive } from "./drives.js";
export { extractArchive, findSevenZip, type SevenZip } from "./extractor.js";
export { adoptFolder, detectSetup, exeStampOf, findCopies, listInstalled, saveManifest, uninstallGame, versionTag, type GameRef, type InstalledGame } from "./installed.js";
export { installGame, isManifest, LEGACY_MANIFEST_NAME, MANIFEST_NAME, pickGame, type InstallEvent, type InstallOptions } from "./installer.js";
export { checkTicket, installFromPeer, lanAddresses, PEER_PORT, PeerShare } from "./peer.js";
export { ActivityBoard, type ActivityItem, type ActivityKind } from "./activity.js";
export { RateMeter, formatEta, formatSize, progressLine } from "./rate.js";
export { DownloadQueue, QueueHold, type QueueItem, type QueueState } from "./queue.js";
export { clockMinutes, inWindow, RateLimiter } from "./throttle.js";
export { FILES_NAME, readRecord, recordFiles, repairGame, verifyGame, type VerifyResult } from "./verify.js";
export { installedRunners, installRunner, listRunnerReleases, preparePrefix, prefixDir, runnerCommand, WINE, type RunnerRelease } from "./runners.js";
export {
  addSteamShortcuts,
  listSteamShortcuts,
  parseBinaryVdf,
  removeSteamShortcuts,
  setCompatTool,
  shortcutAppId,
  steamRootOf,
  steamUsers,
  writeBinaryVdf,
  type SteamUser,
} from "./steamshortcuts.js";
export { findExecutable, launchAndTrack, listProcesses, processesIn, saveExecutable } from "./launcher.js";
export { backupStoreSaves, findStoreSaves, restoreStoreSaves, type SaveLocation } from "./storesaves.js";
export { commandFor, isLaunchUrl, launchActionAndTrack, runLaunchSteps, stepTarget, suspendProcesses, type Spawner } from "./launchactions.js";
export { cleanHueSyncPath, findHueSync, hueSyncCandidates, HueSyncControl, hueSyncPids, type HueSyncDeps } from "./huesync.js";
export { firstExisting, pcReport, runningStoreGames, streamingPaths } from "./presence.js";
export { missingSunshineApps, moonlightCommand, streamWithMoonlight, sunshineAppFor, syncSunshine } from "./streaming.js";
export { isRobloxPlayer, RobloxLogWatcher, setRobloxFullscreen, trackRoblox, withFullscreen } from "./roblox.js";
export * from "./emulators.js";
export * from "./arcade.js";
export * from "./teknoparrot.js";
export * from "./greenlight.js";
export { downloadLicences, installLicences, LICENCE_FOLDER, RPCS3_EXDATA } from "./licences.js";
export * from "./recomps.js";
export * from "./recompmods.js";
export { backupSaves, expandSavePath, restoreSaves } from "./saves.js";
export { installedTruckModKey, installTruckMod, linkTruckMod, listTruckMods, readTruckManifest, removeTruckMod, scanTruckMods, truckGameVersion, truckModsFolder, TRUCK_MODS_LIST } from "./truckmods.js";
export { findStardewDir, scanStardewMods, stardewDefaultDirs, syncStardewMods, STARDEW_TRACKING_FILE, type StardewSyncDeps } from "./stardewmods.js";
export { switchSaveSlot, type SaveSlotOptions } from "./saveslots.js";
export { offlineAllowance, watchPlayTime, type KeptAllowance, type PlayWatchOptions } from "./playtime.js";
export { findSetup, prepareGame, runLocalSetup, uploadInstalledFolder, type PrepareStep } from "./prepare.js";
export { applyUpdate, BACKUP_FOLDER, undoUpdate, UpdateMismatchError, updateProblem, type AppliedUpdate, type ApplyUpdateOptions } from "./updates.js";
export { dlcFiles, dlcReport, dlcToAdd, findGogDlc, localDlc, shareDlc, type FoundDlc, type ShareDlcOptions } from "./dlc.js";
export { scanStoreGames, STORE_SCANNERS, type StoreScanner } from "./stores/index.js";
export { StoreGamesCache } from "./stores/cache.js";
export { steamLibraryCover } from "./stores/steam.js";
export { LAUNCHER_SCHEME, resolveLauncherLink } from "./stores/launchers.js";
export { planStoreUninstall, REMOVE_PACKAGE_PS, START_UNINSTALLER_PS, type StoreUninstall } from "./stores/uninstall.js";
export { APP_PICTURE_MAX_BYTES, appNameFor, appPictureMime, appPictureName, cleanAppName, cleanAppPictures, cleanCustomApps, customAppCommand, findLaunchers, launcherIds, newCustomApp, probeThisPc, type AppCommand, type CustomApp, type FoundLauncher, type LauncherProbe } from "./apps.js";
export { findLocalScreenshots, type LocalScreenshot } from "./localshots.js";
export { applyTruckLoadOrder, enableTruckTextSaves, oldModsFolder, readTruckProfile, retireTruckModFiles, steamWorkshopSubscriptions, truckProfiles } from "./truckmodlist.js";
export { downloadWorkshopItem, ensureSteamCmd, installWorkshopItem, listWorkshopItems, removeWorkshopItem, steamCmdResult, type InstalledWorkshopItem } from "./workshop.js";
export { isStoreLaunchUrl, robloxPlaceOf, robloxPlayId } from "@lootden/shared";
export { cleanPolicy, KID_SEARCH, KID_SITES, safeSearchUrl, siteAllowed, type BrowserPolicy } from "@lootden/shared";
export { addressToUrl, cleanBookmarks, DEFAULT_BOOKMARKS, KID_BOOKMARKS, isBrowsable, launcherShortcuts, MAX_BOOKMARKS, SEARCH_ENGINES, siteName, type Bookmark, type LauncherShortcut, type SearchEngine } from "./browser.js";
export { XboxLive, XboxLiveError, XHomeSession, XBOX_CLIENT_ID, streamFailure, teredoClient, withTeredo, type XboxConsole, type XboxDeviceCode, type XboxInstalledGame, type XboxSavedSignIn, type XHomeState } from "./xboxlive.js";
