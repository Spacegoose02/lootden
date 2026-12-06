import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { packageNamesDlc, type GameDetail, type PcDlc } from "@lootden/shared";
import type { GameServerClient } from "./api.js";
import type { SevenZip } from "./extractor.js";
import { knownVersion, saveManifest, type InstalledGame } from "./installed.js";
import type { AppliedUpdate } from "./updates.js";
import { changesSinceRecord, readRecord, recordFiles } from "./verify.js";

/**
 * DLC installed outside LootDen: a household PC ran the store's own DLC installer (GOG's, for
 * a DRM-free game the family owns) over a LootDen game. LootDen finds it from the game's own
 * files, and can upload the files it added so the other PCs get it too. Nothing here unlocks
 * content: only DLC files that are already on the PC are copied.
 */

/** DLC found in a game's folder. */
export interface FoundDlc {
  /** "gog:<product id>". */
  key: string;
  name: string;
  /** The file that says it's there, relative to the game's folder. */
  file: string;
}

const GOG_INFO = /^goggame-(\d+)\.info$/i;

/**
 * GOG writes a goggame-<product id>.info for the game and one for each DLC installed into its
 * folder; a DLC's names the game as its rootGameId. Looked for in the folder and one level down
 * (a game kept in a wrapper folder).
 */
