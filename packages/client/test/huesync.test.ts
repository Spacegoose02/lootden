import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanHueSyncPath, findHueSync, hueSyncCandidates, HueSyncControl, hueSyncPids, type HueSyncDeps } from "../src/huesync.js";

const EXE = "C:\\Program Files\\Hue Sync\\HueSync.exe";

/** A pretend Windows: processes, and a log of what was started and closed. */
function fakePc(opts: { running?: boolean; stubborn?: boolean } = {}) {
  let procs = opts.running ? [{ pid: 7, path: EXE }] : [];
  let next = 100;
  const log: string[] = [];
  const deps: HueSyncDeps = {
    list: async () => procs.map((p) => ({ ...p })),
    start: (exe) => {
      log.push(`start ${exe}`);
      procs.push({ pid: next++, path: exe });
    },
    close: async (pid, force) => {
      log.push(`${force ? "kill" : "close"} ${pid}`);
      if (force || !opts.stubborn) procs = procs.filter((p) => p.pid !== pid);
    },
    wait: async () => {},
  };
  return { deps, log, procs: () => procs };
}

describe("Hue Sync", () => {
  it("finds the app where the installer puts it", () => {
    const env = { ProgramFiles: "C:\\Program Files", "ProgramFiles(x86)": "C:\\Program Files (x86)", LOCALAPPDATA: "C:\\Users\\me\\AppData\\Local" };
    assert.equal(hueSyncCandidates(env)[0], EXE);
    assert.equal(findHueSync(env, (p) => p === EXE), EXE);
    assert.equal(findHueSync(env, () => false), "");
  });

  it("only takes absolute .exe paths", () => {
    assert.equal(cleanHueSyncPath(` ${EXE} `), EXE);
    assert.equal(cleanHueSyncPath("HueSync.exe"), "");
    assert.equal(cleanHueSyncPath("C:\\Tools\\sync.bat"), "");
    assert.equal(cleanHueSyncPath(undefined), "");
    // Never a program on another computer, which LootDen would then start with every game.
    assert.equal(cleanHueSyncPath("\\\\nas\\share\\HueSync.exe"), "");
    assert.equal(cleanHueSyncPath("\\\\?\\UNC\\nas\\share\\HueSync.exe"), "");
    assert.equal(cleanHueSyncPath("\\\\.\\C:\\HueSync.exe"), "");
    assert.equal(cleanHueSyncPath("D:\\Apps\\Hue Sync\\HueSync.exe"), "D:\\Apps\\Hue Sync\\HueSync.exe");
  });

  it("matches Hue Sync's processes by path, any case", () => {
    const all = [
      { pid: 1, path: "c:\\program files\\hue sync\\huesync.exe" },
      { pid: 2, path: "C:\\Games\\HueSync.exe" },
      { pid: 3, path: "C:\\Windows\\explorer.exe" },
    ];
    assert.deepEqual(hueSyncPids(all, EXE), [1]);
  });

  it("starts Hue Sync for the first game and closes it after the last", async () => {
    const pc = fakePc();
    const hue = new HueSyncControl(pc.deps);
    await hue.update(EXE, true);
    await hue.update(EXE, true);
    assert.deepEqual(pc.log, [`start ${EXE}`]);
    assert.equal(hue.active, true);
    await hue.update(EXE, false);
    assert.deepEqual(pc.log, [`start ${EXE}`, "close 100"]);
    assert.equal(pc.procs().length, 0);
    assert.equal(hue.active, false);
  });

  it("restarts an idle Hue Sync so it starts syncing as it opens", async () => {
    const pc = fakePc({ running: true });
    await new HueSyncControl(pc.deps).update(EXE, true);
    assert.deepEqual(pc.log, ["close 7", `start ${EXE}`]);
  });

  it("ends Hue Sync when it won't close politely", async () => {
    const pc = fakePc({ stubborn: true });
    const hue = new HueSyncControl(pc.deps);
    await hue.update(EXE, true);
    await hue.update(EXE, false);
    assert.deepEqual(pc.log, [`start ${EXE}`, "close 100", "kill 100"]);
    assert.equal(pc.procs().length, 0);
  });

  it("leaves Hue Sync alone when it didn't start it", async () => {
    const pc = fakePc({ running: true });
    await new HueSyncControl(pc.deps).update(EXE, false);
    assert.deepEqual(pc.log, []);
  });

  it("does nothing without a path and reports errors", async () => {
    const pc = fakePc();
    const hue = new HueSyncControl(pc.deps);
    await hue.update("", true);
    assert.deepEqual(pc.log, []);
    assert.equal(hue.active, false);
    const errors: string[] = [];
    const broken = new HueSyncControl({ ...pc.deps, list: async () => Promise.reject(new Error("no powershell")) });
    await broken.update(EXE, true, (e) => errors.push(e.message));
    assert.deepEqual(errors, ["no powershell"]);
  });
});
