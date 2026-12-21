import { desktop } from "./desktop";
import type {
  ProfileMerge,
  ArcadeLobby,
  RecompInfo,
  GameCompat,
  PriceSettings,
  WishPrice,
  GameMarks,
  MarksPatch,
  SmartRules,
  AchievementSummary,
  GameAchievements,
  AchievementSource,
  AchievementView,
  Allowance,
  NowPlaying,
  PcInfo,
  RefreshCandidate,
  DlcCandidate,
  DlcShareJob,
  RefreshJob,
  GameNight,
  GameNightPick,
  Screenshot,
  StreamHost,
  Level,
  PlayerStats,
  PlayLimits,
  TimeRequest,
  WeeklyRecap,
  BrowserPolicy,
  AddonView,
  RobloxGame,
  StoreGame,
  StoreGameDetail,
  ApiTokenInfo,
  AuthProviders,
  EmulatorInfo,
  Platform,
  ServerBiosFile,
  GameLicence,
  RomCheck,
  RomCheckProgress,
  RomDat,
  GameDetail,
  GameInfo,
  GameGuide,
  GameManual,
  GameListing,
  GameSummary,
  LibraryStats,
  SaveBackup,
  User,
  SsoLinkStatus,
  UserGameState,
  WorkshopItem,
  WorkshopSettings,
  TruckGame,
  TruckMod,
  StardewMod,
  StardewModSet,
  TrackedTruckMod,
  TrackedTruckModInput,
  TruckLoadOrder,
  ActiveTruckMod,
  HelperAccess,
  HelperChatRequest,
  HelperSettings,
  HelperSettingsView,
  HelperStatus,
  HelperUsageReport,
} from "@lootden/shared";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** In the desktop app, a server that stopped answering hands over to the app's offline library. */
let offlineCheck: Promise<unknown> | null = null;
function serverUnreachable(): ApiError {
  if (desktop?.goOffline && !offlineCheck) offlineCheck = desktop.goOffline().catch(() => false).finally(() => setTimeout(() => (offlineCheck = null), 10_000));
  return new ApiError("Can't reach the LootDen server", 0);
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw serverUnreachable();
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? failedMessage(res.status), res.status);
  return data as T;
}

/** What to say when the answer has no error of its own, usually because a proxy in front of the server answered. */
function failedMessage(status: number): string {
  if (status === 504) return "The server took too long to answer (504). Try again in a moment.";
  if (status === 502 || status === 503) return `The server isn't answering right now (${status}). Try again in a moment.`;
  return `Request failed (${status})`;
}

export interface Me {
  user: User | null;
  role: "admin" | "user";
  via: string;
}

export interface HomeData {
  featured: Array<GameSummary & { backgroundUrl: string | null; blurb: string | null }>;
  /** Continue playing's games also carry when they were last played (newer servers). */
  sections: Array<{ id: string; title: string; games: Array<GameSummary & { lastPlayedAt?: string }> }>;
  /** The PC game this person played last, to pick up where they left off. Missing from older servers. */
  resume?: (GameSummary & { backgroundUrl: string | null; blurb: string | null; playtimeSeconds: number; lastPlayedAt: string }) | null;
}

export interface Candidate {
  provider: string;
  providerId: string;
  name: string;
  year: number | null;
  coverUrl: string | null;
  score: number;
}

export interface NewsItem {
  feedId: string;
  feedTitle: string;
  title: string;
  link: string;
  publishedAt: string | null;
  summary: string;
  image: string | null;
}

export interface EmulationOverview {
  platforms: Platform[];
  emulators: EmulatorInfo[];
  /** Systems in the library with game counts. */
  library: Array<{ id: string; count: number; sizeBytes: number }>;
  bios: ServerBiosFile[];
  ps2Browser: Ps2BrowserStatus;
}

/** Whether PS2 games play in the browser on this server (TabStationToo), and why not. */
export interface Ps2BrowserStatus {
  enabled: boolean;
  installed: boolean;
  bios: string | null;
  available: boolean;
  reason: string | null;
}

export interface GameFilters {
  search?: string;
  genre?: string;
  controller?: string;
  kidSafe?: boolean;
  missingMetadata?: boolean;
  platform?: string;
  /** "update", "dlc" or "addon" (both) list packages instead of games. */
  kind?: string;
  sort?: string;
  order?: string;
}

