import type { GameGuide } from "@lootden/shared";
import { now, type Db } from "../db/database.js";

const MAX_TITLE = 200;
const MAX_URL = 2000;
const MAX_BODY = 100_000;
/** Plenty for a game's walkthroughs and wikis, low enough that a runaway script can't fill the database. */
const MAX_PER_GAME = 100;

export interface GuideInput {
  title?: string;
  url?: string | null;
  body?: string | null;
}

interface Row {
  id: number;
  game_id: string;
  user_id: number | null;
  title: string;
  url: string | null;
  body: string | null;
  created_at: string;
  updated_at: string;
}

/** Who is asking: their profile (null for the service token) and whether they are an admin. */
export interface GuideViewer {
  userId: number | null;
  admin: boolean;
}

/**
 * Only web addresses: a guide link is opened by every family member's browser and the desktop
 * app, so javascript:, file: and the like are refused rather than stored.
 */
export function cleanGuideUrl(raw: string): string {
  const text = raw.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new Error("That doesn't look like a web address");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Links must start with http:// or https://");
  if (!url.hostname) throw new Error("That doesn't look like a web address");
  return url.href.slice(0, MAX_URL);
}

/** Guides and quick links per game: shared ones admins add, and each profile's own. */
export class GuideStore {
  constructor(private readonly db: Db) {}

  /** Shared guides first, then the person's own, each oldest first so the order stays put. */
  list(gameId: string, viewer: GuideViewer): GameGuide[] {
    const rows = this.db
      .prepare("SELECT * FROM game_guides WHERE game_id = ? AND (user_id IS NULL OR user_id = ?) ORDER BY user_id IS NOT NULL, id")
      .all(gameId, viewer.userId ?? -1) as unknown as Row[];
    return rows.map((r) => this.toGuide(r, viewer));
  }

  add(gameId: string, input: GuideInput, shared: boolean, viewer: GuideViewer): GameGuide {
    if (shared && !viewer.admin) throw new GuideForbidden("Only admins can add guides for everyone");
    if (!shared && viewer.userId === null) throw new Error("The service token has no profile; add it for everyone instead");
    const fields = this.clean(input);
    const count = (this.db.prepare("SELECT COUNT(*) AS n FROM game_guides WHERE game_id = ? AND (user_id IS NULL OR user_id = ?)").get(gameId, viewer.userId ?? -1) as { n: number }).n;
    if (count >= MAX_PER_GAME) throw new Error(`A game can have up to ${MAX_PER_GAME} guides and links`);
    const at = now();
    const r = this.db
      .prepare("INSERT INTO game_guides (game_id, user_id, title, url, body, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(gameId, shared ? null : viewer.userId, fields.title, fields.url, fields.body, viewer.userId, at, at);
    return this.get(Number(r.lastInsertRowid), viewer)!;
  }

  update(id: number, input: GuideInput, viewer: GuideViewer): GameGuide {
    const row = this.editable(id, viewer);
    const merged = this.clean({
      title: input.title ?? row.title,
      url: input.url === undefined ? row.url : input.url,
      body: input.body === undefined ? row.body : input.body,
    });
    this.db.prepare("UPDATE game_guides SET title = ?, url = ?, body = ?, updated_at = ? WHERE id = ?").run(merged.title, merged.url, merged.body, now(), id);
    return this.get(id, viewer)!;
  }

  remove(id: number, viewer: GuideViewer): void {
    this.editable(id, viewer);
    this.db.prepare("DELETE FROM game_guides WHERE id = ?").run(id);
  }

  /** A guide the person can see, or null. */
  get(id: number, viewer: GuideViewer): GameGuide | null {
    const r = this.row(id);
    if (!r || (r.user_id !== null && r.user_id !== viewer.userId)) return null;
    return this.toGuide(r, viewer);
  }

  /** The game a guide belongs to, for the route's kid-safe check. */
  gameOf(id: number): string | null {
    return this.row(id)?.game_id ?? null;
  }

  private row(id: number): Row | undefined {
    return this.db.prepare("SELECT * FROM game_guides WHERE id = ?").get(id) as unknown as Row | undefined;
  }

  private editable(id: number, viewer: GuideViewer): Row {
    const r = this.row(id);
    // Someone else's own guide is reported as missing, not forbidden: it isn't theirs to know about.
    if (!r || (r.user_id !== null && r.user_id !== viewer.userId)) throw new GuideNotFound("No such guide");
    if (r.user_id === null && !viewer.admin) throw new GuideForbidden("Only admins can change guides for everyone");
    return r;
  }

  private clean(input: GuideInput): { title: string; url: string | null; body: string | null } {
    const rawUrl = typeof input.url === "string" ? input.url.trim() : "";
    const url = rawUrl ? cleanGuideUrl(rawUrl) : null;
    const rawBody = typeof input.body === "string" ? input.body.replace(/\r\n/g, "\n").trim() : "";
    if (rawBody.length > MAX_BODY) throw new Error("That guide is too long (100,000 characters at most)");
    const body = rawBody || null;
    if (!url && !body) throw new Error("Add a link, some text, or both");
    let title = typeof input.title === "string" ? input.title.trim() : "";
    // A bare link is named after its site ("pcgamingwiki.com"), which is usually what people would type anyway.
    if (!title && url) title = new URL(url).hostname.replace(/^www\./, "");
    if (!title) throw new Error("Give the guide a name");
    return { title: title.slice(0, MAX_TITLE), url, body };
  }

  private toGuide(r: Row, viewer: GuideViewer): GameGuide {
    const shared = r.user_id === null;
    return {
      id: r.id,
      gameId: r.game_id,
      title: r.title,
      url: r.url,
      body: r.body,
      shared,
      canEdit: shared ? viewer.admin : r.user_id === viewer.userId,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }
}

export class GuideNotFound extends Error {}
export class GuideForbidden extends Error {}
