<p align="center"><img src="brand/logo.png" width="112" alt=""></p>

# LootDen

A self-hosted library for the DRM-free PC games you own. The server runs in Docker
(I use it on Unraid), catalogues a games folder and serves a web UI. The desktop app
installs games from it on any PC in the house.

<p align="center"><img src="docs/screenshots/home.png" alt="LootDen's Home page with a featured game, game of the day and recently added games"></p>

## Highlights

- **Your games folder, catalogued**: one folder or archive per game, with covers and details from
  IGDB, Steam, PCGamingWiki and more. Installers, updates, DLC and mods are handled too.
- **Install on any PC**: the Windows and Linux desktop app downloads, unpacks, plays and tracks
  play time, and can copy a game from another PC in the house instead of the server.
- **Handhelds and TVs**: controller navigation everywhere, a handheld mode for the ROG Ally and
  Steam Deck, an Android app for the Retroid Pocket and similar, and streaming with Sunshine and
  Moonlight or from your own Xbox.
- **Emulation**: console games in their own section, set up for RetroArch and standalone
  emulators, with many systems playable right in the browser.
- **Built for a family**: kid profiles, play time limits, Send to PC, game night picks, a family
  wall for screenshots and game requests.
- **Saves and stats**: save backups that follow you between PCs, achievements and play history.
- **Bandit**, an optional AI helper for tips and "what should we play?" (bring your own API key).
- **50 themes**, gamepad support and an installable web app for phones.

The full list is in [docs/FEATURES.md](docs/FEATURES.md).

## Screenshots

