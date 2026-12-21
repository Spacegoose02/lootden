// Types and helpers shared by the server and the client.
// Keep this package dependency-free so both sides can import it anywhere.

export * from "./achievements.js";
export * from "./arcade.js";
export * from "./addons.js";
export * from "./browser.js";
export * from "./downloadlinks.js";
export * from "./emulators.js";
export * from "./family.js";
export * from "./helper.js";
export * from "./launch.js";
export * from "./organize.js";
import type { TogetherTag } from "./family.js";
export * from "./packages.js";
import type { KindReason, PackageKind } from "./packages.js";
export * from "./platforms.js";
export * from "./presence.js";
export * from "./dlc.js";
export * from "./recomps.js";
export * from "./roblox.js";
export * from "./truckmods.js";
export * from "./truckmodlist.js";
export * from "./stardewmods.js";
export * from "./romcheck.js";
export * from "./remoteplay.js";

export const API_VERSION = 1;

export type ArchiveKind = "zip" | "7z" | "rar";

export interface GameFile {
  /** Position in the game's file list; used in download URLs so no paths travel over the wire. */
  index: number;
  /** Path relative to the game's root, always with forward slashes. */
  path: string;
  size: number;
  /** Last modified time, ISO 8601. */
  modifiedAt: string;
  /** Set when the file is an archive (or the first/other volume of one) the client should unpack. */
  archive?: ArchiveKind;
}

export type ControllerSupport = "full" | "partial" | "none";

export interface AgeRating {
  /** Rating board, e.g. "ESRB", "PEGI", "USK". */
  organization: string;
  /** Rating as the board writes it, e.g. "E10+", "12", "M". */
  rating: string;
}

export interface GameSummary {
  /** Stable id derived from the game's path in the library. */
  id: string;
  title: string;
  /** Folder or file name in the library, relative to the games folder ("Emulation/ps1/Game" for emulated games). */
  source: string;
  /** "folder" = a directory of files; "archive" = a single archive file; "file" = a single ROM or disc image. */
  layout: "folder" | "archive" | "file";
  /** "pc", or the emulated system from Emulation/<platform>/. See PLATFORMS. */
  platform: string;
  sizeBytes: number;
  fileCount: number;
  /** True when at least one file needs unpacking after download. */
  packed: boolean;
  /**
   * "disc": a disc image (ISO) and "installer": a setup program. Both are installed once
   * on a PC with the app, then the installed folder is zipped back onto the server.
   */
  needsSetup: "disc" | "installer" | null;
  modifiedAt: string;
  /** When the server first saw this game. */
  addedAt: string;
  /** Server-relative URL of the cover image, when metadata has one. */
  coverUrl: string | null;
  genres: string[];
  releaseYear: number | null;
  /**
   * Full release date from metadata: "YYYY-MM-DD" when known, else "YYYY-MM" or "YYYY".
   * Missing from older servers.
   */
  releaseDate?: string | null;
  /** 0-100 critic/user rating when known. */
  rating: number | null;
  controllerSupport: ControllerSupport | null;
  /** True/false when known from age ratings or an admin override; null when unknown. */
  kidSafe: boolean | null;
  /** A full game, or an update or DLC package applied over an installed game. */
  kind: PackageKind;
  /** Version from the file or folder name: a game's own version, or the version an update brings it to. */
  version: string | null;
  /** Updates: the version that must be installed first, when the name says. */
  fromVersion: string | null;
  /** Updates and DLC: the library game they belong to; null when that game isn't on the server. */
  baseGameId: string | null;
  /** Why it counts as this kind; null for an ordinary game. */
  kindReason: KindReason | null;
  /**
   * Games: the newest version on the server, from the game's own name or its update
   * packages. Higher than version means an update is waiting. Null when nothing says.
   */
  latestVersion: string | null;
  /**
   * Games: what the daily update check found at GOG, itch.io or Steam; null when it hasn't
   * checked this game or had no store to compare with. Missing from older servers.
   */
  storeVersion?: StoreVersion | null;
  /** Ways to play it together (couch co-op, split screen...), from metadata or an admin. Missing from older servers. */
  together?: TogetherTag[];
}

/** The store's side of a game's version, from the daily update check. */
export interface StoreVersion {
  /** The store's current version, when it says one. */
  latest: string | null;
  source: "gog" | "steam" | "itch";
  /** True when the store has something newer than this copy. */
  behind: boolean;
}