export async function findGogDlc(dir: string): Promise<FoundDlc[]> {
  const infos: Array<{ id: string; file: string; root: string | null; name: string; plays: boolean }> = [];
  const look = async (rel: string) => {
    for (const e of await readdir(path.join(dir, rel), { withFileTypes: true }).catch(() => [])) {
      const m = e.isFile() ? GOG_INFO.exec(e.name) : null;
      if (!m) continue;
      const file = rel ? `${rel}/${e.name}` : e.name;
      try {
        const j = JSON.parse((await readFile(path.join(dir, ...file.split("/")), "utf8")).replace(/^﻿/, "")) as Record<string, unknown>;
        const id = String(j.gameId ?? m[1]);
        infos.push({ id, file, root: j.rootGameId ? String(j.rootGameId) : null, name: String(j.name ?? "").trim() || `DLC ${id}`, plays: Array.isArray(j.playTasks) && j.playTasks.length > 0 });
      } catch {
        // A damaged info file says nothing either way.
      }
    }
  };
  await look("");
  if (!infos.length) {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) if (e.isDirectory() && !e.name.startsWith(".")) await look(e.name);
  }
  // Older installs have no rootGameId: then the one that can be played is the game.
  const rootless = infos.every((i) => !i.root);
  return infos
    .filter((i) => (rootless ? infos.length > 1 && !i.plays : i.root !== i.id))
    .map((i) => ({ key: `gog:${i.id}`, name: i.name, file: i.file }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * DLC on this copy that LootDen didn't put there: found in the folder, but not among the files
 * the game was installed with (or added since by LootDen, which updates that list). Shareable
 * when that list exists, since it says which files the DLC added.
 */
export async function localDlc(game: Pick<InstalledGame, "dir" | "installedDir">): Promise<{ items: FoundDlc[]; shareable: boolean }> {
  const target = game.installedDir ?? game.dir;
  const found = await findGogDlc(target);
  if (!found.length) return { items: [], shareable: false };
  // A setup program's own folder has no file list from LootDen.
  const record = path.resolve(target) === path.resolve(game.dir) ? await readRecord(game.dir) : null;
  if (!record) return { items: found, shareable: false };
  const known = new Set(record.map((f) => f.path));
  return { items: found.filter((f) => !known.has(f.file)), shareable: true };
}

/** What the desktop app tells the server about DLC on its LootDen games. */
export async function dlcReport(games: InstalledGame[]): Promise<PcDlc[]> {
  const out: PcDlc[] = [];
  for (const g of games) {
    if (g.platform !== "pc" || (g.needsSetup && !g.installedDir)) continue;
    const { items, shareable } = await localDlc(g).catch(() => ({ items: [] as FoundDlc[], shareable: false }));
    if (items.length) out.push({ gameId: g.gameId, items: items.map(({ key, name }) => ({ key, name })), shareable });
  }
  return out;
}

/** Crash dumps, logs and saves land in game folders too; they aren't part of any DLC. */
const NOT_DLC = /(^|\/)(saves?|savegames?|logs?|crash(es|dumps)?)\/|\.(log|dmp|mdmp|sav|save|tmp|bak)$/i;

/** The files the DLC added or changed, since the game's file list was made. */
export async function dlcFiles(game: Pick<InstalledGame, "dir">): Promise<string[]> {
  const changes = await changesSinceRecord(game.dir);
  if (!changes) throw new Error("LootDen has no list of the files this game was installed with, so it can't tell which files are the DLC. Use Upload to server to upload the whole copy instead.");
  return [...changes.added, ...changes.changed].filter((f) => !NOT_DLC.test(f)).sort();
}

/** Zips the listed files (relative to `dir`) with 7-Zip. */
export function zipFiles(sevenZip: SevenZip, dir: string, files: string[], listFile: string, zipPath: string, signal?: AbortSignal): Promise<void> {
  return (async () => {
    await writeFile(listFile, files.join("\n") + "\n", "utf8");
    await new Promise<void>((resolve, reject) => {
      const child = spawn(sevenZip.path, ["a", "-tzip", "-mx1", "-bso0", "-bsp0", "-y", "-scsUTF-8", zipPath, `@${listFile}`], { cwd: dir, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
      let err = "";
      child.stderr.on("data", (d) => (err += d.toString()));
      const abort = () => child.kill();
      signal?.addEventListener("abort", abort, { once: true });
      child.on("error", reject);
      child.on("close", (code) => {
        signal?.removeEventListener("abort", abort);
        if (signal?.aborted) return reject(new Error("Cancelled"));
        if (code !== 0) return reject(new Error(`7-Zip exited with code ${code}: ${err.trim()}`));
        resolve();
      });
    });
  })();
}

export interface ShareDlcOptions {
  workDir: string;
  sevenZip: SevenZip;
  /** The share's one-time ticket from the server. */
  ticket: string;
  names: string[];
  signal?: AbortSignal;
  onStep?: (message: string, sent?: number, total?: number) => void;
}

/**
 * Uploads the files this PC's DLC added to a game as a DLC package on the server. Afterwards
 * the package is recorded as applied here (so this PC isn't offered it back) and the game's
 * file list takes the DLC in, so it isn't reported again.
 */
export async function shareDlc(api: GameServerClient, game: InstalledGame, opts: ShareDlcOptions): Promise<GameDetail> {
  const files = await dlcFiles(game);
  if (!files.length) throw new Error("No files were added to the game since it was installed, so there's no DLC to upload");
  await mkdir(opts.workDir, { recursive: true });
  const zip = path.join(opts.workDir, "dlc.zip");
  const list = path.join(opts.workDir, "files.txt");
  await rm(zip, { force: true });
  try {
    opts.onStep?.(`Zipping ${files.length} DLC file${files.length === 1 ? "" : "s"}`);
    await zipFiles(opts.sevenZip, game.dir, files, list, zip, opts.signal);
    const total = (await stat(zip)).size;
    opts.onStep?.("Uploading the DLC", 0, total);
    const pkg = await api.uploadPrepared(game.gameId, zip, undefined, (sent, t) => opts.onStep?.("Uploading the DLC", sent, t), opts.ticket, opts.signal);
    const record: AppliedUpdate = {
      id: pkg.id,
      title: pkg.title,
      kind: "dlc",
      previousVersion: knownVersion(game),
      version: knownVersion(game),
      // Put in by the store's own installer: its uninstaller takes it out, not LootDen's Undo.
      mode: "installer",
      appliedAt: new Date().toISOString(),
      device: (await import("node:os")).hostname(),
      replaced: 0,
      added: files.length,
    };
    await saveManifest(game.dir, { updates: [...(game.updates ?? []).filter((u) => u.id !== pkg.id), record] });
    await recordFiles(game.dir).catch(() => 0);
    return pkg;
  } finally {
    await rm(zip, { force: true }).catch(() => {});
    await rm(list, { force: true }).catch(() => {});
  }
}

/**
 * DLC packages on the server for an installed game that this copy doesn't have yet: not
 * added from LootDen, and not already in the folder from the store's own installer.
 */
export async function dlcToAdd(game: InstalledGame, server: Pick<GameDetail, "title" | "addons">): Promise<NonNullable<GameDetail["addons"]>> {
  const have = new Set((game.updates ?? []).map((u) => u.id));
  const local = await findGogDlc(game.installedDir ?? game.dir).catch(() => [] as FoundDlc[]);
  return (server.addons ?? []).filter((a) => a.kind === "dlc" && !have.has(a.id) && !local.some((d) => packageNamesDlc(a.title, d.name, server.title)));
}
