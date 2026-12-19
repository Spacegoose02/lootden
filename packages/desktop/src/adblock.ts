import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { ipcMain, net, type IpcMainInvokeEvent, type Session, type WebContents } from "electron";
import { FiltersEngine } from "@ghostery/adblocker";
import { parse } from "tldts-experimental";
import { cspHeaders, matchRequest, type AdVerdict, type RequestDetails } from "./adblock-rules.js";

/**
 * The built-in browser's ad blocker: uBlock Origin's and EasyList's filter lists (ads, trackers,
 * malware sites) run by Ghostery's filter engine, the one uBlock-style blocker made for Electron.
 * Requests are matched in the browser's own webRequest hook (see WebBrowser.configureSession,
 * Electron allows one per session), and a small preload in each page hides the ad boxes left
 * behind and runs the filters' fixes for sites such as YouTube.
 *
 * The lists come from Ghostery's copy on GitHub, are kept in the app's data folder and are
 * fetched again every few days; with no internet the copy on disk keeps working.
 */

const REFRESH_MS = 3 * 24 * 60 * 60 * 1000;
const INJECT = "@ghostery/adblocker/inject-cosmetic-filters";
const OBSERVE = "@ghostery/adblocker/is-mutation-observer-enabled";

/** What the preload sends about the page's elements, so only filters that can match are injected. */
interface DomFeatures {
  classes?: string[];
  hrefs?: string[];
  ids?: string[];
  lifecycle?: string;
}

export interface AdBlockOptions {
  /** Where the built filter engine is kept between runs. */
  cacheFile: string;
  /** The bundled preload (dist/adblock-preload.cjs). */
  preload: string;
  /** Whether the blocker works in this page now (switched on, a browser tab, site not paused). */
  active: (wc: WebContents) => boolean;
}

export class AdBlock {
  private engine: FiltersEngine | null = null;
  private loading: Promise<FiltersEngine | null> | null = null;
  private loadedAt = 0;
  private sessions = new WeakSet<Session>();
  private ipc = false;

  constructor(private readonly opts: AdBlockOptions) {}

  /** Whether the filters are loaded (until then pages load with nothing blocked). */
  get ready(): boolean {
    return !!this.engine;
  }

  /** Loads the filters (from disk, or the internet when that copy is old or missing). Safe to call often. */
  load(): Promise<FiltersEngine | null> {
    if (this.engine && Date.now() - this.loadedAt < REFRESH_MS) return Promise.resolve(this.engine);
    this.loading ??= this.fetchEngine().finally(() => (this.loading = null));
    // An old engine keeps blocking while the new lists come down.
    return this.engine ? Promise.resolve(this.engine) : this.loading;
  }

  private async fetchEngine(): Promise<FiltersEngine | null> {
    const file = this.opts.cacheFile;
    let cached: { engine: FiltersEngine; at: number } | null = null;
    try {
      const [bytes, info] = await Promise.all([readFile(file), stat(file)]);
      cached = { engine: FiltersEngine.deserialize(new Uint8Array(bytes)), at: info.mtimeMs };
    } catch {
      /* none yet, or made by another version of the filter engine */
    }
    if (cached && !this.engine) this.use(cached.engine, cached.at);
    if (cached && Date.now() - cached.at < REFRESH_MS) return cached.engine;
    try {
      const fresh = await FiltersEngine.fromPrebuiltAdsAndTracking((url: string) => net.fetch(url) as unknown as ReturnType<typeof fetch>);
      this.use(fresh, Date.now());
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, fresh.serialize());
      return fresh;
    } catch (e) {
      console.warn("Ad blocker: couldn't fetch the filter lists", e);
      // Try again on the next page rather than waiting days.
      if (this.engine) this.loadedAt = Date.now() - REFRESH_MS + 60 * 60 * 1000;
      return this.engine;
    }
  }

  private use(engine: FiltersEngine, at: number): void {
    this.engine = engine;
    this.loadedAt = at;
  }

  /** Blocks (or swaps out) an ad or tracker request; null lets it load. */
  request(details: RequestDetails, pageUrl?: string): AdVerdict | null {
    if (!this.engine) return null;
    try {
      return matchRequest(this.engine, details, pageUrl);
    } catch {
      return null;
    }
  }

  /** A page's response headers with the filters' Content-Security-Policy rules, or null to leave them alone. */
  headers(details: RequestDetails): Record<string, string[]> | null {
    if (!this.engine) return null;
    try {
      return cspHeaders(this.engine, details);
    } catch {
      return null;
    }
  }

  /** Puts the hiding preload in every page of this session (it does nothing where the blocker is off). */
  attach(ses: Session): void {
    if (this.sessions.has(ses)) return;
    this.sessions.add(ses);
    ses.registerPreloadScript({ type: "frame", filePath: this.opts.preload });
    if (this.ipc) return;
    this.ipc = true;
    ipcMain.handle(INJECT, (e, url: unknown, msg: unknown) => this.inject(e, url, msg as DomFeatures | undefined));
    ipcMain.handle(OBSERVE, (e) => !!this.engine && this.opts.active(e.sender) && this.engine.config.enableMutationObserver);
  }

  /** Hides the page's ad boxes and runs the filters' scriptlets, as uBlock Origin would. */
  private async inject(e: IpcMainInvokeEvent, url: unknown, msg: DomFeatures | undefined): Promise<void> {
    const engine = this.engine;
    if (!engine || typeof url !== "string" || !this.opts.active(e.sender)) return;
    const parsed = parse(url);
    const first = msg === undefined;
    const { active, styles, scripts } = engine.getCosmeticsFilters({
      url,
      hostname: parsed.hostname || "",
      domain: parsed.domain || "",
      classes: msg?.classes,
      hrefs: msg?.hrefs,
      ids: msg?.ids,
      getBaseRules: first,
      getInjectionRules: first,
      getExtendedRules: false,
      getRulesFromHostname: first,
      getRulesFromDOM: !first,
      callerContext: { frameId: e.frameId, processId: e.processId, lifecycle: msg?.lifecycle },
    });
    if (active === false) return;
    if (styles.length > 0) void e.sender.insertCSS(styles, { cssOrigin: "user" }).catch(() => {});
    for (const script of scripts) void e.sender.executeJavaScript(script, true).catch(() => {});
  }
}
