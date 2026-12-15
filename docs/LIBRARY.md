# Your games folder

LootDen reads the folder mounted at `/games` (or `LOOTDEN_GAMES_DIR`). It never needs
anything but read access, unless you use the Downloads page, which writes imports there.

## One entry per game

Each top-level entry is one game:

```
/games/
  The Sims 4/                    <- a folder: every file inside is part of the game
    The.Sims.4.part1.rar
    The.Sims.4.part2.rar
  Grand Theft Auto V.7z          <- a single archive at the root is a game too
  Stardew Valley/
    Stardew Valley.exe
    ...
```

- Folder and archive names become titles after clean-up (`The.Sims.4.v1.98` becomes
  `The Sims 4`). An admin can override any title, cover, background or match.
- Archives, including split sets like `.part1.rar`, `.7z.001`, `.r00` and `.z01`, are
  unpacked on the player's PC after download and then deleted. Loose files are copied
  as they are.
- If your share is split by platform (`roms/pc/`, `roms/snes/`), point `/games` at the
  PC folder itself, or use the `Emulation` folder below. Otherwise each platform folder
  shows up as one big "game".
- New, renamed or removed games show up within seconds; a rescan every 30 minutes
  catches anything the folder watcher misses (some network filesystems don't report
  changes).

## Installers and disc images

Games that come as a setup program are marked **Installer** or **Disc image**:

- **Disc image:** an `.iso`, `.mdf`/`.mds`, `.nrg`, `.cue`/`.bin` or `.ccd` file.
- **Installer:** a `setup*.exe`, `install*.exe` or `.msi` near the top of the folder, with
  numbered data files beside it (`setup_game-1.bin`, `data1.cab`, `game-01.bin`), or with
  no other program that could be the game. GOG's offline installers are the common case. Imports unpack Inno Setup installers like
  GOG's on the server; repacks (FitGirl's `fg-01.bin` parts, DODI's `.doi`) stay whole for a PC to run.

The desktop app checks again after unpacking, so an installer inside a zip is caught too.

1. A player's **Install** button says **Download installer**. After the download, the
   app shows **Run installer** instead of Play. It installs the game into an `Installed`
   folder inside the game's folder, finds the game's .exe, and offers to delete the setup
   files. From then on, **Play** starts the game.
2. An **admin** then sees **Upload installed game**. That zips the installed copy and
   puts it on the server in place of the installer (the original moves to
   `.replaced/` in the games folder). Everyone after that gets a normal, ready-to-play
   download. Admins can also use **Install here and upload** on the game page to do both
   steps at once.

Games that need setting up are listed for admins in a **Needs setting up** row on Home.
Running installers needs the Windows app; on Linux, run the installer with Wine yourself,
then use **Upload an installed folder**.

## Updates and DLC

Patches and DLC are kept out of the library and listed on the **Updates** page. They're
recognised two ways:

- **By folder:** anything inside a top-level `Updates` (or `Patches`) folder is an update,
  and anything inside `DLC` is DLC. A single patcher `.exe` or `.msi` counts there too.
- **By name:** `Game Update v1.3`, `Game.Patch.v1.3-GROUP`, `Game v1.2 to v1.3`,
  `Game Hotfix 2`, `Game Title Update 3`, `Game DLC Name`. Names like `Game incl. Update 3`
  or `Game + 5 DLCs` are full games that already contain them.

```
/games/
  Stardew Valley v1.5/               <- the game
  Updates/
    Stardew Valley v1.5 to v1.6 Patch.zip
  DLC/
    Hollow Knight Godmaster.zip
```

Each one is matched to its game by name. "v1.5 to v1.6" tells LootDen which version the
update expects; a single version ("Update v1.6") is what it brings the game to. An admin can
fix a wrong match on the update's page (**Game, update or DLC**): pick the right game, say
there isn't one, or turn a misread entry back into a full game. One whose game isn't on the
server shows as **Update only** and can't be installed by itself.