export interface GameMetadata {
  provider: string;
  providerId: string;
  name: string;
  summary: string | null;
  coverUrl: string | null;
  screenshots: string[];
  genres: string[];
  themes: string[];
  gameModes: string[];
  releaseDate: string | null;
  rating: number | null;
  ageRatings: AgeRating[];
  controllerSupport: ControllerSupport | null;
  steamAppId: string | null;
  /** Manually matched by an admin; automatic refreshes leave it alone. */
  locked: boolean;
  fetchedAt: string;
}

export interface GameDetail extends GameSummary {
  files: GameFile[];
  metadata: GameMetadata | null;
  /** Server-relative URL of a wide background image, when there is one. */
  backgroundUrl: string | null;
  /** Admin overrides; null means "use metadata". cover/background: an image URL or "upload:..." */
  overrides: {
    title: string | null;
    kidSafe: boolean | null;
    controllerSupport: ControllerSupport | null;
    cover: string | null;
    background: string | null;
    /** Play-together tags an admin set; null means worked out from metadata. */
    together: TogetherTag[] | null;
    /** A version an admin typed in, for games whose file and folder names don't say. */
    version: string | null;
  };
  /**
   * Where the game keeps saves on a player's PC, for save sync. Uses %APPDATA%,
   * %LOCALAPPDATA%, %USERPROFILE%, %DOCUMENTS% and {game} (the install folder).
   */
  savePath: string | null;
  /** Updates and DLC on the server for this game, newest version first. */
  addons: GameSummary[];
  /** For an update or DLC: the game it belongs to. */
  baseGame: Pick<GameSummary, "id" | "title" | "coverUrl" | "version"> | null;
  /** Admin overrides for update and DLC matching; null means "worked out from the name". */
  /**
   * setup: an admin's word on whether it needs setting up ("disc", "installer", or "none" for a
   * ready-to-play game); null means worked out from the files.
   */
  packageOverrides: { kind: PackageKind | null; baseGameId: string | null; setup?: SetupOverride | null };
}

/** What an admin can say a PC game is, overriding the file check. */
export type SetupOverride = "disc" | "installer" | "none";

/** A save backup a player uploaded for one game. */
export interface SaveBackup {
  id: number;
  gameId: string;
  createdAt: string;
  size: number;
  /** The computer it came from, as the client named it. */
  device: string | null;
  /** What made it when not the game or its emulator: "recomp:<id>". Missing from older servers. */
  runner?: string | null;
}

export interface LibraryStats {
  gameCount: number;
  totalBytes: number;
  lastScanAt: string | null;
  lastScanMs: number | null;
  disk: { freeBytes: number; totalBytes: number } | null;
}

export interface HealthResponse {
  status: "ok";
  version: string;
  apiVersion: number;
}

export type Role = "admin" | "user";

export interface User {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  role: Role;
  /** Seed for the generated raccoon avatar; GET /api/avatars/<seed>.svg */
  avatar: string;
  /** Kid profiles only see games known to be kid-safe. */
  kidMode: boolean;
  hasPassword: boolean;
  createdAt: string;
  /** TinyAuth link: the forward-auth username, and whether a TinyAuth/OIDC sign-in is linked (missing on older servers). */
  sso?: { username: string | null; oidc: boolean };
}

/** GET/POST /api/users/:id/merge: rows per table that move to the kept profile, and the ones it already has its own copy of. */
export interface ProfileMerge {
  keep?: User;
  drop?: User;
  user?: User;
  moved: Record<string, number>;
  dropped: Record<string, number>;
}

/** GET /api/me/sso: this account's TinyAuth link, and the TinyAuth sign-in this browser is using, if any. */
export interface SsoLinkStatus {
  username: string | null;
  oidc: boolean;
  /** OIDC sign-in is set up, so "Link with <name>" can start one. */
  oidcEnabled: boolean;
  oidcName: string;
  /** Forward-auth login is set up. */
  headerEnabled: boolean;
  /** The TinyAuth username the proxy sent with this request, when it's from a trusted proxy. */
  seen: string | null;
  /** Another account already holds the seen username. */
  seenTaken: boolean;
}

