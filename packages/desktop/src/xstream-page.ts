// The Xbox stream window's page (setup/xstream.html), bundled for the browser into
// dist/xstream-page.js. It plays the stream with xbox-xcloud-player (MIT, the WebRTC player
// Greenlight uses): video, audio, the controller and rumble. The main process holds the sign-in
// and the session, and passes the connection offers back and forth.

import * as playerLib from "xbox-xcloud-player";
import { videoWatchdog } from "./video-watch.js";

type StreamFit = "fit" | "zoom" | "stretch";
const FITS: StreamFit[] = ["fit", "zoom", "stretch"];
const FIT_LABELS: Record<StreamFit, string> = { fit: "⬛ Fit", zoom: "⤢ Zoom", stretch: "↔ Stretch" };
const FIT_HINTS: Record<StreamFit, string> = {
  fit: "16:9 with bars on a wide screen",
  zoom: "Fills a wide screen, cutting off the top and bottom",
  stretch: "Fills a wide screen by widening the picture",
};

interface Bridge {
  info(): Promise<{ consoleName: string; game: string | null; fit: StreamFit; rumble: boolean }>;
  start(): Promise<void>;
  sdp(offer: string, chat?: boolean): Promise<string>;
  ice(candidates: Array<{ candidate: string; sdpMLineIndex: number | null; sdpMid: string | null }>): Promise<unknown[]>;
  keepalive(): Promise<void>;
  setFit(fit: StreamFit): Promise<void>;
  fullscreen(): Promise<void>;
  close(): Promise<void>;
  repaint(): Promise<void>;
  restartConsole(): Promise<void>;
  onKick(cb: () => void): void;
  onState(cb: (state: string) => void): void;
}

/** The player object, as much of its API as this page uses. */
interface Player {
  bind(): void;
  createOffer(): Promise<{ sdp: string }>;
  setRemoteOffer(sdp: string): void;
  setSdpHandler(fn: (client: unknown, offer: { sdp: string }) => void): void;
  getIceCandidates(): RTCIceCandidate[];
  setIceCandidates(candidates: unknown[]): void;
  setControllerRumble(on: boolean): void;
  getEventBus(): { on(event: string, fn: (e: { state: string }) => void): void };
  getChannelProcessor(name: string): { pressButton(index: number, button: string): void } | undefined;
  close(): void;
}
type PlayerClass = new (elementId: string, config?: Record<string, unknown>) => Player;

// The library is CommonJS with its class as `default`; esbuild may wrap it once more.
const lib = playerLib as unknown as { default?: PlayerClass | { default?: PlayerClass } };
const XCloudPlayer = (typeof lib.default === "function" ? lib.default : (lib.default as { default?: PlayerClass } | undefined)?.default) as PlayerClass;

const xs = (window as unknown as { lootdenXstream: Bridge }).lootdenXstream;
const $ = (id: string) => document.getElementById(id)!;

let player: Player | null = null;
let keepalive: ReturnType<typeof setInterval> | undefined;
let fit: StreamFit = "fit";
let consoleName = "your Xbox";
let ending = false;

function showStatus(title: string, detail: string, opts: { error?: boolean; busy?: boolean; restart?: boolean } = {}) {
  $("status").hidden = false;
  $("restart").hidden = !opts.restart;
  $("title").textContent = title;
  $("detail").textContent = detail;
  $("detail").className = opts.error ? "error" : "";
  $("spinner").hidden = !opts.busy;
  $("actions").hidden = !opts.error;
}

function applyFit(next: StreamFit, save = true) {
  fit = next;
  document.body.dataset.fit = fit;
  $("fit").textContent = FIT_LABELS[fit];
  $("fit").title = `${FIT_HINTS[fit]}. Click for the next one (Ctrl+Shift+F)`;
  if (save) void xs.setFit(fit);
}

const STATE_LINES: Record<string, string> = {
  Provisioning: `Waking ${consoleName} if it's asleep…`,
  WaitingForResources: "Xbox is getting the stream ready…",
  ReadyToConnect: "Handing the console to this PC…",
  Provisioned: "Connecting…",
};

