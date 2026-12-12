# Troubleshooting

Common problems and what to do about them. If yours isn't here, the server log
(`docker logs lootden`) usually says what went wrong.

## Server

**The container won't start, or can't write to `/data`.**
The container starts as root, sets the owner of `/data` to `PUID:PGID` (99:100 by default) and
then runs as that user. If you run it with `--user 99:100` (Extra Parameters on Unraid), it skips
that step, so run `chown -R 99:100 /mnt/user/appdata/lootden` first.

**Every platform folder shows up as one game.**
Each entry directly inside `/games` is one game. If your share is split by platform
(`roms/pc`, `roms/snes`), point `/games` at the PC folder and put console games under
`Emulation/`. See [LIBRARY.md](LIBRARY.md).

**Games have no covers or details.**
Steam, PCGamingWiki and LaunchBox work without keys; IGDB, RAWG and SteamGridDB need keys under
Settings, Sign-in & services. Settings, Library lists games that need a match, and **Retry
unmatched** looks them up again. If a folder name is unusual, search under **Find metadata** on
the game's Admin tab and pick the right match.

**Imports from the download tools fail.**
Leave `/games` writable, since imports are written there, and mount `/downloads` at the folder
your download clients finish into.

**A repack (FitGirl, DODI) shows up tiny (a few MB) and won't install.**
Before 0.46.3 the server's installer step unpacked the repack's `setup.exe` with innoextract,
which only gets the small wrapper; the game itself is in the `fg-*.bin` (or `.doi`) parts that
only the repack's own setup can unpack, and those were dropped. Repacks are now kept whole as
an installer for a PC to run. Imports also wait while a download is still being written
(`.!qB`, `.part`) or a split archive is missing parts. Delete the small game (its page,
**Delete game** with "Also delete the files" ticked) and import the download again; if the
import moved it out of the downloads folder, download it again first.

**Sign-in or OIDC fails behind a reverse proxy.**
Set `LOOTDEN_PUBLIC_URL` to the address people use. See [REVERSE_PROXY.md](REVERSE_PROXY.md).

**Live updates, big downloads or uploads stop behind a reverse proxy.**
Turn off response buffering and raise the upload size limit and timeouts. See
[REVERSE_PROXY.md](REVERSE_PROXY.md).

**I upgraded and want to go back.**
Database changes run on start and there's no downgrade. Restore the appdata backup you made
before upgrading, or a daily backup from Settings, Backups, along with the older image.

## Desktop app

**Get the app is empty.**
An admin presses **Get latest release** under Settings, News & apps, uploads builds there, or
copies them into `<appdata>/clients`.

**Windows SmartScreen warns about the installer.**
The builds aren't code-signed. Choose More info, then Run anyway.

**RAR archives don't unpack.**
zip and 7z work out of the box. RAR needs a full 7-Zip installed (7-Zip from 7-zip.org on
Windows, `7zz` or `p7zip-full` on Linux).

**The app doesn't update itself.**
The `.deb` build doesn't; reinstall it from Get the app. The Windows installer, portable build
and AppImage update themselves.

**Copying games from another PC doesn't work.**
Windows asks once to let LootDen through the firewall on port 47631 for private networks; allow
it on both PCs. The other PC must have the game at the library's version and have been signed in
by an admin or by you. It can be switched off under Profile, This computer.

**On the ROG Ally, the controller moves a mouse pointer.**
Set Armoury Crate's Control Mode to Gamepad. Auto treats LootDen as a desktop app.

**The in-game menu doesn't show over a game.**
Windows won't put a window over a game in exclusive full screen. Switch that game to borderless
or windowed.

**A Windows game won't start on Linux.**
Pick a Proton-GE build for the PC under Profile, This computer, or one for that game on its page.

## Android

**Downloaded games don't open in the emulator.**
Allow LootDen All files access when it asks, so emulators can open what it downloads. For
RetroArch, download each core once in its Online Updater.

**PS3 folder games don't start.**
They need ARMSX3's All files access, which its GitHub build has. Install the PS3 firmware in
ARMSX3 once.

**The new APK won't install over the old one.**
An APK signed with another key can't update the installed app. Keep the same signing key for
every release (see Android handhelds in the [README](../README.md#android-handhelds)), or
uninstall the old app first.

**Standalone emulators' saves don't sync.**
Only RetroArch battery saves sync. Standalone emulators keep saves in their own folders, which
Android doesn't let other apps read.