const qs = (o: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "" && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export interface ReleaseRules {
  mustContain: string[];
  mustNotContain: string[];
  preferred: string[];
  minSizeMb: number;
  maxSizeMb: number;
  minSeeders: number;
  preferProtocol: "torrent" | "usenet" | "any";
  blockedIndexers: string[];
}

export interface PasskeyInfo {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface MfaStatus {
  totp: boolean;
  passkeys: PasskeyInfo[];
  recoveryLeft: number;
}

export type AlertKind = "released" | "found" | "grabbed" | "imported" | "updates" | "flagged" | "sources" | "failed" | "test";

export interface Connectors {
  qbittorrent: { url: string; username: string; password: string; category: string; savePath: string };
  transmission: { url: string; username: string; password: string; category: string; savePath: string };
  deluge: { url: string; password: string; category: string; savePath: string };
  torrentClient: "qbittorrent" | "transmission" | "deluge";
  sabnzbd: { url: string; apiKey: string; category: string };
  prowlarr: { url: string; apiKey: string; categories: number[] };
  import: {
    mode: "copy" | "move" | "off";
    pathMappings: Array<{ from: string; to: string }>;
    tidy: { stripJunk: boolean; extract: boolean; repack: "zip" | "folder"; installers?: boolean };
    folder: string;
    autoImportFolder: boolean;
  };
  itch: { apiKey: string };
  rules: ReleaseRules;
  wanted: { autoSearch: boolean; autoGrab: boolean; intervalHours: number; onlyReleased: boolean };
  notify: { appriseUrl: string; appriseTargets: string; chatWebhook: string } & Record<"released" | "found" | "grabbed" | "imported" | "updates" | "flagged" | "sources" | "requests" | "deals" | "installed" | "timeLimit" | "gameNight" | "saveFailed", boolean>;
  scan: { clamav: "off" | "clamd" | "clamscan"; clamdHost: string; clamdPort: number; virusTotalKey: string; hold: boolean };
  nexus: { apiKey: string };
  hltb: { enabled: boolean };
}

export interface SourceConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  perMinute: number;
  perHour: number;
  extraHosts: string[];
  onMyNetwork: boolean;
  /** The admin's name for the source; "" uses the default name. */
  displayName: string;
}

export interface ReleaseSourceView {
  id: string;
  /** The admin's name for the source when set, else defaultName. */
  name: string;
  defaultName: string;
  /** Whether the source can be given its own name (RSS/Atom and JSON feeds). */
  nameable: boolean;
  description: string;
  needsKey: boolean;
  defaultBaseUrl: string;
  config: SourceConfig;
  status: { lastRunAt: string | null; error: string | null; items: number; usedThisHour: number };
}

export interface SourceRelease {
  id: string;
  source: string;
  sourceName: string;
  title: string;
  date: string | null;
  platform: string | null;
  url: string | null;
  image?: string | null;
  summary?: string | null;
  details?: Record<string, string>;
  /** The source's own links to the release (mirrors), when it gives any. */
  downloads?: Array<{ title?: string | null; uris: string[]; size?: string | null }>;
  seenAt: string;
}

export interface Alert {
  id: number;
  kind: AlertKind;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  read: boolean;
}

export interface ScanRecord {
  id: number;
  name: string;
  path: string;
  heldPath: string | null;
  status: "clean" | "flagged" | "error" | "released" | "deleted";
  findings: Array<{ file: string; threat: string; engine: string }>;
  scannedAt: string;
}

export interface VersionCheck {
  gameId: string;
  current: string | null;
  latest: string | null;
  source: "gog" | "steam" | "itch" | null;
  detail: string | null;
  url: string | null;
  behind: boolean;
  checkedAt: string;
}

/** A game someone asked for (see the server's news/requests.ts). */
export interface GameRequest {
  id: number;
  title: string;
  url: string | null;
  image: string | null;
  steamAppId: number | null;
  note: string | null;
  status: "pending" | "declined" | "searching" | "downloading" | "ready";
  requestedBy: { id: number; name: string };
  createdAt: string;
  decidedAt: string | null;
  reason: string | null;
  libraryId: string | null;
}

export const BACKLOG = ["backlog", "playing", "done", "completed", "shelved", "dropped", "wishlist"] as const;
export type BacklogStatus = (typeof BACKLOG)[number];
export const BACKLOG_LABELS: Record<BacklogStatus, string> = { backlog: "Backlog", playing: "Playing", done: "Beaten", completed: "Completed 100%", shelved: "On hold", dropped: "Dropped", wishlist: "Want to play" };

export interface Journal {
  gameId: string;
  status: BacklogStatus | null;
  rating: number | null;
  notes: string;
  entries: Array<{ id: number; text: string; createdAt: string }>;
  updatedAt: string | null;
}

export interface TimeToBeat {
  main: number | null;
  normally: number | null;
  completely: number | null;
  count: number;
  /** Missing from servers before HowLongToBeat support (always IGDB then). */
  source?: "hltb" | "igdb";
  url?: string;
}

export interface NexusMod {
  id: number;
  name: string;
  summary: string;
  picture: string | null;
  author: string;
  endorsements: number;
  url: string;
}

export interface LibraryStatsDetail {
  gameCount: number;
  totalBytes: number;
  averageRating: number | null;
  controller: { full: number; partial: number };
  kidSafe: number;
  platforms: Array<{ id: string; name: string; count: number; bytes: number }>;
  genres: Array<{ name: string; count: number }>;
  releaseYears: Array<{ from: number; count: number }>;
  addedByMonth: Array<{ month: string; count: number }>;
  playtime: Array<{ name: string; seconds: number }>;
  mostPlayed: Array<{ id: string; title: string; seconds: number }>;
  biggest: Array<{ id: string; title: string; bytes: number }>;
  backlog: Record<BacklogStatus, number> | null;
}

export interface BacklogData {
  items: Array<{ gameId: string; status: BacklogStatus; rating: number | null; updatedAt: string; game: GameSummary; playtimeSeconds: number }>;
  counts: Record<BacklogStatus, number>;
  unsorted: number;
}

export interface FolderItem {
  name: string;
  sizeBytes: number;
  modifiedAt: string;
  settling: boolean;
  /** Why it isn't the whole game yet (parts still downloading or missing). */
  incomplete: string | null;
  status: "new" | "importing" | "imported" | "failed" | "skipped";
  target: string | null;
  error: string | null;
  progress: ImportProgress | null;
}

export interface FreeGame {
  store: "epic" | "steam" | "gog" | "itch" | "prime";
  title: string;
  url: string;
  image: string | null;
  endsAt: string | null;
  startsAt: string | null;
  upcoming: boolean;
  kind: "giveaway" | "free";
  canAdd: boolean;
}

export interface GameUpdate {
  title: string;
  date: string;
  url: string;
  body: string;
  patchNotes: boolean;
}

export interface SearchResult {
  guid: string;
  title: string;
  sizeBytes: number;
  indexer: string;
  protocol: "torrent" | "usenet";
  downloadUrl: string;
  infoUrl: string | null;
  seeders: number | null;
  leechers: number | null;
  publishedAt: string | null;
  allowed?: boolean;
  reason?: string | null;
  best?: boolean;
}

export interface LiveDownload {
  client: string;
  id: string;
  name: string;
  sizeBytes: number;
  progress: number;
  downloadSpeed: number;
  etaSeconds: number | null;
  state: string;
  path: string | null;
}

export interface DownloadRecord {
  id: number;
  client: string;
  name: string;
  addedAt: string;
  status: string;
  importedPath: string | null;
  error: string | null;
  live: LiveDownload | null;
  progress?: ImportProgress | null;
}

export interface ImportProgress {
  stage: "copying" | "unpacking" | "installing" | "cleaning" | "zipping";
  percent: number | null;
}

export type WishSource = { kind: "steam" | "manual"; name: string } | { kind: "feed"; id: number; name: string };
export interface WishItem {
  id: number;
  title: string;
  steamAppId: number | null;
  url: string | null;
  image: string | null;
  releaseDate: string | null;
  dateText: string | null;
  sources: WishSource[];
  addedAt: string;
  libraryId: string | null;
  monitored: boolean;
  searchedAt: string | null;
  found: { title: string; indexer: string; sizeBytes: number; protocol: "torrent" | "usenet"; seeders: number | null; url: string } | null;
  downloadId: number | null;
}
export interface WishFeed {
  id: number;
  url: string;
  name: string;
  checkedAt: string | null;
  error: string | null;
  itemCount: number;
}
export interface WishlistState {
  items: WishItem[];
  steam: { steamId: string; profile: string; syncedAt: string | null; error: string | null; count: number; autoSync?: boolean } | null;
  feeds: WishFeed[];
}

export interface Integrations {
  settings: {
    publicUrl: string;
    igdb: { clientId: string; clientSecret: string };
    rawg: { apiKey: string };
    steamgriddb: { apiKey: string };
    screenscraper: { devId: string; devPassword: string; username: string; password: string };
    thegamesdb: { apiKey: string };
    launchbox: { enabled: boolean };
    metadataOrder: { pc: MetadataSourceEntry[]; emulated: MetadataSourceEntry[] };
    oidc: { issuer: string; clientId: string; clientSecret: string; name: string; adminGroup: string; autoCreate: boolean };
  };
  fromEnvironment: string[];
  callbackUrl: string | null;
  /** Metadata sources that have their keys (or need none). */
  ready: string[];
}

export interface MetadataSourceEntry {
  id: string;
  on: boolean;
}

export interface ArtworkOption {
  url: string;
  thumb: string;
  width: number;
  height: number;
  source: string;
}

export interface ClientFile {
  name: string;
  size: number;
  modifiedAt: string;
  platform: "windows" | "linux" | "android" | "playnite" | "other";
  kind: string;
}

export interface ListingResult {
  source: string;
  items: GameListing[];
}

export interface Video {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  channel: string;
  publishedAt: string | null;
}

export interface VideoGroup {
  id: string;
  title: string;
  intervalMinutes: number;
  channels: Array<{ id: string; name: string }>;
}

/** A store game's address on the server. Games only found on this PC send their title along. */
export const storeGamePath = (addon: string, id: string) => `/api/store-games/${encodeURIComponent(addon)}/${encodeURIComponent(id)}`;
const titleQuery = (title: string) => (title ? `?title=${encodeURIComponent(title)}` : "");

/** A release fetch the server is running (or ran last). */
export interface ReleaseFetch {
  repo: string;
  tag: string | null;
  running: boolean;
  total: number;
  done: number;
  current: string | null;
  error: string | null;
  files: string[];
  removed: string[];
}

async function upload<T>(method: string, path: string, body: Blob, contentType: string): Promise<T> {
  const res = await fetch(path, { method, credentials: "same-origin", headers: { "Content-Type": contentType }, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Upload failed (${res.status})`, res.status);
  return data as T;
}

/** Download Manager: a game fetched from file-host links. */
export interface DirectFile {
  id: number;
  url: string;
  host: string;
  fileName: string | null;
  sizeBytes: number | null;
  receivedBytes: number;
  status: "queued" | "downloading" | "done" | "failed";
  error: string | null;
}

export interface DirectPackage {
  id: number;
  name: string;
  platform: string | null;
  status: "queued" | "downloading" | "paused" | "importing" | "imported" | "failed";
  error: string | null;
  importedPath: string | null;
  addedAt: string;
  finishedAt: string | null;
  files: DirectFile[];
  speed: number | null;
  progress: ImportProgress | null;
}

export interface LinkCheck {
  url: string;
  host: string;
  ok: boolean;
  fileName: string | null;
  sizeBytes: number | null;
  error: string | null;
}

export const api = {
  providers: () => call<AuthProviders>("GET", "/api/auth/providers"),
  setup: (username: string, password: string) => call<User>("POST", "/api/auth/setup", { username, password }),
  /** A session, or (two-step sign-in on) a ticket for the second step. */
  login: (username: string, password: string) =>
    call<{ user?: User; mfa?: { ticket: string; totp: boolean; passkey: boolean } }>("POST", "/api/auth/login", { username, password }),
  loginCode: (ticket: string, code: string) => call<{ user: User }>("POST", "/api/auth/login/mfa", { ticket, code }),
  passkeyOptions: (ticket?: string) => call<Record<string, unknown>>("POST", "/api/auth/passkey/options", { ticket }),
  loginPasskey: (credential: unknown, ticket?: string) => call<{ user: User }>("POST", "/api/auth/passkey", { credential, ticket }),
  security: () => call<MfaStatus>("GET", "/api/me/security"),
  beginTotp: () => call<{ secret: string; uri: string }>("POST", "/api/me/security/totp"),
  confirmTotp: (code: string) => call<{ recoveryCodes: string[] }>("POST", "/api/me/security/totp/confirm", { code }),
  disableTotp: (code: string) => call<MfaStatus>("POST", "/api/me/security/totp/off", { code }),
  newRecoveryCodes: (code: string) => call<{ recoveryCodes: string[] }>("POST", "/api/me/security/recovery", { code }),
  passkeyRegistration: () => call<Record<string, unknown>>("POST", "/api/me/security/passkeys/options"),
  addPasskey: (credential: unknown, name: string) => call<{ passkey: PasskeyInfo; recoveryCodes: string[] }>("POST", "/api/me/security/passkeys", { credential, name }),
  removePasskey: (id: string) => call<MfaStatus>("DELETE", `/api/me/security/passkeys/${encodeURIComponent(id)}`),
  resetMfa: (userId: number) => call("DELETE", `/api/users/${userId}/mfa`),
  pushInfo: () => call<{ publicKey: string; devices: number }>("GET", "/api/push"),
  pushSubscribe: (subscription: PushSubscriptionJSON) => call<{ devices: number }>("POST", "/api/push/subscribe", { subscription }),
  pushUnsubscribe: (endpoint: string) => call<{ devices: number }>("POST", "/api/push/unsubscribe", { endpoint }),
  pushTest: () => call<{ sent: number }>("POST", "/api/push/test"),
  logout: () => call("POST", "/api/auth/logout"),
  me: () => call<Me>("GET", "/api/me"),
  updateMe: (patch: { displayName?: string; avatar?: string }) => call<User>("PATCH", "/api/me", patch),
  changePassword: (currentPassword: string, newPassword: string) => call("POST", "/api/me/password", { currentPassword, newPassword }),
  tokens: () => call<ApiTokenInfo[]>("GET", "/api/me/tokens"),
  createToken: (name: string) => call<{ id: number; token: string }>("POST", "/api/me/tokens", { name }),
  revokeToken: (id: number) => call("DELETE", `/api/me/tokens/${id}`),
  /** This account's TinyAuth link, and the TinyAuth sign-in this browser came through. */
  sso: () => call<SsoLinkStatus>("GET", "/api/me/sso"),
  linkSsoHeader: () => call<SsoLinkStatus>("POST", "/api/me/sso/header"),
  unlinkSso: () => call<SsoLinkStatus>("DELETE", "/api/me/sso"),
  myGames: () => call<UserGameState[]>("GET", "/api/me/games"),

  home: () => call<HomeData>("GET", "/api/home"),
  games: (f: GameFilters = {}) => call<GameSummary[]>("GET", `/api/games${qs({ ...f })}`),
  platforms: () => call<Array<{ id: string; count: number; sizeBytes: number }>>("GET", "/api/platforms"),
  genres: (platform?: string) => call<Array<{ name: string; count: number }>>("GET", `/api/genres${qs({ platform })}`),
  freeGames: () => call<{ games: FreeGame[]; errors: Array<{ store: string; message: string }>; itchConnected: boolean }>("GET", "/api/discover/free"),
  addItchGame: (url: string) => call<{ folder: string }>("POST", "/api/discover/free/itch", { url }),
  gameUpdates: (id: string) => call<{ source: string | null; items: GameUpdate[]; error?: string }>("GET", `/api/games/${id}/updates`),
  downloadsFolder: () => call<{ folder: string; items: FolderItem[] }>("GET", "/api/downloads/folder"),
  importFromFolder: (name: string, platform: string | null) => call<{ target: string }>("POST", "/api/downloads/folder/import", { name, platform }),
  skipFolderItem: (name: string) => call("POST", "/api/downloads/folder/skip", { name }),
  emulation: () => call<EmulationOverview>("GET", "/api/emulation"),
  arcadeLobby: (gameId: string) => call<ArcadeLobby>("GET", `/api/arcade/link/${encodeURIComponent(gameId)}`),
  arcadeJoin: (gameId: string, device: string, address: string | null) => call<ArcadeLobby>("POST", `/api/arcade/link/${encodeURIComponent(gameId)}/join`, { device, address }),
  arcadeLeave: (gameId: string, device: string) => call<ArcadeLobby>("POST", `/api/arcade/link/${encodeURIComponent(gameId)}/leave`, { device }),
  ps2Browser: () => call<Ps2BrowserStatus>("GET", "/api/emulation/ps2-browser"),
  setPs2Browser: (enabled: boolean) => call<Ps2BrowserStatus>("PUT", "/api/emulation/settings", { ps2Browser: enabled }),
  uploadBios: (file: File, emulator?: string) =>
    upload<ServerBiosFile>("PUT", `/api/emulation/bios/${encodeURIComponent(file.name)}${emulator ? `?emulator=${emulator}` : ""}`, file, "application/octet-stream"),
  deleteBios: (name: string) => call("DELETE", `/api/emulation/bios/${encodeURIComponent(name)}`),
  /** PS3 licence files (.rap) for one game. */
  licences: (gameId: string) => call<GameLicence[]>("GET", `/api/games/${encodeURIComponent(gameId)}/licences`),
  uploadLicence: (gameId: string, file: File) =>
    upload<GameLicence>("PUT", `/api/games/${encodeURIComponent(gameId)}/licences/${encodeURIComponent(file.name)}`, file, "application/octet-stream"),
  deleteLicence: (gameId: string, name: string) => call("DELETE", `/api/games/${encodeURIComponent(gameId)}/licences/${encodeURIComponent(name)}`),
  /** No-Intro and Redump DATs, and how far a "check all" got. */
  romDats: () => call<{ dats: RomDat[]; progress: RomCheckProgress }>("GET", "/api/emulation/dats"),
  uploadDat: (file: File) => upload<RomDat>("POST", "/api/emulation/dats", file, "application/octet-stream"),
  deleteDat: (id: number) => call("DELETE", `/api/emulation/dats/${id}`),
  checkAllRoms: () => call<RomCheckProgress>("POST", "/api/emulation/rom-check"),
  romCheck: (id: string) => call<RomCheck | null>("GET", `/api/games/${id}/rom-check`),
  checkRom: (id: string) => call<RomCheck>("POST", `/api/games/${id}/rom-check`),
  /** LootDen's own recomps and the ones an admin added by GitHub link. */
  recomps: () => call<{ builtIn: RecompInfo[]; added: RecompInfo[] }>("GET", "/api/recomps"),
  addRecomp: (body: { repo: string; platform: string; titles: string[]; name?: string; game?: string }) => call<RecompInfo>("POST", "/api/recomps", body),
  removeRecomp: (id: string) => call("DELETE", `/api/recomps/${encodeURIComponent(id)}`),
  game: (id: string) => call<GameDetail>("GET", `/api/games/${id}`),
  setPackage: (id: string, patch: { kind?: string | null; baseGameId?: string | null; setup?: string | null }) => call<GameDetail>("PUT", `/api/games/${id}/package`, patch),
  deleteGame: (id: string, permanent = false) => call<{ deleted: string }>("DELETE", `/api/games/${id}${permanent ? "?permanent=true" : ""}`),
  updateGame: (id: string, patch: { title?: string | null; kidSafe?: boolean | null; controllerSupport?: string | null; version?: string | null }) =>
    call<GameDetail>("PATCH", `/api/games/${id}`, patch),
  searchMetadata: (id: string, q: string) => call<Candidate[]>("GET", `/api/games/${id}/metadata/search${qs({ q })}`),
  applyMetadata: (id: string, provider: string, providerId: string) => call<GameDetail>("PUT", `/api/games/${id}/metadata`, { provider, providerId }),
  clearMetadata: (id: string) => call("DELETE", `/api/games/${id}/metadata`),
  refreshGameMetadata: (id: string) => call<GameDetail>("POST", `/api/games/${id}/metadata/refresh`),

  stats: () => call<LibraryStats>("GET", "/api/library/stats"),
  rescan: () => call<LibraryStats>("POST", "/api/library/rescan"),
  metadataStatus: () => call<{ providers: string[]; queued: number; running: boolean; matched: number; unmatched: number }>("GET", "/api/metadata/status"),
  refreshMetadata: (force = false) => call<{ queued: number }>("POST", "/api/metadata/refresh", { force }),
  /** Looks matched games up again too: "all", "pc", "emulated" or one system's id. */
  refreshAllMetadata: (scope: string) => call<{ queued: number }>("POST", "/api/metadata/refresh", { scope }),

  users: () => call<User[]>("GET", "/api/users"),

  // Roblox games an admin picks for the library.
  robloxGames: () => call<RobloxGame[]>("GET", "/api/roblox"),
  addRobloxGame: (input: string, access: { everyone: boolean; userIds: number[] }) => call<RobloxGame>("POST", "/api/roblox", { input, ...access }),
  setRobloxAccess: (universeId: string, access: { everyone?: boolean; userIds?: number[] }) => call<RobloxGame>("PUT", `/api/roblox/${encodeURIComponent(universeId)}`, access),
  refreshRobloxGame: (universeId: string) => call<RobloxGame>("POST", `/api/roblox/${encodeURIComponent(universeId)}/refresh`),
  setRobloxCover: (universeId: string, file: File) => upload<RobloxGame>("PUT", `/api/roblox/${encodeURIComponent(universeId)}/cover`, file, file.type || "image/jpeg"),
  clearRobloxCover: (universeId: string) => call<RobloxGame>("DELETE", `/api/roblox/${encodeURIComponent(universeId)}/cover`),
  removeRobloxGame: (universeId: string) => call<RobloxGame[]>("DELETE", `/api/roblox/${encodeURIComponent(universeId)}`),
  userBrowser: (id: number) => call<BrowserPolicy>("GET", `/api/users/${id}/browser`),
  saveUserBrowser: (id: number, p: Partial<BrowserPolicy>) => call<BrowserPolicy>("PUT", `/api/users/${id}/browser`, p),
  createUser: (u: { username: string; password?: string; displayName?: string; role?: string; kidMode?: boolean }) => call<User>("POST", "/api/users", u),
  updateUser: (id: number, patch: Partial<{ displayName: string; role: string; kidMode: boolean; password: string | null; ssoUsername: string | null }>) =>
    call<User>("PATCH", `/api/users/${id}`, patch),
  deleteUser: (id: number) => call("DELETE", `/api/users/${id}`),
  previewMergeUsers: (keepId: number, fromId: number) => call<ProfileMerge>("GET", `/api/users/${keepId}/merge?from=${fromId}`),
  mergeUsers: (keepId: number, fromId: number) => call<ProfileMerge>("POST", `/api/users/${keepId}/merge`, { from: fromId }),

  // Bandit, the AI helper.
  helperStatus: () => call<HelperStatus>("GET", "/api/me/helper"),
  setHelperEnabled: (enabled: boolean) => call<HelperStatus>("PUT", "/api/me/helper", { enabled }),
  helperSettings: () => call<HelperSettingsView>("GET", "/api/helper/settings"),
  saveHelperSettings: (patch: Partial<HelperSettings>) => call<HelperSettingsView>("PUT", "/api/helper/settings", patch),
  helperUsage: () => call<HelperUsageReport>("GET", "/api/helper/usage"),
  userHelper: (id: number) => call<HelperAccess>("GET", `/api/users/${id}/helper`),
  saveUserHelper: (id: number, patch: { allowed?: boolean | null; dailyLimit?: number | null }) => call<HelperAccess>("PUT", `/api/users/${id}/helper`, patch),

  connectors: () => call<Connectors>("GET", "/api/connectors"),
  saveConnectors: (c: Partial<Connectors>) => call<Connectors>("PUT", "/api/connectors", c),
  testConnector: (name: string) => call<{ message: string }>("POST", `/api/connectors/${name}/test`),
  searchDownloads: (q: string) => call<SearchResult[]>("GET", `/api/downloads/search${qs({ q })}`),
  grab: (r: { url: string; title: string; protocol: string; platform?: string | null }) => call<DownloadRecord>("POST", "/api/downloads", r),
  downloads: () => call<{ downloads: DownloadRecord[]; other: LiveDownload[] }>("GET", "/api/downloads"),
  controlDownload: (id: number, action: string, deleteFiles = false) => call("POST", `/api/downloads/${id}`, { action, deleteFiles }),
  directDownloads: () => call<{ hosts: string[]; packages: DirectPackage[] }>("GET", "/api/direct"),
  checkLinks: (links: string) => call<LinkCheck[]>("POST", "/api/direct/check", { links }),
  addLinks: (b: { links: string; name?: string; platform?: string | null }) => call<DirectPackage>("POST", "/api/direct", b),
  controlDirect: (id: number, action: "pause" | "resume" | "retry" | "remove") => call("POST", `/api/direct/${id}`, { action }),

  news: () => call<{ items: NewsItem[]; errors: Array<{ feedId: string; error: string }> }>("GET", "/api/news"),
  integrations: () => call<Integrations>("GET", "/api/settings/integrations"),
  saveIntegrations: (s: Partial<Integrations["settings"]>) => call<Integrations>("PUT", "/api/settings/integrations", s),
  testIntegration: (name: string) => call<{ message: string }>("POST", `/api/settings/integrations/${name}/test`),

  artworkOptions: (id: string, kind: string, q = "") => call<ArtworkOption[]>("GET", `/api/games/${id}/artwork/${kind}${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  setArtworkUrl: (id: string, kind: string, url: string) => call<GameDetail>("PUT", `/api/games/${id}/artwork/${kind}`, { url }),
  uploadArtwork: (id: string, kind: string, file: File) => upload<GameDetail>("PUT", `/api/games/${id}/artwork/${kind}`, file, file.type || "image/jpeg"),
  resetArtwork: (id: string, kind: string) => call<GameDetail>("DELETE", `/api/games/${id}/artwork/${kind}`),
  manuals: (id: string) => call<GameManual[]>("GET", `/api/games/${encodeURIComponent(id)}/manuals`),
  uploadManual: (id: string, file: File) => upload<{ ok: true }>("PUT", `/api/games/${encodeURIComponent(id)}/manual`, file, "application/pdf"),
  removeManual: (id: string) => call<{ ok: true }>("DELETE", `/api/games/${encodeURIComponent(id)}/manual`),
  guides: (id: string) => call<GameGuide[]>("GET", `/api/games/${encodeURIComponent(id)}/guides`),
  addGuide: (id: string, g: { title: string; url: string | null; body: string | null; shared: boolean }) => call<GameGuide>("POST", `/api/games/${encodeURIComponent(id)}/guides`, g),
  updateGuide: (guideId: number, g: { title?: string; url?: string | null; body?: string | null }) => call<GameGuide>("PATCH", `/api/guides/${guideId}`, g),
  deleteGuide: (guideId: number) => call<{ ok: true }>("DELETE", `/api/guides/${guideId}`),
  preview: (id: string) => call<{ trailer: GameInfo["trailer"] }>("GET", `/api/games/${encodeURIComponent(id)}/preview`),

  clients: () => call<ClientFile[]>("GET", "/api/clients"),
  uploadClient: (file: File) => upload<ClientFile>("PUT", `/api/clients/${encodeURIComponent(file.name)}`, file, "application/octet-stream"),
  deleteClient: (name: string) => call("DELETE", `/api/clients/${encodeURIComponent(name)}`),
  clientSource: () => call<{ repo: string; tag: string; fetchedAt: string; checkedAt: string | null } | null>("GET", "/api/clients/source"),
  /** Starts the server fetching a release; follow it with releaseFetch. */
  fetchRelease: (repo: string) => call<ReleaseFetch>("POST", "/api/clients/github", { repo }),
  releaseFetch: () => call<ReleaseFetch | null>("GET", "/api/clients/github"),

  saves: (id: string) => call<SaveBackup[]>("GET", `/api/games/${id}/saves`),
  uploadSave: (id: string, file: File) => upload<SaveBackup>("POST", `/api/games/${id}/saves?device=${encodeURIComponent("Web upload")}`, file, "application/octet-stream"),
  deleteSave: (id: string, saveId: number) => call("DELETE", `/api/games/${id}/saves/${saveId}`),
  storeSaves: (addon: string, id: string) => call<SaveBackup[]>("GET", `${storeBase(addon, id)}/saves`),
  uploadStoreSave: (addon: string, id: string, file: File) => upload<SaveBackup>("POST", `${storeBase(addon, id)}/saves?device=${encodeURIComponent("Web upload")}`, file, "application/octet-stream"),
  deleteStoreSave: (addon: string, id: string, saveId: number) => call("DELETE", `${storeBase(addon, id)}/saves/${saveId}`),
  compat: (steamAppId: string) => call<GameCompat>("GET", `/api/compat/steam/${encodeURIComponent(steamAppId)}`),
  wishPrices: () => call<WishPrices>("GET", "/api/wishlist/prices"),
  savePriceSettings: (patch: Partial<PriceSettings>) => call<WishPrices>("PUT", "/api/wishlist/prices/settings", patch),
  checkPrices: () => call<WishPrices & { checked: number; onSale: number }>("POST", "/api/wishlist/prices/check"),
  setWishTarget: (id: number, target: number | null) => call<WishPrices>("PUT", `/api/wishlist/${id}/target`, { target }),
  homeAssistant: () => call<HomeAssistantState>("GET", "/api/homeassistant"),
  saveHomeAssistant: (patch: Partial<HomeAssistantState>) => call<HomeAssistantState>("PUT", "/api/homeassistant", patch),
  testHomeAssistant: () => call<HomeAssistantState>("POST", "/api/homeassistant/test"),
  haPcs: () => call<HaPc[]>("GET", "/api/homeassistant/pcs"),
  discord: () => call<DiscordState>("GET", "/api/discord"),
  saveDiscord: (patch: Partial<DiscordState>) => call<DiscordState>("PUT", "/api/discord", patch),
  testDiscord: () => call<DiscordState>("POST", "/api/discord/test"),
  setPaused: (userId: number, paused: boolean) => call<{ paused: boolean }>("PUT", `/api/users/${userId}/paused`, { paused }),
  pausedProfiles: () => call<number[]>("GET", "/api/family/paused"),
  gameEarners: (gameId: string) => call<{ userIds: number[] }>("GET", `/api/games/${encodeURIComponent(gameId)}/earners`),
  setGameEarners: (gameId: string, userIds: number[]) => call<{ userIds: number[] }>("PUT", `/api/games/${encodeURIComponent(gameId)}/earners`, { userIds }),
  gameLock: (gameId: string) => call<{ reason: string | null; unlockedUntil: string | null }>("GET", `/api/games/${encodeURIComponent(gameId)}/lock`),
  chat: () => call<ChatState>("GET", "/api/chat"),
  saveChat: (patch: Partial<ChatState>) => call<ChatState>("PUT", "/api/chat", patch),
  chatChannels: () => call<ChatChannel[]>("GET", "/api/chat/channels"),
  testChat: () => call<{ posted: string[] }>("POST", "/api/chat/test"),
  chatStatus: () => call<{ ready: boolean; buttons: boolean }>("GET", "/api/chat/status"),
  /** The family channel, for the in-game menu (needs the Dendrop bot to read messages). */
  familyChat: () => call<Array<{ id: number; from: string; text: string; at: string; mine: boolean }>>("GET", "/api/chat/family"),
  sayInFamily: (text: string) => call<{ ok: boolean }>("POST", "/api/chat/family", { text }),
  shareToChat: (gameId: string, note?: string) => call<{ ok: true }>("POST", "/api/chat/share", { gameId, note }),
  lookingForGroup: (gameId: string, note?: string) => call<{ ok: true }>("POST", "/api/chat/lfg", { gameId, note }),
  setSavePath: (id: string, path: string | null) => call<GameDetail>("PUT", `/api/games/${id}/save-path`, { path }),
  suggestSavePath: (id: string) => call<{ paths: string[] }>("GET", `/api/games/${id}/save-path/suggest`),

  calendar: (days = 120, platform = "pc", past = 0) => call<ListingResult & { error?: string }>("GET", `/api/calendar${qs({ days: String(days), platform, past: String(past) })}`),
  addCalendarEntry: (e: { title: string; date: string; note?: string; url?: string }) => call<{ id: number }>("POST", "/api/calendar/entries", e),
  deleteCalendarEntry: (id: string) => call("DELETE", `/api/calendar/entries/${id}`),
  requests: () => call<GameRequest[]>("GET", "/api/requests"),
  requestGame: (r: { title: string; url?: string | null; image?: string | null; steamAppId?: number | null; note?: string | null }) => call<GameRequest>("POST", "/api/requests", r),
  approveRequest: (id: number) => call<GameRequest>("POST", `/api/requests/${id}/approve`),
  declineRequest: (id: number, reason: string) => call<GameRequest>("POST", `/api/requests/${id}/decline`, { reason }),
  withdrawRequest: (id: number) => call("DELETE", `/api/requests/${id}`),
  wishlist: () => call<WishlistState>("GET", "/api/wishlist"),
  addWish: (title: string, url?: string) => call<WishlistState>("POST", "/api/wishlist", { title, url }),
  removeWish: (id: number) => call<WishlistState>("DELETE", `/api/wishlist/${id}`),
  syncWishlist: () => call<WishlistState>("POST", "/api/wishlist/sync"),
  linkSteamWishlist: (profile: string, autoSync?: boolean) => call<WishlistState>("PUT", "/api/wishlist/steam", { profile, autoSync }),
  setSteamAutoSync: (autoSync: boolean) => call<WishlistState>("PUT", "/api/wishlist/steam/auto", { autoSync }),
  setMonitored: (id: number, monitored: boolean) => call<WishlistState>("PUT", `/api/wishlist/${id}`, { monitored }),
  searchWanted: (id: number) => call<WishlistState & { found: WishItem["found"] }>("POST", `/api/wishlist/${id}/search`),
  grabWanted: (id: number) => call<WishlistState>("POST", `/api/wishlist/${id}/grab`),
  runWanted: () => call("POST", "/api/wanted/run"),

  alerts: () => call<{ alerts: Alert[]; unread: number }>("GET", "/api/alerts"),
  readAlerts: () => call("POST", "/api/alerts/read"),
  testAlert: () => call<{ message: string }>("POST", "/api/alerts/test"),
  scans: () => call<ScanRecord[]>("GET", "/api/scans"),
  decideScan: (id: number, action: "release" | "delete") => call<ScanRecord[]>("POST", `/api/scans/${id}`, { action }),
  testScanner: () => call<{ message: string }>("POST", "/api/scans/test"),
  updatesBehind: () => call<Array<VersionCheck & { title: string }>>("GET", "/api/updates"),
  version: (id: string) => call<VersionCheck | null>("GET", `/api/games/${id}/version`),
  checkVersion: (id: string) => call<VersionCheck>("POST", `/api/games/${id}/version`),
  journal: (id: string) => call<Journal>("GET", `/api/games/${encodeURIComponent(id)}/journal`),
  saveJournal: (id: string, patch: { status?: BacklogStatus | null; rating?: number | null; notes?: string }) => call<Journal>("PUT", `/api/games/${encodeURIComponent(id)}/journal`, patch),
  addJournalEntry: (id: string, text: string) => call<Journal>("POST", `/api/games/${encodeURIComponent(id)}/journal/entries`, { text }),
  deleteJournalEntry: (entryId: number) => call("DELETE", `/api/journal/entries/${entryId}`),
  backlog: () => call<BacklogData>("GET", "/api/backlog"),
  roulette: (status = "backlog", controller = false) => call<{ game: GameSummary; from: string; poolSize: number }>("GET", `/api/backlog/roulette${qs({ status, controller: controller ? "1" : undefined })}`),
  timeToBeat: (id: string) => call<TimeToBeat | null>("GET", `/api/games/${id}/time-to-beat`),
  mods: (id: string) => call<{ configured: boolean; domain: string | null; mods: NexusMod[] }>("GET", `/api/games/${id}/mods`),
  workshop: (id: string) => call<WorkshopSettings>("GET", `/api/games/${id}/workshop`),
  /** ATS and ETS2 mods kept on the server for every PC. */
  truckMods: (game: TruckGame) => call<TruckMod[]>("GET", `/api/truck-mods?game=${game}`),
  stardewMods: () => call<StardewModSet>("GET", "/api/stardew-mods"),
  uploadStardewMod: (file: File) => upload<StardewMod>("POST", `/api/stardew-mods?name=${encodeURIComponent(file.name)}`, file, "application/octet-stream"),
  updateStardewMod: (id: number, patch: { title?: string; enabled?: boolean }) => call<StardewMod>("PATCH", `/api/stardew-mods/${id}`, patch),
  deleteStardewMod: (id: number) => call<{ ok: true }>("DELETE", `/api/stardew-mods/${id}`),
  forgetStardewPc: (device: string) => call<{ ok: true }>("DELETE", `/api/stardew-mods/pcs/${encodeURIComponent(device)}`),
  stardewModFileUrl: (id: number) => `/api/stardew-mods/${id}/file`,
  renameTruckMod: (id: number, title: string) => call<TruckMod>("PATCH", `/api/truck-mods/${id}`, { title }),
  deleteTruckMod: (id: number) => call<{ ok: true }>("DELETE", `/api/truck-mods/${id}`),
  truckModFileUrl: (id: number) => `/api/truck-mods/${id}/file`,
  truckModList: (game: TruckGame) => call<TrackedTruckMod[]>("GET", `/api/truck-mod-list?game=${game}`),
  importTruckModList: (game: TruckGame, mods: TrackedTruckModInput[]) => call<{ added: number; updated: number; mods: TrackedTruckMod[] }>("POST", "/api/truck-mod-list/import", { game, mods }),
  addTruckWorkshopMods: (game: TruckGame, ids: string[]) => call<{ added: number; updated: number; mods: TrackedTruckMod[] }>("POST", "/api/truck-mod-list/workshop", { game, ids }),
  checkTruckWorkshopMods: (game: TruckGame) => call<TrackedTruckMod[]>("POST", "/api/truck-mod-list/check-workshop", { game }),
  updateTrackedTruckMod: (id: number, patch: Partial<TrackedTruckModInput> & { check?: unknown }) => call<TrackedTruckMod>("PATCH", `/api/truck-mod-list/${id}`, patch),
  deleteTrackedTruckMod: (id: number) => call<{ ok: true }>("DELETE", `/api/truck-mod-list/${id}`),
  truckLoadOrders: (game: TruckGame) => call<TruckLoadOrder[]>("GET", `/api/truck-load-orders?game=${game}`),
  saveTruckLoadOrder: (game: TruckGame, name: string, mods: ActiveTruckMod[]) => call<TruckLoadOrder>("PUT", "/api/truck-load-orders", { game, name, mods }),
  deleteTruckLoadOrder: (id: number) => call<{ ok: true }>("DELETE", `/api/truck-load-orders/${id}`),
  saveWorkshop: (id: string, body: { appId: string | null; modsPath: string }) => call<WorkshopSettings>("PUT", `/api/games/${id}/workshop`, body),
  workshopItems: (id: string, q = "", page = 1) => call<{ items: WorkshopItem[]; total: number }>("GET", `/api/games/${id}/workshop/items?q=${encodeURIComponent(q)}&page=${page}`),
  workshopLinks: (id: string, links: string) => call<{ items: WorkshopItem[]; total: number }>("GET", `/api/games/${id}/workshop/items?ids=${encodeURIComponent(links)}`),
  /** A game bought on Steam: browse its Workshop here, subscribe on Steam. */
  steamWorkshop: (appId: string) => call<WorkshopSettings>("GET", `/api/store-games/steam/${appId}/workshop`),
  steamWorkshopItems: (appId: string, q = "", page = 1) => call<{ items: WorkshopItem[]; total: number }>("GET", `/api/store-games/steam/${appId}/workshop/items?q=${encodeURIComponent(q)}&page=${page}`),
  steamWorkshopLinks: (appId: string, links: string) => call<{ items: WorkshopItem[]; total: number }>("GET", `/api/store-games/steam/${appId}/workshop/items?ids=${encodeURIComponent(links)}`),
  testNexus: () => call<{ message: string }>("POST", "/api/mods/test"),
  sources: () => call<ReleaseSourceView[]>("GET", "/api/sources"),
  // Library add-ons: this person's store accounts and the games they own there.
  addons: () => call<AddonView[]>("GET", "/api/addons"),
  connectAddon: (id: string, config: Record<string, string>) => call<{ games: number; addons: AddonView[] }>("PUT", `/api/addons/${id}/account`, { config }),
  syncAddon: (id: string) => call<{ games: number; addons: AddonView[] }>("POST", `/api/addons/${id}/sync`),
  disconnectAddon: (id: string) => call<AddonView[]>("DELETE", `/api/addons/${id}/account`),
  setAddonShared: (id: string, config: Record<string, string>) => call<AddonView[]>("PUT", `/api/addons/${id}/shared`, { config }),
  addonSignIn: (start: string) => call<{ url: string }>("POST", start),
  setAddonEnabled: (id: string, enabled: boolean) => call<AddonView[]>("PUT", `/api/addons/${id}`, { enabled }),
  storeGames: (addon?: string) => call<StoreGame[]>("GET", `/api/store-games${addon ? `?addon=${encodeURIComponent(addon)}` : ""}`),
  /** Store games this person started from LootDen, last played first. */
  storePlays: () => call<Array<{ addon: string; externalId: string; title: string | null; playedAt: string }>>("GET", "/api/store-games/plays"),
  /** Notes that a store game was just started from LootDen, for Continue playing. */
  storePlayed: (addon: string, id: string, title?: string) => call<{ playedAt: string }>("POST", `${storeGamePath(addon, id)}/played`, { title: title ?? null }),
  /** Titles and covers this person set on store games, for ones only found on this PC. */
  storeGamesCustom: () => call<Array<{ addon: string; externalId: string; title: string | null; coverUrl: string | null }>>("GET", "/api/store-games/custom"),
  storeGame: (addon: string, id: string, title = "") => call<StoreGameDetail>("GET", `${storeGamePath(addon, id)}${titleQuery(title)}`),
  updateStoreGame: (addon: string, id: string, patch: { title?: string | null; match?: { provider: string; providerId: string } | null }, title = "") =>
    call<StoreGameDetail>("PUT", `${storeGamePath(addon, id)}${titleQuery(title)}`, patch),
  refreshStoreGame: (addon: string, id: string, title = "") => call<StoreGameDetail>("POST", `${storeGamePath(addon, id)}/refresh${titleQuery(title)}`),
  storeGameMatches: (addon: string, id: string, q: string, title = "") => call<GameListing[]>("GET", `${storeGamePath(addon, id)}/matches?q=${encodeURIComponent(q)}${title ? `&title=${encodeURIComponent(title)}` : ""}`),
  storeArtworkOptions: (addon: string, id: string, kind: string, q = "", title = "") =>
    call<ArtworkOption[]>("GET", `${storeGamePath(addon, id)}/artwork/${kind}?q=${encodeURIComponent(q)}${title ? `&title=${encodeURIComponent(title)}` : ""}`),
  setStoreArtworkUrl: (addon: string, id: string, kind: string, url: string, title = "") => call<StoreGameDetail>("PUT", `${storeGamePath(addon, id)}/artwork/${kind}${titleQuery(title)}`, { url }),
  uploadStoreArtwork: (addon: string, id: string, kind: string, file: File, title = "") =>
    upload<StoreGameDetail>("PUT", `${storeGamePath(addon, id)}/artwork/${kind}${titleQuery(title)}`, file, file.type || "image/jpeg"),
  resetStoreArtwork: (addon: string, id: string, kind: string, title = "") => call<StoreGameDetail>("DELETE", `${storeGamePath(addon, id)}/artwork/${kind}${titleQuery(title)}`),
  pairingCode: () => call<{ code: string; expiresAt: string }>("POST", "/api/auth/pair"),
  redeemPairingCode: (code: string) => call<{ user: User }>("POST", "/api/auth/pair/redeem", { code }),
  saveSource: (id: string, c: Partial<SourceConfig>) => call<ReleaseSourceView>("PUT", `/api/sources/${id}`, c),
  testSource: (id: string) => call<{ message: string; sources: ReleaseSourceView[] }>("POST", `/api/sources/${id}/test`),
  sourceReleases: (limit = 40) => call<SourceRelease[]>("GET", `/api/sources/latest${qs({ limit: String(limit) })}`),
  downloadSourceRelease: (id: string, uri?: string) => call<{ via: "direct" | "torrent"; message: string }>("POST", "/api/sources/download", { id, uri }),
  libraryStats: () => call<LibraryStatsDetail>("GET", "/api/stats/library"),
  addWishFeed: (url: string, name?: string) => call<WishlistState>("POST", "/api/wishlist/feeds", { url, name }),
  removeWishFeed: (id: number) => call<WishlistState>("DELETE", `/api/wishlist/feeds/${id}`),
  discover: () => call<{ recent: ListingResult }>("GET", "/api/discover"),
  discoverGame: (provider: string, id: string) => call<GameInfo>("GET", `/api/discover/game/${provider}/${id}`),
  discoverSearch: (q: string) => call<GameListing[]>("GET", `/api/discover/search${qs({ q })}`),
  videos: () => call<{ groups: Array<{ id: string; title: string; videos: Video[] }>; errors: string[] }>("GET", "/api/videos"),
  videoGroups: () => call<VideoGroup[]>("GET", "/api/videos/groups"),
  saveVideoGroups: (groups: Array<{ id?: string; title: string; intervalMinutes: number; channels: string[] }>) =>
    call<VideoGroup[]>("PUT", "/api/videos/groups", { groups }),

  feeds: () => call<Array<{ id: string; url: string; title: string }>>("GET", "/api/news/feeds"),
  addFeed: (url: string, title?: string) => call("POST", "/api/news/feeds", { url, title }),
  removeFeed: (id: string) => call("DELETE", `/api/news/feeds/${id}`),

  // Family: play time, bonus time, achievements, celebrations, the weekly recap and shelves.
  allowance: () => call<Allowance & { limits: PlayLimits }>("GET", "/api/me/allowance"),
  familySettings: () => call<FamilySettings>("GET", "/api/family/settings"),
  saveFamilySettings: (patch: Partial<Pick<FamilySettings, "timeZone" | "separateSaves">>) => call<FamilySettings>("PUT", "/api/family/settings", patch),
  userLimits: (id: number) => call<{ limits: PlayLimits; allowance: Allowance }>("GET", `/api/users/${id}/limits`),
  saveUserLimits: (id: number, limits: PlayLimits) => call<{ limits: PlayLimits; allowance: Allowance }>("PUT", `/api/users/${id}/limits`, limits),
  giveTime: (id: number, minutes: number) => call<{ limits: PlayLimits; allowance: Allowance }>("POST", `/api/users/${id}/bonus`, { minutes }),
  timeRequests: () => call<TimeRequest[]>("GET", "/api/time-requests"),
  askForTime: (minutes: number, note: string | null) => call<TimeRequest>("POST", "/api/time-requests", { minutes, note }),
  approveTime: (id: number, minutes?: number) => call<TimeRequest>("POST", `/api/time-requests/${id}/approve`, minutes ? { minutes } : {}),
  declineTime: (id: number) => call<TimeRequest>("POST", `/api/time-requests/${id}/decline`),
  progress: () => call<Progress>("GET", "/api/me/progress"),
  playerCard: (id: number) => call<PlayerCard>("GET", `/api/users/${id}/card`),
  celebrations: () => call<Celebrations>("GET", "/api/me/celebrations"),
  /** Marks the celebrations a screen showed as seen (ids), so ones that arrived meanwhile still get theirs. */
  celebrated: (c: Celebrations) => call("POST", "/api/me/celebrations/seen", { achievements: c.achievements.map((a) => a.id), wishes: c.wishes.map((w) => w.id), bonus: c.bonus.map((b) => b.id) }),
  spun: () => call<{ spins: number }>("POST", "/api/me/roulette"),
  // Now Playing, parents' controls and the household's PCs.
  nowPlaying: () => call<NowPlaying[]>("GET", "/api/family/now-playing"),
  messagePc: (device: string, text: string) => call("POST", `/api/pcs/${encodeURIComponent(device)}/message`, { text }),
  closeOnPc: (device: string, gameId: string, text?: string) => call("POST", `/api/pcs/${encodeURIComponent(device)}/close`, { gameId, text }),
  bonusNow: (userId: number, minutes: number) => call<{ allowance: Allowance }>("POST", `/api/family/now-playing/${userId}/bonus`, { minutes }),
  pcs: () => call<PcInfo[]>("GET", "/api/pcs"),
  streamHosts: (gameId: string, from?: string) => call<StreamHost[]>("GET", `/api/games/${encodeURIComponent(gameId)}/stream-hosts${qs({ from })}`),
  helperAction: (action: unknown) => call<{ text: string; link?: string }>("POST", "/api/helper/action", { action }),
  streamPick: (gameId: string, from?: string) => call<{ host: StreamHost; waking: boolean }>("POST", `/api/games/${encodeURIComponent(gameId)}/stream-pick`, { from }),
  gameNights: () => call<GameNightList>("GET", "/api/game-nights"),
  screenshots: (q: { before?: number; limit?: number; userId?: number; gameId?: string } = {}) =>
    call<Screenshot[]>("GET", `/api/screenshots${qs({ before: q.before, limit: q.limit, userId: q.userId, gameId: q.gameId })}`),
  reactToScreenshot: (id: number, emoji: string) => call<Screenshot>("POST", `/api/screenshots/${id}/react`, { emoji }),
  deleteScreenshot: (id: number) => call("DELETE", `/api/screenshots/${id}`),
  /** A picture from this device (a phone's screenshot, a console capture). */
  uploadScreenshot: async (file: File, meta: { title?: string; caption?: string }) => {
    const res = await fetch(`/api/screenshots${qs({ title: meta.title || undefined, caption: meta.caption || undefined })}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": file.type || "image/png" },
      body: file,
    }).catch(() => {
      throw serverUnreachable();
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Upload failed (${res.status})`, res.status);
    return data as Screenshot;
  },
  suggestGameNight: (players: number[]) => call<GameNightPick[]>("POST", "/api/game-nights/suggest", { players }),
  shareGamePick: (gameId: string, players: number[]) => call<{ ok: true }>("POST", "/api/game-nights/share-pick", { gameId, players }),
  planGameNight: (n: { title?: string; date: string; time: string; players: number[]; gameId?: string | null; note?: string; goalId?: string | null }) => call<GameNight>("POST", "/api/game-nights", n),
  cancelGameNight: (id: number) => call("DELETE", `/api/game-nights/${id}`),
  resetGameNightFeed: () => call<{ feed: string }>("POST", "/api/game-nights/feed/reset"),
  pcTargets: () => call<Array<{ name: string; online: boolean; lastUser: string | null; freeBytes: number; platform: string | null }>>("GET", "/api/pcs/targets"),
  libraryRefresh: () => call<{ candidates: RefreshCandidate[]; jobs: RefreshJob[] }>("GET", "/api/library/refresh"),
  refreshFromPc: (gameId: string, device: string, version?: string) => call<RefreshJob>("POST", `/api/games/${encodeURIComponent(gameId)}/refresh`, { device, ...(version ? { version } : {}) }),
  libraryDlc: () => call<{ candidates: DlcCandidate[]; jobs: DlcShareJob[] }>("GET", "/api/library/dlc"),
  shareDlcFromPc: (gameId: string, device: string) => call<DlcShareJob>("POST", `/api/games/${encodeURIComponent(gameId)}/share-dlc`, { device }),
  sendToPc: (device: string, gameId: string) => call("POST", `/api/pcs/${encodeURIComponent(device)}/install`, { gameId }),
  denDuty: () => call<DenDutyView>("GET", "/api/denduty"),
  saveDenDuty: (patch: Partial<Omit<DenDutyView, "hasToken" | "connected" | "error" | "lastSyncAt" | "denKids" | "goals">> & { token?: string | null }) => call<DenDutyView>("PUT", "/api/denduty", patch),
  syncDenDuty: () => call<DenDutyView>("POST", "/api/denduty/sync"),
  wakePc: (name: string) => call<{ sent: number }>("POST", `/api/pcs/${encodeURIComponent(name)}/wake`),
  setPcMac: (name: string, mac: string) => call<PcInfo>("PUT", `/api/pcs/${encodeURIComponent(name)}/mac`, { mac }),
  forgetPc: (name: string) => call("DELETE", `/api/pcs/${encodeURIComponent(name)}`),
  recap: (weeksAgo = 0) => call<WeeklyRecap>("GET", `/api/family/recap${qs({ weeksAgo: weeksAgo || undefined })}`),
  shelves: () => call<Shelf[]>("GET", "/api/shelves"),
  createShelf: (s: ShelfInput) => call<Shelf>("POST", "/api/shelves", s),
  updateShelf: (id: number, s: ShelfInput) => call<Shelf>("PATCH", `/api/shelves/${id}`, s),
  deleteShelf: (id: number) => call("DELETE", `/api/shelves/${id}`),
  shelveGame: (id: number, gameId: string) => call<Shelf>("PUT", `/api/shelves/${id}/games/${encodeURIComponent(gameId)}`),
  unshelveGame: (id: number, gameId: string) => call<Shelf>("DELETE", `/api/shelves/${id}/games/${encodeURIComponent(gameId)}`),
  gameShelves: (gameId: string) => call<number[]>("GET", `/api/games/${encodeURIComponent(gameId)}/shelves`),
  setTogether: (id: string, together: string[] | null) => call<GameDetail>("PATCH", `/api/games/${id}`, { together }),
  gameAchievements: (id: string, refresh = false) => call<AchievementsAnswer>("GET", `/api/games/${encodeURIComponent(id)}/achievements${refresh ? "?refresh=1" : ""}`),
  storeAchievements: (addon: string, id: string, refresh = false) =>
    call<AchievementsAnswer>("GET", `/api/store-games/${encodeURIComponent(addon)}/${encodeURIComponent(id)}/achievements${refresh ? "?refresh=1" : ""}`),
  myAchievements: () => call<AchievementSummary>("GET", "/api/me/achievements"),
  familyAchievements: () => call<Array<{ userId: number; name: string; avatar: string | null; unlocked: number; perfect: number }>>("GET", "/api/family/achievements"),
  marks: () => call<Record<string, GameMarks>>("GET", "/api/me/marks"),
  tags: () => call<{ tags: Array<{ name: string; count: number }>; fields: string[] }>("GET", "/api/me/tags"),
  setMarks: (key: string, patch: MarksPatch) => call<GameMarks>("PATCH", `/api/me/marks/${encodeURIComponent(key)}`, patch),
  bulkEdit: (keys: string[], edit: { patch?: MarksPatch; status?: BacklogStatus | null; shelfId?: number }) => call<{ changed: number }>("POST", "/api/me/marks/bulk", { keys, ...edit }),
  backups: () => call<BackupState>("GET", "/api/backups"),
  backupSettings: (s: { daily?: boolean; keep?: number }) => call<BackupState>("PUT", "/api/backups/settings", s),
  makeBackup: () => call<BackupState>("POST", "/api/backups"),
  deleteBackup: (name: string) => call<BackupState>("DELETE", `/api/backups/${encodeURIComponent(name)}`),
  restoreBackup: (name: string) => call<BackupState>("POST", `/api/backups/${encodeURIComponent(name)}/restore`),
  cancelRestore: () => call<BackupState>("DELETE", "/api/backups/restore"),
  uploadBackup: async (file: File) => {
    const res = await fetch("/api/backups/upload", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/octet-stream" }, body: file });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Upload failed (${res.status})`, res.status);
    return data as BackupState;
  },
  gameSessions: (id: string) => call<GameSessions>("GET", `/api/games/${encodeURIComponent(id)}/sessions`),
  playHistory: (days = 30, everyone = false) =>
    call<PlayHistory>("GET", `/api/me/play-history${qs({ days: String(days), everyone: everyone ? "1" : undefined, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })}`),
};

/** A game's achievements as the server found them, with which accounts are connected. */
export interface AchievementsAnswer {
  achievements: GameAchievements | null;
  error: string | null;
  connected: AchievementSource[];
  /** The account that would show this game's achievements, when it isn't connected yet. */
  wants: AchievementSource | null;
}

export interface GameSessions {
  sessions: Array<{ device: string | null; seconds: number; startedAt: string; endedAt: string; energyWh?: number | null }>;
  count: number;
  totalSeconds: number;
  /** Energy the PCs used, from smart plugs; null when none report. */
  totalWh?: number | null;
  averageSeconds: number;
  longestSeconds: number;
  firstPlayedAt: string | null;
}

export interface PlayHistory {
  days: number;
  totalSeconds: number;
  totalWh?: number | null;
  sessionCount: number;
  perDay: Array<{ day: string; seconds: number }>;
  perWeekday: Array<{ day: string; seconds: number }>;
  perHour: Array<{ hour: number; seconds: number }>;
  genres: Array<{ name: string; seconds: number }>;
  devices: Array<{ name: string; seconds: number; wh?: number | null }>;
  games: Array<{ id: string; title: string; seconds: number }>;
  recent: Array<{ gameId: string; title: string | null; device: string | null; seconds: number; startedAt: string }>;
}

export interface FamilySettings {
  timeZone: string;
  separateSaves: boolean;
  /** The time zone in use: the one set, else the server's. */
  effectiveTimeZone: string;
}

export interface Progress {
  level: Level;
  stats: PlayerStats;
  achievements: AchievementView[];
}

export interface PlayerCard {
  id: number;
  displayName: string;
  avatar: string;
  kid: boolean;
  level: Level;
  achievements: AchievementView[];
}

export interface Celebrations {
  achievements: AchievementView[];
  wishes: Array<{ id: number; title: string; image: string | null; gameId: string }>;
  bonus: Array<{ id: number; minutes: number }>;
}

export interface Shelf {
  id: number;
  name: string;
  emoji: string | null;
  description: string | null;
  household: boolean;
  onHome: boolean;
  ownerId: number | null;
  mine: boolean;
  /** A smart shelf's rules; null (or missing on older servers) for one filled by hand. */
  rules?: SmartRules | null;
  games: GameSummary[];
}

export type ShelfInput = Partial<Pick<Shelf, "name" | "emoji" | "description" | "household" | "onHome">> & { rules?: SmartRules | null };

export interface BackupState {
  settings: { daily: boolean; keep: number };
  backups: Array<{ name: string; bytes: number; createdAt: string }>;
  pendingRestore: boolean;
}

/** "1 h 20 min", "45 min": for play time left and limits. */
export function formatMinutes(seconds: number): string {
  const m = Math.max(0, Math.round(seconds / 60));
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

export const avatarUrl = (seed: string) => `/api/avatars/${encodeURIComponent(seed)}.svg`;

export function formatBytes(n: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** "0.4 kWh" or "120 Wh", for power use from smart plugs. */
export function formatEnergy(wh: number): string {
  return wh >= 1000 ? `${(wh / 1000).toFixed(1)} kWh` : `${Math.round(wh)} Wh`;
}

export function formatPlaytime(seconds: number): string {
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

/**
 * Asks Bandit, calling onText with each piece of the answer as it arrives. Problems before the
 * answer starts come back as an ApiError with the server's words.
 */
export async function askHelper(req: HelperChatRequest, onText: (text: string) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch("/api/helper/chat", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  }).catch((err: unknown) => {
    if (signal?.aborted) throw err;
    throw new ApiError("Can't reach the LootDen server", 0);
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  }
  const reader = res.body?.getReader();
  if (!reader) return onText(await res.text());
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onText(decoder.decode(value, { stream: true }));
  }
  const rest = decoder.decode();
  if (rest) onText(rest);
}

/** Settings, Den Duty: the link to the family's chore tracker. */
export interface DenDutyView {
  url: string;
  homeId: string;
  kids: Record<string, string>;
  locks: boolean;
  choresFirst: boolean;
  gameTime: boolean;
  hasToken: boolean;
  connected: boolean;
  error: string | null;
  lastSyncAt: string | null;
  denKids: Array<{ id: string; name: string }>;
  goals: Array<{ id: string; title: string; icon: string; reward: string | null; reachedAt: string }>;
}

export interface GameNightList {
  upcoming: GameNight[];
  past: GameNight[];
  /** Den Duty family goals reached lately, not celebrated with a game night yet. */
  goals: Array<{ id: string; title: string; icon: string; reward: string | null; reachedAt: string }>;
  canPlan: boolean;
  /** A chat webhook is set, so a Surprise us pick can be shared to chat (admins). */
  canShare: boolean;
  /** The calendar feed's address (admins). */
  feed: string | null;
}

const storeBase = (addon: string, id: string) => `/api/store-games/${encodeURIComponent(addon)}/${encodeURIComponent(id)}`;

export interface WishPrices {
  enabled: boolean;
  /** Admins only. */
  settings: (PriceSettings & { hasKey: boolean }) | null;
  country: string;
  prices: WishPrice[];
}

/** The link to Dendrop, the family chat (Settings, Chat). */
export interface ChatState {
  enabled: boolean;
  url: string;
  botToken: string;
  webhookUrl: string;
  familyChannelId: number | null;
  grownupsChannelId: number | null;
  helperChannelId: number | null;
  helperUserId: number | null;
  helperKidSafe: boolean;
  post: { alerts: boolean; requests: boolean; timeAsks: boolean; achievements: boolean; finished: boolean; newGames: boolean };
  hasBot: boolean;
  hasWebhook: boolean;
  connected: boolean;
  error: string | null;
}

export interface ChatChannel {
  id: number;
  serverId: number;
  serverName: string;
  name: string;
  conversationId: number;
}

export interface HomeAssistantState {
  enabled: boolean;
  url: string;
  username: string;
  password: string;
  prefix: string;
  discovery: string;
  /** Buttons and switches in Home Assistant (pause a kid's games, +30 minutes, wake a PC, stop a game). */
  controls: boolean;
  /** Smart plug per PC: the MQTT topic with its watts, and the JSON field (blank for a bare number). */
  power: Record<string, { topic: string; field: string }>;
  connected: boolean;
  error: string | null;
}

export interface HaPc {
  name: string;
  online: boolean;
  plug: { topic: string; field: string } | null;
  watts: number | null;
}

export interface DiscordState {
  webhookUrl: string;
  newGames: boolean;
  gameNights: boolean;
  achievements: "off" | "rare" | "all";
  finished: boolean;
  kidSafeOnly: boolean;
  connected: boolean;
  error: string | null;
}

/** "$12.49" in the shop's currency. */
export function formatMoney(amount: number | null, currency: string | null): string {
  if (amount == null) return "";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency ?? "USD" }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}
