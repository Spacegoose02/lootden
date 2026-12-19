import { contextBridge, ipcRenderer } from "electron";

// The built-in browser's toolbar and start page (setup/browser.html). Pages opened in the
// browser only get the ad blocker's (adblock-preload.ts).
const call =
  (name: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(`gm:browser:${name}`, ...args);

contextBridge.exposeInMainWorld("lootdenBrowser", {
  state: call("state"),
  layout: call("layout"),
  navigate: call("navigate"),
  back: call("back"),
  forward: call("forward"),
  reload: call("reload"),
  stop: call("stop"),
  home: call("home"),
  newTab: call("newTab"),
  closeTab: call("closeTab"),
  selectTab: call("selectTab"),
  stepTab: call("stepTab"),
  open: call("open"),
  bookmarks: call("bookmarks"),
  resetBookmarks: call("resetBookmarks"),
  toggleBookmark: call("toggleBookmark"),
  search: call("search"),
  adblock: call("adblock"),
  adblockSite: call("adblockSite"),
  launch: call("launch"),
  close: call("close"),
  fullscreen: call("fullscreen"),
  streamFit: call("streamFit"),
  bandit: call("bandit"),
  focusPage: call("focusPage"),
  focusShell: call("focusShell"),
  pointer: call("pointer"),
  click: call("click"),
  scroll: call("scroll"),
  key: call("key"),
  sendDownload: call("sendDownload"),
  sendPage: call("sendPage"),
  dismissOffer: call("dismissOffer"),
  openDownloads: call("openDownloads"),
  library: call("library"),
  onState: (cb: (s: unknown) => void) => ipcRenderer.on("gm:browser:state", (_e, s) => cb(s)),
  onOffer: (cb: () => void) => ipcRenderer.on("gm:browser:offer", () => cb()),
  onFocusAddress: (cb: () => void) => ipcRenderer.on("gm:browser:focusAddress", () => cb()),
});
