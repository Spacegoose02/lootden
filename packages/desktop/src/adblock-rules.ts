import { FiltersEngine, Request } from "@ghostery/adblocker";

/**
 * The built-in browser's ad blocker, the parts that don't need Electron (so the tests can run
 * them): matching a request against uBlock Origin's and EasyList's filters, and which sites the
 * person paused it on.
 */

/** What Electron tells the session's webRequest hooks about a request (the fields used here). */
export interface RequestDetails {
  id: number;
  url: string;
  resourceType?: string;
  referrer?: string;
  webContentsId?: number;
  responseHeaders?: Record<string, string[]>;
}

export type AdVerdict = { cancel: true } | { redirectURL: string };

/** pageUrl is the tab's page, for requests that don't say where they came from (no referrer). */
function toRequest(details: RequestDetails, pageUrl?: string): Request {
  return Request.fromRawDetails({
    requestId: String(details.id),
    sourceUrl: details.referrer || pageUrl,
    tabId: details.webContentsId,
    type: (details.resourceType || "other") as Request["type"],
    url: details.url,
  });
}

/** Blocks an ad or tracker (or swaps it for the harmless stand-in the filters name); null lets it load. Whole pages always load. */
export function matchRequest(engine: FiltersEngine, details: RequestDetails, pageUrl?: string): AdVerdict | null {
  if (details.resourceType === "mainFrame") return null;
  const request = toRequest(details, pageUrl);
  if (request.type === "other") request.guessTypeOfRequest();
  const { redirect, match } = engine.match(request);
  if (redirect) return { redirectURL: redirect.dataUrl };
  return match ? { cancel: true } : null;
}

/** The page's headers with the filters' Content-Security-Policy rules added, or null to leave them as they are. */
export function cspHeaders(engine: FiltersEngine, details: RequestDetails): Record<string, string[]> | null {
  if (details.resourceType !== "mainFrame" && details.resourceType !== "subFrame") return null;
  const csp = engine.getCSPDirectives(toRequest(details));
  if (csp === undefined) return null;
  const headers = { ...(details.responseHeaders ?? {}) };
  const policies = csp.split(";").map((p) => p.trim());
  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() !== "content-security-policy") continue;
    policies.push(...headers[name]);
    delete headers[name];
  }
  headers["Content-Security-Policy"] = [policies.join(";")];
  return headers;
}

/** The site a pause applies to: the page's host name, without www. Empty for pages that aren't on the web. */
export function adSite(url: string): string {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase().replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

/** Paused sites as saved: host names only, no repeats, a sensible number of them. */
export function cleanPausedSites(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out = new Set<string>();
  for (const x of list) {
    if (typeof x !== "string") continue;
    const site = x.trim().toLowerCase().replace(/^www\./, "");
    if (/^[a-z0-9.-]{1,253}$/.test(site) && site.includes(".")) out.add(site);
  }
  return [...out].slice(0, 500);
}

/** Whether the person paused the blocker on this page's site (a pause on example.com covers its subdomains too). */
export function isPaused(url: string, paused: readonly string[] | undefined): boolean {
  const site = adSite(url);
  if (!site || !paused?.length) return false;
  return paused.some((p) => site === p || site.endsWith(`.${p}`));
}
