import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { buildApp, loadConfig, openDatabase } from "@lootden/server/lib";
import type { PcCommand } from "@lootden/shared";
import { GameServerClient } from "../src/api.js";
import { dlcReport, dlcToAdd, findGogDlc, localDlc, shareDlc } from "../src/dlc.js";
import { findSevenZip } from "../src/extractor.js";
import { listInstalled } from "../src/installed.js";
import { installGame } from "../src/installer.js";
import { applyUpdate } from "../src/updates.js";

let work: string;
before(async () => {
  work = await mkdtemp(path.join(os.tmpdir(), "gm-dlc-"));
});
after(() => rm(work, { recursive: true, force: true }));

const info = (gameId: string, rootGameId: string, name: string, playTasks: unknown[] = []) => JSON.stringify({ gameId, rootGameId, name, playTasks });

describe("finding DLC in a game's folder", () => {
  it("reads GOG's info files: the game's own is not DLC", async () => {
    const dir = path.join(work, "find");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "goggame-100.info"), info("100", "100", "Gloomhaven", [{ path: "x.exe" }]));
    await writeFile(path.join(dir, "goggame-101.info"), "﻿" + info("101", "100", "Gloomhaven - Jaws of the Lion"));
    await writeFile(path.join(dir, "goggame-102.info"), "{broken");
    assert.deepEqual(await findGogDlc(dir), [{ key: "gog:101", name: "Gloomhaven - Jaws of the Lion", file: "goggame-101.info" }]);

    const old = path.join(work, "find-old", "Game");
    await mkdir(old, { recursive: true });
    await writeFile(path.join(old, "goggame-200.info"), JSON.stringify({ gameId: "200", name: "Old Game", playTasks: [{}] }));
    await writeFile(path.join(old, "goggame-201.info"), JSON.stringify({ gameId: "201", name: "Old Game Soundtrack" }));
    assert.deepEqual(await findGogDlc(path.dirname(old)), [{ key: "gog:201", name: "Old Game Soundtrack", file: "Game/goggame-201.info" }], "inside a wrapper folder, without rootGameId");
  });
});

describe("sharing DLC between PCs", () => {
  it("uploads the files a PC's DLC added, and another PC adds them to its copy", async () => {
    const games = path.join(work, "games");
    await mkdir(path.join(games, "Gloomhaven"), { recursive: true });
    await writeFile(path.join(games, "Gloomhaven", "Gloomhaven.exe"), "game");
    await writeFile(path.join(games, "Gloomhaven", "goggame-100.info"), info("100", "100", "Gloomhaven", [{ path: "Gloomhaven.exe" }]));
    await mkdir(path.join(games, "Gloomhaven", "Data"), { recursive: true });
    await writeFile(path.join(games, "Gloomhaven", "Data", "base.pak"), "base");
    const built = buildApp({ ...loadConfig({}), gamesDir: games, dataDir: path.join(work, "data"), apiToken: "t0ken", logLevel: "silent" }, openDatabase(":memory:"));
    await built.ctx.library.rescan();
    const address = await built.app.listen({ host: "127.0.0.1", port: 0 });
    try {
      const admin = new GameServerClient({ serverUrl: address, apiToken: "t0ken" });
      const kid = await built.ctx.users.create({ username: "kid", password: "password1" });
      const api = new GameServerClient({ serverUrl: address, apiToken: built.ctx.auth.createApiToken(kid.id, "pc").token });
      const [game] = await api.listGames();

      // PC A: installed from LootDen, then GOG's DLC installer added its files.
      const pcA = path.join(work, "pc-a");
      const dirA = await installGame(api, game!.id, { installDir: pcA, keepArchives: false, sevenZipPath: "" });
      assert.deepEqual((await localDlc({ dir: dirA })).items, [], "nothing but the game yet");
      await writeFile(path.join(dirA, "goggame-101.info"), info("101", "100", "Gloomhaven - Jaws of the Lion"));
      await mkdir(path.join(dirA, "DLC", "JotL"), { recursive: true });
      await writeFile(path.join(dirA, "DLC", "JotL", "jotl.pak"), "jaws of the lion");
      await writeFile(path.join(dirA, "Data", "base.pak"), "base, patched by the DLC");
      await writeFile(path.join(dirA, "player.log"), "noise");
      const [installedA] = await listInstalled([pcA]);
      const report = await dlcReport([installedA!]);
      assert.deepEqual(report, [{ gameId: game!.id, shareable: true, items: [{ key: "gog:101", name: "Gloomhaven - Jaws of the Lion" }] }]);
      await api.presence({ device: "PC-A", playing: [], pc: { dlc: report } });

      const start = await fetch(`${address}/api/games/${game!.id}/share-dlc`, { method: "POST", headers: admin.headers({ "Content-Type": "application/json" }), body: JSON.stringify({ device: "PC-A" }) });
      assert.equal(start.status, 200, await start.clone().text());
      const cmd = (await api.presence({ device: "PC-A", playing: [], pc: { dlc: report } })).commands.find((c: PcCommand) => c.kind === "share-dlc");
      assert.ok(cmd && cmd.kind === "share-dlc");

      const pkg = await shareDlc(api, installedA!, { workDir: path.join(work, "share"), sevenZip: (await findSevenZip(""))!, ticket: cmd.ticket, names: cmd.names });
      assert.equal(pkg.kind, "dlc");
      assert.equal(pkg.baseGameId, game!.id);
      const [afterA] = await listInstalled([pcA]);
      assert.equal(afterA!.updates!.at(-1)!.id, pkg.id, "recorded as on this PC already");
      assert.deepEqual(await dlcReport([afterA!]), [], "not reported again");
      assert.deepEqual(await dlcToAdd(afterA!, await api.getGame(game!.id)), [], "and not offered back");

      // PC B: a plain install of the game gets offered the DLC, and adding it brings its files.
      const pcB = path.join(work, "pc-b");
      await installGame(api, game!.id, { installDir: pcB, keepArchives: false, sevenZipPath: "" });
      const [installedB] = await listInstalled([pcB]);
      const toAdd = await dlcToAdd(installedB!, await api.getGame(game!.id));
      assert.deepEqual(toAdd.map((a) => a.id), [pkg.id]);
      await applyUpdate(api, pkg.id, installedB!, { workDir: path.join(work, "apply"), sevenZipPath: "" });
      const dirB = installedB!.dir;
      assert.equal(await readFile(path.join(dirB, "DLC", "JotL", "jotl.pak"), "utf8"), "jaws of the lion");
      assert.equal(await readFile(path.join(dirB, "Data", "base.pak"), "utf8"), "base, patched by the DLC");
      assert.ok((await readdir(dirB)).includes("goggame-101.info"));
      assert.ok(!(await readdir(dirB)).includes("player.log"), "logs aren't DLC");
      const [afterB] = await listInstalled([pcB]);
      assert.deepEqual(await dlcReport([afterB!]), [], "PC B doesn't report it as its own");
      assert.deepEqual(await dlcToAdd(afterB!, await api.getGame(game!.id)), []);
    } finally {
      await built.app.close();
    }
  });
});
