import test from "node:test";
import assert from "node:assert/strict";
import { FiltersEngine } from "@ghostery/adblocker";
import { adSite, cleanPausedSites, cspHeaders, isPaused, matchRequest } from "../src/adblock-rules.js";

const engine = FiltersEngine.parse(
  [
    "||ads.example.net^",
    "||tracker.example.org^$third-party",
    "@@||ads.example.net/allowed.js",
    "||csp.example.com^$csp=script-src 'self'",
  ].join("\n"),
);
const page = "https://news.example.com/story";

test("matchRequest: blocks ad and tracker requests, lets the rest load", () => {
  assert.deepEqual(matchRequest(engine, { id: 1, url: "https://ads.example.net/banner.js", resourceType: "script", referrer: page }), { cancel: true });
  assert.equal(matchRequest(engine, { id: 2, url: "https://cdn.example.com/app.js", resourceType: "script", referrer: page }), null);
  // Exceptions in the lists win.
  assert.equal(matchRequest(engine, { id: 3, url: "https://ads.example.net/allowed.js", resourceType: "script", referrer: page }), null);
});

test("matchRequest: the tab's page stands in for a missing referrer", () => {
  const req = { id: 4, url: "https://tracker.example.org/pixel.gif", resourceType: "image" };
  assert.deepEqual(matchRequest(engine, req, page), { cancel: true });
  // On the tracker's own site it's first party, which this filter leaves alone.
  assert.equal(matchRequest(engine, req, "https://tracker.example.org/"), null);
});

test("matchRequest: whole pages always load", () => {
  assert.equal(matchRequest(engine, { id: 5, url: "https://ads.example.net/", resourceType: "mainFrame" }), null);
  assert.deepEqual(matchRequest(engine, { id: 6, url: "https://ads.example.net/frame.html", resourceType: "subFrame", referrer: page }), { cancel: true });
});

test("cspHeaders: adds the filters' policy to the page's own", () => {
  const headers = cspHeaders(engine, { id: 7, url: "https://csp.example.com/", resourceType: "mainFrame", responseHeaders: { "content-security-policy": ["img-src *"], "x-other": ["1"] } });
  assert.ok(headers);
  assert.deepEqual(Object.keys(headers).sort(), ["Content-Security-Policy", "x-other"]);
  assert.match(headers["Content-Security-Policy"][0], /script-src 'self'/);
  assert.match(headers["Content-Security-Policy"][0], /img-src \*/);
  assert.equal(cspHeaders(engine, { id: 8, url: "https://other.example.com/", resourceType: "mainFrame" }), null);
  assert.equal(cspHeaders(engine, { id: 9, url: "https://csp.example.com/x.js", resourceType: "script" }), null);
});

test("paused sites: host names only, subdomains included", () => {
  assert.equal(adSite("https://www.YouTube.com/watch?v=1"), "youtube.com");
  assert.equal(adSite("file:///C:/x.html"), "");
  assert.equal(adSite("not a url"), "");
  assert.deepEqual(cleanPausedSites(["www.example.com", "example.com", "bad site", 3, "localhost", "Twitch.tv"]), ["example.com", "twitch.tv"]);
  assert.deepEqual(cleanPausedSites("nope"), []);
  assert.equal(isPaused("https://m.twitch.tv/x", ["twitch.tv"]), true);
  assert.equal(isPaused("https://nottwitch.tv/x", ["twitch.tv"]), false);
  assert.equal(isPaused("https://twitch.tv/", undefined), false);
});