async function connect(): Promise<void> {
  showStatus(`Connecting to ${consoleName}…`, "Waking the console if it's asleep. This takes a few seconds.", { busy: true });
  try {
    await xs.start();
  } catch (e) {
    return showStatus("Couldn't start remote play", cleanError(e), { error: true });
  }
  $("player").replaceChildren();
  const p = new XCloudPlayer("player", { ui_systemui: [], input_touch: false, input_mousekeyboard: false, input_legacykeyboard: true });
  player = p;
  picture.connectedAt = 0;
  picture.lastFrame = 0;
  p.bind();
  const info = await xs.info().catch(() => null);
  p.setControllerRumble(info?.rumble ?? true);
  // The console asks again when chat (the headset) starts.
  p.setSdpHandler((_client, offer) => {
    xs.sdp(offer.sdp, true).then(
      (answer) => p.setRemoteOffer(answer),
      () => {},
    );
  });
  p.getEventBus().on("connectionstate", (event) => {
    // A player replaced by Try again (or by starting over for a missing picture) closes: that's not news.
    if (player !== p) return;
    if (event.state === "connected") {
      $("status").hidden = true;
      picture.connectedAt = performance.now();
      clearInterval(keepalive);
      // Without these the console ends the session after a minute or so.
      keepalive = setInterval(() => void xs.keepalive().catch(() => {}), 30_000);
    } else if (event.state === "failed") {
      showStatus("The stream stopped", "The connection to the console dropped. Check both are online, then try again.", { error: true });
    } else if (event.state === "closed" && !ending) {
      showStatus("The stream ended", "The console ended the stream.", { error: true });
    }
  });
  try {
    const offer = await p.createOffer();
    p.setRemoteOffer(await xs.sdp(offer.sdp));
    const candidates = p.getIceCandidates().map((c) => ({ candidate: c.candidate, sdpMLineIndex: c.sdpMLineIndex, sdpMid: c.sdpMid }));
    p.setIceCandidates(await xs.ice(candidates));
  } catch (e) {
    showStatus("Couldn't connect to the console", cleanError(e), { error: true });
  }
}

// ---- One sound, one picture -------------------------------------------------------------
//
// When the console asks to connect again (it does when chat or the headset starts), the player gets
// its tracks again and makes a new <audio> and <video> for them, but leaves the old ones playing.
// Two copies of the same sound a moment apart is an echo, so only the newest of each stays.

function keepNewest(kind: "audio" | "video"): void {
  const all = [...document.querySelectorAll<HTMLMediaElement>(`#player ${kind}`)];
  for (const old of all.slice(0, -1)) {
    console.log(`LootDen: removing an extra ${kind} element (${all.length} playing)`);
    old.pause();
    old.srcObject = null;
    old.remove();
  }
}
new MutationObserver(() => {
  keepNewest("audio");
  keepNewest("video");
}).observe($("player"), { childList: true });

// ---- Sound but no picture -------------------------------------------------------------
//
// The console sometimes streams its sound with no picture (the game's music over a black screen)
// until it is restarted or unplugged. When a stream never draws a frame it starts over by itself,
// twice in a row at most (the count starts again only once a real picture shows), then offers to
// restart the console.

const NO_PICTURE_MS = 10_000;
const picture = { connectedAt: 0, lastFrame: 0, startOvers: 0, hooked: new WeakSet<HTMLVideoElement>() };

function watchPicture(): void {
  const v = document.querySelector<HTMLVideoElement>("#player video");
  if (v && !picture.hooked.has(v)) {
    picture.hooked.add(v);
    const frame = () => {
      picture.lastFrame = performance.now();
      v.requestVideoFrameCallback(frame);
    };
    v.requestVideoFrameCallback(frame);
  }
  if (!player || ending || !picture.connectedAt || !$("status").hidden) return;
  const now = performance.now();
  // Only a stream that never drew a frame: a still picture (a paused game, a menu) sends no new
  // frames either, and starting it over then would only loop. A black one is asked about below.
  if (!picture.lastFrame && now - picture.connectedAt > NO_PICTURE_MS) noPicture();
}
setInterval(watchPicture, 1000);

function noPicture(): void {
  picture.connectedAt = 0;
  if (picture.startOvers < 2) {
    picture.startOvers++;
    showStatus(`No picture from ${consoleName}`, "The sound came through but the picture didn't. Starting the stream again…", { busy: true });
    startOver();
    return;
  }
  showStatus(
    `${consoleName} is sending sound but no picture`,
    "Restarting the console usually clears this. Restart it from here (it takes about a minute), or unplug it for a moment, then try again.",
    { error: true, restart: true },
  );
}

