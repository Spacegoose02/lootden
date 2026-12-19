import { BaseWindow, dialog, ipcMain, session, shell, WebContentsView, type BrowserWindow, type IpcMainInvokeEvent, type DownloadItem, type Session, type WebContents } from "electron";
import {
  addressToUrl,
  cleanBookmarks,
  DEFAULT_BOOKMARKS,
  isBrowsable,
  isStoreLaunchUrl,
  KID_BOOKMARKS,
  KID_SEARCH,
  launcherShortcuts,
  safeSearchUrl,
  SEARCH_ENGINES,
  siteAllowed,
  siteName,
  type Bookmark,
  type BrowserPolicy,
  type SearchEngine,
} from "@lootden/client";
import { STREAM_OVERLAY_WORLD, streamAsksScript, streamMenuFromPadScript, streamOverlayScript } from "./stream-overlay.js";
import { videoKickScript, videoWatchScript } from "./video-watch.js";
import { downloadLinkKind, downloadLinkTitle, isStreamFit, isXboxPlayUrl, isXboxRemoteStreamUrl, isXboxStreamUrl, nextStreamFit, streamFitCss, type DownloadLinkKind, type StreamFit } from "@lootden/shared";
import type { SettingsStore } from "./settings.js";
import type { AdBlock } from "./adblock.js";
import { adSite, cleanPausedSites, isPaused } from "./adblock-rules.js";

/**
 * The built-in web browser: a window of its own over LootDen (which hides while it's open), so
 * on a handheld or in the Xbox full screen experience there's no need to reach for Edge. The
 * toolbar and start page are a local page (setup/browser.html); each tab is a WebContentsView
 * in a session of its own, sandboxed, with nothing shared with LootDen's pages. The only script
 * LootDen puts in them is the ad blocker's (adblock.ts), which hides ad boxes.
 */

/** Sites keep their sign-ins (YouTube, Discord ...) between visits, apart from the server's session. */
export const BROWSER_PARTITION = "persist:lootden-browser";
/** Kid-safe browsing keeps its own sign-ins, so a grown-up's accounts aren't signed in for a kid. */
export const KIDS_PARTITION = "persist:lootden-browser-kids";

interface Tab {
  id: number;
  /** Null while the tab shows the start page. */
  view: WebContentsView | null;
  title: string;
  url: string;
  favicon: string;
  /** The site the browser rules kept this tab from opening, while the tab shows why. */
  blocked?: string;
  /** Where the controller's pointer is, in the page's pixels. */
  pointer: { x: number; y: number };
  /** The fit mode style put on an Xbox stream page, so it can be taken off again. */
  fitCss?: { key: string; fit: StreamFit };
  /** Ads and trackers the blocker stopped on this page. */
  ads: number;
}

export interface BrowserDeps {
  settings: () => SettingsStore;
  mainWindow: () => BrowserWindow | null;
  handheld: () => boolean;
  customFrame: boolean;
  titlebarHeight: number;
  zoom: number;
  shellPage: string;
  /** Shown in a tab instead of a site the browser rules don't allow. */
  blockedPage: string;
  preload: string;
  /** What the signed-in person may open (see BrowserPolicy), asked of the server each time the browser opens. */
  policy: () => Promise<BrowserPolicy | null>;
  icon: string;
  /** Takes a download for itself (truck mods into the game's mod folder); false lets it go on as usual. */
  onDownload?: (item: DownloadItem, wc: WebContents | undefined, owner: BaseWindow | null) => boolean;
  /** Sends a magnet or download link to the server's downloads; resolves to where it went, or throws why not. */
  sendToDownloads?: (url: string, title?: string, kind?: DownloadLinkKind) => Promise<{ title: string; to: string }>;
  /** Closes the browser and shows LootDen's Downloads page. */
  openDownloads?: () => void;
  /** Shows LootDen's game library, with the browser kept open (parked) behind it. */
  openLibrary?: () => void;
  /** Brings LootDen's in-game menu up over the browser with Bandit open (the stream's 🦝 button). */
  openBandit?: () => void;
  /** Brings LootDen's in-game menu up over the browser (the stream menu's In-game menu button). */
  openMenu?: () => void;
  /** An Xbox stream opened in a tab (true), or the last one closed (false). */
  onStreaming?: (streaming: boolean) => void;
  /** The ad and tracker blocker; without it the browser blocks nothing. */
  adblock?: AdBlock;
}

/** A link the page offered (a magnet, a .torrent, a link picked with right click) waiting for a yes in the toolbar. */
interface DownloadOffer {
  url: string;
  title: string;
  kind: DownloadLinkKind;
}

/** What happened to a link sent from the browser, newest first in the toolbar's downloads panel. */
interface SentLink {
  title: string;
  ok: boolean;
  message: string;
}

/** Files the torrent client or SABnzbd should get instead of the browser's own downloads. */
const HANDOFF_FILE = /\.(torrent|nzb)$/i;
const HANDOFF_MIME = /application\/(x-bittorrent|x-nzb)/i;

/** Permissions sites may have without asking; camera and microphone are asked for, the rest refused. */
const SITE_PERMISSIONS = new Set(["fullscreen", "pointerLock", "keyboardLock", "clipboard-sanitized-write"]);

/** Draws (or moves) the controller pointer in a page, in a world of its own the page's scripts can't reach. */
const pointerScript = (x: number, y: number) => `(() => {
  let c = document.getElementById("__lootden_pointer");
  if (!c) {
    c = document.createElement("div");
    c.id = "__lootden_pointer";
    c.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;border:3px solid #fff;background:rgba(46,242,255,.35);box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 14px #2ef2ff;transition:opacity .4s";
    document.documentElement.appendChild(c);
  }
  c.style.transform = "translate(${x}px, ${y}px)";
  c.style.opacity = "1";
  clearTimeout(window.__lootdenPointerTimer);
  window.__lootdenPointerTimer = setTimeout(() => (c.style.opacity = "0"), 4000);
})()`;
const POINTER_WORLD = 1077;