| | |
| --- | --- |
| ![Library grid with filters](docs/screenshots/library.png) | ![Library cover wall](docs/screenshots/cover-wall.png) |
| **Library**: grid, compact, cover wall and list views with filters | **Cover wall**: the whole library at a glance |
| ![A game's page with Install on this PC](docs/screenshots/game.png) | ![Settings, Library section](docs/screenshots/settings.png) |
| **Game page**: install, favourite, shelve and check for updates | **Settings**: games folder, metadata and profiles |
| ![Four themes: Wavelength, Laser Grid, Nuclear and Daylight](docs/screenshots/themes.png) | ![LootDen on a phone](docs/screenshots/phone.png) |
| **Themes**: Wavelength, Laser Grid, Nuclear and Daylight, four of 50 | **On a phone**: Home and a game page |

The screenshots use a demo library of made-up games with placeholder covers.

## Quick start

1. Run the server with Docker Compose:

   ```sh
   git clone https://github.com/Spacegoose02/lootden.git && cd lootden
   cp .env.example .env    # set GAMES_PATH to your games folder and APPDATA_PATH
   docker compose up -d
   ```

2. Open `http://<server>:8080`, create the admin account and sign in.

   <img src="docs/screenshots/sign-in.png" width="320" alt="LootDen's sign-in page">

3. Add metadata keys under Settings, Sign-in & services if you want (Steam, PCGamingWiki and
   LaunchBox work without one).
4. On each PC, open **Get the app** in the web UI, install the desktop app, enter the server's
   address and press **Install** on a game.

The sections below cover Unraid, `docker run`, the desktop and Android apps in more detail.
Something not working? See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## Documentation

| | |
| --- | --- |
| [docs/FEATURES.md](docs/FEATURES.md) | Everything LootDen does, grouped by area |
| [docs/LIBRARY.md](docs/LIBRARY.md) | Laying out the games folder: installers, updates, DLC, console and Android games |
| [docs/CONFIGURATION.md](docs/CONFIGURATION.md) | Environment variables and settings in the web UI |
| [docs/REVERSE_PROXY.md](docs/REVERSE_PROXY.md) | HTTPS with Caddy, nginx, Nginx Proxy Manager or a Cloudflare Tunnel |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common problems with the server, desktop app and Android app |
| [playnite/README.md](playnite/README.md) | The Playnite plugin |
| [xbox-home/README.md](xbox-home/README.md) | Making LootDen the home app in Windows' Xbox mode |

## Running the server

### Docker Compose

```sh
git clone https://github.com/Spacegoose02/lootden.git
cd lootden
cp .env.example .env    # set GAMES_PATH and APPDATA_PATH
docker compose up -d    # add --build to build the image from source
```

Open `http://<server>:8080` (or whatever `HOST_PORT` is). The first visit asks you to create
the admin account, unless you set `LOOTDEN_ADMIN_USERNAME` and `LOOTDEN_ADMIN_PASSWORD`.

`.env` values used by the compose file:

| Variable | Default | |
| --- | --- | --- |
| `GAMES_PATH` | `/mnt/user/games` | Mounted at `/games` |
| `APPDATA_PATH` | `/mnt/user/appdata/lootden` | Mounted at `/data` (database, covers, saves, app builds) |
| `DOWNLOADS_PATH` | `/mnt/user/downloads` | Mounted at `/downloads`, only needed for the download tools |
| `HOST_PORT` | `8080` | Port on the host |
| `PUID`, `PGID` | `99`, `100` | User the server runs as |

### docker run

```sh
docker run -d --name lootden -p 8080:8080 \
  -v /mnt/user/appdata/lootden:/data \
  -v /mnt/user/games:/games \
  ghcr.io/spacegoose02/lootden:latest
```

The image is published for `linux/amd64` and `linux/arm64`, so the same tag runs on x86 servers,
ARM Synology NAS models and a Raspberry Pi 4 or 5 with a 64-bit OS. Docker picks the right one.
32-bit ARM (`armv7`) isn't built.

### Unraid

Docker tab, Add Container:

| Field | Value |
| --- | --- |
| Repository | `ghcr.io/spacegoose02/lootden:latest` |
| Network | Bridge |
| WebUI | `http://[IP]:[PORT:8080]/` |
| Port | container `8080`, host any free port |
| Path | container `/data`, host `/mnt/user/appdata/lootden` |
| Path | container `/games`, host your PC games share |
| Path (optional) | container `/downloads`, host the share your download clients finish into |

The container starts as root, sets the owner of `/data` to `PUID:PGID` (99:100,
nobody:users) and then runs as that user. If you add `--user 99:100` under Extra
Parameters, it skips that step, so run `chown -R 99:100 /mnt/user/appdata/lootden` first.

Leave `/games` writable if you use the download tools, since imports are written there.

Compose Manager works too: copy the repo to the server, create `.env` as above and point a
stack at the folder.

### Games folder

Each entry directly inside `/games` is one game:

```
/games/
  Stardew Valley/                 a folder: everything in it is the game
  Hades.zip                       a single archive
  Celeste/setup_celeste.exe ...   an installer, set up once from the desktop app
  Updates/                        patches, shown on the Updates page
  DLC/
  Emulation/snes/Super Mario World (USA).sfc
```

If your share is split by platform (`roms/pc`, `roms/snes`), point `/games` at the PC
folder, otherwise each platform folder shows up as one game. More detail on installers,
updates, DLC and console folders is in [docs/LIBRARY.md](docs/LIBRARY.md).

### Settings

Metadata keys, sign-in, download clients, release sources and alerts are set in the web
UI under Settings. Environment variables can preset most of them; the full list is in
[docs/CONFIGURATION.md](docs/CONFIGURATION.md).

Keep it on your LAN, or put it behind a reverse proxy with HTTPS and sign-in. Don't
forward the port straight to the internet. [docs/REVERSE_PROXY.md](docs/REVERSE_PROXY.md) has
examples for Caddy, nginx and Nginx Proxy Manager.

### Upgrading

Back up the appdata folder, then pull the new image and recreate the container
(`docker compose pull && docker compose up -d`, or Apply update on Unraid). Database
changes run on start and there is no downgrade, so keep the backup until you're happy.

Older installs from when this was called Game Manager keep working: an existing
`game-manager.db` is still used and `GM_` variables are still read (`LOOTDEN_` wins if
both are set).

## Desktop app

1. In the web UI, open **Get the app** and download the build for your system. If the page
   is empty, an admin presses **Get latest release** under Settings, News & apps (or
   uploads builds, or copies them into `<appdata>/clients`).
2. Start it, enter the server address (e.g. `http://192.168.1.10:8080`) and sign in.
3. Open a game, pick a drive and press **Install**.

| File | |
| --- | --- |
| `LootDen-Setup-<version>.exe` | Windows installer |
| `LootDen-<version>-portable.exe` | Windows, no install |
| `LootDen-<version>-linux-*.AppImage`, `.deb` | Linux |

The builds aren't code-signed, so Windows SmartScreen will warn (More info, Run anyway).
zip and 7z work out of the box; RAR needs a full 7-Zip installed (`7zz` or `p7zip-full`
on Linux). The `.deb` doesn't update itself; the other builds do.

On a handheld (ROG Ally, Steam Deck, Legion Go) the app switches to **Handheld mode**: full
screen, larger text and buttons, and it opens in front when started with the computer. Change
it under Profile, This computer. A controller moves a selection box around the app: A selects, B goes back, Y jumps between
the filters and the games, the bumpers (LB, RB) switch between the top menu's sections, the
triggers (LT, RT) switch tabs such as Library's Installed and All games, and on a menu such as Genre or Sort, A starts changing it with the
d-pad and A or B finishes; on the
ROG Ally set Armoury Crate's Control Mode to Gamepad, as Auto treats LootDen as a desktop app
and turns the controller into a mouse.

With a controller, A on a text box opens LootDen's own on-screen keyboard (X deletes, Y adds a
space, LT and RT move the cursor, Menu finishes). Menu (Start) on a game opens its options (play,
install, favourite, hide), View (Select) opens a quick menu from anywhere, L3 jumps to a letter in
a list of games and R3 goes back to the top. The hints along the bottom follow what's selected
and show PlayStation or Nintendo buttons when that's the controller in use. Right-clicking a game
opens the same options with a mouse, and downloads show their progress on the taskbar button.
Each of these, plus rumble and menu sounds, is switched under Settings, You, Controller &
handheld. Settings' You tab (theme, controller, this PC) is the only one people who aren't admins
see; the Library, Downloads, Family and Server tabs are admin only.

