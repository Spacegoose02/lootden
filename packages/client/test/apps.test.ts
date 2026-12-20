import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appNameFor, appPictureMime, appPictureName, cleanAppPictures, cleanCustomApps, customAppCommand, findLaunchers, newCustomApp, XBOX_APP_ID, type LauncherProbe } from "../src/apps.js";

const probe = (files: string[], extra: Partial<LauncherProbe> = {}): LauncherProbe => {
  const set = new Set(files.map((f) => f.toLowerCase()));
  return { platform: "win32", env: { ProgramFiles: "C:\\Program Files", "ProgramFiles(x86)": "C:\\Program Files (x86)", LOCALAPPDATA: "C:\\Users\\kid\\AppData\\Local" }, home: "C:\\Users\\kid", uninstall: [], exists: async (p) => set.has(p.toLowerCase()), ...extra };
};

describe("game launchers on this PC", () => {
  it("finds only the launchers that are installed", async () => {
    const found = await findLaunchers(probe(["C:\\Program Files (x86)\\Steam\\steam.exe", "C:\\Program Files (x86)\\GOG Galaxy\\GalaxyClient.exe"]));
    assert.deepEqual(found.map((l) => l.id), ["steam", "gog"]);
    assert.deepEqual(found[0]!.command, { cmd: "C:\\Program Files (x86)\\Steam\\steam.exe", args: [] });
  });

  it("follows Windows' list of installed programs to a launcher on another drive", async () => {
    const found = await findLaunchers(
      probe(["D:\\Launchers\\Epic\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe", "E:\\Games\\EA\\EADesktop.exe"], {
        uninstall: [
          { DisplayName: "Epic Games Launcher", InstallLocation: "D:\\Launchers\\Epic\\" },
          { DisplayName: "EA app", DisplayIcon: '"E:\\Games\\EA\\EADesktop.exe",0' },
          { DisplayName: "Some Office Suite", InstallLocation: "C:\\Office" },
        ],
      }),
    );
    assert.deepEqual(found.map((l) => [l.id, l.exe]), [
      ["epic", "D:\\Launchers\\Epic\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe"],
      ["ea", "E:\\Games\\EA\\EADesktop.exe"],
    ]);
  });

  it("starts the Xbox app through Windows, as it's a Store app", async () => {
    const [xbox] = await findLaunchers(probe(["C:\\Users\\kid\\AppData\\Local\\Packages\\Microsoft.GamingApp_8wekyb3d8bbwe"]));
    assert.equal(xbox!.id, "xbox");
    assert.equal(xbox!.exe, null);
    assert.deepEqual(xbox!.command, { cmd: "explorer.exe", args: [XBOX_APP_ID] });
  });

  it("finds the Riot Client from its installs file", async () => {
    const [riot] = await findLaunchers(probe(["D:\\Riot Games\\Riot Client\\RiotClientServices.exe"], { riotInstalls: JSON.stringify({ rc_default: "D:\\Riot Games\\Riot Client\\RiotClientServices.exe" }) }));
    assert.equal(riot!.exe, "D:\\Riot Games\\Riot Client\\RiotClientServices.exe");
  });

  it("on Linux, finds programs on the PATH and Flatpaks", async () => {
    const found = await findLaunchers({
      platform: "linux",
      env: { PATH: "/usr/bin:/bin" },
      home: "/home/deck",
      uninstall: [],
      exists: async (p) => ["/usr/bin/steam", "/home/deck/.local/share/flatpak/app/com.heroicgameslauncher.hgl"].includes(p),
    });
    assert.deepEqual(found.map((l) => [l.id, l.command]), [
      ["steam", { cmd: "/usr/bin/steam", args: [] }],
      ["heroic", { cmd: "flatpak", args: ["run", "com.heroicgameslauncher.hgl"] }],
    ]);
  });
});

describe("apps added by hand", () => {
  it("names an app after its file", () => {
    assert.equal(appNameFor("C:\\Users\\me\\AppData\\Local\\AnthropicClaude\\Claude.exe"), "Claude");
    assert.equal(appNameFor("/home/me/Apps/Discord.AppImage"), "Discord");
    assert.equal(newCustomApp("C:\\Tools\\obs64.exe", "  OBS  ").name, "OBS");
  });

  it("runs programs directly and opens shortcuts the way Windows would", () => {
    assert.deepEqual(customAppCommand({ id: "a", name: "Claude", path: "C:\\Claude\\Claude.exe" }, "win32"), { cmd: "C:\\Claude\\Claude.exe", args: [] });
    assert.equal(customAppCommand({ id: "b", name: "Discord", path: "C:\\Users\\me\\Desktop\\Discord.lnk" }, "win32"), null);
  });

  it("keeps only well-formed apps from the settings file", () => {
    const apps = cleanCustomApps([{ id: "a", name: "Claude", path: "C:\\Claude.exe" }, { id: "a", name: "Again", path: "C:\\x.exe" }, { id: "b" }, "junk", { id: "c", path: "C:\\Spotify.exe" }]);
    assert.deepEqual(apps, [{ id: "a", name: "Claude", path: "C:\\Claude.exe" }, { id: "c", name: "Spotify", path: "C:\\Spotify.exe" }]);
  });
});

describe("pictures picked for apps", () => {
  it("takes common image files only", () => {
    assert.equal(appPictureMime("C:\\Pics\\Claude.PNG"), "image/png");
    assert.equal(appPictureMime("/home/me/discord.jpeg"), "image/jpeg");
    assert.equal(appPictureMime("C:\\Tools\\obs64.exe"), null);
    assert.equal(appPictureMime("logo.svg"), null);
    assert.match(appPictureName("C:\\Pics\\Banner.WebP"), /^[0-9a-f]{16}\.webp$/);
  });

  it("keeps only plain picture names from the settings file", () => {
    const pictures = cleanAppPictures({ a: "0123abcd.png", "launcher:steam": "ffee.jpg", b: "..\\..\\secrets.png", c: "/etc/passwd", d: "notes.txt", e: 5 });
    assert.deepEqual(pictures, { a: "0123abcd.png", "launcher:steam": "ffee.jpg" });
    assert.deepEqual(cleanAppPictures(["x.png"]), {});
    assert.deepEqual(cleanAppPictures(undefined), {});
  });
});
