// Guides and quick links on a game's page: shared ones from admins, and each profile's own.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { cleanGuideUrl } from "../src/users/guides.js";
import { makeApp, makeLibrary } from "./helpers.js";

let root: string;
before(async () => {
  root = await makeLibrary();
});
after(() => rm(root, { recursive: true, force: true }));

describe("game guides and links", () => {
  it("keeps shared guides for everyone and private ones per profile", async () => {
    const { app, ctx } = await makeApp(root);
    const mom = await ctx.users.create({ username: "mom", password: "password1", role: "admin" });
    const dad = await ctx.users.create({ username: "dad", password: "password1" });
    const kid = await ctx.users.create({ username: "kit", password: "password1", kidMode: true });
    const as = (id: number) => ({ authorization: `Bearer ${ctx.auth.createApiToken(id, "t").token}` });
    const sims = ctx.library.list().find((g) => g.title.includes("Sims"))!;
    const portal = ctx.library.list().find((g) => g.title.includes("Portal"))!;
    ctx.library.setOverrides(portal.id, { kidSafe: true });
    const list = (id: number, game = sims.id) => app.inject({ method: "GET", url: `/api/games/${game}/guides`, headers: as(id) });
    const add = (id: number, payload: object, game = sims.id) => app.inject({ method: "POST", url: `/api/games/${game}/guides`, headers: as(id), payload });

    assert.deepEqual((await list(dad.id)).json(), []);

    // A shared link from an admin, named after its site when no title is given.
    const wiki = await add(mom.id, { url: "www.pcgamingwiki.com/wiki/The_Sims_4", shared: true });
    assert.equal(wiki.statusCode, 201, wiki.body);
    assert.equal(wiki.json().title, "pcgamingwiki.com");
    assert.equal(wiki.json().url, "https://www.pcgamingwiki.com/wiki/The_Sims_4");
    assert.equal(wiki.json().shared, true);

    // Only admins add guides for everyone; anyone adds their own.
    assert.equal((await add(dad.id, { title: "Cheats", body: "motherlode", shared: true })).statusCode, 403);
    const mine = await add(dad.id, { title: "Cheats", body: "Ctrl+Shift+C, then motherlode" });
    assert.equal(mine.statusCode, 201, mine.body);

    const dads = (await list(dad.id)).json();
    assert.deepEqual(
      dads.map((g: { title: string; shared: boolean; canEdit: boolean }) => [g.title, g.shared, g.canEdit]),
      [
        ["pcgamingwiki.com", true, false],
        ["Cheats", false, true],
      ],
    );
    // Mom sees the shared one (and can edit it) but not dad's own.
    assert.deepEqual(
      (await list(mom.id)).json().map((g: { title: string; canEdit: boolean }) => [g.title, g.canEdit]),
      [["pcgamingwiki.com", true]],
    );

    // Editing: owners their own, admins the shared ones; someone else's own is "not found".
    const patch = (id: number, guide: number, payload: object) => app.inject({ method: "PATCH", url: `/api/guides/${guide}`, headers: as(id), payload });
    assert.equal((await patch(dad.id, wiki.json().id, { title: "Wiki" })).statusCode, 403);
    assert.equal((await patch(mom.id, mine.json().id, { title: "Mine now" })).statusCode, 404);
    const renamed = await patch(mom.id, wiki.json().id, { title: "PCGamingWiki", body: "Fixes for the launcher" });
    assert.equal(renamed.statusCode, 200, renamed.body);
    assert.equal(renamed.json().title, "PCGamingWiki");
    assert.equal(renamed.json().url, "https://www.pcgamingwiki.com/wiki/The_Sims_4");
    assert.equal(renamed.json().body, "Fixes for the launcher");
    assert.equal((await patch(dad.id, mine.json().id, { url: null, body: "" })).statusCode, 400);

    // Bad input.
    assert.equal((await add(dad.id, { title: "Nothing" })).statusCode, 400);
    assert.equal((await add(dad.id, { title: "x", url: "javascript:alert(1)" })).statusCode, 400);
    assert.equal((await add(dad.id, { body: "no title, no link" })).statusCode, 400);

    // Kids reach guides on kid-safe games only, and can keep their own there.
    assert.equal((await list(kid.id)).statusCode, 404);
    assert.equal((await add(kid.id, { title: "Mine", body: "x" })).statusCode, 404);
    assert.equal((await add(kid.id, { title: "Level 3", body: "Use the blue portal" }, portal.id)).statusCode, 201);
    assert.equal((await list(kid.id, portal.id)).json().length, 1);
    assert.equal((await list(dad.id, portal.id)).json().length, 0);

    // Deleting.
    const del = (id: number, guide: number) => app.inject({ method: "DELETE", url: `/api/guides/${guide}`, headers: as(id) });
    assert.equal((await del(dad.id, wiki.json().id)).statusCode, 403);
    assert.equal((await del(mom.id, mine.json().id)).statusCode, 404);
    assert.equal((await del(dad.id, mine.json().id)).statusCode, 200);
    assert.equal((await del(mom.id, wiki.json().id)).statusCode, 200);
    assert.deepEqual((await list(dad.id)).json(), []);
    assert.equal((await del(mom.id, 9999)).statusCode, 404);
  });

  it("only stores web addresses", () => {
    assert.equal(cleanGuideUrl("youtube.com/watch?v=abc"), "https://youtube.com/watch?v=abc");
    assert.equal(cleanGuideUrl(" http://192.168.1.5:8000/guide.html "), "http://192.168.1.5:8000/guide.html");
    assert.throws(() => cleanGuideUrl("file:///C:/guide.pdf"));
    assert.throws(() => cleanGuideUrl("javascript:alert(1)"));
    assert.throws(() => cleanGuideUrl("not a url at all"));
  });
});