export class WebBrowser {
  private win: BaseWindow | null = null;
  private shell: WebContentsView | null = null;
  private tabs: Tab[] = [];
  private active = 0;
  private nextId = 1;
  /** Height of the toolbar in window pixels, as the page measured it. */
  private toolbar = 96;
  /** A video or game in a tab went full screen: it covers the whole window. */
  private htmlFullscreen = false;
  /** Whether the window was full screen before the page made it so, to put it back after. */
  private wasFullscreen = false;
  private streamWatch: ReturnType<typeof setInterval> | undefined;
  /** The toolbar showing over a stream, while the mouse is at the top. */
  private toolbarPeek = false;
  /** A second layout once Windows has settled the window's new size. */
  private settle: ReturnType<typeof setTimeout> | undefined;
  /** Sites allowed the camera or microphone this session. */
  private mediaAllowed = new Set<string>();
  private configured = new Set<string>();
  /** A toolbar update waiting, so a page's burst of blocked ads redraws it once. */
  private pushSoon: ReturnType<typeof setTimeout> | undefined;
  /** The signed-in person's browser rules; null lets everything through (an older server). */
  private policy: BrowserPolicy | null = null;
  /** A link waiting to be sent to LootDen's downloads, and the links sent so far this time the browser is open. */
  private offered: DownloadOffer | null = null;
  private sent: SentLink[] = [];
  /** Hidden so LootDen's library can show, tabs and all kept until Browser is picked again. */
  private parkedAway = false;

  constructor(private readonly deps: BrowserDeps) {}

  /** The browser's window, while it's open (the in-game menu goes back to it). */
  get window(): BaseWindow | null {
    return this.isOpen ? this.win : null;
  }

  get isOpen(): boolean {
    return !!this.win && !this.win.isDestroyed();
  }

  /** An Xbox stream is open in a tab (remote play or cloud gaming), so the in-game menu keys stay on. */
  get streaming(): boolean {
    return !!this.streamWatch;
  }

  /** The tab in front is an Xbox stream and the browser isn't parked behind LootDen's own pages. */
  get streamShown(): boolean {
    const wc = this.tab?.view?.webContents;
    return this.isOpen && !this.parkedAway && !!wc && !wc.isDestroyed() && isXboxStreamUrl(wc.getURL());
  }

  /** Opens (or closes) the menu on the stream in front, for LootDen's controller watcher. False when there's none to open. */
  async toggleStreamMenu(): Promise<boolean> {
    const wc = this.tab?.view?.webContents;
    if (!this.streamShown || !wc) return false;
    return (await wc.executeJavaScriptInIsolatedWorld(STREAM_OVERLAY_WORLD, [{ code: streamMenuFromPadScript }]).catch(() => false)) === true;
  }

  /** Open but stepped aside for LootDen's own pages (the toolbar's Library button). */
  get parked(): boolean {
    return this.isOpen && this.parkedAway;
  }

  /** Steps aside for LootDen: hides the window but keeps the tabs, so Browser in LootDen's menu comes back to them. */
  park(): void {
    if (!this.isOpen) return;
    this.parkedAway = true;
    const win = this.win!;
    // Leave full screen to LootDen's window, which takes the screen next.
    if (this.htmlFullscreen) this.tab?.view?.webContents.executeJavaScript("document.exitFullscreen?.()", true).catch(() => {});
    win.hide();
  }

  private get kids(): boolean {
    return this.policy?.mode === "kids";
  }

  private get partition(): string {
    return this.kids ? KIDS_PARTITION : BROWSER_PARTITION;
  }

  /** Opens the browser over LootDen, on a page or the start page, under the signed-in person's rules. */
  async open(url?: string, opts: { fullscreen?: boolean } = {}): Promise<void> {
    await this.openWindow(url);
    // Remote play and cloud games open full screen, as they would on a console.
    if (opts.fullscreen && this.win && !this.win.isFullScreen()) this.win.setFullScreen(true);
  }

