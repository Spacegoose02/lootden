import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { dlcShortName, packageNamesDlc, type PcCommand } from "@lootden/shared";
import { makeApp } from "./helpers.js";

let root: string;
before(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "gm-dlcshare-"));
  await mkdir(path.join(root, "The Witcher 3 Wild Hunt"));
  await writeFile(path.join(root, "The Witcher 3 Wild Hunt", "witcher3.exe"), Buffer.alloc(20_000));
  await mkdir(path.join(root, "DLC"));
  await writeFile(path.join(root, "DLC", "The Witcher 3 Wild Hunt DLC Hearts of Stone.zip"), Buffer.alloc(500));
  await mkdir(path.join(root, "Hades"));
  await writeFile(path.join(root, "Hades", "Hades.exe"), Buffer.alloc(20_000));
});
after(() => rm(root, { recursive: true, force: true }));

describe("DLC names", () => {
  it("drops the game's name from the front of a DLC's", () => {
    assert.equal(dlcShortName("The Witcher 3: Wild Hunt - Blood and Wine", "The Witcher 3 Wild Hunt"), "blood and wine");
    assert.equal(dlcShortName("Soundtrack", "Hades"), "soundtrack");
    assert.equal(dlcShortName("Hades II Soundtrack", "Hades II"), "soundtrack");
    assert.equal(dlcShortName("Half Life Upgrade", "Half Moon"), "half life upgrade", "one shared word isn't the game's name");
    assert.ok(packageNamesDlc("The Witcher 3 Wild Hunt DLC Hearts of Stone", "The Witcher 3: Wild Hunt - Hearts of Stone", "The Witcher 3 Wild Hunt"));
    assert.ok(!packageNamesDlc("The Witcher 3 Wild Hunt DLC Hearts of Stone", "The Witcher 3: Wild Hunt - Blood and Wine", "The Witcher 3 Wild Hunt"));
  });
});