export interface ApiTokenInfo {
  id: number;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface AuthProviders {
  local: boolean;
  /** appHandoff: the desktop app can sign in through the system browser. */
  oidc: { enabled: boolean; name: string; appHandoff?: boolean };
  /** Reverse-proxy login such as TinyAuth forward auth. */
  header: boolean;
  /** True until the first admin account exists. */
  setupRequired: boolean;
  /** A code from another signed-in device works here (missing on older servers). */
  pairing?: boolean;
}

export type ActivityEvent = "installed" | "uninstalled" | "played";

export interface UserGameState {
  gameId: string;
  device: string;
  installedAt: string | null;
  uninstalledAt: string | null;
  installPath: string | null;
  playtimeSeconds: number;
  lastPlayedAt: string | null;
}

const ARCHIVE_PATTERNS: Array<[RegExp, ArchiveKind]> = [
  [/\.zip$/i, "zip"],
  [/\.z\d{2}$/i, "zip"],
  [/\.zip\.\d{3}$/i, "zip"],
  [/\.7z$/i, "7z"],
  [/\.7z\.\d{3}$/i, "7z"],
  [/\.rar$/i, "rar"],
  [/\.r\d{2}$/i, "rar"],
];

/** Detects archive files, including the extra volumes of split archives. */
export function archiveKindOf(fileName: string): ArchiveKind | undefined {
  for (const [pattern, kind] of ARCHIVE_PATTERNS) {
    if (pattern.test(fileName)) return kind;
  }
  return undefined;
}

export interface ArchiveSet {
  kind: ArchiveKind;
  /** The volume to hand to the extractor. */
  first: string;
  /** Every file belonging to the set, first volume included; all are removed after a successful unpack. */
  volumes: string[];
}

/**
 * Groups archive paths into sets so split archives are extracted once and all
 * their volumes are cleaned up together. Handles:
 *   game.part1.rar / game.part01.rar ...   (RAR5 style)
 *   game.rar + game.r00, game.r01 ...      (old RAR style)
 *   game.7z.001, game.7z.002 ...
 *   game.zip.001 ... / game.zip + game.z01 ...
 * Paths keep their directory, so volumes only group within the same folder.
 */
export function groupArchiveSets(paths: string[]): ArchiveSet[] {
  const sets = new Map<string, ArchiveSet>();
  const add = (key: string, kind: ArchiveKind, path: string, isFirst: boolean) => {
    let set = sets.get(key);
    if (!set) {
      set = { kind, first: "", volumes: [] };
      sets.set(key, set);
    }
    set.volumes.push(path);
    if (isFirst) set.first = path;
  };

  for (const path of paths) {
    let m: RegExpMatchArray | null;
    if ((m = path.match(/^(.*)\.part(\d+)\.rar$/i))) {
      add(`rar:${m[1]!.toLowerCase()}`, "rar", path, Number(m[2]) === 1);
    } else if ((m = path.match(/^(.*)\.(rar|r\d{2})$/i))) {
      add(`rar:${m[1]!.toLowerCase()}`, "rar", path, m[2]!.toLowerCase() === "rar");
    } else if ((m = path.match(/^(.*)\.(7z|zip)\.(\d{3})$/i))) {
      const kind = m[2]!.toLowerCase() as ArchiveKind;
      add(`${kind}:${m[1]!.toLowerCase()}`, kind, path, Number(m[3]) === 1);
    } else if ((m = path.match(/^(.*)\.(zip|z\d{2})$/i))) {
      add(`zip:${m[1]!.toLowerCase()}`, "zip", path, m[2]!.toLowerCase() === "zip");
    } else if ((m = path.match(/^(.*)\.7z$/i))) {
      add(`7z:${m[1]!.toLowerCase()}`, "7z", path, true);
    }
  }

  return [...sets.values()]
    .filter((s) => s.first !== "")
    .map((s) => ({ ...s, volumes: [...s.volumes].sort() }));
}

/**
 * Volumes that a split archive set is missing, going by the numbering: a gap ("part3" of
 * part1..part5), or the first volume when only later ones are there. Returns the missing
 * file paths, so an import can say what's absent. A missing last volume can't be told from
 * the names; 7-Zip notices that when it unpacks.
 */
export function missingArchiveVolumes(paths: string[]): string[] {
  type Volumes = { numbers: Set<number>; head: boolean; make: (n: number) => string; headName: string | null };
  const sets = new Map<string, Volumes>();
  const get = (key: string, init: () => Volumes) => {
    let s = sets.get(key);
    if (!s) sets.set(key, (s = init()));
    return s;
  };
  for (const p of paths) {
    let m: RegExpMatchArray | null;
    if ((m = p.match(/^(.*)\.part(\d+)\.rar$/i))) {
      const [, base, num] = m as unknown as [string, string, string];
      const s = get(`part:${base.toLowerCase()}`, () => ({ numbers: new Set(), head: true, make: (n) => `${base}.part${String(n).padStart(num.length, "0")}.rar`, headName: null }));
      s.numbers.add(Number(num));
    } else if ((m = p.match(/^(.*)\.(rar|r(\d{2}))$/i))) {
      const [, base, , num] = m as unknown as [string, string, string, string | undefined];
      const s = get(`rar:${base.toLowerCase()}`, () => ({ numbers: new Set(), head: false, make: (n) => `${base}.r${String(n - 1).padStart(2, "0")}`, headName: `${base}.rar` }));
      // Old-style RAR: .rar first, then .r00, .r01 ...; numbered here from 1 so .r00 is 1.
      if (num === undefined) s.head = true;
      else s.numbers.add(Number(num) + 1);
    } else if ((m = p.match(/^(.*)\.(7z|zip)\.(\d{3})$/i))) {
      const [, base, ext, num] = m as unknown as [string, string, string, string];
      const s = get(`${ext.toLowerCase()}:${base.toLowerCase()}`, () => ({ numbers: new Set(), head: true, make: (n) => `${base}.${ext}.${String(n).padStart(3, "0")}`, headName: null }));
      s.numbers.add(Number(num));
    } else if ((m = p.match(/^(.*)\.(zip|z(\d{2}))$/i))) {
      const [, base, , num] = m as unknown as [string, string, string, string | undefined];
      const s = get(`zip:${base.toLowerCase()}`, () => ({ numbers: new Set(), head: false, make: (n) => `${base}.z${String(n).padStart(2, "0")}`, headName: `${base}.zip` }));
      if (num === undefined) s.head = true;
      else s.numbers.add(Number(num));
    }
  }
  const missing: string[] = [];
  for (const s of sets.values()) {
    // A plain .rar or .zip on its own isn't split.
    if (!s.numbers.size) continue;
    const max = Math.max(...s.numbers);
    // .part1.rar and .7z.001 count from 1; .r00 is stored as 1 above; .z01 counts from 1.
    for (let n = 1; n <= max; n++) if (!s.numbers.has(n)) missing.push(s.make(n));
    // Old-style RAR needs its .rar (the first volume); a .z01 set needs its .zip (the last one).
    if (!s.head && s.headName) missing.push(s.headName);
  }
  return missing;
}

/** Setup programs, uninstallers, redistributables and tools: executables that are never the game itself. */
export const NOT_THE_GAME_EXE =
  /^(unins\d*|setup.*|install(er)?.*|autorun|vc_?redist.*|vcredist.*|dxsetup|dxwebsetup|directx.*|dotnet.*|ndp\d+.*|ue4prereq.*|uepre.*|physx.*|oalinst|crashreport.*|crashhandler.*|unitycrashhandler.*|errorreporter|easyanticheat.*|cleanup|config(uration)?|settings|7z.*|unrar|quicksfv|.*_?be|steam_?api.*)$/i;
const REDIST_FOLDER = /(^|\/)(_?redist|_commonredist|directx|support|__installer|redistributables?|.*prereq.*)\//i;
/** Scene release folders beside a disc image that hold a cracked .exe, not an installed game. */
const CRACK_FOLDER = /(^|\/)(crack|cracked|codex|plaza|skidrow|reloaded|cpy|fairlight|prophet|hoodlum|razor1911|tinyiso|dodi|empress|rune|tenoke|flt)\//i;

/**
 * Disc images and setup programs that need installing once before the game can be played.
 * - "disc": an ISO, MDF/MDS, NRG, CUE/BIN or CCD/IMG image, with no installed game beside it
 *   (an installed game can carry disc images as data, such as a collection of classic games).
 * - "installer": a setup or install program (.exe or .msi) near the top, with either its
 *   data files beside it (setup-1.bin, data.cab, multi-part .bin sets) or no other program
 *   that could be the game. An installed game always has its own executable, so it never matches.
 */
export function setupKindOf(files: Array<{ path: string }>): "disc" | "installer" | null {
  const names = files.map((f) => f.path.replace(/\\/g, "/").toLowerCase());
  const base = (n: string) => n.slice(n.lastIndexOf("/") + 1);
  const games = names.filter((n) => /\.exe$/.test(n) && !REDIST_FOLDER.test(n) && !NOT_THE_GAME_EXE.test(base(n).replace(/\.exe$/, "")));
  if (names.some((n) => /\.(iso|mdf|mds|nrg|cue|ccd)$/.test(n)) && !games.some((n) => !CRACK_FOLDER.test(n))) return "disc";
  const dir = (n: string) => n.slice(0, n.lastIndexOf("/") + 1);
  const top = names.filter((n) => n.split("/").length <= 2);
  const setups = top.filter((n) => /^(setup|install(er)?)[^/]*\.(exe|msi)$/.test(base(n)) || /\.msi$/.test(n));
  if (!setups.length) return null;
  // Numbered data files in the setup program's folder: setup_game-1.bin, data1.cab, part-01.bin.
  const setupDirs = new Set(setups.map(dir));
  if (names.some((n) => setupDirs.has(dir(n)) && /(^setup[^/]*\.bin|\d+\.bin|\.cab|\.w\d{2})$/.test(base(n)))) return "installer";
  return games.length ? null : "installer";
}

/** Makes a string safe to use as a single folder name on Windows and Linux. */
export function safeFolderName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  const reserved = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
  if (!cleaned || reserved.test(cleaned)) return `game-${cleaned || "untitled"}`;
  return cleaned;
}