  private async openWindow(url?: string): Promise<void> {
    const target = url && isBrowsable(url) ? url : "";
    const policy = await this.deps.policy().catch(() => null);
    if (this.isOpen) {
      if ((policy?.mode ?? "open") === (this.policy?.mode ?? "open")) {
        this.policy = policy;
        if (target) this.newTab(target);
        this.unpark();
        this.win!.show();
        this.win!.focus();
        return;
      }
      // Someone else signed in meanwhile, with other rules: start over under theirs.
      const closing = this.win!;
      await new Promise<void>((done) => {
        closing.once("closed", () => done());
        closing.close();
      });
    }
    if (this.isOpen) return;
    this.policy = policy;
    this.configureSession(this.partition);
    void this.deps.adblock?.load().then(() => this.push());
    const main = this.deps.mainWindow();
    const fullscreen = !!main?.isFullScreen() || this.deps.handheld();
    const bounds = main && !main.isDestroyed() ? main.getBounds() : undefined;
    const win = new BaseWindow({
      ...(bounds ?? { width: 1400, height: 900 }),
      minWidth: 640,
      minHeight: 420,
      fullscreen,
      backgroundColor: "#0d0820",
      title: "LootDen browser",
      icon: this.deps.icon,
      ...(this.deps.customFrame ? { titleBarStyle: "hidden" as const, titleBarOverlay: { color: "#0d0820", symbolColor: "#f3eeff", height: this.deps.titlebarHeight } } : {}),
    });
    this.win = win;
    const theme = this.settings().offlineTheme;
    if (this.deps.customFrame && theme?.bg && theme.text) win.setTitleBarOverlay({ color: theme.bg, symbolColor: theme.text, height: this.deps.titlebarHeight });
    const shellView = new WebContentsView({ webPreferences: { preload: this.deps.preload, contextIsolation: true, sandbox: true, nodeIntegration: false } });
    this.shell = shellView;
    win.contentView.addChildView(shellView);
    shellView.setBackgroundColor("#0d0820");
    shellView.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    shellView.webContents.on("will-navigate", (e) => e.preventDefault());
    shellView.webContents.on("did-finish-load", () => {
      shellView.webContents.setZoomFactor(this.deps.handheld() ? this.deps.zoom : 1);
      this.push();
    });
    shellView.webContents.on("before-input-event", (e, input) => this.shortcut(e, input));
    // The toolbar and start page fill the window: if their page dies the whole window goes blank, so load it again.
    shellView.webContents.on("render-process-gone", () => {
      if (this.shell === shellView && !shellView.webContents.isDestroyed()) void shellView.webContents.loadFile(this.deps.shellPage).catch(() => {});
    });
    void shellView.webContents.loadFile(this.deps.shellPage);

    this.tabs = [];
    this.newTab(target);
    win.on("resize", () => this.layout());
    // Full screen changes, and the Xbox full screen experience switching apps, can leave the
    // views drawn for the old size or not drawn at all (a blank grey window): draw them again.
    win.on("enter-full-screen", () => (this.repaint(), this.push()));
    win.on("leave-full-screen", () => (this.repaint(), this.push()));
    win.on("show", () => this.repaint());
    win.on("restore", () => this.repaint());
    win.on("focus", () => this.repaint());
    win.on("closed", () => {
      clearTimeout(this.settle);
      for (const t of this.tabs) t.view?.webContents.close();
      this.tabs = [];
      this.win = null;
      this.shell = null;
      this.htmlFullscreen = false;
      this.offered = null;
      this.sent = [];
      this.parkedAway = false;
      const m = this.deps.mainWindow();
      if (m && !m.isDestroyed()) {
        if (m.isMinimized()) m.restore();
        m.show();
        m.focus();
        // Hidden the whole time the browser was open: make sure it draws now it's back in front.
        m.webContents.invalidate();
      }
    });
    // LootDen hides behind it, so its own controller navigation doesn't act on the same presses.
    if (main && !main.isDestroyed()) main.hide();
    this.layout();
  }

  close(): void {
    if (this.isOpen) this.win!.close();
  }

  /** Back from the library: LootDen hides behind the browser again. */
  private unpark(): void {
    if (!this.parkedAway) return;
    this.parkedAway = false;
    const main = this.deps.mainWindow();
    if (main && !main.isDestroyed()) main.hide();
  }

  /** Puts the browser back in front, when Windows shows LootDen's own window (hidden behind it) instead. */
  reveal(): void {
    // Parked for the library on purpose: LootDen's window is meant to be in front.
    if (!this.isOpen || this.parkedAway) return;
    const win = this.win!;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    this.repaint();
  }

  /** Lays the views out again and has them draw a fresh frame, now and once the window's size has settled. */
  repaint(): void {
    if (!this.isOpen) return;
    const draw = () => {
      if (!this.isOpen) return;
      this.layout();
      for (const view of [this.shell, this.tab?.view]) if (view && !view.webContents.isDestroyed()) view.webContents.invalidate();
    };
    draw();
    clearTimeout(this.settle);
    this.settle = setTimeout(draw, 300);
  }

  /** The graphics process restarted: Xbox streams start their video decoder afresh, and everything draws again. */
  recoverVideo(): void {
    this.repaint();
    for (const t of this.tabs) {
      const wc = t.view?.webContents;
      if (wc && !wc.isDestroyed() && isXboxStreamUrl(wc.getURL())) void wc.executeJavaScriptInIsolatedWorld(STREAM_OVERLAY_WORLD, [{ code: videoKickScript }]).catch(() => {});
    }
  }

  /** The page's full screen is over (it left, crashed or went away): the toolbar comes back, and the window goes back as it was. */
  private endHtmlFullscreen(): void {
    if (!this.htmlFullscreen) return;
    this.htmlFullscreen = false;
    if (this.win && !this.wasFullscreen && this.win.isFullScreen()) this.win.setFullScreen(false);
    this.layout();
  }

  // ---- Tabs ---------------------------------------------------------------------------

  private get tab(): Tab | undefined {
    return this.tabs[this.active];
  }

  newTab(url = ""): void {
    const tab: Tab = { id: this.nextId++, view: null, title: "New tab", url: "", favicon: "", pointer: { x: 200, y: 200 }, ads: 0 };
    this.tabs.push(tab);
    this.select(tab.id);
    if (url) this.load(tab, url);
  }

  closeTab(id: number): void {
    const at = this.tabs.findIndex((t) => t.id === id);
    if (at < 0) return;
    const [tab] = this.tabs.splice(at, 1);
    if (tab!.view) {
      if (at === this.active) this.endHtmlFullscreen();
      this.win?.contentView.removeChildView(tab!.view);
      tab!.view.webContents.close();
    }
    if (!this.tabs.length) return this.close();
    this.active = Math.min(this.active > at ? this.active - 1 : this.active, this.tabs.length - 1);
    this.select(this.tabs[this.active]!.id);
  }

  select(id: number): void {
    const at = this.tabs.findIndex((t) => t.id === id);
    if (at < 0 || !this.win) return;
    for (const t of this.tabs) if (t.view && t.id !== id) this.win.contentView.removeChildView(t.view);
    this.active = at;
    this.endHtmlFullscreen();
    const view = this.tabs[at]!.view;
    if (view) this.win.contentView.addChildView(view, 0);
    this.layout();
    this.push();
  }

  /** Cycles tabs: LB and RB, Ctrl+Tab. */
  step(by: number): void {
    if (this.tabs.length < 2) return;
    this.select(this.tabs[(this.active + by + this.tabs.length) % this.tabs.length]!.id);
  }

  /** The address bar: a web address, a site name or a search. */
  navigate(text: string): void {
    const tab = this.tab;
    const url = addressToUrl(text, this.settings().browserSearch, this.kids ? KID_SEARCH : undefined);
    if (tab && url) this.load(tab, url);
  }

