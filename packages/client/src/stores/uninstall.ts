import path from "node:path";
import type { LocalStoreGame } from "@lootden/shared";
import { uninstallKeys } from "./launchers.js";

/**
 * How a game another launcher installed comes off this PC. LootDen never deletes those folders
 * itself: the launcher (or Windows) keeps its own records, so it's handed the job instead.
 */
export type StoreUninstall =
  /** A launcher link that opens the launcher's own uninstall (Steam, Ubisoft) or its library (Epic). */
  | { kind: "link"; url: string; how: string }
  /** An Xbox app game: Windows removes its package, as Settings' Installed apps does. */
  | { kind: "package"; installDir: string; how: string }
  /** The uninstaller the game registered with Windows (GOG, EA, Amazon, Battle.net, Riot...). */
  | { kind: "program"; exe: string; args: string; how: string };

const norm = (p: string) => path.win32.normalize(p.replace(/^"|"$/g, "").trim()).replace(/[\\/]+$/, "").toLowerCase();

/** Splits an UninstallString into the program and its arguments ("C:\x\unins000.exe" /SILENT, MsiExec.exe /X{...}). */
export function splitCommand(cmd: string): { exe: string; args: string } | null {
  const s = cmd.trim();
  const quoted = /^"([^"]+)"\s*(.*)$/.exec(s);
  if (quoted) return { exe: quoted[1]!, args: quoted[2]!.trim() };
  const bare = /^(.+?\.exe)(?:\s+(.*))?$/i.exec(s);
  if (bare) return { exe: bare[1]!, args: (bare[2] ?? "").trim() };
  return s && !/\s/.test(s) ? { exe: s, args: "" } : null;
}

/** The uninstaller Windows lists for a game installed in this folder, if any. */
export function uninstallerFor(installDir: string, keys: Map<string, Record<string, string>>): { exe: string; args: string } | null {
  const want = norm(installDir);
  if (!want) return null;
  for (const v of keys.values()) {
    if (!v.InstallLocation || norm(v.InstallLocation) !== want) continue;
    const cmd = v.QuietUninstallString && !v.UninstallString ? v.QuietUninstallString : v.UninstallString;
    const split = cmd ? splitCommand(cmd) : null;
    if (split) return split;
  }
  return null;
}

/**
 * Works out how to uninstall a store game on this PC: the launcher's own way where it has one,
 * otherwise the uninstaller the game registered with Windows. Null when there's no way to do it
 * from here (then it's uninstalled from its launcher by hand).
 */
export function storeUninstallPlan(g: LocalStoreGame, keys: Map<string, Record<string, string>> = new Map(), platform: NodeJS.Platform = process.platform): StoreUninstall | null {
  const store = g.store ?? g.addon;
  if (g.addon === "steam" && /^\d{1,10}$/.test(g.externalId)) return { kind: "link", url: `steam://uninstall/${g.externalId}`, how: "Steam will ask you to confirm, then removes it." };
  if (g.addon === "ubisoft" && /^\d{1,10}$/.test(g.externalId)) return { kind: "link", url: `uplay://uninstall/${g.externalId}`, how: "Ubisoft Connect will ask you to confirm, then removes it." };
  if (g.addon === "epic" && g.launchUrl?.startsWith("heroic://")) return { kind: "link", url: "heroic://", how: "Heroic opens: pick the game there and choose Uninstall." };
  if (g.addon === "xbox" && platform === "win32" && g.installDir) return { kind: "package", installDir: g.installDir, how: "Windows removes the game, as Settings' Installed apps does. Its cloud saves stay with your Xbox account." };
  if (platform !== "win32") return null;
  const program = uninstallerFor(g.installDir, keys);
  if (program) return { kind: "program", ...program, how: `${store}'s uninstaller opens and may ask Windows for permission.` };
  // Epic has no uninstall link: its library opens, where the game's ... menu has Uninstall.
  if (g.addon === "epic") return { kind: "link", url: "com.epicgames.launcher://store/library", how: "The Epic Games Launcher opens on your library: pick the game's ... menu and choose Uninstall." };
  return null;
}

/** storeUninstallPlan with the uninstallers Windows lists, read on this PC. */
export async function planStoreUninstall(g: LocalStoreGame): Promise<StoreUninstall | null> {
  const needsKeys = process.platform === "win32" && !["steam", "ubisoft", "xbox"].includes(g.addon);
  return storeUninstallPlan(g, needsKeys ? await uninstallKeys() : new Map());
}

/**
 * The PowerShell that removes the Xbox app package installed in $env:LOOTDEN_DIR (the folder is
 * passed in the environment, never pasted into the script). Exits 3 when no package lives there.
 */
export const REMOVE_PACKAGE_PS = [
  "$ErrorActionPreference = 'Stop'",
  "$d = $env:LOOTDEN_DIR.TrimEnd('\\')",
  "$p = Get-AppxPackage | Where-Object { $_.InstallLocation -and ($_.InstallLocation.TrimEnd('\\') -ieq $d -or $_.InstallLocation.StartsWith($d + '\\', [StringComparison]::OrdinalIgnoreCase)) } | Select-Object -First 1",
  "if (-not $p) { exit 3 }",
  "Remove-AppxPackage -Package $p.PackageFullName",
].join("; ");

/** The PowerShell that starts $env:LOOTDEN_EXE with $env:LOOTDEN_ARGS, so Windows can ask for admin rights (UAC) when the uninstaller needs them. */
export const START_UNINSTALLER_PS = "if ($env:LOOTDEN_ARGS) { Start-Process -FilePath $env:LOOTDEN_EXE -ArgumentList $env:LOOTDEN_ARGS } else { Start-Process -FilePath $env:LOOTDEN_EXE }";