The top menu has six sections (Home, Library, Discover, Family, Downloads for admins, Settings),
so LB and RB go round them quickly and come back to the page you last had open in each. A
section's pages (Library: Games, Emulation, Updates) are a row of links under the top bar. A
game's page opens with Play or Install selected when you're using a controller, and its panels
are in tabs (Overview, Updates & mods, Saves & files, Admin) that LT and RT switch.

**In-game menu** (desktop app): hold View + Menu while a game runs (or press the Xbox button, if
you pick that under Settings, You, Controller & handheld) and LootDen comes up over the game. From
there you can go back to the game, pause it, ask Bandit about it, open the built-in browser for a
guide, put a screenshot on the family wall or close the game. The app reads the controller
through XInput on Windows and `/dev/input/js*` on Linux, and only while something is being
played. It works over borderless and windowed games. Windows won't put a window over a game in
exclusive full screen, so switch that game to borderless. On a handheld or laptop the top bar
shows the battery beside the clock.

## Android handhelds

The Android app is for the Retroid Pocket, AYN Odin, Anbernic and other Android handhelds (it
works on phones and tablets too). Download `LootDen-<version>.apk` from Get the app, open it and
allow installs from your browser when Android asks, then enter the server's address. It's the
same web UI, full screen and in landscape, with the controller navigation described above.

- **Console games** install to `ROMs/<system>/<game>` on internal storage or an SD card (the app
  asks for All files access the first time, so emulators can open what it downloads) and play
  in the emulator picked under Settings, You, This handheld. LootDen picks the best one
  installed: DuckStation for PS1, ARMSX2 or NetherSX2/AetherSX2 for PS2, ARMSX3 for PS3, Eden or Citron for Switch, PPSSPP,
  Dolphin, melonDS, Flycast or Redream, and RetroArch for everything else (download each core once
  in RetroArch's Online Updater). With none installed, Android asks which app to open the game with.
- **PS3** plays in ARMSX3 (Google Play's or GitHub's build). Install the PS3 firmware in ARMSX3 once.
  Disc images (ISO) open in either build; folder games (`PS3_GAME/USRDIR/EBOOT.BIN`) need ARMSX3's
  All files access, which the GitHub build has. A PKG game goes to ARMSX3's own package installer
  on its first Play (with any `.rap`/`.edat` licences beside it), and later Plays start it by title id.
  `.rap` licences an admin uploaded on the game's page come down with the game and go to ARMSX3's
  installer the same way, for disc and folder games too (ARMSX3 asks once; Play again to start).
- **Saves**: RetroArch battery saves go up to the server when you come back to LootDen and come
  down before the next game, shared with the desktop app and the browser player. Standalone
  emulators keep their saves in their own folders, which Android doesn't let other apps read.
- **Play time** runs from starting a game until you're back in LootDen, and the handheld shows
  on Now Playing, the PCs page and the family board. A parent's message pops up on screen.
- **Send to…** on a console game's page sends it to the handheld like Send to PC.
- **PC games** can't run on Android: they stream. With Sunshine on the gaming PC (Settings,
  You, This computer there) and Moonlight on the handheld, 📺 Stream on a PC game's page wakes
  the PC if it's off and opens Moonlight.