**Full games with update names.** Some downloads called "Update" are really a newer full copy
of the game. Each package is checked against its game:

- **Size:** a package at least 70% the size of its game is a full game (90% when the name says
  "v1.5 to v1.6"). It goes back in the library as `Game v2.1`, with the game's art.
- **Files:** a full installer (`setup_game-1.bin` parts) or bundled redistributables
  (`_CommonRedist`, `DirectX`) mean a full game; patch delta files (`.xdelta`, `.vcdiff`) or a
  lone `patch_*.exe` mean an update, whatever the size.

Each one gets a badge saying why ("Update · folder", "Full game · size"). An admin's choice on
the package's page always wins.

**Applying one (desktop app):** an update's **Apply update** button (DLC: **Add to game**)
appears once its game is installed on that PC. The app downloads it, then:

- **Files:** copies them over the game. A wrapper folder (`Game v1.6/...`) is skipped so the
  files land on the ones they replace. Every file it replaces is kept in
  `.lootden-backup` inside the game's folder, so **Undo** puts the game back exactly. Only
  the most recent update can be undone.
- **Setup program:** runs it against the game's folder (Windows). These can't be undone
  from LootDen.

The app records the game's version (from the server's file name at install time, then each
update's), and warns before applying an update made for a different version or one the
game already has. The command-line client does the same with `lootden apply`.

**Refreshing the library copy from a PC.** Each desktop app tells the server which version
of each LootDen game it has (what LootDen recorded, or the exe's own version when the game was
updated outside LootDen). When a PC is ahead of the library copy, and at least as new as the
newest update on the server, the **Updates** page shows it to admins under **Newer copies on
your PCs**. **Refresh from <PC>** asks that PC (now, or when it next comes on within a day) to
zip its install and upload it, named `Game vX.Y.zip`. The PC needs no admin profile: the
request carries a one-time ticket for that game. Once it's in:

