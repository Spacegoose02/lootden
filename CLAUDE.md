# LootDen: notes for agents

A self-hosted library for a household's DRM-free PC games and console ROMs: a Docker server
catalogues a games folder and serves a web UI; desktop (Windows, Linux), Android, CLI and
Playnite clients install and play games from it. This file is the short version. History and
per-feature notes are in [HANDOFF.md](HANDOFF.md) (long: search it for the feature you touch,
don't read it whole). What LootDen does: [docs/FEATURES.md](docs/FEATURES.md).

## Rules

- **Feature freeze.** Since 2026-12-19 this app gets bug fixes only, while the Rust rewrite
  (https://github.com/Spacegoose02/lootden-rust, work on its `main` branch) catches up. A new
  feature needs the owner's explicit OK; note it in HANDOFF.md as an exception.
- **Shared database.** The Rust server opens the same SQLite file. Migrations in
  `packages/server/src/db/database.ts` are append-only: never edit a shipped one. A new
  migration must be copied to lootden-rust (`crates/lootden-server/migrations/NNNN.sql`); its
  CI fails until it is.
- **API shape.** The Android app (Kotlin), Playnite plugin (C#), desktop app and Rust server
  all depend on the JSON. Add fields freely; don't rename or remove them. Types live in
  `packages/shared/src`.
- **Security.** Read "Security notes" in HANDOFF.md before touching sign-in, file paths,
  uploads or the desktop IPC. Kid profiles only see `kidSafe === true` games: every route that
  takes a game id checks that (see `visibleGame` in `routes/games.ts`).
- **Wording.** User-facing text is plain and friendly, British spelling (favourite, colour),
  sentence case, no jargon. Comments say why, in plain words.
- Don't push to `main`; open a PR. The owner merges unless they ask a session to.

## Layout

| Package | What's in it |
| --- | --- |
| `packages/shared` | Types and rules both sides use: platforms, emulators, update/DLC detection |
| `packages/server` | Fastify API. `src/app.ts` wires everything; `src/routes/*.ts` the API; `src/catalog` the games-folder scanner; `src/metadata` IGDB/Steam/etc.; `src/auth` sign-in; `src/helper` Bandit (the AI helper); `src/mcp` the MCP endpoint for AI apps |
| `packages/client` | Download, unpack, install, play; shared by the desktop app and the `lootden` CLI (`src/cli.ts`) |
| `packages/web` | React UI. `gamepad.ts` is all controller and arrow-key navigation, `theme.ts` the themes, `api.ts` every API call |
| `packages/desktop` | Electron app: `main.ts` (windows, tray, IPC), `preload.ts` (the `window.lootden` bridge) |
| `packages/android` | Android app (Kotlin, Gradle, not an npm workspace): a WebView of the web UI with the same bridge |
| `playnite/`, `xbox-home/` | Playnite plugin (C#); the Xbox-mode home app (MSIX) |

## Commands

```sh
npm ci
npm test               # builds everything, then all node:test suites (about 550 tests, ~1 min)
npm run build          # tsc for shared/server/client + vite build of the web UI
npm run dev:server     # API on :8080 with GM_GAMES_DIR / GM_DATA_DIR
npm run dev:web        # UI on :5173 with hot reload
npm run build:desktop
npm run lootden -- list --json   # the CLI; --json on read commands
```

Node 22+. One suite: build, then
`node --disable-warning=ExperimentalWarning --test packages/server/dist/test/<name>.test.js`.
Server tests start the API in-process (`packages/server/test/helpers.ts`: `makeLibrary`,
`makeApp`) and need no network; client tests start a real server on port 0. 7-Zip must be
installed for the install tests.

## Adding things

- **A route:** in the matching `routes/*.ts`, call `requireUser`/`requireAdmin`/`requirePerson`
  first, throw `HttpProblem(status, "message for people")`, add the call to
  `packages/web/src/api.ts`, and a test in `packages/server/test`.
- **A table or column:** a new entry at the end of `MIGRATIONS`, then the Rust copy (above).
- **A setting:** document it in `docs/CONFIGURATION.md`.

## Releasing

Bump `version` in the root and every `packages/*/package.json` (and the desktop app's
`@lootden/client` dependency), `VERSION` in `packages/server/src/app.ts`, and
`package-lock.json` (`npm install --package-lock-only`); commit "LootDen x.y.z"; merge when CI
is green; the owner publishes the GitHub release `vX.Y.Z`, which builds the apps and the image.
Full steps: "Releasing" in HANDOFF.md.
