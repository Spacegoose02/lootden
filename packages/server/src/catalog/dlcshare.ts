import { randomBytes } from "node:crypto";
import { packageNamesDlc, PC_PLATFORM, type DlcCandidate, type DlcShareJob, type GameDetail } from "@lootden/shared";
import type { Library } from "./library.js";
import type { PresenceService } from "../users/presence.js";

/** A PC that hasn't picked up a share in a day (switched off) gives up. */
const WAIT_MS = 86400_000;

/**
 * Sharing DLC between PCs: when a household PC has DLC for a LootDen game that it installed
 * outside LootDen (say, GOG's own DLC installer for a game the family owns), the app reports
 * it. An admin asks that PC to zip the files the DLC added and upload them as a DLC package in
 * the games folder's DLC folder, matched to the game; the other PCs then add it to their copy.
 *
 * Only files the PC already has are moved around: nothing here unlocks content.
 */
export class DlcShare {
  private readonly jobs = new Map<string, DlcShareJob & { at: number }>();
  /** Called when a job moves on, so open pages fetch again. */
  onChange: () => void = () => {};

  constructor(
    private readonly library: Library,
    private readonly presence: PresenceService,
    private readonly clock: () => number = Date.now,
  ) {}

  /** The DLC in `items` the server has no package for yet. */
  private missing(game: GameDetail, items: Array<{ key: string; name: string }>): Array<{ key: string; name: string }> {
    const packages = (game.addons ?? []).filter((a) => a.kind === "dlc").map((a) => a.title);
    return items.filter((i) => !packages.some((p) => packageNamesDlc(p, i.name, game.title)));
  }

  /** Library games with DLC on a PC that the server doesn't have. */
  candidates(): DlcCandidate[] {
    const byGame = new Map<string, DlcCandidate>();
    for (const pc of this.presence.dlcByPc()) {
      for (const d of pc.dlc) {
        const game = this.library.get(d.gameId);
        if (!game || game.kind !== "game" || game.platform !== PC_PLATFORM) continue;
        const missing = this.missing(game, d.items);
        if (!missing.length) continue;
        const c = byGame.get(game.id) ?? { gameId: game.id, title: game.title, coverUrl: game.coverUrl, dlc: [], pcs: [] };
        for (const m of missing) if (!c.dlc.some((x) => x.key === m.key)) c.dlc.push(m);
        c.pcs.push({ device: pc.device, online: pc.online, shareable: d.shareable, names: missing.map((m) => m.name) });
        byGame.set(game.id, c);
      }
    }
    // PCs that can upload first, then those that are on, then those with the most.
    for (const c of byGame.values()) c.pcs.sort((a, b) => Number(b.shareable) - Number(a.shareable) || Number(b.online) - Number(a.online) || b.names.length - a.names.length);
    return [...byGame.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  /** Shares started in the last week, newest first. */
  list(): DlcShareJob[] {
    this.expire();
    return [...this.jobs.values()].sort((a, b) => b.at - a.at).map(({ at: _a, ...j }) => j);
  }

  /** Admin: ask a PC to upload the DLC it has for a game that the server doesn't. */
  start(gameId: string, device: string, from: string): DlcShareJob {
    this.expire();
    const game = this.library.get(gameId);
    if (!game) throw new Error("No such game");
    if (game.kind !== "game" || game.platform !== PC_PLATFORM) throw new Error("Only PC games' DLC can be shared from a PC");
    const busy = [...this.jobs.values()].find((j) => j.gameId === gameId && (j.state === "waiting" || j.state === "uploading"));
    if (busy) throw new Error(`${busy.device} is already uploading DLC for ${game.title}`);
    const report = this.presence.dlcByPc().find((p) => p.device === device)?.dlc.find((d) => d.gameId === gameId);
    if (!report) throw new Error(`${device} hasn't reported any DLC for ${game.title}`);
    if (!report.shareable) throw new Error(`${device} can't tell which files are the DLC (the game was installed before LootDen kept file lists, or by a setup program). Use Upload to server on that PC's game page to upload the whole copy instead.`);
    const missing = this.missing(game, report.items);
    if (!missing.length) throw new Error(`The server already has ${device}'s DLC for ${game.title}`);
    const ticket = randomBytes(24).toString("base64url");
    const names = missing.map((m) => m.name);
    this.presence.send(device, from, { kind: "share-dlc", gameId, title: game.title, names, ticket });
    const job = { ticket, gameId, title: game.title, device, names, state: "waiting" as const, message: null, startedAt: new Date(this.clock()).toISOString(), packageId: null, at: this.clock() };
    this.jobs.set(ticket, job);
    this.onChange();
    const { at: _a, ...out } = job;
    return out;
  }

  /** The job a ticket belongs to, while its upload may still arrive. */
  open(ticket: string | undefined, gameId: string): DlcShareJob | null {
    this.expire();
    const job = ticket ? this.jobs.get(ticket) : undefined;
    if (!job || job.gameId !== gameId || (job.state !== "waiting" && job.state !== "uploading")) return null;
    return job;
  }

  /** The PC started sending its zip. */
  uploading(ticket: string): void {
    const job = this.jobs.get(ticket);
    if (job && job.state === "waiting") {
      job.state = "uploading";
      this.onChange();
    }
  }

  /** The DLC package is in the games folder and matched to its game. */
  finish(ticket: string, packageId: string): void {
    const job = this.jobs.get(ticket);
    if (!job) return;
    job.state = "done";
    job.packageId = packageId;
    this.onChange();
  }

  /** The PC couldn't do it (game running, not installed any more, upload failed). */
  fail(ticket: string, message: string): void {
    const job = this.jobs.get(ticket);
    if (!job || job.state === "done") return;
    job.state = "failed";
    job.message = String(message || "The PC couldn't upload it").slice(0, 300);
    this.onChange();
  }

  private expire(): void {
    const t = this.clock();
    for (const [ticket, job] of this.jobs) {
      if (job.state === "waiting" && t - job.at > WAIT_MS) {
        job.state = "failed";
        job.message = `${job.device} didn't come on within a day`;
      }
      if (t - job.at > 7 * WAIT_MS) this.jobs.delete(ticket);
    }
  }
}
