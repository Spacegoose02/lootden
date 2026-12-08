# Security policy

## Reporting a vulnerability

Please don't open a public issue for a security problem. Report it privately on GitHub
instead: the repository's **Security** tab, **Report a vulnerability**. Include what an
attacker needs (signed in or not, which role, same network or not), the steps to reproduce,
and the LootDen version.

You'll get an answer within a week. Fixes go out in the next release, and the advisory is
published once that release is out.

## Supported versions

Only the latest release gets security fixes. The server tells desktop apps about new
releases and they update themselves, so keep the server current.

## How LootDen trusts things

Knowing this helps tell a bug from the design:

- **The server is trusted by its apps.** The desktop and Android apps install and run what
  the server gives them, including app updates. Anyone who controls the server controls the
  PCs that use it. Run it on a network and host you trust.
- **Admins are trusted.** An admin can upload games, change every setting and send games to
  any PC. Admin-only problems are still worth reporting, but they rank lower.
- **Signed-in people are not fully trusted.** A non-admin or kid profile must not be able to
  reach admin features, other people's data, grown-up games in kid mode, or another PC's
  commands. Reports about that are the most useful.
- **Signed-out visitors** should see nothing but the sign-in page and avatars.
- **Other PCs in the house** copy games from each other only with a ticket the server signed
  for that game. Copies travel as plain HTTP on the home network.

## Running it safely

- Put the server behind HTTPS (a reverse proxy or tunnel) before exposing it beyond your home
  network, and set `LOOTDEN_PUBLIC_URL` to that address.
- With single sign-on, `LOOTDEN_OIDC_AUTO_CREATE` (on by default) gives an account to anyone
  your provider lets in. Restrict sign-in at the provider, or turn it off.
- In-browser play loads EmulatorJS from its CDN unless `LOOTDEN_EMULATORJS_DATA` points at
  a local copy. Self-host it if you'd rather not trust the CDN.
- Remove PCs you no longer use from the PCs page.