/** A game from a metadata service that may not be in the library: release calendar and Discover. */
export interface GameListing {
  provider: string;
  providerId: string;
  name: string;
  /** YYYY-MM-DD when the day is known. */
  releaseDate: string | null;
  /** The date as the service words it when the day isn't known ("Q1 2027", "Coming soon"). */
  dateText: string | null;
  /** Portrait cover, when the service has one. */
  coverUrl: string | null;
  /** Wide image for cards. */
  imageUrl: string | null;
  platforms: string[];
  genres: string[];
  /** The game's page on the service. */
  url: string | null;
  /** The library game with the same title, when there is one. */
  libraryId: string | null;
  /** On the household wishlist. */
  wishlisted?: boolean;
  /** Calendar entries people added themselves: their note, and whether this viewer may delete it. */
  note?: string | null;
  canDelete?: boolean;
}

/** Everything the Discover game page shows about a game that may not be in the library. */
export interface GameInfo extends GameListing {
  summary: string | null;
  screenshots: string[];
  /** A YouTube video id, or a direct video file from the store. */
  trailer: { youtubeId: string } | { url: string; poster: string | null } | null;
  /** 0-100 critic/user rating when known. */
  rating: number | null;
  developers: string[];
  ageRatings: AgeRating[];
}

/**
 * A guide or link on a game's page. Shared ones (added by an admin) show for everyone who can
 * see the game; the rest are only the profile's own. A link opens `url`; a written guide shows
 * `body`; one can have both (a wiki page with your own notes on it).
 */