  /** The start page in the current tab (the page itself is closed). */
  home(): void {
    const tab = this.tab;
    if (!tab?.view) return;
    this.endHtmlFullscreen();
    this.win?.contentView.removeChildView(tab.view);
    tab.view.webContents.close();
    Object.assign(tab, { view: null, title: "New tab", url: "", favicon: "" });
    this.layout();
    this.push();
  }

  private load(tab: Tab, url: string): void {
    if (!isBrowsable(url)) return;
    if (!tab.view) {
      tab.view = this.createView(tab);
      if (this.tab === tab) this.win?.contentView.addChildView(tab.view, 0);
      this.layout();
    }
    if (!siteAllowed(url, this.policy)) return this.showBlocked(tab, url);
    tab.blocked = undefined;
    tab.url = url;
    tab.title = siteName(url);
    void tab.view.webContents.loadURL(url).catch(() => {});
    if (this.tab === tab) tab.view.webContents.focus();
    this.push();
  }

  /** The tab says the site isn't allowed, instead of opening it. */
  private showBlocked(tab: Tab, url: string): void {
    const wc = tab.view?.webContents;
    if (!wc || wc.isDestroyed()) return;
    tab.blocked = siteName(url);
    tab.url = url;
    tab.title = `${tab.blocked} is blocked`;
    tab.favicon = "";
    void wc.loadFile(this.deps.blockedPage, { query: { site: tab.blocked, kids: this.kids ? "1" : "" } }).catch(() => {});
    this.push();
  }

