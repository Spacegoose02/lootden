# Features

Everything LootDen does, grouped by area. The [README](../README.md) has the short version
and screenshots; setup is in the README, [CONFIGURATION.md](CONFIGURATION.md) and [LIBRARY.md](LIBRARY.md).

## Library and metadata

- Scans and watches a games folder, one folder or archive per game.
- Pulls covers, descriptions, genres, age ratings and controller support from IGDB, RAWG,
  Steam, PCGamingWiki and SteamGridDB, and for console games ScreenScraper, TheGamesDB and
  LaunchBox in a priority order you set. Steam, PCGamingWiki and LaunchBox work without keys.
- Installers and disc images: Inno Setup installers (most GOG games) are installed on the
  server while a download is imported. Others run once on a PC, then an admin can upload the
  installed folder so everyone else gets a ready-to-play download. The upload goes in 16 MB
  parts, so a reverse proxy or Cloudflare tunnel in front of the server doesn't stop it.
- Updates and DLC are kept on their own page and applied over an installed game with a
  backup, so they can be undone.
- Time to beat from HowLongToBeat, with IGDB's times as the fallback.
- **ProtonDB and Steam Deck badges** on Steam games' pages.
- **Manuals**: PDFs that come with a game show as "Read the manual" on its page and open full
  screen (B closes them). Admins can upload one under the game's Admin tab, e.g. a scanned manual
  for an emulated game.
- **Guides & links**: on a game's page, one click to a wiki, a walkthrough video or written
  notes (a cheat sheet, install steps). Admins add ones everyone sees; each profile keeps its own
  too, kids included on kid-safe games. Written guides open full screen (B closes them, the right
  stick scrolls); links open in the browser, or the built-in one on a handheld.
- **Organizing**: your own tags and custom fields (like "Mods installed"), favourites, hiding
  games, and Select… on the Library page to tag, favourite, hide, set a status or shelve many
  games at once. **Smart shelves** fill themselves from rules (genre, tag, status, never played,
  installed, controller, rating, release year, recently added). A game you own on several stores
  shows once, with a "+N" badge.
- Admins can delete a game from its page. The files move to `.deleted` in the games folder
  (or are removed for good), and moving them back restores the game with its settings.
- Steam Workshop items for PC games, added to the game's mods folder by the desktop app
  (games whose Workshop allows anonymous downloads).

## Web UI

- Web UI with grid, cover wall and list views, filters, a release calendar, news, videos,
  a Discover page and 50 themes. Works with a gamepad.
- **Video previews and attract mode**: resting on a game in the library plays its trailer muted
  (from Steam, IGDB or RAWG), and its page shows the trailer. When the app sits idle with a
  controller, attract mode plays trailers from the library full screen until someone presses a
  button. Both are under Settings, Appearance.
- **Other languages**: menus and the main pages in Spanish, French, German or Portuguese, picked
  per device under Settings, Appearance (the default follows the device). Text without a
  translation yet stays in English.
- Install it as an app: on a phone or PC, Add to Home Screen or Install app in the browser
  menu. Turn on notifications under Profile: admins get the bell's alerts, and everyone hears
  when a game request or an ask for more time is answered (Web Push, no outside service).

## Desktop app (Windows and Linux)

- Desktop app for Windows and Linux: download with resume, unpack zip/7z/rar, delete the
  archives, play, track play time, uninstall. Runs in the tray and updates itself from the
  server.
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
- **Apps** in the Library (desktop app, per PC): the game launchers found on the PC and apps
  added by hand (Discord, OBS...). Under Edit, **Picture** swaps an app's icon for any picture
  (PNG, JPEG, WebP, GIF, BMP or ICO, under 8 MB), and **Reset picture** brings the icon back.