export interface GameGuide {
  id: number;
  gameId: string;
  title: string;
  url: string | null;
  body: string | null;
  shared: boolean;
  /** Whether the person asking can edit or delete it: their own, or a shared one for admins. */
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A game's manual: a PDF that came in its files, or one an admin uploaded. */
export interface GameManual {
  name: string;
  /** Server-relative URL that opens the PDF in the browser. */
  url: string;
  uploaded: boolean;
}

/** A Steam Workshop item (a mod, map or skin) for a game. */
export interface WorkshopItem {
  id: string;
  /** The Steam app it belongs to. */
  appId: string;
  title: string;
  previewUrl: string | null;
  sizeBytes: number;
  updatedAt: string | null;
  subscriptions: number;
  summary: string;
  url: string;
}

/** Where a game's Workshop items come from and go: its Steam app, and the folder in its install they're copied to. */
export interface WorkshopSettings {
  /** The admin's pick, else the Steam app the metadata matched; null when neither is known. */
  appId: string | null;
  /** Relative to the game's install folder, e.g. "Mods". Empty: the app asks for one before installing. */
  modsPath: string;
  /** A Steam Web API key is set, so the Workshop can be browsed and searched (details by link always work). */
  canBrowse: boolean;
}

/** A Workshop mods folder inside a game's install ("Mods", "Content/Workshop"): relative, no "..", no drive letters. "" when unset. */
export function workshopModsPath(input: unknown): string {
  const p = String(input ?? "").trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/\/+$/, "");
  if (!p) return "";
  if (p.startsWith("/") || /^[a-z]:/i.test(p) || p.split("/").some((s) => s === ".." || s === "." || s === "")) {
    throw new Error("The mods folder is a folder inside the game's install, like Mods or Content/Workshop");
  }
  return p.slice(0, 200);
}
export * from "./integrations.js";
export * from "./licences.js";