- the old library copy, its updates up to that version, and older full copies of the game move
  to `.replaced` in the games folder (delete them from there when you're happy);
- DLC and updates with no version stay;
- play history, saves and settings carry over to the new copy, and the PC's install is linked
  to it.

A PC that's playing the game says so and does nothing; ask again once it's closed.

The same refresh is on an installed game's page in the desktop app: admins get **Upload to
server**, with the version this PC's copy is at filled in when LootDen knows it. Type the version
yourself when LootDen can't tell the copy is newer, say the game updated itself and its exe
carries the engine's version rather than the release's. It has to be newer than the library
copy and at least as new as its newest update.

**Sharing DLC a PC installed itself.** When a PC runs a store's own DLC installer over a
LootDen game (GOG's, for a DRM-free game you own), the desktop app spots it from the game's
`goggame-<id>.info` files and tells the server. Admins see it on the **Updates** page under
**DLC on your PCs**. **Share from <PC>** asks that PC (now, or when it next comes on within a
day) to zip the files added or changed since LootDen installed the game, and upload them as
`DLC/<Game> DLC - <names>.zip`, matched to the game. Like a refresh, the PC needs no admin
profile: the request carries a one-time ticket for that game.

The other PCs with the game then add it by themselves (Profile, App: **Add DLC shared from
another PC**, on unless switched off), or with **Add to game** on the DLC's page. A PC that
already has the DLC from the store's installer is left alone. Only DLC files that are already
on the PC are shared: LootDen doesn't unlock anything.

LootDen needs the list of files it installed the game with to tell which files are the DLC.
Copies installed before LootDen kept that list, or put elsewhere by a setup program, show as
can't share; use **Upload to server** on that PC to upload the whole copy instead.

Imports from the download tools keep "Update" or "DLC" in the name, so they land on the
Updates page instead of replacing the game.

## Console games (Emulation)

Console games go in an `Emulation` folder (or `roms`), one folder per system. Every file
or folder inside a system's folder is one game, shown in the **Emulation** section:

```
/games/Emulation/
  ps1/Crash Bandicoot (USA)/Crash Bandicoot (USA).cue + .bin
  ps2/Okami (USA).iso
  ps3/Demon's Souls/PS3_GAME/USRDIR/EBOOT.BIN
  snes/Super Mario World (USA).sfc
  switch/Zelda/Zelda [0100F2C0115B6000][v0].nsp + update and DLC .nsp files
  arcade/Daytona3.teknoparrot/Daytona.exe + the rest of the game's files
```

System folders: `ps1` (or `psx`), `ps2`, `ps3`, `xbox`, `psp`, `nes`, `snes`, `n64`, `gb`,
`gbc`, `gba`, `nds`, `gamecube`, `wii`, `genesis` (or `megadrive`), `saturn`, `dreamcast`,
`switch` (or `nsw`), `switch2` (or `ns2`), `arcade` (or `teknoparrot`), `android`.

- **Desktop app:** **Emulation, Emulators and BIOS** sets up RetroArch, DuckStation,
  PCSX2, RPCS3, xemu and Eden (Switch) from their official releases. BIOS files must come from consoles
  you own: pick them on the PC, or upload them once (admins) and press **Get BIOS files
  from the server** on each PC. **Play** starts the right emulator, tracks play time and
  syncs saves.
- **PS3 licences:** PSN games need their `.rap` licence. Admins upload it on the game's
  page (**Files** tab, **Licences**), named after the content id it unlocks
  (`UP0001-BLUS30001_00-0000000000000001.rap`; a game that's a single `.pkg` works the id out
  from the package). Every install gets it: the desktop app copies it into RPCS3's
  `dev_hdd0/home/00000001/exdata` when the game starts, and the Android app hands it to
  ARMSX3's installer on the next Play (ARMSX3 asks the player once, then Play again starts the
  game). `.rap` files inside a game's own folder go the same way.
- **Switch:** games are XCI or NSP dumps (NSZ and XCZ too); Play opens the base game, so
  update and DLC NSPs can sit beside it (install them once from Eden's File menu, Install
  files to NAND). Eden needs `prod.keys` (and `title.keys` if you have it) and a firmware zip
  (`Firmware 20.1.0.zip`), dumped from your own Switch: pick them on the PC or upload them
  once as BIOS files, and LootDen copies the keys and unpacks the firmware into Eden's NAND.
- **Switch 2:** stored and organised like any system, but no emulator LootDen can set up
  plays it yet (the first ones are weeks old, desktop only and run few games). FitGirl-style
  Switch and Switch 2 repacks are Windows installers with an emulator inside: import those as
  PC games, which is what the downloads folder picks for them.
- **Arcade (TeknoParrot):** PC-based arcade games such as Daytona Championship USA, one
  folder of dumped files per game, played through TeknoParrot on Windows PCs. On a PC without
  TeknoParrot, LootDen sets it up itself the first time an arcade game starts (or with
  **Install TeknoParrot** under **Emulators and BIOS, Arcade**): it downloads TeknoParrot's
  parts from TeknoParrot's own update service and GitHub releases into the tools folder, the
  way TeknoParrot's installer does, and installs the Microsoft runtimes it needs that are
  missing (Visual C++ 2015-2022 32 and 64-bit, DirectX June 2010, .NET Framework 4.8) with one
  Windows permission prompt. **Update TeknoParrot** downloads only the parts that changed. A
  TeknoParrot you installed yourself still works: LootDen finds it in the usual places or you
  show it the folder. Name a game's folder after its TeknoParrot profile (`Daytona3.teknoparrot`, the
  RetroBat convention) or leave its normal name: LootDen knows Daytona's profile and lets you
  pick any other on the game's page. **Play** fills in the game's TeknoParrot profile
  (`UserProfiles/<Profile>.xml`, made from `GameProfiles/` the first time) with the game's
  path and starts `TeknoParrotUi.exe --profile=<Profile>.xml`, so TeknoParrot's own window
  never shows.
  - **Wheels and controllers:** on the game's page, **Set controls in TeknoParrot** opens
    TeknoParrot; bind your wheel, pedals and shifter (or pad) for the game and close it, and
    LootDen saves those controls for the devices you used, on that PC. Do it once per wheel.
    At Play, LootDen uses the saved setup whose devices are all plugged in (most devices
    first), so swapping a G29 for a T300 needs nothing else. **Always use this one** pins a
    setup while its devices are there.
  - **Linked races:** **Join the race on this PC** on each PC gives it a cabinet number (in
    the order they join, up to 8 for Daytona). **Start as cabinet N** starts the game and fills
    in any link settings TeknoParrot has for it. Daytona keeps its cabinet number in its own
    test menu: once per PC, press Test, then **NETWORK SETTINGS**, set **CABINET ID** to the PC's
    number and **TOTAL LINKED CABINETS** to how many are racing (bind Test in TeknoParrot's
    controls to reach it). The PCs need to be on the same network.