- **Launch options** (desktop app, per PC): extra ways to start a game, such as SMAPI for Stardew
  Valley or a mod launcher that has to wait for GTA V to load first (start, wait so many seconds,
  start the next program), plus scripts and programs to run before a game starts and after it
  closes, for one game or every game. Works for other stores' installed games too. The program
  ▶ Play starts can be changed there as well, with arguments: pick the right .exe when LootDen
  guessed wrong (The Sims 4's `Game\Bin\TS4_x64.exe`, say), or start a store game's own .exe
  instead of going through its launcher.
- **Discord status, launch splash and pause**: show what you're playing on Discord, cover the screen
  with the game's art while it loads (handheld mode or always), and pause a running game with
  Ctrl+Shift+P or the Pause button. Each one is switched on or off under Profile, This computer.
- **Philips Hue Sync while you play** (Windows): LootDen opens the Hue Sync PC app when a game
  starts and closes it when the last game closes, so the lights sync only while you play. Turn on
  Hue Sync's own "Start light sync automatically when Hue Sync opens" and leave it in Game mode.
  Under Profile, This computer.
- **Screenshots on this PC**: a game's Steam and Xbox Game Bar screenshots show on its page in the
  app, one click from the family wall.

## Android, command line and Playnite

- Android app for handhelds like the Retroid Pocket: installs console games and plays them in
  RetroArch or standalone emulators, RetroArch saves shared with your PCs, and PC games streamed
  from a PC with Moonlight. See [Android handhelds](../README.md#android-handhelds).
- `lootden` command-line client and a Playnite plugin.

## Emulation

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

## Family, kids and PCs

- Profiles: local accounts, OIDC or forward-auth sign-in, kid profiles that only see
  kid-safe games, per-profile play time, backlog and journal.
- Two-step sign-in: an authenticator app (with recovery codes) or passkeys under Profile.
  Passkeys also sign you in without a password. `lootden login --code 123456` for the CLI; an
  admin can reset someone who lost their phone from Settings, Users.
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
- Game requests: anyone can ask for a game, and an admin approves it onto the wanted list.

## Saves, achievements and play history

- Save backups to the server when a game closes, restored on another PC.
- **Save backups for other stores' games**: the app finds Steam, GOG, Epic, Rockstar and other
  games' saves through [Ludusavi](https://github.com/mtkennerly/ludusavi-manifest)'s list of save
  locations, backs them up after you play (switch under Profile, This computer) or on demand, and
  restores them on any PC.
- **Game achievements** from Steam, Xbox (OpenXBL) and RetroAchievements (for emulated games) on
  each game's page, with rarity, a profile summary and a family "Achievement hunters" board.
- **Play history**: every session per game (when, which PC, how long), and charts of play time per
  day, weekday, hour, genre and PC on Library, Stats. Ratings and statuses (now with Completed
  100%) work for other stores' games too.

## Other stores and streaming

- **More stores**: Amazon Games, Battle.net, the Rockstar Games Launcher and the Riot Client's
  installed games show up and start from LootDen; Humble Bundle (DRM-free games) and PlayStation
  (PS4 and PS5 games you've played, with play time) connect under Game libraries.
- **Stream to the TV**: with [Sunshine](https://app.lizardbyte.dev/Sunshine/) on the gaming PC,
  LootDen adds its games to Sunshine; a TV PC or laptop with
  [Moonlight](https://moonlight-stream.org) gets a 📺 Stream button on game pages. It picks the
  best PC (on and free first, nobody playing on it) and wakes one that's off with Wake-on-LAN.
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

## Wishlist, downloads and backups

- **Wishlist prices**: with a free IsThereAnyDeal key, each wishlist game shows its cheapest shop
  right now and its lowest price ever, and LootDen alerts you (bell and Apprise) when one hits its
  lowest price, a discount you choose, or your own alert price.
- Optional download tools for admins: Prowlarr search, qBittorrent, Transmission, Deluge
  and SABnzbd, a download manager for direct file-host links, import clean-up, a wanted
  list, virus scanning and alerts (Apprise).
- **Export and backup**: download your library as a spreadsheet (CSV) or JSON from Profile; daily
  database backups (kept for as many days as you choose), download, upload and restore under
  Settings, Backups.

## Bandit (AI helper)

- Bandit, an AI gaming helper (a raccoon, of course) in the corner of every page: tips and
  hints for the game you're looking at, with kid-safe answers on kid profiles that a parent
  switches on. Bring your own Anthropic API key; admins pick the model and set daily limits
  and a monthly budget, and see what it costs. Bandit knows the library and the PCs, so he can
  answer "what co-op games do we all have installed?", and offer to do things ("install Stardew
  on Timmy's PC", "make a shelf of short games", "switch on the den PC"): a button shows what
  he'll do, and nothing happens until you press it, with your own permissions.
- **MCP server** at `/api/mcp` for AI apps such as Claude Code: search the library, a game's
  details, the PCs, Send to PC and Wake-on-LAN, signed in with a personal API token.

## Chat, smart home and alerts

- **[Den Duty](https://github.com/Spacegoose02/den-duty) link** (the family chore tracker): Den
  Duty time-outs can lock games (or only Roblox), games can wait until today's chores are done,
  game time bought in Den Duty's rewards shop turns into bonus time here, reaching a family goal
  unlocks a game night, and Den Duty's family wall shows who's playing, the next game night and
  a screenshot slideshow. It works both ways: Den Duty shows each kid's play time today, and a
  game can be "earned" (on its Admin tab), staying locked for a kid until they buy it in Den
  Duty's shop for a few hours or a weekend.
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