// The console can also send a picture that is only black, with the game's sound: frames keep
// coming, so the check above never sees a problem. A small sample of the picture is read every two
// seconds; black for long enough (longer than a loading screen should be) asks, without stopping
// the game, whether to restart the console. Dark scenes still have some light in them.
const BLACK_MS = 12_000;
const BLACK_LEVEL = 12;
const sample = document.createElement("canvas");
sample.width = 32;
sample.height = 18;
const sampleCtx = sample.getContext("2d", { willReadFrequently: true });
const black = { since: 0, dismissed: false, padFocus: -1 };

function pictureIsBlack(v: HTMLVideoElement): boolean | null {
  if (!sampleCtx || !v.videoWidth || !v.videoHeight) return null;
  try {
    sampleCtx.drawImage(v, 0, 0, sample.width, sample.height);
    const px = sampleCtx.getImageData(0, 0, sample.width, sample.height).data;
    for (let i = 0; i < px.length; i += 4) if (Math.max(px[i]!, px[i + 1]!, px[i + 2]!) > BLACK_LEVEL) return false;
    return true;
  } catch {
    return null;
  }
}

function showBlackAsk(show: boolean): void {
  if ($("black").hidden === !show) return;
  $("black").hidden = !show;
  if (show) {
    $("blackTitle").textContent = `Only a black picture from ${consoleName}?`;
    black.padFocus = 0;
    focusBlackButton();
  } else black.padFocus = -1;
}

const blackButtons = () => [...document.querySelectorAll<HTMLButtonElement>("#black button")];
function focusBlackButton(): void {
  blackButtons().forEach((b, i) => b.classList.toggle("focus", i === black.padFocus));
}

setInterval(() => {
  const v = document.querySelector<HTMLVideoElement>("#player video");
  if (!v || !player || ending || !picture.connectedAt || !$("status").hidden) {
    black.since = 0;
    return showBlackAsk(false);
  }
  const isBlack = pictureIsBlack(v);
  if (isBlack === null) return;
  if (!isBlack) {
    // A real picture: the next missing one gets its own two tries.
    picture.startOvers = 0;
    black.since = 0;
    black.dismissed = false;
    return showBlackAsk(false);
  }
  const now = performance.now();
  if (!black.since) black.since = now;
  if (!black.dismissed && now - black.since > BLACK_MS) showBlackAsk(true);
}, 2000);

$("blackRestart").addEventListener("click", () => {
  showBlackAsk(false);
  void restartConsole();
});
$("blackAgain").addEventListener("click", () => {
  showBlackAsk(false);
  picture.startOvers = 0;
  startOver();
});
$("blackHide").addEventListener("click", () => {
  black.dismissed = true;
  showBlackAsk(false);
});
$("restartBar").addEventListener("click", () => void restartConsole());

function startOver(): void {
  const old = player;
  player = null;
  clearInterval(keepalive);
  try {
    old?.close();
  } catch {
    // Already closed.
  }
  void connect();
}

async function restartConsole(): Promise<void> {
  // The stream goes down with the console: close this end of it first.
  const old = player;
  player = null;
  clearInterval(keepalive);
  try {
    old?.close();
  } catch {
    // Already closed.
  }
  showStatus(`Restarting ${consoleName}…`, "The stream starts again once the console is back. This takes about a minute.", { busy: true });
  try {
    await xs.restartConsole();
  } catch (e) {
    return showStatus("Couldn't restart the console", cleanError(e), { error: true, restart: true });
  }
  picture.startOvers = 0;
  // Give it time to shut down first: asking for a stream on the way down fails.
  await new Promise((r) => setTimeout(r, 45_000));
  if (!ending) void connect();
}

function cleanError(e: unknown): string {
  return String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
}

function end() {
  ending = true;
  clearInterval(keepalive);
  try {
    player?.close();
  } catch {
    // Already closed.
  }
  void xs.close();
}

// ---- The bar: the mouse at the top, or View + Menu held on a controller ---------------

let barTimer: ReturnType<typeof setTimeout> | undefined;
function showBar(ms = 4000) {
  document.body.classList.add("bar");
  clearTimeout(barTimer);
  barTimer = setTimeout(() => document.body.classList.remove("bar"), ms);
}
document.addEventListener("mousemove", (e) => {
  if (e.clientY < 80) showBar();
});