- **Browser:** single-file games for NES, SNES, N64, Game Boy, GBA, DS, Genesis, Saturn,
  PS1 and PSP play in the browser with EmulatorJS, sharing saves with the desktop app.
  Set `LOOTDEN_EMULATORJS_DATA` to a self-hosted copy of EmulatorJS's `data/` folder to
  avoid its CDN.

## Android games

Android games are APKs, in `Emulation/android` or a top-level `Android` folder. One file or
folder per game:

```
/games/Android/
  Stardew Valley.apk
  Dead Cells/base.apk + split_config.arm64_v8a.apk + main.1.com.playdigious.deadcells.mobile.obb
  Minecraft.xapk
```

- **LootDen Android app:** **Install** downloads the game, unpacks `.xapk` and `.apks`
  bundles, copies `.obb` data to `Android/obb/<package>`, and hands the APKs (split APKs
  together) to Android's installer, which asks you to confirm. The first time, Android asks
  to allow LootDen to install apps. **Play** opens the game and counts play time;
  **Uninstall** asks Android to remove it.
- **Library, On this handheld** (Android app only) lists every Android game and app
  installed on the handheld, from LootDen or not, to open from LootDen. Games are what
  Android files under Games; move anything between Games and Apps from its ⋯ menu.
  Installed Android games also show in the library's other-stores view as **Android**, with
  covers looked up by name.
- PCs can't install Android games; **Send to** offers your Android handhelds.

## Imports from the download tools

Finished downloads are copied or moved into `/games`. Each step can be turned off:

- junk is removed (site links, NFOs, read-mes, "install tutorial" folders),
- nested archives are unpacked,
- the result is re-zipped as `Title v1.2.zip` (installers and disc images are kept as
  folders so they can be set up),
- optionally scanned with ClamAV or VirusTotal; anything flagged is held for review.

## Wishlist, Discover and release sources

- **Wishlist:** sync a public Steam wishlist (Settings, Steam & wishlist), add RSS/Atom
  lists (such as Watchmask), or add games from Discover. Games already in the library get
  a **✓ In library** badge and an **Open game** button; titles match regardless of case,
  punctuation, a "(2026)" year or an edition name ("Deluxe Edition", "GOTY"). Released games
  you don't have yet show **Out now**. The tabs filter by **Not in library**, **In library**,
  **Out now** and **Coming out**. List feeds don't carry release dates, so LootDen looks each
  game up on the Steam store and fills the date in, checking again daily until there's a day.
- **Release sources:** Settings, Release sources lists feeds of new games (GOG new
  releases, itch.io new games, any RSS/Atom feed, or one you write). New entries show on
  Discover, and you get an alert when a wishlist game appears. To add your own source,
  see [packages/server/src/sources/README.md](../packages/server/src/sources/README.md).
