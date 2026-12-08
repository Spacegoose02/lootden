import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { brotliDecompressSync } from "node:zlib";
import { makeApp, makeLibrary } from "./helpers.js";

let root: string;
before(async () => {
  root = await makeLibrary();
});
after(() => rm(root, { recursive: true, force: true }));

describe("library list cache", () => {
  it("reuses the built list, and sees a database change or rescan straight away", async () => {
    const { app, ctx, db } = await makeApp(root);
    const first = ctx.library.list();
    const gta = first.find((g) => g.title === "Grand Theft Auto V")!;
    // A caller changing what it got back doesn't reach the cached copy.
    (gta as { title: string }).title = "Changed by a caller";
    assert.ok(ctx.library.list().some((g) => g.title === "Grand Theft Auto V"));

    // A write anywhere (here straight to the table, as the metadata service does) shows at once.
    db.prepare("UPDATE games SET title_override = ? WHERE id = ?").run("GTA V", gta.id);
    assert.ok(ctx.library.list().some((g) => g.title === "GTA V"));
    ctx.library.setOverrides(gta.id, { title: null });
    assert.ok(ctx.library.list().some((g) => g.title === "Grand Theft Auto V"));

    // A new folder appears after the rescan.
    await writeFile(path.join(root, "Hades.zip"), "zip");
    await ctx.library.rescan();
    assert.ok(ctx.library.list().some((g) => g.title === "Hades"));
    await rm(path.join(root, "Hades.zip"));
    await app.close();
  });
});

describe("compression and caching", () => {
  let webDir: string;
  before(async () => {
    webDir = await mkdtemp(path.join(os.tmpdir(), "gm-web-"));
    await mkdir(path.join(webDir, "assets"));
    await writeFile(path.join(webDir, "index.html"), "<!doctype html><title>LootDen</title>");
    await writeFile(path.join(webDir, "assets", "index-abc123.js"), "console.log(1)");
  });
  after(() => rm(webDir, { recursive: true, force: true }));

  it("compresses JSON for clients that accept it", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "gm-many-"));
    // Enough games for a list bigger than the threshold.
    for (let i = 0; i < 40; i++) await writeFile(path.join(dir, `Game Number ${i}.zip`), "zip");
    const { app } = await makeApp(dir, { apiToken: "t" });
    const res = await app.inject({ method: "GET", url: "/api/games", headers: { authorization: "Bearer t", "accept-encoding": "br, gzip" } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["content-encoding"], "br");
    const games = JSON.parse(brotliDecompressSync(res.rawPayload).toString()) as unknown[];
    assert.equal(games.length, 40);
    const plain = await app.inject({ method: "GET", url: "/api/games", headers: { authorization: "Bearer t" } });
    assert.equal(plain.headers["content-encoding"], undefined);
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });

  it("caches hashed build files for good and checks the page itself each time", async () => {
    const { app } = await makeApp(root, {}, { webDir });
    const asset = await app.inject({ method: "GET", url: "/assets/index-abc123.js" });
    assert.equal(asset.statusCode, 200);
    assert.match(String(asset.headers["cache-control"]), /immutable/);
    const page = await app.inject({ method: "GET", url: "/" });
    assert.equal(page.statusCode, 200);
    assert.doesNotMatch(String(page.headers["cache-control"] ?? ""), /immutable/);
    await app.close();
  });

  it("sends the build's own .br copy when there is one", async () => {
    const { brotliCompressSync } = await import("node:zlib");
    const body = "x".repeat(4096);
    await writeFile(path.join(webDir, "assets", "big-def456.js"), body);
    await writeFile(path.join(webDir, "assets", "big-def456.js.br"), brotliCompressSync(body));
    const { app } = await makeApp(root, {}, { webDir });
    const res = await app.inject({ method: "GET", url: "/assets/big-def456.js", headers: { "accept-encoding": "br" } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["content-encoding"], "br");
    assert.equal(brotliDecompressSync(res.rawPayload).toString(), body);
    await app.close();
  });
});

describe("picking an encoding", () => {
  it("prefers brotli, falls back to gzip, and honours q=0", async () => {
    const { pickEncoding } = await import("../src/http/compress.js");
    assert.equal(pickEncoding("gzip, deflate, br"), "br");
    assert.equal(pickEncoding("gzip"), "gzip");
    assert.equal(pickEncoding("br;q=0, gzip"), "gzip");
    assert.equal(pickEncoding("identity"), null);
    assert.equal(pickEncoding(undefined), null);
    assert.equal(pickEncoding("*"), "br");
  });
});
