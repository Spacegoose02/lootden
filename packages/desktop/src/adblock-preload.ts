// The ad blocker's page script (see adblock.ts): asks LootDen which ad boxes to hide on this
// page, and watches for new ones. It runs in its own isolated world and can only make those
// two calls; where the blocker is off they come back empty.
import "@ghostery/adblocker-electron-preload";
