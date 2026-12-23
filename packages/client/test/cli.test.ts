import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp, loadConfig, openDatabase } from "@lootden/server/lib";

const run = promisify(execFile);
const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.js");

describe("lootden --json", () => {
  let work: string;
  let app: FastifyInstance;
  let env: NodeJS.ProcessEnv;

  before(async () => {
    work = await mkdtemp(path.join(os.tmpdir(), "gm-cli-"));
    const games = path.join(work, "games");
    await mkdir(path.join(games, "Zelda Like"), { recursive: true });
    await writeFile(path.join(games, "Zelda Like", "game.exe"), "exe");
    await mkdir(path.join(games, "Racer"), { recursive: true });
    await writeFile(path.join(games, "Racer", "racer.exe"), "exe");
    const built = buildApp({ ...loadConfig({}), gamesDir: games, dataDir: path.join(work, "data"), logLevel: "silent" }, openDatabase(":memory:"));
    app = built.app;
    await built.ctx.library.rescan();
    const base = await app.listen({ host: "127.0.0.1", port: 0 });
    const u = await built.ctx.users.create({ username: "dad", password: "password1", role: "admin" });
    env = {
      ...process.env,
      LOOTDEN_SERVER: base,
      LOOTDEN_TOKEN: built.ctx.auth.createApiToken(u.id, "cli").token,
      LOOTDEN_CONFIG: path.join(work, "config.json"),
      LOOTDEN_INSTALL_DIR: path.join(work, "installs"),
    };
  });
  after(async () => {
    await app.close();
    await rm(work, { recursive: true, force: true });
  });

  const lootden = async (...args: string[]) => JSON.parse((await run(process.execPath, [CLI, ...args], { env })).stdout) as unknown;

  it("prints JSON for scripts and agents, with --json before or after the search words", async () => {
    const all = (await lootden("list", "--json")) as Array<{ title: string }>;
    assert.deepEqual(all.map((g) => g.title).sort(), ["Racer", "Zelda Like"]);
    const found = (await lootden("list", "--json", "zelda")) as Array<{ title: string; id: string }>;
    assert.deepEqual(found.map((g) => g.title), ["Zelda Like"], "--json takes no value, so zelda is the search");
    const info = (await lootden("info", "Zelda", "--json")) as { id: string; files: unknown[] };
    assert.equal(info.id, found[0]!.id);
    assert.equal(info.files.length, 1);
    assert.equal(((await lootden("stats", "--json")) as { gameCount: number }).gameCount, 2);
    assert.equal(((await lootden("whoami", "--json")) as { user: { username: string } }).user.username, "dad");
    assert.deepEqual(await lootden("installed", "--json"), []);
  });
});
