import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import type { GameDetail, GameSummary, User } from "@lootden/shared";
import { scanLibrary, titleFromSource } from "../src/catalog/scanner.js";
import { parseRange } from "../src/routes/games.js";
import { makeApp, makeLibrary, sessionCookie } from "./helpers.js";

let root: string;
before(async () => {
  root = await makeLibrary();
});
after(() => rm(root, { recursive: true, force: true }));

describe("scanner", () => {
  it("treats each folder and each root archive as one game", async () => {
    const games = await scanLibrary(root);
    assert.deepEqual(
      games.map((g) => g.title),
      ["Grand Theft Auto V", "Portal 2", "The Sims 4"],
    );
    const sims = games.find((g) => g.source === "The.Sims.4")!;
    assert.equal(sims.layout, "folder");
    assert.equal(sims.sizeBytes, 13);
    assert.deepEqual(sims.files.map((f) => f.path), ["Data/assets.bin", "setup.exe"]);
    assert.equal(sims.packed, false);
    assert.equal(games.find((g) => g.source === "Grand Theft Auto V")!.packed, true);
    assert.equal(games.find((g) => g.source === "Portal_2.7z")!.layout, "archive");
  });

  it("keeps ids stable between scans", async () => {
    const [a, b] = [await scanLibrary(root), await scanLibrary(root)];
    assert.deepEqual(a.map((g) => g.id), b.map((g) => g.id));
  });

  it("cleans titles", () => {
    assert.equal(titleFromSource("Some_Game.part1.rar", true), "Some Game");
    assert.equal(titleFromSource("Game.Name.v1.2", false), "Game Name v1 2");
  });
});

