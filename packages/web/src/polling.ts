import { useEffect, useRef } from "react";

/**
 * Runs `fn` every `ms` while the page is on screen. A hidden tab or a minimised (or tray-hidden)
 * app window stops asking, which saves handheld battery and server work; coming back catches up
 * at once if a turn was missed. The first load is the caller's, as before.
 */
export function usePolling(fn: () => unknown, ms: number, enabled = true): void {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!enabled) return;
    let last = Date.now();
    let timer: number | undefined;
    const run = () => {
      last = Date.now();
      void latest.current();
    };
    const start = () => {
      if (timer === undefined) timer = window.setInterval(run, ms);
    };
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.hidden) return stop();
      if (Date.now() - last >= ms) run();
      start();
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ms, enabled]);
}
