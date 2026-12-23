import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { makeApp, makeLibrary } from "./helpers.js";

let root: string;
before(async () => {
  root = await makeLibrary();
});
after(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("MCP endpoint", () => {
  it("lets an AI app search the library, see the PCs and send a game to a PC, as the token's person", async () => {
    const { app, ctx } = await makeApp(root);
    const mom = await ctx.users.create({ username: "mom", password: "password123", role: "admin" });
    const kid = await ctx.users.create({ username: "ava", password: "password123", kidMode: true });
    const auth = (id: number) => ({ authorization: `Bearer ${ctx.auth.createApiToken(id, "claude").token}` });
    const momAuth = auth(mom.id);
    let n = 0;
    const rpc = async (method: string, params: Record<string, unknown> = {}, headers = momAuth) => {
      const res = await app.inject({ method: "POST", url: "/api/mcp", headers, payload: { jsonrpc: "2.0", id: ++n, method, params } });
      assert.equal(res.statusCode, 200, res.body);
      return res.json() as { result?: any; error?: { code: number; message: string } };
    };

    assert.equal((await app.inject({ method: "POST", url: "/api/mcp", payload: { jsonrpc: "2.0", id: 1, method: "ping" } })).statusCode, 401, "signed in like the rest of the API");

    const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.equal(init.result.protocolVersion, "2025-06-18");
    assert.equal(init.result.serverInfo.name, "lootden");
    assert.ok(init.result.capabilities.tools);
    assert.equal((await rpc("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-11-25", "an unknown version gets the newest");

    const note = await app.inject({ method: "POST", url: "/api/mcp", headers: momAuth, payload: { jsonrpc: "2.0", method: "notifications/initialized" } });
    assert.equal(note.statusCode, 202);

    const tools = (await rpc("tools/list")).result.tools as Array<{ name: string; inputSchema: unknown; annotations: { readOnlyHint: boolean } }>;
    assert.deepEqual(tools.map((t) => t.name), ["search_library", "game_details", "household_status", "send_to_pc", "wake_pc"]);
    assert.equal(tools.find((t) => t.name === "send_to_pc")!.annotations.readOnlyHint, false);

    const game = ctx.library.list().find((g) => g.title === "Portal 2") ?? ctx.library.list()[0]!;
    const found = await rpc("tools/call", { name: "search_library", arguments: { query: game.title } });
    assert.equal(found.result.isError, false);
    assert.match(found.result.content[0].text, new RegExp(`${game.id} \\| ${game.title}`));

    const details = JSON.parse((await rpc("tools/call", { name: "game_details", arguments: { gameId: game.id } })).result.content[0].text);
    assert.equal(details.title, game.title);
    const missing = await rpc("tools/call", { name: "game_details", arguments: { gameId: "nope" } });
    assert.equal(missing.result.isError, true, "tool problems are results the model can read");

    // A PC checks in; then the AI can see it and send it a game.
    await app.inject({ method: "POST", url: "/api/me/presence", headers: momAuth, payload: { device: "DEN", playing: [] } });
    const status = JSON.parse((await rpc("tools/call", { name: "household_status", arguments: {} })).result.content[0].text);
    assert.deepEqual(status.pcs.map((p: { name: string; online: boolean }) => [p.name, p.online]), [["DEN", true]]);
    const sent = await rpc("tools/call", { name: "send_to_pc", arguments: { gameId: game.id, pc: "DEN" } });
    assert.equal(sent.result.isError, false, sent.result.content[0].text);
    assert.match(sent.result.content[0].text, /on its way to DEN/);

    // A kid's token only finds kid-safe games, and can't send games to a PC they don't use.
    const kidAuth = auth(kid.id);
    assert.match((await rpc("tools/call", { name: "search_library", arguments: {} }, kidAuth)).result.content[0].text, /No games/);
    assert.equal((await rpc("tools/call", { name: "send_to_pc", arguments: { gameId: game.id, pc: "DEN" } }, kidAuth)).result.isError, true);

    assert.equal((await rpc("tools/call", { name: "format_disk", arguments: {} })).error?.code, -32602);
    assert.equal((await rpc("resources/list")).error?.code, -32601);
    assert.equal((await app.inject({ method: "GET", url: "/api/mcp", headers: momAuth })).statusCode, 405);
    const cross = await app.inject({ method: "POST", url: "/api/mcp", headers: { ...momAuth, origin: "https://evil.example" }, payload: { jsonrpc: "2.0", id: 9, method: "ping" } });
    assert.equal(cross.statusCode, 403);
    await app.close();
  });
});