  private createView(tab: Tab): WebContentsView {
    const view = new WebContentsView({ webPreferences: { partition: this.partition, contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, safeDialogs: true } });
    view.setBackgroundColor("#ffffff");
    const wc = view.webContents;
    const update = () => {
      // The blocked page keeps the address that was asked for.
      if (wc.isDestroyed() || (tab.blocked && wc.getURL().startsWith("file:"))) return;
      tab.blocked = undefined;
      tab.url = wc.getURL();
      tab.title = wc.getTitle() || siteName(tab.url);
      this.push();
    };
    wc.on("page-title-updated", update);
    wc.on("did-navigate", update);
    wc.on("did-navigate-in-page", update);
    // Xbox streams: how the 16:9 picture fills a wide screen. xbox.com/play moves between its
    // pages without loading a new one, so this follows every navigation.
    const fit = () => {
      void this.applyFit(tab);
      if (this.tab === tab) this.layout();
    };
    wc.on("did-navigate", fit);
    wc.on("did-navigate-in-page", fit);
    wc.on("dom-ready", fit);
    wc.on("did-start-loading", () => this.push());
    wc.on("did-start-navigation", (details) => {
      if (details.isMainFrame && !details.isSameDocument) tab.ads = 0;
    });
    wc.on("did-stop-loading", update);
    wc.on("page-favicon-updated", (_e, icons) => {
      tab.favicon = icons.find((i) => /^https:\/\//.test(i)) ?? "";
      this.push();
    });
    // Links that open a new window become a new tab; launcher links ask first; nothing else opens.
    wc.setWindowOpenHandler(({ url }) => {
      if (isBrowsable(url)) this.newTab(url);
      else void this.external(url);
      return { action: "deny" };
    });
    const guard = (e: { preventDefault(): void }, url: string) => {
      if (isBrowsable(url) || url === "about:blank") return;
      e.preventDefault();
      void this.external(url);
    };
    wc.on("will-navigate", guard);
    wc.on("will-redirect", guard);
    wc.on("before-input-event", (e, input) => this.shortcut(e, input));
    // Right click (X on the controller) on a link offers to send it to LootDen's downloads.
    wc.on("context-menu", (_e, params) => {
      if (params.linkURL) this.offer(params.linkURL, params.linkText);
    });
    wc.on("enter-html-full-screen", () => {
      this.htmlFullscreen = true;
      this.wasFullscreen = !!this.win?.isFullScreen();
      if (this.win && !this.wasFullscreen) this.win.setFullScreen(true);
      this.layout();
    });
    wc.on("leave-html-full-screen", () => {
      this.endHtmlFullscreen();
      this.layout();
    });
    wc.on("render-process-gone", () => {
      // A page that dies in full screen (a video, a game) says nothing more: without this the
      // dead page would keep covering the whole window, with no toolbar to get out.
      if (this.tab === tab) this.endHtmlFullscreen();
      tab.title = "This page crashed. Reload to try again.";
      this.push();
    });
    return view;
  }

  /** A link out of the web: a store launcher (after asking) or mail. Anything else is ignored. */
  private async external(url: string): Promise<void> {
    // Kid-safe browsing stays inside the browser.
    if (this.kids) return;
    // Magnet links go to the torrent client the server uses, after a yes in the toolbar.
    if (/^magnet:/i.test(url)) return void this.offer(url);
    if (/^mailto:/i.test(url)) return void shell.openExternal(url);
    if (!isStoreLaunchUrl(url) || !this.win) return;
    const scheme = url.split(":")[0];
    const { response } = await dialog.showMessageBox(this.win, {
      type: "question",
      buttons: ["Open", "Cancel"],
      defaultId: 0,
      cancelId: 1,
      message: "Open the launcher?",
      detail: `This page wants to open ${scheme}: links in another app.`,
    });
    if (response === 0) await shell.openExternal(url).catch(() => {});
  }

  /** Keyboard shortcuts work the same in the toolbar and on a page. */
  private shortcut(e: { preventDefault(): void }, input: Electron.Input): void {
    if (input.type !== "keyDown") return;
    const ctrl = input.control || input.meta;
    const key = input.key.toLowerCase();
    const act = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    if (ctrl && key === "l") act(() => this.focusAddress());
    else if (ctrl && key === "t") act(() => (this.newTab(), this.focusAddress()));
    else if (ctrl && key === "w") act(() => this.tab && this.closeTab(this.tab.id));
    else if (ctrl && key === "tab") act(() => this.step(input.shift ? -1 : 1));
    else if (input.alt && key === "arrowleft") act(() => this.tab?.view?.webContents.navigationHistory.goBack());
    else if (input.alt && key === "arrowright") act(() => this.tab?.view?.webContents.navigationHistory.goForward());
    else if (key === "f5" || (ctrl && key === "r")) act(() => this.tab?.view?.webContents.reload());
    else if (key === "f11") act(() => this.win?.setFullScreen(!this.win.isFullScreen()));
    else if (ctrl && input.shift && key === "f" && this.tab && isXboxPlayUrl(this.tab.url)) act(() => this.setFit(nextStreamFit(this.fit)));
  }

  private focusAddress(): void {
    this.shell?.webContents.focus();
    this.shell?.webContents.send("gm:browser:focusAddress");
  }

  // ---- Sending links to LootDen's downloads ----------------------------------------

  private get canSend(): boolean {
    return !this.kids && !!this.deps.sendToDownloads;
  }

  /** Asks in the toolbar whether to send a link to LootDen's downloads; false when it isn't a link LootDen can download. */
  offer(url: string, text?: string): boolean {
    const kind = downloadLinkKind(url);
    if (!this.canSend || !kind) return false;
    const named = text?.trim() && !/^https?:|^magnet:/i.test(text.trim()) ? text.trim().slice(0, 200) : "";
    this.offered = { url, kind, title: kind === "torrent" && /^magnet:/i.test(url) ? downloadLinkTitle(url) : named || downloadLinkTitle(url) };
    // The toolbar takes the controller so A sends it straight away.
    this.win?.show();
    this.shell?.webContents.focus();
    this.push();
    this.shell?.webContents.send("gm:browser:offer");
    return true;
  }

  /** Sends a link (the one offered, when none is given) and remembers how it went. */
  async sendDownload(url?: string): Promise<SentLink> {
    const offer = url ? null : this.offered;
    const link = (url ?? offer?.url ?? "").trim();
    if (!this.canSend) throw new Error("Sending links to downloads isn't available here");
    if (!downloadLinkKind(link)) throw new Error("That isn't a magnet link or a web address");
    if (offer) this.offered = null;
    let result: SentLink;
    try {
      const r = await this.deps.sendToDownloads!(link, offer?.title, offer?.kind);
      result = { title: r.title, ok: true, message: `Sent to ${r.to}` };
    } catch (err) {
      result = { title: offer?.title ?? downloadLinkTitle(link), ok: false, message: (err as Error).message };
    }
    this.sent = [result, ...this.sent].slice(0, 5);
    this.push();
    return result;
  }

  /** Lets a .torrent or .nzb the page starts downloading go to the server instead. */
  private handoff(item: DownloadItem): boolean {
    if (!this.canSend) return false;
    const url = item.getURL();
    // A file the page made itself (blob:, data:) has no address the server could fetch.
    if (!/^https?:/i.test(url)) return false;
    if (!HANDOFF_FILE.test(item.getFilename()) && !HANDOFF_MIME.test(item.getMimeType()) && !HANDOFF_FILE.test(new URL(url).pathname)) return false;
    const kind = /\.nzb$/i.test(item.getFilename()) || /x-nzb/i.test(item.getMimeType()) ? "usenet" : "torrent";
    item.cancel();
    this.offered = { url, kind, title: item.getFilename().replace(HANDOFF_FILE, "") || downloadLinkTitle(url) };
    this.shell?.webContents.focus();
    this.push();
    this.shell?.webContents.send("gm:browser:offer");
    return true;
  }

  // ---- How an Xbox stream fills the screen --------------------------------------------

  /** The fit mode from the settings; fit (16:9 with bars on a wide screen) is Xbox's own look. */
  get fit(): StreamFit {
    const saved = this.settings().streamFit;
    return isStreamFit(saved) ? saved : "fit";
  }

  /** Changes the fit mode for every stream, now and next time. */
  setFit(fit: StreamFit): void {
    this.deps.settings().update({ streamFit: fit });
    for (const t of this.tabs) void this.applyFit(t);
    this.push();
  }

  /**
   * Puts the fit mode's style on a tab, by what its page is now. A new page drops an inserted
   * style, so this runs again on every navigation; the old one comes off first, so a tab never
   * carries two.
   */
  private async applyFit(tab: Tab): Promise<void> {
    const wc = tab.view?.webContents;
    if (!wc || wc.isDestroyed()) return;
    const stream = isXboxStreamUrl(wc.getURL());
    // LootDen's own menu on the stream: how to change the fit with no toolbar, keyboard or mouse.
    if (stream) {
      void wc.executeJavaScriptInIsolatedWorld(STREAM_OVERLAY_WORLD, [{ code: streamOverlayScript(this.fit, { bandit: !!this.deps.openBandit, menu: !!this.deps.openMenu }) }]).catch(() => {});
      // Sound over a black screen: notices the picture stopping and gets it back.
      void wc.executeJavaScriptInIsolatedWorld(STREAM_OVERLAY_WORLD, [{ code: videoWatchScript }]).catch(() => {});
      this.watchStreams();
    }
    const css = stream ? streamFitCss(this.fit) : null;
    const old = tab.fitCss;
    tab.fitCss = undefined;
    if (old) await wc.removeInsertedCSS(old.key).catch(() => {});
    if (!css || wc.isDestroyed()) return;
    const key = await wc.insertCSS(css, { cssOrigin: "user" }).catch(() => "");
    if (key) tab.fitCss = { key, fit: this.fit };
  }

  /** Collects what was picked in the stream menus, while any tab is an Xbox stream. */
  private watchStreams(): void {
    if (this.streamWatch) return;
    this.streamWatch = setInterval(() => {
      const streams = this.isOpen ? this.tabs.filter((t) => t.view && !t.view.webContents.isDestroyed() && isXboxStreamUrl(t.view.webContents.getURL())) : [];
      if (!streams.length) {
        clearInterval(this.streamWatch);
        this.streamWatch = undefined;
        this.deps.onStreaming?.(false);
        return;
      }
      for (const t of streams) {
        void t.view!.webContents.executeJavaScriptInIsolatedWorld(STREAM_OVERLAY_WORLD, [{ code: streamAsksScript }])
          .then((asks: unknown) => {
            for (const ask of Array.isArray(asks) ? asks : []) {
              if (ask === "repaint") {
                if (t === this.tab) this.repaint();
                continue;
              }
              if (ask === "bandit") {
                this.deps.openBandit?.();
                continue;
              }
              if (ask === "menu") {
                this.deps.openMenu?.();
                continue;
              }
              if (ask === "toolbar:show" || ask === "toolbar:hide") {
                if (t === this.tab && this.toolbarPeek !== (ask === "toolbar:show")) {
                  this.toolbarPeek = ask === "toolbar:show";
                  this.layout();
                }
                continue;
              }
              const fit = String(ask).replace(/^fit:/, "");
              if (fit === "next") this.setFit(nextStreamFit(this.fit));
              else if (isStreamFit(fit)) this.setFit(fit);
            }
          })
          .catch(() => {});
      }
    }, 300);
    this.deps.onStreaming?.(true);
  }

  // ---- Layout and state --------------------------------------------------------------

  private layout(): void {
    if (!this.win || !this.shell) return;
    const { width, height } = this.win.getContentBounds();
    // Minimized or hidden windows can report no size: laying out then would squash every view
    // to nothing, and they'd stay that way when the window comes back.
    if (width <= 0 || height <= 0) return;
    const view = this.tab?.view;
    // An Xbox stream takes the whole window too, with or without the page's own full screen:
    // the toolbar slides over it while the mouse is at the top edge, and goes when it leaves.
    const stream = !!view && !view.webContents.isDestroyed() && isXboxStreamUrl(view.webContents.getURL());
    if (view && (this.htmlFullscreen || stream)) {
      const peek = stream && this.toolbarPeek ? Math.min(this.toolbar, height) : 0;
      this.shell.setBounds({ x: 0, y: 0, width, height: peek });
      view.setBounds({ x: 0, y: 0, width, height });
      return;
    }
    this.toolbarPeek = false;
    // The start page is the toolbar page itself, filling the window.
    const top = view ? Math.min(this.toolbar, height) : height;
    this.shell.setBounds({ x: 0, y: 0, width, height: top });
    view?.setBounds({ x: 0, y: top, width, height: Math.max(0, height - top) });
  }

  private settings() {
    return this.deps.settings().get();
  }

  private bookmarks(): Bookmark[] {
    if (this.kids) return KID_BOOKMARKS.filter((b) => siteAllowed(b.url, this.policy));
    const saved = this.settings().browserBookmarks;
    return saved ? cleanBookmarks(saved) : DEFAULT_BOOKMARKS;
  }

  state() {
    const wc = this.tab?.view?.webContents;
    return {
      tabs: this.tabs.map((t) => ({ id: t.id, title: t.title, url: t.url, favicon: t.favicon, start: !t.view, loading: !!t.view && t.view.webContents.isLoading(), blocked: !!t.blocked })),
      active: this.tab?.id ?? 0,
      canGoBack: !!wc?.navigationHistory.canGoBack(),
      canGoForward: !!wc?.navigationHistory.canGoForward(),
      bookmarks: this.bookmarks(),
      launchers: this.kids ? [] : launcherShortcuts(process.platform),
      search: this.kids ? "kiddle" : (this.settings().browserSearch ?? "google"),
      engines: this.kids ? [{ id: "kiddle", name: "Kiddle" }] : Object.entries(SEARCH_ENGINES).map(([id, e]) => ({ id, name: e.name })),
      kids: this.kids,
      adblock: {
        available: !!this.deps.adblock,
        on: this.adblockOn,
        ready: !!this.deps.adblock?.ready,
        site: this.tab?.view && !this.tab.blocked ? adSite(this.tab.url) : "",
        paused: !!this.tab?.view && isPaused(this.tab.url, this.pausedSites()),
        count: this.tab?.ads ?? 0,
      },
      theme: this.settings().offlineTheme ?? null,
      downloads: { available: this.canSend, offer: this.offered, sent: this.sent, page: !!this.tab?.view && !this.tab.blocked && /^https?:/i.test(this.tab.url) },
      stream: { xbox: !!this.tab?.view && isXboxPlayUrl(this.tab.url), remote: !!this.tab?.view && isXboxRemoteStreamUrl(this.tab.url), fit: this.fit, bandit: !!this.deps.openBandit },
      frame: { custom: this.deps.customFrame, fullscreen: !!this.win?.isFullScreen(), height: this.deps.titlebarHeight, handheld: this.deps.handheld() },
    };
  }

  private push(): void {
    if (this.shell && !this.shell.webContents.isDestroyed()) this.shell.webContents.send("gm:browser:state", this.state());
  }

  // ---- The controller pointer ---------------------------------------------------------

  /** Moves the pointer by the stick, keeping it on the page. */
  pointer(dx: number, dy: number): void {
    const tab = this.tab;
    const wc = tab?.view?.webContents;
    if (!tab || !wc) return;
    const { width, height } = tab.view!.getBounds();
    tab.pointer.x = Math.round(Math.max(0, Math.min(width - 1, tab.pointer.x + dx)));
    tab.pointer.y = Math.round(Math.max(0, Math.min(height - 1, tab.pointer.y + dy)));
    wc.sendInputEvent({ type: "mouseMove", x: tab.pointer.x, y: tab.pointer.y });
    void wc.executeJavaScriptInIsolatedWorld(POINTER_WORLD, [{ code: pointerScript(tab.pointer.x, tab.pointer.y) }]).catch(() => {});
  }

  click(button: "left" | "right" = "left"): void {
    const tab = this.tab;
    const wc = tab?.view?.webContents;
    if (!tab || !wc) return;
    const { x, y } = tab.pointer;
    wc.focus();
    wc.sendInputEvent({ type: "mouseDown", x, y, button, clickCount: 1 });
    wc.sendInputEvent({ type: "mouseUp", x, y, button, clickCount: 1 });
  }

  scroll(dx: number, dy: number): void {
    const tab = this.tab;
    const wc = tab?.view?.webContents;
    if (!tab || !wc) return;
    // Wheel deltas run the other way to page movement: negative scrolls down.
    wc.sendInputEvent({ type: "mouseWheel", x: tab.pointer.x, y: tab.pointer.y, deltaX: -dx, deltaY: -dy, canScroll: true });
  }

  /** The d-pad on a page: arrow keys, which also move around YouTube's and other TV-style pages. */
  key(key: "Up" | "Down" | "Left" | "Right" | "Enter" | "Escape" | "Space"): void {
    const wc = this.tab?.view?.webContents;
    if (!wc) return;
    wc.focus();
    wc.sendInputEvent({ type: "keyDown", keyCode: key });
    if (key === "Enter" || key === "Space") wc.sendInputEvent({ type: "char", keyCode: key === "Enter" ? "\r" : " " });
    wc.sendInputEvent({ type: "keyUp", keyCode: key });
  }

  // ---- The ad blocker -----------------------------------------------------------------

  /** Whether the ad blocker is switched on: always in kid-safe browsing, otherwise unless switched off. */
  private get adblockOn(): boolean {
    return !!this.deps.adblock && (this.kids || this.settings().browserAdblock !== false);
  }

  private pausedSites(): string[] {
    return this.kids ? [] : cleanPausedSites(this.settings().browserAdblockPaused);
  }

  /** The tab a page belongs to, when the blocker works on it (switched on, not paused on its site). */
  private adTab(webContentsId: number | undefined): Tab | undefined {
    if (!this.adblockOn || webContentsId === undefined) return undefined;
    const tab = this.tabs.find((t) => t.view?.webContents.id === webContentsId);
    if (!tab?.view || isPaused(tab.view.webContents.getURL() || tab.url, this.pausedSites())) return undefined;
    return tab;
  }

  /** For the ad blocker's page script: whether to hide ads in this page. */
  adblockActive(wc: WebContents): boolean {
    return !!this.adTab(wc.id);
  }

  /** Stops an ad or tracker request, counting it on its tab; null lets it load. */
  private blockAd(details: Electron.OnBeforeRequestListenerDetails): { cancel: true } | { redirectURL: string } | null {
    const tab = this.adTab(details.webContentsId);
    if (!tab) return null;
    const verdict = this.deps.adblock!.request(details, tab.url);
    if (verdict) {
      tab.ads++;
      if (tab === this.tab) this.pushLater();
    }
    return verdict;
  }

  private pushLater(): void {
    this.pushSoon ??= setTimeout(() => {
      this.pushSoon = undefined;
      this.push();
    }, 400);
  }

  /** Pauses the blocker on the open tab's site, or blocks there again, and reloads the page to match. */
  private toggleAdSite(): void {
    const tab = this.tab;
    const site = tab?.view && !tab.blocked ? adSite(tab.url) : "";
    if (this.kids || !site || !tab?.view) return;
    const paused = this.pausedSites();
    const next = isPaused(tab.url, paused) ? paused.filter((p) => !(site === p || site.endsWith(`.${p}`))) : [...paused, site];
    this.deps.settings().update({ browserAdblockPaused: cleanPausedSites(next) });
    tab.view.webContents.reload();
    this.push();
  }

  // ---- Session and IPC ----------------------------------------------------------------

  private configureSession(partition: string): void {
    if (this.configured.has(partition)) return;
    this.configured.add(partition);
    const ses: Session = session.fromPartition(partition);
    // The browser rules, for every page and frame, redirects included: blocked sites don't load,
    // and kid-safe browsing gets the search engines' safe search.
    // Electron takes one hook per session, so the ad blocker's matching is in here too.
    ses.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => {
      const frame = details.resourceType === "mainFrame" || details.resourceType === "subFrame";
      if (!frame) return callback(this.blockAd(details) ?? {});
      if (this.policy) {
        // Frames inside a page (videos, games) only answer to the blocked list; whole pages to all the rules.
        const allowed = siteAllowed(details.url, details.resourceType === "subFrame" ? { ...this.policy, mode: "open" } : this.policy);
        if (!allowed) {
          callback({ cancel: true });
          const tab = details.resourceType === "mainFrame" ? this.tabs.find((t) => t.view?.webContents.id === details.webContentsId) : undefined;
          if (tab) setImmediate(() => this.showBlocked(tab, details.url));
          return;
        }
        const safe = this.kids ? safeSearchUrl(details.url) : null;
        if (safe) return callback({ redirectURL: safe });
      }
      // Ad frames inside a page; whole pages always load.
      callback((details.resourceType === "subFrame" && this.blockAd(details)) || {});
    });
    // The filters' rules that stop a page's own scripts from fetching ads (a few sites need them).
    ses.webRequest.onHeadersReceived({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => {
      const frame = details.resourceType === "mainFrame" || details.resourceType === "subFrame";
      const tab = frame ? this.adTab(details.webContentsId) : undefined;
      const headers = tab ? this.deps.adblock?.headers(details) : null;
      callback(headers ? { responseHeaders: headers } : {});
    });
    this.deps.adblock?.attach(ses);
    ses.setPermissionRequestHandler((wc, permission, callback, details) => {
      if (SITE_PERMISSIONS.has(permission)) return callback(true);
      if (permission !== "media" || !this.win) return callback(false);
      let site = "";
      try {
        site = new URL(details.requestingUrl).origin;
      } catch {
        return callback(false);
      }
      if (this.mediaAllowed.has(site)) return callback(true);
      const what = (details as { mediaTypes?: string[] }).mediaTypes?.includes("video") ? "camera and microphone" : "microphone";
      void dialog
        .showMessageBox(this.win, { type: "question", buttons: ["Allow", "Block"], defaultId: 1, cancelId: 1, message: `Let ${siteName(site)} use your ${what}?`, detail: "Until LootDen closes." })
        .then(({ response }) => {
          if (response === 0) this.mediaAllowed.add(site);
          callback(response === 0 && !wc.isDestroyed());
        });
    });
    // Mods for the truck games go straight to the game (not on kid-safe browsing, where the server turns them away anyway).
    ses.on("will-download", (_e, item, wc) => {
      if (this.kids) return;
      try {
        if (this.handoff(item)) return;
        this.deps.onDownload?.(item, wc, this.win);
      } catch {
        /* a normal download, then */
      }
    });
    ses.setPermissionCheckHandler((_wc, permission, requestingOrigin) => SITE_PERMISSIONS.has(permission) || (permission === "media" && this.mediaAllowed.has(requestingOrigin)));
  }

  /** Calls from the toolbar page only. */
  private fromShell(e: IpcMainInvokeEvent): void {
    if (!this.shell || e.sender !== this.shell.webContents) throw new Error("Not allowed from this page");
  }

  registerIpc(): void {
    const on = <A extends unknown[]>(name: string, fn: (...args: A) => unknown) =>
      ipcMain.handle(`gm:browser:${name}`, (e, ...args) => {
        this.fromShell(e);
        return fn(...(args as A));
      });
    on("state", () => this.state());
    on("layout", (height: unknown) => {
      if (typeof height !== "number" || !Number.isFinite(height)) return;
      const zoom = this.shell?.webContents.getZoomFactor() ?? 1;
      this.toolbar = Math.max(40, Math.min(400, Math.ceil(height * zoom)));
      this.layout();
    });
    on("navigate", (text: unknown) => typeof text === "string" && this.navigate(text.slice(0, 4096)));
    on("back", () => this.tab?.view?.webContents.navigationHistory.goBack());
    on("forward", () => this.tab?.view?.webContents.navigationHistory.goForward());
    on("reload", () => this.tab?.view?.webContents.reload());
    on("stop", () => this.tab?.view?.webContents.stop());
    on("home", () => this.home());
    on("newTab", () => this.newTab());
    on("closeTab", (id: unknown) => typeof id === "number" && this.closeTab(id));
    on("selectTab", (id: unknown) => typeof id === "number" && this.select(id));
    on("stepTab", (by: unknown) => (by === 1 || by === -1) && this.step(by));
    on("open", (url: unknown) => typeof url === "string" && isBrowsable(url) && this.tab && this.load(this.tab, url));
    on("bookmarks", (list: unknown) => {
      if (this.kids) return;
      this.deps.settings().update({ browserBookmarks: cleanBookmarks(list) });
      this.push();
    });
    on("resetBookmarks", () => {
      if (this.kids) return;
      this.deps.settings().update({ browserBookmarks: undefined });
      this.push();
    });
    /** The star in the address bar: adds the page, or takes it off again. */
    on("toggleBookmark", () => {
      const tab = this.tab;
      if (this.kids || !tab?.view || !isBrowsable(tab.url) || tab.blocked) return;
      const list = this.bookmarks();
      const href = new URL(tab.url).toString();
      const next = list.some((b) => b.url === href) ? list.filter((b) => b.url !== href) : [...list, { title: tab.title || siteName(href), url: href }];
      this.deps.settings().update({ browserBookmarks: cleanBookmarks(next) });
      this.push();
    });
    on("search", (engine: unknown) => {
      if (typeof engine === "string" && engine in SEARCH_ENGINES) this.deps.settings().update({ browserSearch: engine as SearchEngine });
      this.push();
    });
    on("adblock", (enabled: unknown) => {
      if (this.kids || typeof enabled !== "boolean") return;
      this.deps.settings().update({ browserAdblock: enabled });
      if (enabled) void this.deps.adblock?.load().then(() => this.push());
      // Hidden ad boxes stay hidden until the page loads again.
      this.tab?.view?.webContents.reload();
      this.push();
    });
    on("adblockSite", () => this.toggleAdSite());
    on("launch", async (id: unknown) => {
      if (this.kids) return;
      const l = launcherShortcuts(process.platform).find((x) => x.id === id);
      if (l) await shell.openExternal(l.url);
    });
    on("sendDownload", (url: unknown) => this.sendDownload(typeof url === "string" && url.trim() ? url.slice(0, 8192) : undefined));
    on("sendPage", () => (this.tab?.view && /^https?:/i.test(this.tab.url) ? this.sendDownload(this.tab.url) : undefined));
    on("dismissOffer", () => {
      this.offered = null;
      this.push();
    });
    on("openDownloads", () => this.deps.openDownloads?.());
    on("library", () => this.deps.openLibrary?.());
    on("close", () => this.close());
    on("fullscreen", () => this.win?.setFullScreen(!this.win.isFullScreen()));
    on("streamFit", (fit: unknown) => isStreamFit(fit) && this.setFit(fit));
    on("bandit", () => this.deps.openBandit?.());
    on("focusPage", () => this.tab?.view?.webContents.focus());
    on("focusShell", () => this.shell?.webContents.focus());
    on("pointer", (dx: unknown, dy: unknown) => typeof dx === "number" && typeof dy === "number" && this.pointer(Math.max(-80, Math.min(80, dx)), Math.max(-80, Math.min(80, dy))));
    on("click", (button: unknown) => this.click(button === "right" ? "right" : "left"));
    on("scroll", (dx: unknown, dy: unknown) => typeof dx === "number" && typeof dy === "number" && this.scroll(Math.max(-400, Math.min(400, dx)), Math.max(-400, Math.min(400, dy))));
    on("key", (key: unknown) => {
      if (typeof key === "string" && ["Up", "Down", "Left", "Right", "Enter", "Escape", "Space"].includes(key)) this.key(key as "Up");
    });
  }
}
