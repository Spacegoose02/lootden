import { lazy, Suspense, type ComponentType } from "react";

/**
 * Panels only a few games show (truck and Stardew mods, the arcade lobby). Their code loads when
 * such a game is opened, which keeps it out of the download every other page waits for.
 */
function later<P extends object>(load: () => Promise<ComponentType<P>>) {
  const Inner = lazy(() => load().then((c) => ({ default: c })));
  return (props: P) => (
    <Suspense fallback={null}>
      <Inner {...props} />
    </Suspense>
  );
}

export const TruckModsPanel = later(() => import("./TruckMods").then((m) => m.TruckModsPanel));
export const TruckModListPanel = later(() => import("./TruckModList").then((m) => m.TruckModListPanel));
export const StardewModsPanel = later(() => import("./StardewMods").then((m) => m.StardewModsPanel));
export const ArcadePanel = later(() => import("./Arcade").then((m) => m.ArcadePanel));