describe("sharing DLC from a PC", () => {
  it("lists DLC a PC has that the server doesn't, has the PC upload it with a one-time ticket, and files it under DLC for the game", async () => {
    const { app, ctx } = await makeApp(root, { apiToken: "svc" });
    const admin = { authorization: "Bearer svc" };
    const player = await ctx.users.create({ username: "player", password: "password1" });
    const asPlayer = { authorization: `Bearer ${ctx.auth.createApiToken(player.id, "t").token}` };
    const witcher = ctx.library.list({}).find((g) => g.title.startsWith("The Witcher"))!;
    const hades = ctx.library.list({}).find((g) => g.title === "Hades")!;

    const dlc = [
      {
        gameId: witcher.id,
        shareable: true,
        items: [
          { key: "gog:1", name: "The Witcher 3: Wild Hunt - Hearts of Stone" },
          { key: "gog:2", name: "The Witcher 3: Wild Hunt - Blood and Wine" },
        ],
      },
      { gameId: hades.id, shareable: false, items: [{ key: "gog:3", name: "Hades Soundtrack" }] },
    ];
    const beat = (device = "KIDS-PC") => app.inject({ method: "POST", url: "/api/me/presence", headers: asPlayer, payload: { device, playing: [], pc: { dlc } } });
    await beat();
    assert.equal((await app.inject({ url: "/api/library/dlc", headers: asPlayer })).statusCode, 403);
    const { candidates } = (await app.inject({ url: "/api/library/dlc", headers: admin })).json();
    assert.deepEqual(
      candidates.map((c: { title: string; dlc: Array<{ name: string }> }) => [c.title, c.dlc.map((d) => d.name)]),
      [
        ["Hades", ["Hades Soundtrack"]],
        ["The Witcher 3 Wild Hunt", ["The Witcher 3: Wild Hunt - Blood and Wine"]],
      ],
      "Hearts of Stone is already on the server",
    );

    const ask = (gameId: string, device = "KIDS-PC") => app.inject({ method: "POST", url: `/api/games/${gameId}/share-dlc`, headers: admin, payload: { device } });
    assert.match((await ask(hades.id)).body, /can't tell which files/);
    assert.equal((await ask(witcher.id, "OTHER-PC")).statusCode, 400);
    const start = await ask(witcher.id);
    assert.equal(start.statusCode, 200, start.body);
    assert.equal((await ask(witcher.id)).statusCode, 400, "one at a time");

    const cmd = ((await beat()).json().commands as PcCommand[]).find((c) => c.kind === "share-dlc");
    assert.ok(cmd && cmd.kind === "share-dlc");
    assert.deepEqual(cmd.names, ["The Witcher 3: Wild Hunt - Blood and Wine"]);

    const part = (h: object, upload = "upload-1234") =>
      app.inject({ method: "PUT", url: `/api/games/${witcher.id}/prepared/parts/${upload}?offset=0`, headers: { ...h, "content-type": "application/octet-stream" }, payload: Buffer.alloc(2_000, "PK") });
    assert.equal((await part(asPlayer)).statusCode, 403, "a player needs the ticket");
    const withTicket = { ...asPlayer, "x-lootden-ticket": cmd.ticket };
    assert.equal((await part(withTicket)).statusCode, 200);
    assert.equal((await app.inject({ url: "/api/library/dlc", headers: admin })).json().jobs[0].state, "uploading");
    const done = await app.inject({ method: "POST", url: `/api/games/${witcher.id}/prepared/parts/upload-1234/finish`, headers: withTicket });
    assert.equal(done.statusCode, 200, done.body);
    const pkg = done.json();
    assert.equal(pkg.kind, "dlc");
    assert.equal(pkg.baseGameId, witcher.id);
    assert.equal(pkg.source, "DLC/The Witcher 3 Wild Hunt DLC - The Witcher 3 Wild Hunt - Blood and Wine.zip");

    assert.ok((await readdir(path.join(root, "DLC"))).includes("The Witcher 3 Wild Hunt DLC - The Witcher 3 Wild Hunt - Blood and Wine.zip"));
    assert.ok(await ctx.library.get(witcher.id)!.addons!.some((a) => a.id === pkg.id), "the game lists it, so other PCs get Add to game");
    // The original game is untouched: DLC is added beside it, not over it.
    assert.ok(ctx.library.get(witcher.id));
    const { jobs, candidates: left } = (await app.inject({ url: "/api/library/dlc", headers: admin })).json();
    assert.equal(jobs[0].state, "done");
    assert.equal(jobs[0].packageId, pkg.id);
    assert.deepEqual(left.map((c: { title: string }) => c.title), ["Hades"]);
    assert.equal((await part(withTicket, "upload-5678")).statusCode, 403, "the ticket works once");
    await app.close();
  });

  it("records a PC that couldn't do it", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "gm-dlcshare-fail-"));
    await mkdir(path.join(dir, "Hades"));
    await writeFile(path.join(dir, "Hades", "Hades.exe"), Buffer.alloc(1000));
    const { app, ctx } = await makeApp(dir, { apiToken: "svc" });
    const admin = { authorization: "Bearer svc" };
    const hades = ctx.library.list({})[0]!;
    const player = await ctx.users.create({ username: "p2", password: "password1" });
    const asPlayer = { authorization: `Bearer ${ctx.auth.createApiToken(player.id, "t").token}` };
    await app.inject({ method: "POST", url: "/api/me/presence", headers: asPlayer, payload: { device: "DEN-PC", playing: [], pc: { dlc: [{ gameId: hades.id, shareable: true, items: [{ key: "gog:9", name: "Hades Soundtrack" }] }] } } });
    const job = (await app.inject({ method: "POST", url: `/api/games/${hades.id}/share-dlc`, headers: admin, payload: { device: "DEN-PC" } })).json();
    await app.inject({ method: "POST", url: `/api/library/dlc/${job.ticket}/fail`, headers: asPlayer, payload: { message: "Hades is being played on this PC." } });
    const jobs = (await app.inject({ url: "/api/library/dlc", headers: admin })).json().jobs;
    assert.equal(jobs[0].state, "failed");
    assert.equal(jobs[0].message, "Hades is being played on this PC.");
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
});
