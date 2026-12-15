import test from "node:test";
import assert from "node:assert/strict";
import { BTN, comboHeld, helperErrorText, padWatchWanted, parseHelperLine, PadWatcher } from "../src/padwatch.js";
import { STREAM_FITS } from "@lootden/shared";
import { streamMenuFromPadScript, streamOverlayScript } from "../src/stream-overlay.js";

test("comboHeld: View + Menu needs both buttons", () => {
  assert.equal(comboHeld("view-menu", BTN.start | BTN.back), true);
  assert.equal(comboHeld("view-menu", BTN.start | BTN.back | 0x1000), true);
  assert.equal(comboHeld("view-menu", BTN.start), false);
  assert.equal(comboHeld("view-menu", BTN.back), false);
  assert.equal(comboHeld("view-menu", 0), false);
});

test("comboHeld: the Xbox button and off", () => {
  assert.equal(comboHeld("guide", BTN.guide), true);
  assert.equal(comboHeld("guide", BTN.start | BTN.back), false);
  assert.equal(comboHeld("off", BTN.start | BTN.back | BTN.guide), false);
});

test("parseHelperLine reads buttons, window and program", () => {
  assert.deepEqual(parseHelperLine("48 459906 Game"), [48, 459906, "Game"]);
  assert.deepEqual(parseHelperLine("0 0 -\r"), [0, 0, "-"]);
  assert.deepEqual(parseHelperLine("ready"), [null, null, null]);
  assert.deepEqual(parseHelperLine(""), [null, null, null]);
});

test("helperErrorText drops PowerShell's progress records and keeps the errors", () => {
  const progress = '#< CLIXML\r\n<Objs Version="1.1.0.1" xmlns="http://schemas.microsoft.com/powershell/2004/04"><Obj S="progress" RefId="0"><TN RefId="0"><T>System.Management.Automation.PSCustomObject</T></TN><MS><I64 N="SourceId">1</I64></MS></Obj></Objs>';
  assert.equal(helperErrorText(progress), "");
  const error =
    '#< CLIXML\r\n<Objs Version="1.1.0.1" xmlns="http://schemas.microsoft.com/powershell/2004/04"><S S="Error">Add-Type : c:\\x.cs(3) : Invalid token &apos;}&apos;_x000D__x000A_</S><S S="Error">At line:2 char:1_x000D__x000A_</S></Objs>';
  assert.equal(helperErrorText(error), "Add-Type : c:\\x.cs(3) : Invalid token '}' At line:2 char:1");
  assert.equal(helperErrorText("plain failure\n"), "plain failure");
});

test("padWatchWanted: on while a game runs or an Xbox stream is open, never when off", () => {
  assert.equal(padWatchWanted({ gamesRunning: false, streaming: false, combo: "view-menu" }), false);
  assert.equal(padWatchWanted({ gamesRunning: true, streaming: false, combo: "view-menu" }), true);
  assert.equal(padWatchWanted({ gamesRunning: false, streaming: true, combo: "guide" }), true);
  assert.equal(padWatchWanted({ gamesRunning: true, streaming: true, combo: "off" }), false);
});

test("PadWatcher with the combo off doesn't start, and stop is safe any time", () => {
  const w = new PadWatcher(() => "off", () => {});
  w.start();
  assert.equal(w.wanted, false);
  assert.equal(w.running, false);
  w.stop();
  w.stop();
  assert.equal(w.wanted, false);
});

test("stream menu: In-game menu button only when asked for, and the script parses", () => {
  const withMenu = streamOverlayScript(STREAM_FITS[0]!, { bandit: true, menu: true });
  const without = streamOverlayScript(STREAM_FITS[0]!, { bandit: true });
  assert.match(withMenu, /if \(true\) add\("🎮 In-game menu"/);
  assert.match(without, /if \(false\) add\("🎮 In-game menu"/);
  assert.ok(withMenu.indexOf("In-game menu") < withMenu.indexOf("Ask Bandit"), "In-game menu comes before Ask Bandit");
  assert.match(withMenu, /push\("menu"\)/);
  assert.match(withMenu, /remote play/);
  // Only checks the syntax: the script needs a page to run.
  assert.doesNotThrow(() => new Function(withMenu));
  assert.doesNotThrow(() => new Function(streamMenuFromPadScript));
});
