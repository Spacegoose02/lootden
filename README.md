<p align="center"><img src="brand/logo.png" width="112" alt=""></p>

# LootDen

A self-hosted library for the DRM-free PC games you own. The server runs in Docker
(I use it on Unraid), catalogues a games folder and serves a web UI. The desktop app
installs games from it on any PC in the house.

## Features

- Scans and watches a games folder, one folder or archive per game.
- Pulls covers, descriptions, genres, age ratings and controller support from IGDB, RAWG,
  Steam, PCGamingWiki and SteamGridDB, and for console games ScreenScraper, TheGamesDB and
  LaunchBox in a priority order you set. Steam, PCGamingWiki and LaunchBox work without keys.
- Web UI with grid, cover wall and list views, filters, a release calendar, news, videos,
  a Discover page and 50 themes. Works with a gamepad.
- Desktop app for Windows and Linux: download with resume, unpack zip/7z/rar, delete the
  archives, play, track play time, uninstall. Runs in the tray and updates itself from the
  server.
- Android app for handhelds like the Retroid Pocket: installs console games and plays them in
  RetroArch or standalone emulators, RetroArch saves shared with your PCs, and PC games streamed
  from a PC with Moonlight. See [Android handhelds](#android-handhelds).
- **Download queue, speed limit and overnight downloads** (desktop app, Profile, This computer):
  downloads run one at a time (or two or three), can be moved to the top, paused and resumed, and
  share a speed limit. A download window ("only between 23:00 and 07:00") holds them until then
  and stops them when it ends; they resume where they stopped.
- **Copy games between PCs at home**: when another PC in the house has a game installed (at the
  library's version) and was last signed in by an admin or by you, the app copies it from there
  instead of the server: faster on a home network,
  already unpacked, and no load on the server. The server hands out a ticket for that one game, so
  a PC only shares its LootDen games' own files. On by default; switch it off under Profile, This
  computer. Windows asks once to let LootDen through the firewall (port 47631, private networks).
- **Verify files and Repair**: a game's page checks every file against the list made when it was
  installed, and downloads only the missing or damaged ones again. Games that came as archives are
  unpacked to one side and just the broken files copied in, so settings and mods are left alone.
- Windows games on Linux: the app downloads Proton-GE from GitHub (checked against its
  SHA-512) and starts each Windows game through Proton or Wine with its own prefix. Pick a
  build for the PC under Profile, This computer, or one for a single game on its page.
- Add to Steam: puts the PC's LootDen games in Steam as non-Steam games with their covers,
  so they show in Big Picture and the Steam Deck's Game Mode. Steam starts them through
  `lootden://play/<id>`, so play time and limits still count.
- Installers and disc images: Inno Setup installers (most GOG games) are installed on the
  server while a download is imported. Others run once on a PC, then an admin can upload the
  installed folder so everyone else gets a ready-to-play download. The upload goes in 16 MB
  parts, so a reverse proxy or Cloudflare tunnel in front of the server doesn't stop it.
- Admins can delete a game from its page. The files move to `.deleted` in the games folder
  (or are removed for good), and moving them back restores the game with its settings.
- Game requests: anyone can ask for a game, and an admin approves it onto the wanted list.
- Steam Workshop items for PC games, added to the game's mods folder by the desktop app
  (games whose Workshop allows anonymous downloads).
- Time to beat from HowLongToBeat, with IGDB's times as the fallback.
- Updates and DLC are kept on their own page and applied over an installed game with a
  backup, so they can be undone.
- Profiles: local accounts, OIDC or forward-auth sign-in, kid profiles that only see
  kid-safe games, per-profile play time, backlog and journal.
- Save backups to the server when a game closes, restored on another PC.
- Install it as an app: on a phone or PC, Add to Home Screen or Install app in the browser
  menu. Turn on notifications under Profile: admins get the bell's alerts, and everyone hears
  when a game request or an ask for more time is answered (Web Push, no outside service).
- Two-step sign-in: an authenticator app (with recovery codes) or passkeys under Profile.
  Passkeys also sign you in without a password. `lootden login --code 123456` for the CLI; an
  admin can reset someone who lost their phone from Settings, Users.
- Bandit, an AI gaming helper (a raccoon, of course) in the corner of every page: tips and
  hints for the game you're looking at, with kid-safe answers on kid profiles that a parent
  switches on. Bring your own Anthropic API key; admins pick the model and set daily limits
  and a monthly budget, and see what it costs. Bandit knows the library and the PCs, so he can
  answer "what co-op games do we all have installed?", and offer to do things ("install Stardew
  on Timmy's PC", "make a shelf of short games", "switch on the den PC"): a button shows what
  he'll do, and nothing happens until you press it, with your own permissions.
- Emulation: console games in their own section. The desktop app sets up RetroArch,
  DuckStation, PCSX2, RPCS3, xemu and Eden (Switch, with keys and firmware), and many systems also play in the browser. PS2 games
  play in the browser too (experimental, on a fast PC in Chrome or Edge) through
  [TabStationToo](https://github.com/TabStationToo/TabStationToo), PCSX2 compiled to
  WebAssembly (GPL-3.0); admins can switch it off under Emulation, Emulators and BIOS.
- ROM checks: upload No-Intro and Redump DATs under Emulation, Emulators and BIOS, and each
  console game gets a "Verified dump" badge when its files match a known good dump. Zipped
  ROMs are checked from the zip's own CRCs, and iNES and copier headers are skipped like
  No-Intro does. New games are checked after each scan.
- Save states follow you: in the browser player, Save State and Load State use a slot on
  your profile, so a state saved on the laptop loads on the TV. The desktop emulators' save
  states go up with their save backups and come back on the next PC.
- Recomps: native PC versions of console games (Zelda 64: Recompiled, Star Fox 64: Recompiled).
  The desktop app downloads each one from its developer's GitHub releases, checks it against
  GitHub's SHA-256, and plays the ROM from your library with it, with save backups kept apart
  from the emulator's. Releases that ship a `recomplauncher.json` are started the way it says,
  with their settings on the game's page, their setup step run once, and their own messages for
  exit codes. Admins can add more recomps by GitHub link, and the Emulation page shows updates.
  The server downloads each recomp release once and every PC installs it from there. Xbox 360
  games (`Emulation/xbox360/`) play through their recomps, and recomps with a Thunderstore
  community (Zelda 64: Recompiled and others) install mods from the game's page, and from
  GameBanana too (only files that passed its virus scan). On Windows, a recomp can be given a
  look (Sharp, Vivid, Film or CRT): ReShade is downloaded from reshade.me and put beside the game
  only while it runs. Recomps that list verified dumps say whether your disc image matches one.
- Optional download tools for admins: Prowlarr search, qBittorrent, Transmission, Deluge
  and SABnzbd, a download manager for direct file-host links, import clean-up, a wanted
  list, virus scanning and alerts (Apprise).
- **Playing now**: Home shows who is playing what, on which PC, for how long and with how much
  play time left, including Steam, Epic, GOG and other launchers' games the app sees running.
  Grown-ups can send a message to that PC ("Dinner in 5!"), add 15 minutes, or close the game
  after a minute's warning.
- **Send to PC**: on a game's page, pick a PC in the house and its app downloads and installs
  the game by itself, or when that PC next comes on.
- **PCs**: which PCs are on, free space per drive, and Wake-on-LAN to switch one on.
- **Game night**: pick who's playing and get games you can all play together (co-op, kid-safe
  when kids play, installed for most of you first), a "Surprise us" spin (shared to the family chat
  with **Share to chat** once a chat webhook is set), and planned nights with a calendar feed.
- **Family wall**: press Ctrl+Shift+S while playing to share a screenshot with the family (or
  upload one from a phone), with emoji reactions. Kids only see kid-safe games' pictures.
- **Stream to the TV**: with [Sunshine](https://app.lizardbyte.dev/Sunshine/) on the gaming PC,
  LootDen adds its games to Sunshine; a TV PC or laptop with
  [Moonlight](https://moonlight-stream.org) gets a 📺 Stream button on game pages. It picks the
  best PC (on and free first, nobody playing on it) and wakes one that's off with Wake-on-LAN.
- **[Den Duty](https://github.com/Spacegoose02/den-duty) link** (the family chore tracker): Den
  Duty time-outs can lock games (or only Roblox), games can wait until today's chores are done,
  game time bought in Den Duty's rewards shop turns into bonus time here, reaching a family goal
  unlocks a game night, and Den Duty's family wall shows who's playing, the next game night and
  a screenshot slideshow. It works both ways: Den Duty shows each kid's play time today, and a
  game can be "earned" (on its Admin tab), staying locked for a kid until they buy it in Den
  Duty's shop for a few hours or a weekend.
- **Launch options** (desktop app, per PC): extra ways to start a game, such as SMAPI for Stardew
  Valley or a mod launcher that has to wait for GTA V to load first (start, wait so many seconds,
  start the next program), plus scripts and programs to run before a game starts and after it
  closes, for one game or every game. Works for other stores' installed games too.
- **Discord status, launch splash and pause**: show what you're playing on Discord, cover the screen
  with the game's art while it loads (handheld mode or always), and pause a running game with
  Ctrl+Shift+P or the Pause button. Each one is switched on or off under Profile, This computer.
- **Philips Hue Sync while you play** (Windows): LootDen opens the Hue Sync PC app when a game
  starts and closes it when the last game closes, so the lights sync only while you play. Turn on
  Hue Sync's own "Start light sync automatically when Hue Sync opens" and leave it in Game mode.
  Under Profile, This computer.
- **Game achievements** from Steam, Xbox (OpenXBL) and RetroAchievements (for emulated games) on
  each game's page, with rarity, a profile summary and a family "Achievement hunters" board.
- **Play history**: every session per game (when, which PC, how long), and charts of play time per
  day, weekday, hour, genre and PC on Library, Stats. Ratings and statuses (now with Completed
  100%) work for other stores' games too.
- **Screenshots on this PC**: a game's Steam and Xbox Game Bar screenshots show on its page in the
  app, one click from the family wall.
- **Organizing**: your own tags and custom fields (like "Mods installed"), favourites, hiding
  games, and Select… on the Library page to tag, favourite, hide, set a status or shelve many
  games at once. **Smart shelves** fill themselves from rules (genre, tag, status, never played,
  installed, controller, rating, release year, recently added). A game you own on several stores
  shows once, with a "+N" badge.
- **Export and backup**: download your library as a spreadsheet (CSV) or JSON from Profile; daily
  database backups (kept for as many days as you choose), download, upload and restore under
  Settings, Backups.
- **Wishlist prices**: with a free IsThereAnyDeal key, each wishlist game shows its cheapest shop
  right now and its lowest price ever, and LootDen alerts you (bell and Apprise) when one hits its
  lowest price, a discount you choose, or your own alert price.
- **Save backups for other stores' games**: the app finds Steam, GOG, Epic, Rockstar and other
  games' saves through [Ludusavi](https://github.com/mtkennerly/ludusavi-manifest)'s list of save
  locations, backs them up after you play (switch under Profile, This computer) or on demand, and
  restores them on any PC.
- **More stores**: Amazon Games, Battle.net, the Rockstar Games Launcher and the Riot Client's
  installed games show up and start from LootDen; Humble Bundle (DRM-free games) and PlayStation
  (PS4 and PS5 games you've played, with play time) connect under Game libraries.
- **Xbox remote play**: stream the games on your own Xbox to the desktop app, in LootDen's own
  player. Under Profile, Xbox remote play, sign in with your Microsoft account (type the code it
  shows at microsoft.com/link) and LootDen lists your consoles and the games installed on them;
  those games show in the library as "On your Xbox". **Play remotely** wakes the console, starts
  that game on it and streams it full screen. The console streams 16:9, so for an ultrawide or
  16:10 screen the player's fit button (or Ctrl+Shift+F) switches between **Fit** (bars at the
  sides), **Zoom to fill** (crops the top and bottom) and **Stretch to fill**. Move the mouse to
  the top, tap the top of a touch screen, or hold View + Menu for a second, for the player's bar
  (on a controller, left and right choose, A presses, B closes); Ctrl+Q ends the stream. Xbox's
  own page in the built-in browser gets the same LootDen menu over the stream, and hides the
  browser's toolbar while streaming (move the mouse to the top edge to bring it back). **🦝 Bandit**
  on the stream's toolbar, or Ask Bandit in the View + Menu stream menu, brings LootDen's in-game
  menu up over the stream with Bandit open; B (or Back to the stream) goes back to it. Remote features
  have to be on at the console (Settings, Devices & connections, Remote features). Without the
  desktop app, Connect **Xbox console** under Game libraries opens Xbox's own remote play page,
  and LootDen can also set up [Greenlight](https://github.com/unknownskl/greenlight).
- **ProtonDB and Steam Deck badges** on Steam games' pages.
- **Manuals**: PDFs that come with a game show as "Read the manual" on its page and open full
  screen (B closes them). Admins can upload one under the game's Admin tab, e.g. a scanned manual
  for an emulated game.
- **Video previews and attract mode**: resting on a game in the library plays its trailer muted
  (from Steam, IGDB or RAWG), and its page shows the trailer. When the app sits idle with a
  controller, attract mode plays trailers from the library full screen until someone presses a
  button. Both are under Settings, Appearance.
- **Other languages**: menus and the main pages in Spanish, French, German or Portuguese, picked
  per device under Settings, Appearance (the default follows the device). Text without a
  translation yet stays in English.
- **Family chat ([Dendrop](https://github.com/Spacegoose02/dendrop))**: Share to chat and "Who wants
  to play?" on game pages, requests with Approve and Decline buttons, kids' more-time asks answered
  with +15 or +30 from chat, Install on my PC buttons, new games, rare achievements and finished
  games posted to the family channel, alerts in a grown-ups channel, and Bandit answering in his
  own channel. The family channel also shows in the in-game menu (grown-ups can send quick
  replies; kids read only), and game nights become Dendrop events whose RSVPs sync back to the
  players list. Under Settings, Chat.
- **Home Assistant**: sensors over MQTT (with discovery) for who's playing what, games, PCs online
  and downloads, plus controls: a "games allowed" switch and a +30 minutes button per kid, and
  wake and stop buttons per PC. With a smart plug per PC (Shelly, Tasmota, Zigbee2MQTT), each
  PC's power use shows in Home Assistant and next to play time. Under Settings, Home Assistant.
- **Discord**: a channel webhook gets new games, game nights (with a reminder an hour before),
  rare achievements and finished games. Under Settings, Discord.
- **More alerts**: a game installed on a PC, a kid reaching today's play time while playing, game
  night starting within the hour, and a save backup that failed.
- `lootden` command-line client and a Playnite plugin.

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
forward the port straight to the internet.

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
