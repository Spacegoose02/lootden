/**
 * Gets a stalled stream picture back: sound playing over a black screen.
 *
 * An Xbox stream (LootDen's own console stream window, or xbox.com/play in the built-in browser)
 * plays its sound and its picture through separate elements. Sometimes the <video> stops drawing
 * while the sound carries on: the window was shown or made full screen while Windows (the Xbox full
 * screen experience above all) was still switching screens, or the graphics process restarted and
 * took the video decoder with it. Nothing in the page notices, so it stays black.
 *
 * This watches every <video> that plays a live stream and counts the frames it draws. When none
 * come for a few seconds it plays it again if it was paused and asks LootDen to redraw the window.
 * After the graphics process restarted it also hands each video its stream again, for a fresh
 * decoder. A video that draws a frame is left alone.
 *
 * It has to work on its own once turned into text (the browser runs it inside xbox.com's page), so
 * it uses nothing from outside the function: no imports, no helpers, no async.
 */
export function videoWatchdog(w: Window, repaint: () => void): void {
  const g = w as unknown as Record<string, unknown>;
  if (g.__lootdenVideoWatch) return;
  g.__lootdenVideoWatch = true;
  const STALL_MS = 3000;
  interface Watch {
    last: number;
    kicks: number;
    lastKick: number;
  }
  const watched = new WeakMap<HTMLVideoElement, Watch>();
  const live = (v: HTMLVideoElement) => {
    const s = v.srcObject as MediaStream | null;
    return !!s && typeof s.getVideoTracks === "function" && s.getVideoTracks().some((t) => t.readyState === "live");
  };
  const hook = (v: HTMLVideoElement, st: Watch) => {
    const frame = () => {
      st.last = performance.now();
      st.kicks = 0;
      v.requestVideoFrameCallback(frame);
    };
    v.requestVideoFrameCallback(frame);
  };
  const kick = (v: HTMLVideoElement, st: Watch, now: number, reason: string, fresh: boolean) => {
    st.kicks++;
    st.lastKick = now;
    console.log(`LootDen: the stream picture ${reason}, getting it back (try ${st.kicks})`);
    if (fresh) {
      // A fresh decoder: the same stream handed to the element again. Only after the graphics
      // process restarted: a still picture sends no new frames, and handing the stream over then
      // would blank it until the picture changes.
      const src = v.srcObject;
      v.srcObject = null;
      v.srcObject = src;
    }
    if (v.paused) v.play().catch(() => {});
    repaint();
  };
  const videos = () => Array.prototype.slice.call(document.querySelectorAll("video")) as HTMLVideoElement[];
  setInterval(() => {
    const now = performance.now();
    for (const v of videos()) {
      if (!v.isConnected || !live(v)) continue;
      let st = watched.get(v);
      if (!st) {
        st = { last: now, kicks: 0, lastKick: Number.NEGATIVE_INFINITY };
        watched.set(v, st);
        hook(v, st);
        continue;
      }
      // Tried a few times with nothing: keep trying, less often.
      const gap = st.kicks < 3 ? 4000 : 15000;
      if (now - st.last > STALL_MS && now - st.lastKick > gap) kick(v, st, now, "stopped", false);
    }
  }, 1000);
  // For LootDen to call when the graphics process restarted: start every stream's decoder afresh.
  g.__lootdenVideoKick = () => {
    const now = performance.now();
    for (const v of videos()) {
      const st = watched.get(v);
      if (!st || !live(v)) continue;
      kick(v, st, now, "lost its graphics process", true);
    }
  };
}

/** The watchdog as a script for a page in the built-in browser; it asks the browser to redraw through the stream menu's asks. */
export const videoWatchScript = `(${videoWatchdog.toString()})(window, () => { (window.__lootdenStreamAsks = window.__lootdenStreamAsks || []).push("repaint"); })`;

/** Starts every watched stream's decoder afresh (after the graphics process restarted). */
export const videoKickScript = `window.__lootdenVideoKick && window.__lootdenVideoKick()`;
