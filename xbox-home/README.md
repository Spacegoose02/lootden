# LootDen Home (Xbox mode home app)

Lets you pick **LootDen** under **Settings › Gaming › Xbox mode › Choose home app**, so Xbox mode
(Windows' full screen experience) opens LootDen instead of the Xbox app.

## How it works

Windows lists an app under Choose home app only when it is an MSIX package that declares the
`windows.gamingApp` app extension and Microsoft's restricted
`Microsoft.appCategory.gamingHome_8wekyb3d8bbwe` capability. LootDen itself installs with NSIS, so
this folder builds a small separate package, **LootDen Home**, that does nothing but:

1. find the installed LootDen desktop app (its `lootden://` handler, its uninstall entry, or the usual folders),
2. start it with `--fullscreen` (an already running LootDen just goes full screen),
3. stay open, without a window, until LootDen closes, so Xbox mode sees its home app close when LootDen does.

LootDen keeps installing and updating itself exactly as before. LootDen Home only needs reinstalling
when this folder changes.

## Why setup turns on Developer Mode for a moment

Outside Developer Mode, Windows accepts the gaming home capability only with a capability descriptor
signed by Microsoft. `Package/CustomCapability.SCCD` is unsigned (`AllowAny`, catalog `FFFF`), so
Windows rejects it with `0x80073CF6` unless Developer Mode is on. Windows checks it only while the
package installs, so `Install-LootDenHome.ps1`, behind one administrator approval:

1. trusts LootDen Home's signing certificate (Local Machine › Trusted People),
2. sets `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock\AllowDevelopmentWithoutDevLicense` to 1,
3. installs the `.msix`,
4. puts that value back as it was (in a `finally`, so a failed install restores it too).

This is the approach [Scarlett](https://github.com/Eltarras/scarlett) (MIT) uses. Microsoft could stop
accepting it in a future Windows update.

## Requirements

- Windows 11 24H2 build 26100.7019 or later.
- The handheld edition of Xbox mode, which is where Choose home app appears (ROG Xbox Ally, or other
  PCs with the handheld experience turned on).
- The LootDen desktop app installed.

## Install

1. Download `LootDen-XboxHome-<version>.zip` from a release (or the `xbox-home` artifact of a CI run) and unzip it.
2. Double-click `Install.cmd` and approve the Windows prompt.
3. Settings › Gaming › Xbox mode › Choose home app › **LootDen**.

To go back: choose the Xbox app as home app again, then run
`powershell -ExecutionPolicy Bypass -File Install-LootDenHome.ps1 -Uninstall`.

The launcher writes `%TEMP%\LootDenHome.log` (inside the package's own temp folder when Windows
redirects it).

## Build

`./xbox-home/build.ps1` on Windows with the Windows SDK (CI's `xbox-home` job). It compiles
`Launcher/Program.cs` with the .NET Framework C# compiler that comes with Windows, packs `Package/`
with makeappx and signs it. Set `LOOTDEN_HOME_PFX` (base64 `.pfx`, subject `CN=LootDen`) and
`LOOTDEN_HOME_PFX_PASSWORD` as repository secrets to sign every release with the same certificate;
without them each build makes its own self-signed one, which setup trusts on install.