- **Web browser**: Browser in the menu opens the desktop app's built-in browser, with tabs,
  bookmarks, the controller pointer and the same browser rules (kid-safe mode, blocked sites).
  Links from news and game pages open there too, or in Android's browser if you pick that under
  Settings. Magnet, torrent and NZB links go to the server's downloads, like on the desktop.
- The app updates itself from Get the app, like the desktop app.

Without the app, LootDen in Chrome on Android still browses the library, plays the browser
emulators, and switches to the bigger handheld layout when a controller is used in landscape.
Install on this handheld on a console game's page opens the app when it's there.

The release workflow signs the APK with the key in the `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` repository secrets.
Make one once and keep it: an APK signed with another key can't update the installed app.

```sh
keytool -genkeypair -v -keystore lootden.jks -alias lootden -keyalg RSA -keysize 4096 -validity 36500
base64 -w0 lootden.jks   # the ANDROID_KEYSTORE_BASE64 secret
```

To build it yourself: Android Studio, or `./gradlew assembleDebug` in `packages/android` with
the Android SDK and Java 17.

## Command-line client

Download `lootden-cli-win-x64.zip` or `lootden-cli-linux-x64.tar.gz` from Get the app.

```sh
lootden login <username> --server http://192.168.1.10:8080
lootden list zelda
lootden install "Stardew Valley" --dest D:\Games
lootden play "Stardew Valley"
lootden installed
lootden uninstall "Stardew Valley"
lootden updates
lootden help
```

`LOOTDEN_SERVER`, `LOOTDEN_TOKEN`, `LOOTDEN_INSTALL_DIR` and `LOOTDEN_7Z` override the
config file (`lootden config path` shows where it is).

Add `--json` to `whoami`, `list`, `info`, `installed`, `drives`, `emulators`, `saves`, `updates`,
`stats` or `rescan` for JSON instead of text, for scripts and AI agents
(`lootden list zelda --json`).

## AI apps (MCP)

LootDen is an MCP server at `http://<server>:8080/api/mcp`, so an AI app can search the
library, look at a game, see which PCs are on and send a game to a PC, as you and with your
permissions (a kid's token only sees kid-safe games). Make a token in Profile, API tokens, then,
for Claude Code:

```sh
claude mcp add --transport http lootden http://192.168.1.10:8080/api/mcp --header "Authorization: Bearer gmt_..."
```

Other MCP apps take the same address and header. The tools are `search_library`,
`game_details`, `household_status`, `send_to_pc` and `wake_pc`.

## Playnite

See [playnite/README.md](playnite/README.md).

## Development

Needs Node 22.

```sh
npm install
npm test                 # builds everything and runs the tests

# server on :8080, using local folders
LOOTDEN_GAMES_DIR=./dev/games LOOTDEN_DATA_DIR=./dev/data npm run dev:server

# web UI on :5173 with hot reload, proxying /api to :8080
npm run dev:web

# desktop app
npm run build
npm start -w @lootden/desktop
npm run dist:win -w @lootden/desktop     # or dist:linux, output in packages/desktop/release

# Docker image, started the way Unraid starts it
docker build -t lootden . && sh scripts/docker-smoke.sh lootden
```

On Windows PowerShell set the variables with `$env:LOOTDEN_GAMES_DIR = "..."` first.

| Folder | |
| --- | --- |
| `packages/shared` | Types and helpers used by everything |
| `packages/server` | Fastify API, SQLite, scanner, metadata, sign-in, download tools |
| `packages/web` | React web UI, also what the desktop app shows |
| `packages/client` | Install engine and the `lootden` CLI |
| `packages/desktop` | Electron app |
| `packages/android` | Android app (Kotlin): the web UI plus installs and emulators |
| `playnite/LootDenLibrary` | Playnite plugin (C#) |
| `brand` | Replacement logos, see [brand/README.md](brand/README.md) |

New release sources go in `packages/server/src/sources/adapters/`, see
[the sources README](packages/server/src/sources/README.md).

To release, bump the version in every `package.json`, `package-lock.json` and
`packages/server/src/app.ts`, then push a `v*` tag. GitHub Actions publishes the image to
`ghcr.io/spacegoose02/lootden` for amd64 and arm64 and attaches the desktop apps, Android app, CLI and Playnite
plugin to a GitHub release.

## Notes

Only add games you own or have the right to use. LootDen doesn't include any game source;
the download tools only talk to indexers and clients you set up yourself.

LootDen is released under the [MIT licence](LICENSE).
