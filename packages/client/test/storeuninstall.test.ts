import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LocalStoreGame } from "@lootden/shared";
import { splitCommand, storeUninstallPlan, uninstallerFor } from "../src/stores/uninstall.js";

const game = (addon: string, externalId: string, installDir: string, extra: Partial<LocalStoreGame> = {}): LocalStoreGame => ({ addon, externalId, title: "A game", installDir, ...extra });

const keys = new Map<string, Record<string, string>>([
  ["HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\1207658924_is1", { DisplayName: "Hades", InstallLocation: "C:\\GOG Games\\Hades\\", UninstallString: '"C:\\GOG Games\\Hades\\unins000.exe"' }],
  ["HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{GUID}", { DisplayName: "Some EA game", InstallLocation: '"D:\\EA Games\\Game"', UninstallString: "MsiExec.exe /X{1234-ABCD}" }],
  ["HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AmazonGames/Foo", { DisplayName: "Foo", InstallLocation: "C:\\Amazon Games\\Library\\Foo", UninstallString: '"C:\\Users\\me\\AppData\\Local\\Amazon Games\\App\\Amazon Game Remover.exe" -m Game -p amzn1.adg.product.abc' }],
]);

describe("store game uninstall", () => {
  it("splits Windows uninstall commands into program and arguments", () => {
    assert.deepEqual(splitCommand('"C:\\GOG Games\\Hades\\unins000.exe" /SILENT'), { exe: "C:\\GOG Games\\Hades\\unins000.exe", args: "/SILENT" });
    assert.deepEqual(splitCommand("MsiExec.exe /X{1234-ABCD}"), { exe: "MsiExec.exe", args: "/X{1234-ABCD}" });
    assert.deepEqual(splitCommand("C:\\Program Files\\Game\\uninstall.exe --uid=foo"), { exe: "C:\\Program Files\\Game\\uninstall.exe", args: "--uid=foo" });
    assert.equal(splitCommand("  "), null);
  });

  it("finds the uninstaller registered for an install folder, ignoring case, quotes and trailing slashes", () => {
    assert.deepEqual(uninstallerFor("c:\\gog games\\HADES", keys), { exe: "C:\\GOG Games\\Hades\\unins000.exe", args: "" });
    assert.deepEqual(uninstallerFor("D:\\EA Games\\Game\\", keys), { exe: "MsiExec.exe", args: "/X{1234-ABCD}" });
    assert.equal(uninstallerFor("C:\\GOG Games", keys), null);
    assert.equal(uninstallerFor("", keys), null);
  });

  it("hands Steam and Ubisoft games to their launcher's uninstall link", () => {
    assert.deepEqual(storeUninstallPlan(game("steam", "620", "C:\\Steam\\steamapps\\common\\Portal 2"), keys, "win32"), { kind: "link", url: "steam://uninstall/620", how: "Steam will ask you to confirm, then removes it." });
    assert.equal(storeUninstallPlan(game("steam", "620", "/home/me/.steam/steam/steamapps/common/Portal 2"), keys, "linux")?.kind, "link");
    assert.deepEqual(storeUninstallPlan(game("ubisoft", "5595", "C:\\Ubisoft\\Far Cry 6"), keys, "win32")?.kind === "link" && storeUninstallPlan(game("ubisoft", "5595", "C:\\Ubisoft\\Far Cry 6"), keys, "win32"), { kind: "link", url: "uplay://uninstall/5595", how: "Ubisoft Connect will ask you to confirm, then removes it." });
    // Ids that aren't the store's own shape never make a link.
    assert.equal(storeUninstallPlan(game("steam", "620/../x", "C:\\x"), new Map(), "win32"), null);
  });

  it("opens Epic's library, or Heroic for games Heroic installed", () => {
    assert.equal((storeUninstallPlan(game("epic", "Fortnite", "C:\\Epic\\Fortnite"), new Map(), "win32") as { url: string }).url, "com.epicgames.launcher://store/library");
    assert.equal((storeUninstallPlan(game("epic", "Fortnite", "/games/Fortnite", { launchUrl: "heroic://launch?appName=Fortnite&runner=legendary" }), new Map(), "linux") as { url: string }).url, "heroic://");
  });

  it("removes Xbox app games through Windows", () => {
    assert.deepEqual(storeUninstallPlan(game("xbox", "1234", "C:\\XboxGames\\Forza"), keys, "win32")?.kind, "package");
    assert.equal(storeUninstallPlan(game("xbox", "1234", "C:\\XboxGames\\Forza"), keys, "linux"), null);
  });

  it("runs the uninstaller other launchers' games registered with Windows", () => {
    const gog = storeUninstallPlan(game("gog", "1207658924", "C:\\GOG Games\\Hades", { store: "GOG" }), keys, "win32");
    assert.equal(gog?.kind, "program");
    assert.equal((gog as { exe: string }).exe, "C:\\GOG Games\\Hades\\unins000.exe");
    const amazon = storeUninstallPlan(game("amazon", "amzn1.adg.product.abc", "C:\\Amazon Games\\Library\\Foo"), keys, "win32") as { exe: string; args: string };
    assert.match(amazon.exe, /Amazon Game Remover\.exe$/);
    assert.equal(amazon.args, "-m Game -p amzn1.adg.product.abc");
    assert.equal(storeUninstallPlan(game("riot", "valorant", "C:\\Riot Games\\VALORANT"), keys, "win32"), null);
  });
});