describe("library rescans", () => {
  it("scans again for a change made while a scan was running, instead of joining it", async () => {
    const dir = await makeLibrary();
    const { app, ctx } = await makeApp(dir);
    let scans = 0;
    ctx.library.onScanned(() => scans++);
    const running = ctx.library.rescan();
    // An import finishing mid-scan: the running scan may already have read the folder.
    writeFileSync(path.join(dir, "Denizen.zip"), "zip");
    const afterImport = ctx.library.rescan();
    const another = ctx.library.rescan();
    await Promise.all([running, afterImport, another]);
    assert.equal(scans, 2, "the calls made during the scan share one follow-up scan");
    assert.ok(ctx.library.list({}).some((g) => g.title === "Denizen"));
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
});

describe("parseRange", () => {
  it("handles open, closed, suffix and invalid ranges", () => {
    assert.deepEqual(parseRange("bytes=2-", 10), { start: 2, end: 9 });
    assert.deepEqual(parseRange("bytes=2-4", 10), { start: 2, end: 4 });
    assert.deepEqual(parseRange("bytes=-3", 10), { start: 7, end: 9 });
    assert.equal(parseRange("bytes=10-", 10), "invalid");
    assert.equal(parseRange(undefined, 10), null);
  });
});

describe("catalog API", () => {
  it("lists, searches and serves files with ranges", async () => {
    const { app } = await makeApp(root, { apiToken: "svc" });
    const auth = { authorization: "Bearer svc" };
    const all = (await app.inject({ url: "/api/games", headers: auth })).json<GameSummary[]>();
    assert.equal(all.length, 3);
    assert.ok(all.every((g) => g.addedAt && g.coverUrl === null && g.kidSafe === null));
    const found = (await app.inject({ url: "/api/games?search=sims", headers: auth })).json<GameSummary[]>();
    assert.equal(found.length, 1);
    const detail = (await app.inject({ url: `/api/games/${found[0]!.id}`, headers: auth })).json<GameDetail>();
    const asset = detail.files.find((f) => f.path === "Data/assets.bin")!;

    const full = await app.inject({ url: `/api/games/${detail.id}/files/${asset.index}`, headers: auth });
    assert.equal(full.statusCode, 200);
    assert.equal(full.body, "0123456789");

    const partial = await app.inject({ url: `/api/games/${detail.id}/files/${asset.index}`, headers: { ...auth, range: "bytes=4-" } });
    assert.equal(partial.statusCode, 206);
    assert.equal(partial.body, "456789");
    assert.equal(partial.headers["content-range"], "bytes 4-9/10");

    // If-Range: the same version resumes; a replaced file comes whole.
    const etag = String(full.headers.etag);
    assert.match(etag, /^"[0-9a-f]+-[0-9a-f]+"$/);
    const same = await app.inject({ url: `/api/games/${detail.id}/files/${asset.index}`, headers: { ...auth, range: "bytes=4-", "if-range": etag } });
    assert.equal(same.statusCode, 206);
    const replaced = await app.inject({ url: `/api/games/${detail.id}/files/${asset.index}`, headers: { ...auth, range: "bytes=4-", "if-range": '"a-1"' } });
    assert.equal(replaced.statusCode, 200);
    assert.equal(replaced.body, "0123456789");

    assert.equal((await app.inject({ url: `/api/games/${detail.id}/files/99`, headers: auth })).statusCode, 404);
    assert.equal((await app.inject({ url: "/api/games/nope", headers: auth })).statusCode, 404);
    assert.equal((await app.inject(`/api/games?token=svc`)).statusCode, 200);
    await app.close();
  });

  it("sorts, filters and applies admin overrides", async () => {
    const { app, ctx } = await makeApp(root, { apiToken: "svc" });
    const auth = { authorization: "Bearer svc" };
    const [gta] = ctx.library.list({ search: "grand" });
    const patched = await app.inject({
      method: "PATCH",
      url: `/api/games/${gta!.id}`,
      headers: auth,
      payload: { title: "GTA V", kidSafe: false, controllerSupport: "full" },
    });
    assert.equal(patched.json<GameDetail>().title, "GTA V");
    const pads = (await app.inject({ url: "/api/games?controller=full", headers: auth })).json<GameSummary[]>();
    assert.deepEqual(pads.map((g) => g.title), ["GTA V"]);
    const [sims] = ctx.library.list({ search: "sims" });
    await app.inject({ method: "PATCH", url: `/api/games/${sims!.id}`, headers: auth, payload: { controllerSupport: "partial" } });
    const titles = async (controller: string) =>
      (await app.inject({ url: `/api/games?controller=${controller}`, headers: auth })).json<GameSummary[]>().map((g) => g.title).sort();
    assert.deepEqual(await titles("partial"), ["The Sims 4"]);
    assert.deepEqual(await titles("any"), ["GTA V", "The Sims 4"]);
    const bySize = (await app.inject({ url: "/api/games?sort=size&order=desc", headers: auth })).json<GameSummary[]>();
    assert.equal(bySize[0]!.title, "The Sims 4");
    await app.close();
  });
});

describe("accounts and auth", () => {
  it("requires sign-in, runs first-time setup once, and keeps health public", async () => {
    const { app } = await makeApp(root);
    assert.equal((await app.inject("/api/health")).statusCode, 200);
    assert.equal((await app.inject("/api/games")).statusCode, 401);
    assert.equal((await app.inject("/api/auth/providers")).json().setupRequired, true);

    const setup = await app.inject({ method: "POST", url: "/api/auth/setup", payload: { username: "admin", password: "correct horse" } });
    assert.equal(setup.statusCode, 200);
    assert.equal(setup.json<User>().role, "admin");
    const cookie = sessionCookie(setup);
    assert.equal((await app.inject({ url: "/api/games", headers: { cookie } })).statusCode, 200);

    const again = await app.inject({ method: "POST", url: "/api/auth/setup", payload: { username: "x", password: "whatever123" } });
    assert.equal(again.statusCode, 409);
    assert.equal((await app.inject("/api/auth/providers")).json().setupRequired, false);

    await app.inject({ method: "POST", url: "/api/auth/logout", headers: { cookie } });
    assert.equal((await app.inject({ url: "/api/games", headers: { cookie } })).statusCode, 401);
    await app.close();
  });

  it("logs in with a password, issues client tokens and blocks wrong passwords", async () => {
    const { app, ctx, db } = await makeApp(root);
    await ctx.users.create({ username: "sam", password: "password1", displayName: "Sam" });
    const bad = await app.inject({ method: "POST", url: "/api/auth/login", payload: { username: "sam", password: "nope" } });
    assert.equal(bad.statusCode, 401);

    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { username: "SAM", password: "password1", client: true, device: "Ally" } });
    assert.equal(login.statusCode, 200);
    const { token } = login.json<{ token: string }>();
    assert.match(token, /^gmt_/);
    const me = await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${token}` } });
    assert.equal(me.json().user.displayName, "Sam");
    const tokens = await app.inject({ url: "/api/me/tokens", headers: { authorization: `Bearer ${token}` } });
    assert.equal(tokens.json()[0].name, "Ally");
    assert.equal((await app.inject({ url: "/api/games", headers: { authorization: "Bearer gmt_forged" } })).statusCode, 401);

    // Signing in again on the same device replaces its token instead of adding one.
    const again = await app.inject({ method: "POST", url: "/api/auth/login", payload: { username: "sam", password: "password1", client: true, device: "Ally" } });
    const fresh = again.json<{ token: string }>().token;
    assert.equal((await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${token}` } })).statusCode, 401, "the old token is gone");
    const other = await app.inject({ method: "POST", url: "/api/auth/login", payload: { username: "sam", password: "password1", client: true, device: "Den-PC" } });
    const list = (await app.inject({ url: "/api/me/tokens", headers: { authorization: `Bearer ${fresh}` } })).json<Array<{ name: string }>>();
    assert.deepEqual(list.map((t) => t.name).sort(), ["Ally", "Den-PC"]);

    // Tokens nobody has used for half a year are cleaned up with old sessions.
    const denToken = other.json<{ token: string }>().token;
    const longAgo = new Date(Date.now() - 200 * 86400_000).toISOString();
    db.prepare("UPDATE api_tokens SET last_used_at = ?, created_at = ? WHERE name = 'Den-PC'").run(longAgo, longAgo);
    ctx.auth.pruneSessions();
    assert.equal((await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${denToken}` } })).statusCode, 401);
    assert.equal((await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${fresh}` } })).statusCode, 200);
    await app.close();
  });

  it("limits regular users and hides grown-up games from kid profiles", async () => {
    const { app, ctx } = await makeApp(root);
    const admin = await ctx.users.create({ username: "admin", password: "password1", role: "admin" });
    const kid = await ctx.users.create({ username: "kid", password: "password1", kidMode: true });
    const user = await ctx.users.create({ username: "user", password: "password1" });
    const as = (id: number) => ({ authorization: `Bearer ${ctx.auth.createApiToken(id, "t").token}` });

    const [portal] = ctx.library.list({ search: "portal" });
    const [sims] = ctx.library.list({ search: "sims" });
    ctx.library.setOverrides(portal!.id, { kidSafe: true });

    const kidGames = (await app.inject({ url: "/api/games", headers: as(kid.id) })).json<GameSummary[]>();
    assert.deepEqual(kidGames.map((g) => g.title), ["Portal 2"]);
    assert.equal((await app.inject({ url: `/api/games/${sims!.id}`, headers: as(kid.id) })).statusCode, 404);
    assert.equal((await app.inject({ url: `/api/games/${sims!.id}/files/0`, headers: as(kid.id) })).statusCode, 404);

    assert.equal((await app.inject({ method: "POST", url: "/api/library/rescan", headers: as(user.id) })).statusCode, 403);
    assert.equal((await app.inject({ url: "/api/users", headers: as(user.id) })).statusCode, 403);
    assert.equal((await app.inject({ url: "/api/users", headers: as(admin.id) })).json().length, 3);
    const del = await app.inject({ method: "DELETE", url: `/api/users/${admin.id}`, headers: as(admin.id) });
    assert.equal(del.statusCode, 409);
    await app.close();
  });

  it("tracks installs and playtime and surfaces them on the home page", async () => {
    const { app, ctx } = await makeApp(root);
    const u = await ctx.users.create({ username: "player", password: "password1" });
    const headers = { authorization: `Bearer ${ctx.auth.createApiToken(u.id, "t").token}` };
    const [sims] = ctx.library.list({ search: "sims" });
    const post = (payload: object) => app.inject({ method: "POST", url: "/api/me/activity", headers, payload });
    assert.equal((await post({ gameId: sims!.id, device: "Desktop", event: "installed", installPath: "D:\\Games\\The Sims 4" })).statusCode, 200);
    await post({ gameId: sims!.id, device: "Desktop", event: "played", seconds: 1800 });
    await post({ gameId: sims!.id, device: "Desktop", event: "played", seconds: 600 });
    const states = (await app.inject({ url: "/api/me/games", headers })).json();
    assert.equal(states[0].playtimeSeconds, 2400);
    assert.equal(states[0].installPath, "D:\\Games\\The Sims 4");
    const home = (await app.inject({ url: "/api/home", headers })).json();
    assert.deepEqual(home.sections.slice(0, 2).map((s: { id: string }) => s.id), ["installed", "continue"], "installed games come first");
    assert.equal(home.sections[0].games[0].id, sims!.id);
    assert.equal(home.sections[1].games[0].id, sims!.id);
    assert.equal(home.sections[1].games[0].lastPlayedAt, home.resume.lastPlayedAt, "Continue playing says when, so store games can slot in");
    assert.equal(home.resume.id, sims!.id, "the game played last leads the page");
    assert.equal(home.resume.playtimeSeconds, 2400);
    assert.ok(home.resume.lastPlayedAt);
    await post({ gameId: sims!.id, device: "Desktop", event: "uninstalled" });
    const after = (await app.inject({ url: "/api/home", headers })).json();
    assert.equal(after.sections[0].id, "continue", "uninstalled games leave the Installed row");
    assert.equal((await post({ gameId: "x", device: "d", event: "bogus" })).statusCode, 400);
    const csv = await app.inject({ url: "/api/me/export/yamtrack.csv", headers });
    assert.match(csv.headers["content-type"] as string, /text\/csv/);
    const lines = csv.body.trim().split("\n");
    assert.equal(lines[0], "media_id,source,media_type,title,image,season_number,episode_number,score,status,notes,start_date,end_date,progress");
    assert.match(lines[1]!, /^,manual,game,The Sims 4,.*,In progress,Exported from LootDen,\d{4}-\d\d-\d\d,,40$/);
    await app.close();
  });

  it("accepts forward-auth headers only from trusted proxies", async () => {
    const { app } = await makeApp(root, {
      headerAuth: { userHeader: "remote-user", emailHeader: "remote-email", nameHeader: "remote-name", groupsHeader: "remote-groups", trustedProxies: ["10.0.0.0/8"], adminGroup: "admins" },
    });
    const headers = { "remote-user": "alex", "remote-email": "alex@example.com", "remote-groups": "admins,gamers" };
    const untrusted = await app.inject({ url: "/api/me", headers, remoteAddress: "192.168.1.9" });
    assert.equal(untrusted.statusCode, 401);
    const trusted = await app.inject({ url: "/api/me", headers, remoteAddress: "10.1.2.3" });
    assert.equal(trusted.statusCode, 200);
    assert.equal(trusted.json().user.username, "alex");
    assert.equal(trusted.json().role, "admin");
    await app.close();
  });

  it("signs a linked TinyAuth user into their existing account instead of making a new one", async () => {
    const { app, ctx } = await makeApp(root, {
      headerAuth: { userHeader: "remote-user", emailHeader: "remote-email", nameHeader: "remote-name", groupsHeader: "remote-groups", trustedProxies: ["10.0.0.0/8"], adminGroup: "" },
    });
    const admin = await ctx.users.create({ username: "boss", password: "password1", role: "admin" });
    const kid = await ctx.users.create({ username: "kiddo", password: "password1" });
    const adminHeaders = { authorization: `Bearer ${ctx.auth.createApiToken(admin.id, "t").token}` };
    const via = (user: string) => ({ url: "/api/me", headers: { "remote-user": user }, remoteAddress: "10.0.0.2" });

    // Admin links kiddo to TinyAuth user "jamie"; jamie signs in as kiddo.
    const linked = await app.inject({ method: "PATCH", url: `/api/users/${kid.id}`, headers: adminHeaders, payload: { ssoUsername: "jamie" } });
    assert.equal(linked.statusCode, 200);
    assert.deepEqual(linked.json().sso, { username: "jamie", oidc: false });
    assert.equal((await app.inject(via("Jamie"))).json().user.id, kid.id);
    const before = ctx.users.count();

    // A second account can't take the same TinyAuth user.
    const clash = await app.inject({ method: "PATCH", url: `/api/users/${admin.id}`, headers: adminHeaders, payload: { ssoUsername: "jamie" } });
    assert.equal(clash.statusCode, 409);

    // A TinyAuth user named like a local account linked to someone else gets a new account, not that one.
    await ctx.users.update(admin.id, { ssoUsername: "the-boss" });
    const other = (await app.inject(via("boss"))).json();
    assert.notEqual(other.user.id, admin.id);
    assert.equal(other.user.username, "boss-2");
    assert.equal(ctx.users.count(), before + 1);

    // Self-service: a local account opened through TinyAuth links the TinyAuth user it sees.
    const sam = await ctx.users.create({ username: "sam", password: "password1" });
    const samSession = `gm_session=${ctx.auth.createSession(sam.id).token}`;
    const seenHeaders = { cookie: samSession, "remote-user": "sammy" };
    const status = (await app.inject({ url: "/api/me/sso", headers: seenHeaders, remoteAddress: "10.0.0.2" })).json();
    assert.equal(status.seen, "sammy");
    assert.equal(status.username, null);
    const self = await app.inject({ method: "POST", url: "/api/me/sso/header", headers: seenHeaders, remoteAddress: "10.0.0.2" });
    assert.equal(self.json().username, "sammy");
    assert.equal((await app.inject(via("sammy"))).json().user.id, sam.id);
    // Headers from an untrusted address prove nothing.
    const spoof = await app.inject({ method: "POST", url: "/api/me/sso/header", headers: { cookie: samSession, "remote-user": "jamie" }, remoteAddress: "192.168.1.5" });
    assert.equal(spoof.statusCode, 400);
    // Someone else's TinyAuth user can't be claimed.
    const taken = await app.inject({ method: "POST", url: "/api/me/sso/header", headers: { cookie: samSession, "remote-user": "jamie" }, remoteAddress: "10.0.0.2" });
    assert.equal(taken.statusCode, 409);

    // Unlinking: jamie no longer opens kiddo.
    const unlink = await app.inject({ method: "PATCH", url: `/api/users/${kid.id}`, headers: adminHeaders, payload: { ssoUsername: null } });
    assert.deepEqual(unlink.json().sso, { username: null, oidc: false });
    assert.notEqual((await app.inject(via("jamie"))).json().user.id, kid.id);
    const selfUnlink = await app.inject({ method: "DELETE", url: "/api/me/sso", headers: { cookie: samSession } });
    assert.equal(selfUnlink.json().username, null);
    await app.close();
  });

  it("matches a profile linked by email to TinyAuth's Google-style username, and merges duplicates", async () => {
    const { app, ctx } = await makeApp(root, {
      headerAuth: { userHeader: "remote-user", emailHeader: "remote-email", nameHeader: "remote-name", groupsHeader: "remote-groups", trustedProxies: ["10.0.0.0/8"], adminGroup: "" },
    });
    const owner = await ctx.users.create({ username: "owner", password: "password1", role: "admin" });
    const adminHeaders = { authorization: `Bearer ${ctx.auth.createApiToken(owner.id, "t").token}` };
    // TinyAuth signs Google users in as their email with the @ swapped for _.
    const google = { url: "/api/me", headers: { "remote-user": "owner_gmail.com", "remote-email": "owner@gmail.com" }, remoteAddress: "10.0.0.2" };

    // Linked by typing the email: the Google sign-in opens the same profile, no duplicate.
    assert.equal((await app.inject({ method: "PATCH", url: `/api/users/${owner.id}`, headers: adminHeaders, payload: { ssoUsername: "owner@gmail.com" } })).statusCode, 200);
    const count = ctx.users.count();
    assert.equal((await app.inject(google)).json().user.id, owner.id);
    assert.equal(ctx.users.count(), count);

    // A duplicate made before the link: linking the other profile to the same person is refused, not silently ignored.
    await ctx.users.update(owner.id, { ssoUsername: null });
    const dup = (await app.inject(google)).json().user;
    assert.notEqual(dup.id, owner.id);
    const clash = await app.inject({ method: "PATCH", url: `/api/users/${owner.id}`, headers: adminHeaders, payload: { ssoUsername: "owner@gmail.com" } });
    assert.equal(clash.statusCode, 409);

    // Both have play time and the same game installed on one PC.
    ctx.family.recordSession(owner.id, "g1", "PC", 600);
    ctx.family.recordSession(dup.id, "g1", "PC", 300);
    ctx.users.recordActivity(owner.id, { gameId: "g1", device: "PC", event: "installed", installPath: "C:/Games/kept" });
    ctx.users.recordActivity(dup.id, { gameId: "g1", device: "PC", event: "installed", installPath: "C:/Games/dup" });
    ctx.users.recordActivity(dup.id, { gameId: "g2", device: "PC", event: "installed", installPath: "C:/Games/g2" });
    const dupToken = ctx.auth.createApiToken(dup.id, "desktop").token;

    // A kid can't be merged into a grown-up.
    const kid = await ctx.users.create({ username: "kiddo", password: "password1", kidMode: true });
    assert.equal((await app.inject({ url: `/api/users/${owner.id}/merge?from=${kid.id}`, headers: adminHeaders })).statusCode, 409);

    // Preview changes nothing.
    const preview = (await app.inject({ url: `/api/users/${owner.id}/merge?from=${dup.id}`, headers: adminHeaders })).json();
    assert.equal(preview.moved.play_sessions, 1);
    assert.equal(preview.moved.user_games, 1);
    assert.equal(preview.dropped.user_games, 1);
    assert.ok(ctx.users.byId(dup.id));

    const merged = await app.inject({ method: "POST", url: `/api/users/${owner.id}/merge`, headers: adminHeaders, payload: { from: dup.id } });
    assert.equal(merged.statusCode, 200);
    assert.equal(ctx.users.byId(dup.id), undefined);
    assert.deepEqual(merged.json().user.sso, { username: "owner_gmail.com", oidc: false });
    const seconds = ctx.db.prepare("SELECT SUM(seconds) AS s FROM play_sessions WHERE user_id = ?").get(owner.id) as { s: number };
    assert.equal(seconds.s, 900);
    const installs = ctx.users.gameStates(owner.id);
    assert.ok(installs.some((g) => g.gameId === "g2"));
    // The duplicate's signed-in app now opens the kept profile, and so does the Google sign-in.
    assert.equal((await app.inject({ url: "/api/me", headers: { authorization: `Bearer ${dupToken}` } })).json().user.id, owner.id);
    assert.equal((await app.inject(google)).json().user.id, owner.id);
    assert.equal(ctx.users.count(), count + 1); // + kiddo
    await app.close();
  });

  it("serves deterministic gaming avatars and lets users reroll theirs", async () => {
    const { app, ctx } = await makeApp(root);
    const a = await app.inject("/api/avatars/abc123.svg");
    assert.equal(a.headers["content-type"], "image/svg+xml");
    assert.equal(a.body, (await app.inject("/api/avatars/abc123.svg")).body);
    assert.match(a.body, /^<svg/);
    const u = await ctx.users.create({ username: "rolly", password: "password1" });
    const headers = { authorization: `Bearer ${ctx.auth.createApiToken(u.id, "t").token}` };
    const rerolled = await app.inject({ method: "PATCH", url: "/api/me", headers, payload: { avatar: "random", displayName: "Rolly" } });
    assert.notEqual(rerolled.json<User>().avatar, u.avatar);
    assert.equal(rerolled.json<User>().displayName, "Rolly");
    await app.close();
  });
});