$("fit").addEventListener("click", () => applyFit(FITS[(FITS.indexOf(fit) + 1) % FITS.length]!));
$("guide").addEventListener("click", () => player?.getChannelProcessor("input")?.pressButton(0, "Nexus"));
$("full").addEventListener("click", () => void xs.fullscreen());
$("close").addEventListener("click", end);
$("close2").addEventListener("click", end);
$("retry").addEventListener("click", () => {
  picture.startOvers = 0;
  startOver();
});
$("restart").addEventListener("click", () => void restartConsole());

document.addEventListener("keydown", (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.shiftKey && e.key.toLowerCase() === "f") {
    e.preventDefault();
    applyFit(FITS[(FITS.indexOf(fit) + 1) % FITS.length]!);
    showBar(2000);
  } else if (ctrl && e.key.toLowerCase() === "q") {
    e.preventDefault();
    end();
  } else if (e.key === "F11") {
    e.preventDefault();
    void xs.fullscreen();
  }
});

// View + Menu held for a second opens the bar for the controller (a handheld like the ROG Ally
// has no keyboard): left and right move along it, A presses, B closes. The presses still reach
// the console too, as they would with Greenlight.
let comboSince = 0;
let padBar = false;
let last: Record<string, boolean> = {};
const barButtons = () => [...document.querySelectorAll<HTMLButtonElement>("#bar button")];
function closePadBar() {
  padBar = false;
  (document.activeElement as HTMLElement | null)?.blur();
  showBar(300);
}
function poll() {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
  if (pad) {
    const down = (i: number) => !!pad.buttons[i]?.pressed;
    const combo = down(8) && down(9);
    if (combo && !comboSince) comboSince = performance.now();
    if (!combo) comboSince = 0;
    if (comboSince && performance.now() - comboSince > 1000) {
      comboSince = Number.POSITIVE_INFINITY;
      if (padBar) closePadBar();
      else {
        padBar = true;
        showBar(60_000);
        $("fit").focus();
      }
    }
    const x = pad.axes[0] ?? 0;
    const now = { a: down(0), b: down(1), left: down(14) || x < -0.6, right: down(15) || x > 0.6 };
    const pressed = (k: keyof typeof now) => now[k] && !last[k];
    // The black picture ask: left and right choose, A picks. B leaves it.
    if (!$("black").hidden && !padBar) {
      const buttons = blackButtons();
      if (pressed("left")) black.padFocus = (black.padFocus + buttons.length - 1) % buttons.length;
      if (pressed("right")) black.padFocus = (black.padFocus + 1) % buttons.length;
      if (pressed("left") || pressed("right")) focusBlackButton();
      if (pressed("a")) buttons[Math.max(0, black.padFocus)]?.click();
      if (pressed("b")) $("blackHide").click();
    }
    if (padBar) {
      const buttons = barButtons();
      const at = Math.max(0, buttons.indexOf(document.activeElement as HTMLButtonElement));
      if (pressed("left")) buttons[(at + buttons.length - 1) % buttons.length]?.focus();
      if (pressed("right")) buttons[(at + 1) % buttons.length]?.focus();
      if (pressed("a")) buttons[at]?.click();
      if (pressed("b")) closePadBar();
      if (padBar) showBar(60_000);
    }
    last = now;
  }
  requestAnimationFrame(poll);
}
requestAnimationFrame(poll);

// A touch screen: a tap near the top shows the bar (touches aren't sent to the console).
document.addEventListener("touchstart", (e) => {
  if ((e.touches[0]?.clientY ?? 999) < 80) showBar(6000);
}, { passive: true });

// Sound playing over a black picture: the watchdog notices the video stopping and gets it back.
videoWatchdog(window, () => void xs.repaint().catch(() => {}));
xs.onKick(() => (window as unknown as { __lootdenVideoKick?: () => void }).__lootdenVideoKick?.());

xs.onState((state) => {
  if (!$("status").hidden && STATE_LINES[state]) $("detail").textContent = STATE_LINES[state]!.replace("your Xbox", consoleName);
});

void xs.info().then((info) => {
  consoleName = info.consoleName || consoleName;
  applyFit(info.fit, false);
  document.title = `${info.game ? `${info.game} · ` : ""}${consoleName} · LootDen`;
  void connect();
});
