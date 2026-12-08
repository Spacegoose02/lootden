import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { listProcesses, type RunningProcess } from "./launcher.js";

/**
 * Philips Hue Sync (the PC app) while games run.
 *
 * Hue Sync has no API, command line or hotkey another program can use. What it does have is its
 * own setting "Start light sync automatically when Hue Sync opens", and it remembers the mode
 * (Game, Video, Music) it was last in. So LootDen starts Hue Sync when the first game starts
 * (restarting it when it's already open but idle) and closes it when the last game closes.
 */

/** Where the Hue Sync installer puts the app, newest layout first. */
export function hueSyncCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const roots = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA && path.win32.join(env.LOCALAPPDATA, "Programs")].filter((x): x is string => !!x);
  return roots.flatMap((r) => [path.win32.join(r, "Hue Sync", "HueSync.exe"), path.win32.join(r, "Philips Hue", "Hue Sync", "HueSync.exe")]);
}

/** Hue Sync's program on this PC, or "" when it isn't in any of the usual places. */
export function findHueSync(env: NodeJS.ProcessEnv = process.env, exists: (p: string) => boolean = existsSync): string {
  return hueSyncCandidates(env).find((p) => exists(p)) ?? "";
}

/**
 * A path that can be Hue Sync's program: an .exe on one of this PC's drives (C:\...). Not a
 * network share (\\server\share\x.exe) or device path: LootDen starts this program by itself
 * whenever a game starts, so a setting pointing at another computer would run its program here.
 */
export function cleanHueSyncPath(v: unknown): string {
  const s = String(v ?? "").trim();
  return s && /\.exe$/i.test(s) && /^[a-z]:\\/i.test(s) && !/[\r\n\0]/.test(s) ? s : "";
}

/** The ids of the running processes started from `exe`. */
export function hueSyncPids(all: RunningProcess[], exe: string): number[] {
  const want = path.win32.normalize(exe).toLowerCase();
  const name = path.win32.basename(want);
  return all
    .filter((p) =>
      p.path.split("\0").some((x) => {
        const have = path.win32.normalize(x.trim()).toLowerCase();
        // Paths when Windows lists them; the program's name alone when it couldn't (another user's process).
        return have === want || (!path.win32.isAbsolute(have) && have === name);
      }),
    )
    .map((p) => p.pid);
}

export interface HueSyncDeps {
  list: () => Promise<RunningProcess[]>;
  /** Starts the program, not waiting for it. */
  start: (exe: string) => void;
  /** Asks a process to close; `force` ends it. */
  close: (pid: number, force: boolean) => Promise<void>;
  wait: (ms: number) => Promise<void>;
}

const windowsDeps: HueSyncDeps = {
  list: () => listProcesses("win32"),
  start: (exe) => {
    const p = spawn(exe, [], { cwd: path.win32.dirname(exe), detached: true, stdio: "ignore", windowsHide: false });
    p.on("error", () => {});
    p.unref();
  },
  close: (pid, force) =>
    new Promise((resolve) => {
      const p = spawn("taskkill", ["/PID", String(pid), "/T", ...(force ? ["/F"] : [])], { windowsHide: true, stdio: "ignore" });
      p.on("error", () => resolve());
      p.on("close", () => resolve());
    }),
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
};

/**
 * Starts Hue Sync for the first game and closes it after the last one.
 * Calls are queued, so a game that closes while Hue Sync is still starting is handled in order.
 */
export class HueSyncControl {
  /** True while LootDen has Hue Sync syncing for a game. */
  private on = false;
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly deps: HueSyncDeps = windowsDeps) {}

  get active(): boolean {
    return this.on;
  }

  /** Brings Hue Sync in line with whether a game is running. Errors are passed to `onError`. */
  update(exe: string, playing: boolean, onError?: (err: Error) => void): Promise<void> {
    this.chain = this.chain
      .then(async () => {
        if (playing && !this.on && exe) {
          this.on = true;
          await this.begin(exe);
        } else if (!playing && this.on) {
          this.on = false;
          await this.end(exe);
        }
      })
      .catch((err: Error) => onError?.(err));
    return this.chain;
  }

  /** Hue Sync only starts syncing by itself as it opens, so an open copy is closed first. */
  private async begin(exe: string): Promise<void> {
    if ((await this.closeAll(exe)) > 0) await this.deps.wait(1500);
    this.deps.start(exe);
  }

  private async end(exe: string): Promise<void> {
    await this.closeAll(exe);
  }

  /**
   * Closes every Hue Sync process: politely first, so it can stop syncing and put the lights back
   * the way its own settings say, then for good if it's still there after a few seconds.
   */
  private async closeAll(exe: string): Promise<number> {
    if (!exe) return 0;
    const pids = hueSyncPids(await this.deps.list(), exe);
    if (!pids.length) return 0;
    for (const pid of pids) await this.deps.close(pid, false);
    for (let i = 0; i < 10; i++) {
      await this.deps.wait(500);
      if (!hueSyncPids(await this.deps.list(), exe).length) return pids.length;
    }
    for (const pid of hueSyncPids(await this.deps.list(), exe)) await this.deps.close(pid, true);
    return pids.length;
  }
}
