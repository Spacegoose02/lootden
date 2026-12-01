import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ANDROID_PLATFORM, EMULATORS, platformFor, recompsFor, RECOMP_LOOKS, type GameDetail, type RecompInfo } from "@lootden/shared";
import { api, formatBytes } from "../api";
import { useAuth } from "../auth";
import { androidApp, bridgeError, desktop, useDesktopGame, type AndroidEmulatorChoice, type Drive, type GameBananaModView, type RecompLookView, type RecompModsView, type RecompSettingView, type RecompSetup } from "../desktop";
import { GameJobStatus, useGameJob } from "./BackgroundJobs";
import { VerifyFiles } from "./DownloadQueue";
import { GameRunner } from "./LinuxSteam";
import { LaunchOptionsPanel, PlayWithButtons, useLaunchOptions } from "./LaunchOptions";
import { UploadToServer } from "./UploadToServer";

/** Install / play / uninstall panel shown inside the desktop app. */
export function DesktopInstall({ game, autoFocus }: { game: GameDetail; autoFocus: boolean }) {
  const { installed, loose, progress, refresh, setProgress } = useDesktopGame(game.id);
  const job = useGameJob(game.id);
  const { me } = useAuth();
  const navigate = useNavigate();
  const [drives, setDrives] = useState<Drive[]>([]);
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const pcGame = (installed?.platform ?? "pc") === "pc";
  /** An Android game (an APK), which the Android app installs and opens like any other app. */
  const apkGame = game.platform === ANDROID_PLATFORM;
  const launch = useLaunchOptions(installed && pcGame ? `lootden:${game.id}` : null);
  /** Recomps that play this console game, and which are set up on this PC. */
  const [added, setAdded] = useState<RecompInfo[]>([]);
  useEffect(() => {
    if (game.platform !== "pc" && desktop?.recomps) void api.recomps().then((r) => setAdded(r.added), () => {});
  }, [game.platform]);
  const recomps = pcGame ? [] : recompsFor(game, added);
  const [recompSetup, setRecompSetup] = useState<RecompSetup[] | null>(null);
  const recompKey = recomps.map((r) => r.id).join(",");
  useEffect(() => {
    if (recompKey && desktop?.recomps) void desktop.recomps().then((r) => setRecompSetup(r.recomps), () => {});
  }, [recompKey]);
  /** Android: the emulator that plays this system on the handheld. */
  const [androidEmu, setAndroidEmu] = useState<AndroidEmulatorChoice | null>(null);
  useEffect(() => {
    if (androidApp && game.platform !== "pc") void desktop?.androidEmulators?.().then((list) => setAndroidEmu(list.find((x) => x.platform === game.platform) ?? null), () => {});
  }, [game.platform]);
  const readyRecomps = recomps.filter((r) => recompSetup?.find((x) => x.id === r.id)?.installed);
  /** Running and paused, followed from the app's events (waits and messages come in between). */
  /** The PC at home this install is copying from, when it isn't the server. */
  const [peerFrom, setPeerFrom] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const p = progress;
    if (!p) return;
    if (p.type === "peer") setPeerFrom(p.device);
    if (p.type === "done" || p.type === "error" || p.type === "cancelled") setPeerFrom(null);
    if (p.type === "playing") setRunning(true);
    if (p.type === "stopped" || p.type === "error") {
      setRunning(false);
      setPaused(false);
    }
    if (p.type === "suspended") setPaused(true);
    if (p.type === "resumed") setPaused(false);
  }, [progress]);

  useEffect(() => {
    if (!desktop) return;
    void Promise.all([desktop.info(), desktop.drives()]).then(([info, d]) => {
      setTarget(info.installDir);
      setDrives(d);
      if (info.installing.includes(game.id)) setBusy(true);
    });
  }, [game.id]);
  useEffect(() => {
    if (autoFocus) button.current?.focus();
  }, [autoFocus, installed]);
  // After uploading an installed copy the game has a new id on the server.
  useEffect(() => {
    if (progress?.type === "prepare" && progress.done && progress.newId && progress.newId !== game.id) navigate(`/games/${progress.newId}`, { replace: true });
  }, [progress, game.id, navigate]);

  if (!desktop) return null;
  const bridge = desktop;
  if (!androidApp && apkGame) {
    return (
      <div className="install panel">
        <p>
          <strong>This is an Android game.</strong> It installs on an Android handheld or phone with the LootDen Android app: send it there, or open this page in
          the app.
        </p>
        <p className="muted small">
          The Android app is on <Link to="/apps">Get the app</Link>.
        </p>
      </div>
    );
  }
  if (androidApp && game.platform === "pc") {
    return (
      <div className="install panel">
        <p>
          <strong>PC games don't run on Android.</strong> Play it here with <strong>📺 Stream</strong> above (Moonlight on this handheld, Sunshine on the PC), or send it to a PC.
        </p>
        <p className="muted small">The Stream button shows once a PC has the game in Sunshine: set that up on the PC under Settings, You, This computer.</p>
      </div>
    );
  }
  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(bridgeError(e));
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const driveFor = (p: string) => drives.filter((d) => p.toLowerCase().startsWith(d.path.toLowerCase())).sort((a, b) => b.path.length - a.path.length)[0];
  const drive = driveFor(target);
  const lowSpace = drive && drive.freeBytes < game.sizeBytes * (game.packed ? 2 : 1);

  const p = progress;
  const emulatorName = androidApp
    ? androidEmu
      ? (androidEmu.using ?? "another app")
      : undefined
    : game.platform !== "pc"
      ? EMULATORS.find((e) => e.id === platformFor(game.platform).emulator)?.name
      : undefined;
  // PS2 through RetroArch (its Play! core) runs few games: point at ARMSX2, which plays far more.
  const armsx2 = androidEmu?.options.find((o) => o.id === "armsx2");
  const androidHint = androidEmu
    ? game.platform === "ps3"
      ? androidEmu.using === "ARMSX3"
        ? "Plays in ARMSX3. Install the PS3 firmware in ARMSX3 once. For folder games, give ARMSX3 All files access (its GitHub build has it); a PKG goes to ARMSX3's installer on its first play."
        : androidEmu.using
          ? null
          : "PS3 games play in ARMSX3: get it from Google Play or GitHub (Profile, This handheld has a button), then install the PS3 firmware in it once. LootDen starts games in it once it's installed."
      : game.platform === "switch" && !androidEmu.using
      ? "Switch games play in Eden (or Citron): get it from its own site, then in it install your prod.keys and the firmware zip from LootDen's BIOS folder once (Get BIOS files from the server on the Emulators page puts them there)."
      : game.platform === "switch" && androidEmu.using
      ? `Plays in ${androidEmu.using}. Install your prod.keys and firmware in it once (Get BIOS files from the server on the Emulators page puts them in LootDen's BIOS folder). Updates and DLC install from its own menu.`
      : game.platform === "ps2" && armsx2 && !armsx2.installed && (androidEmu.using === "RetroArch" || !androidEmu.using)
      ? `For PS2, get ARMSX2 from Google Play (Profile, This handheld has a button): it plays far more PS2 games than ${androidEmu.using ? "RetroArch's Play! core" : "anything else"}, and LootDen starts games in it once it's installed.`
      : androidEmu.using === "RetroArch" && androidEmu.core
      ? `Plays in RetroArch with its ${androidEmu.core} core: get it once in RetroArch's Main Menu, Online Updater, Core Downloader. Saves follow you to your PCs.`
      : androidEmu.using
        ? null
        : `No emulator for ${androidEmu.name} found on this handheld, so Android asks which app to open it with. Pick one under Profile, This handheld.`
    : null;
  const downloading = busy && p?.type === "download";
  const pct = downloading ? (p.received / Math.max(1, p.total)) * 100 : 0;

  const setupMessage = p?.type === "prepare" ? p : null;
  // A finished job's last word stays; while one runs, the activity board's copy is shown (it survives leaving the page).
  const lastMessage = setupMessage && (setupMessage.done || !job) ? setupMessage : null;

  // Downloaded, but it's still the installer: run it once here before anything can be played.
  if (installed && installed.needsSetup && !installed.installedDir && (installed.platform ?? "pc") === "pc") {
    const what = installed.needsSetup === "disc" ? "a disc image" : "the game's installer";
    return (
      <div className="install panel">
        <div className="inline">
          {bridge.runSetup ? (
            <button ref={button} className="primary" disabled={busy} onClick={() => run(() => bridge.runSetup!(game.id))}>
              {busy ? "Installing…" : "Run installer"}
            </button>
          ) : null}
          {bridge.setLocation && (
            <button className="secondary" disabled={busy} title="Pick the folder the game is installed in and the program that starts it" onClick={() => run(() => bridge.setLocation!(game.id))}>
              Already installed
            </button>
          )}
          <button className="secondary" onClick={() => run(() => bridge.openFolder(game.id))}>
            Open folder
          </button>
          <button className="ghost" onClick={() => run(() => bridge.uninstall(game.id))}>
            Uninstall
          </button>
        </div>
        <p className="muted small">
          This download is {what}, not the game yet. {bridge.runSetup ? "Run installer sets it up in an Installed folder inside" : "Update the app to run it from here, or run setup.exe yourself in"} <code>{installed.dir}</code>
          {bridge.runSetup ? ", then Play starts the game." : "."}
          {bridge.setLocation && " Installed it yourself already? Already installed lets you pick its folder and the program that starts it."}
        </p>
        <GameJobStatus job={job} last={lastMessage} notice />
        {error && error !== lastMessage?.message && <p className="error small">{error}</p>}
      </div>
    );
  }

  if (installed) {
    // An admin who just ran an installer can put the installed game on the server for everyone.
    const canUpload = me?.role === "admin" && !!game.needsSetup && !!installed.installedDir && !!bridge.uploadInstalled;
    // An admin whose copy is newer than the library's (an update applied here, or the game updated itself) can make it the library copy.
    const canRefresh = me?.role === "admin" && !canUpload && pcGame && game.platform === "pc" && game.kind === "game" && !androidApp;
    return (
      <div className="install panel">
        <div className="inline">
          {(pcGame || apkGame || emulatorName || running) && <button ref={button} className="primary" disabled={busy || running} onClick={() => run(() => bridge.play(game.id))}>
            {running ? (paused ? "Paused" : "Playing…") : emulatorName ? `▶ Play in ${emulatorName}` : launch.state?.profile?.defaultAction ? `▶ Play with ${launch.state.profile.actions.find((a) => a.id === launch.state!.profile!.defaultAction)?.name ?? "mods"}` : "▶ Play"}
          </button>}
          {!pcGame && !apkGame && !emulatorName && !running && !recomps.length && <span className="muted small">{platformFor(game.platform).note ?? `LootDen has no emulator for ${platformFor(game.platform).name} yet.`}</span>}
          {!running && <PlayWithButtons profile={launch.state?.profile ?? null} disabled={busy} onPlay={(id) => void run(() => bridge.play(game.id, id))} />}
          {!running &&
            bridge.recomps &&
            recomps.map((r) =>
              recompSetup?.find((x) => x.id === r.id)?.installed ? (
                <button key={r.id} className="secondary" disabled={busy} title={`${r.name}: a native PC version of ${r.game}`} onClick={() => void run(() => bridge.play(game.id, `recomp:${r.id}`))}>
                  ▶ Play with {r.name}
                </button>
              ) : (
                <button
                  key={r.id}
                  className="secondary"
                  disabled={busy}
                  title={`Downloads ${r.name} from github.com/${r.repo}`}
                  onClick={() =>
                    void run(async () => {
                      await bridge.installRecomp!(r.id);
                      setRecompSetup((await bridge.recomps!()).recomps);
                    })
                  }
                >
                  Set up {r.name}
                </button>
              ),
            )}
          {running && bridge.suspend && pcGame && (
            <button className="secondary" onClick={() => void bridge.suspend!(game.id).catch((e) => setError(bridgeError(e)))}>
              {paused ? "▶ Resume" : "⏸ Pause game"}
            </button>
          )}
          {pcGame && <GameRunner gameId={game.id} />}
          <button className="secondary" onClick={() => run(() => bridge.openFolder(game.id))}>
            Open folder
          </button>
          {pcGame && <VerifyFiles gameId={game.id} />}
          {pcGame && bridge.setLocation && (
            <button className="ghost" disabled={busy || running} title="Point LootDen at a different install folder or program" onClick={() => run(() => bridge.setLocation!(game.id))}>
              Change folder or program
            </button>
          )}
          <button className="ghost" onClick={() => run(() => bridge.uninstall(game.id))}>
            Uninstall
          </button>
        </div>
        {canUpload && (
          <p className="notice small">
            <button className="small" disabled={busy || !!job} onClick={() => run(() => bridge.uploadInstalled!(game.id))}>
              Upload installed game
            </button>{" "}
            The server still has the installer. Uploading this installed copy means everyone after you gets a ready-to-play download.
          </p>
        )}
        {canRefresh && <UploadToServer game={game} installed={installed} disabled={busy || running || !!job} />}
        <GameJobStatus job={job} last={lastMessage} />
        {androidHint && <p className="muted small">{androidHint}</p>}
        <p className="muted small">
          Installed in <code>{installed.installedDir ?? installed.dir}</code>
          {p?.type === "stopped" ? ` · last session ${Math.round(p.seconds / 60)} min` : ""}
        </p>
        {error && error !== lastMessage?.message && <p className="error small">{error}</p>}
        {readyRecomps.map((r) => (
          <RecompSettingsPanel key={r.id} recomp={r} />
        ))}
        {readyRecomps.map((r) => (
          <RecompModsPanel key={r.id} recomp={r} />
        ))}
        {launch.state && <LaunchOptionsPanel launchKey={`lootden:${game.id}`} title={game.title} state={launch.state} onSaved={() => void launch.reload()} />}
      </div>
    );
  }

  return (
    <div className="install panel">
      {loose.length > 0 && bridge.adopt && (
        <p className="notice small">
          Found a copy at <code>{loose[0]}</code>.{" "}
          <button className="small" disabled={busy} onClick={() => run(() => bridge.adopt!(game.id, loose[0]!))}>
            Use this copy
          </button>{" "}
          Installing instead downloads into that folder, reusing any files that are already complete.
        </p>
      )}
      <div className="inline">
        <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Install location" disabled={busy}>
          {[...new Set([target, ...drives.map((d) => (d.path.endsWith("\\") ? `${d.path}Games` : `${d.path.replace(/\/$/, "")}/${androidApp ? "ROMs" : "Games"}`))])]
            .filter(Boolean)
            .map((dir) => {
              const d = driveFor(dir);
              return (
                <option key={dir} value={dir}>
                  {dir}
                  {d ? ` (${formatBytes(d.freeBytes)} free)` : ""}
                </option>
              );
            })}
        </select>
        <button className="ghost" disabled={busy} onClick={async () => { const dir = await bridge.chooseFolder(); if (dir) setTarget(dir); }}>
          Choose folder…
        </button>
      </div>
      <div className="inline">
        <button
          ref={button}
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              setProgress(null);
              await bridge.setInstallDir(target);
              await bridge.install(game.id, target);
            })
          }
        >
          {busy ? "Installing…" : game.needsSetup ? `Download installer (${formatBytes(game.sizeBytes)})` : `Install (${formatBytes(game.sizeBytes)})`}
        </button>
        {busy && (
          <button className="ghost" onClick={() => bridge.cancel(game.id)}>
            Cancel
          </button>
        )}
      </div>
      {lowSpace && <p className="error small">Only {formatBytes(drive!.freeBytes)} free on that drive.</p>}
      {busy && p && (
        <div className="progress">
          <div className="meter">
            <div style={{ width: `${p.type === "extract" ? 100 : pct}%` }} />
            <span>
              {p.type === "download" && `${peerFrom ? `Copying from ${peerFrom}` : "Downloading"} ${p.index + 1}/${p.count} · ${formatBytes(p.received)} of ${formatBytes(p.total)}`}
              {p.type === "extract" && `Unpacking ${p.archive}`}
              {p.type === "removed" && "Cleaning up archives"}
              {p.type === "start" && "Starting…"}
              {p.type === "queued" && p.message}
              {p.type === "peer" && `Copying from ${p.device}…`}
              {p.type === "downloaded" && "Downloaded"}
            </span>
          </div>
        </div>
      )}
      {p?.type === "cancelled" && <p className="muted small">Cancelled. Installing again resumes where it stopped.</p>}
      {error && p?.type !== "cancelled" && <p className="error small">{error}</p>}
      <p className="muted small">
        {apkGame
          ? "Android's installer asks you to confirm, then the game is on this handheld's home screen and under Library, On this handheld."
          : "Archives are unpacked and removed automatically once the download finishes."}
      </p>
    </div>
  );
}

/** A recomp's own settings (from its recomplauncher.json) and its look, changed here instead of in its files. */
function RecompSettingsPanel({ recomp }: { recomp: RecompInfo }) {
  const [settings, setSettings] = useState<RecompSettingView[]>([]);
  const [look, setLook] = useState<RecompLookView | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    void desktop?.recompSettings?.(recomp.id).then(setSettings, () => {});
    void desktop?.recompLook?.(recomp.id).then(setLook, () => {});
  }, [recomp.id]);
  const showLook = !!look && !!desktop?.setRecompLook && (look.available || look.look !== "off");
  if ((!settings.length || !desktop?.setRecompSetting) && !showLook) return null;
  const pick = async (id: string, choice: number) => {
    setError("");
    try {
      setSettings(await desktop!.setRecompSetting!(recomp.id, id, choice));
    } catch (e) {
      setError(bridgeError(e));
    }
  };
  const pickLook = async (id: string) => {
    setError("");
    try {
      setLook(await desktop!.setRecompLook!(recomp.id, id));
    } catch (e) {
      setError(bridgeError(e));
    }
  };
  const lookHelp = RECOMP_LOOKS.find((l) => l.id === look?.look)?.help;
  return (
    <details className="recomp-settings">
      <summary>{recomp.name} settings</summary>
      {settings.map((s) => (
        <label key={s.id} className={s.disabled ? "muted" : undefined}>
          {s.label}{" "}
          <select value={s.current} disabled={s.disabled} onChange={(e) => void pick(s.id, Number(e.target.value))}>
            {s.current < 0 && <option value={-1}>Custom</option>}
            {s.choices.map((c, i) => (
              <option key={i} value={i}>
                {c}
              </option>
            ))}
          </select>
          {s.help && <span className="muted small"> {s.help}</span>}
        </label>
      ))}
      {showLook && (
        <label className={look!.available ? undefined : "muted"}>
          Look{" "}
          <select value={look!.look} disabled={!look!.available} onChange={(e) => void pickLook(e.target.value)}>
            {RECOMP_LOOKS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <span className="muted small"> {look!.available ? `${lookHelp ?? ""} Uses ReShade, downloaded from reshade.me the first time.` : look!.reason}</span>
        </label>
      )}
      {error && <p className="error small">{error}</p>}
    </details>
  );
}

/** Mods for a recomp from Thunderstore and GameBanana: the ones on this PC, and each site's most liked. */
function RecompModsPanel({ recomp }: { recomp: RecompInfo }) {
  const [data, setData] = useState<RecompModsView | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [banana, setBanana] = useState<GameBananaModView[] | null>(null);
  const [bananaQuery, setBananaQuery] = useState("");
  const [bananaBusy, setBananaBusy] = useState(false);
  useEffect(() => {
    if (open && !data) void desktop?.recompMods?.(recomp.id).then(setData, (e) => setError(bridgeError(e)));
  }, [open, recomp.id]);
  const searchBanana = async (q: string) => {
    if (!desktop?.gamebananaMods) return;
    setBananaBusy(true);
    setError("");
    try {
      setBanana(await desktop.gamebananaMods(recomp.id, q));
    } catch (e) {
      setError(bridgeError(e));
    } finally {
      setBananaBusy(false);
    }
  };
  useEffect(() => {
    if (data?.gamebanana && banana === null) void searchBanana("");
  }, [data?.gamebanana]);
  if (!desktop?.recompMods) return null;
  const act = async (full: string, fn: () => Promise<RecompModsView["installed"]>) => {
    setBusy(full);
    setError("");
    try {
      const installed = await fn();
      setData((d) => (d ? { ...d, installed } : d));
    } catch (e) {
      setError(bridgeError(e));
    } finally {
      setBusy(null);
    }
  };
  const have = new Set(data?.installed.map((m) => m.full));
  const q = query.trim().toLowerCase();
  const shown = (data?.available ?? []).filter((m) => !have.has(m.full) && (!q || `${m.name} ${m.owner} ${m.description}`.toLowerCase().includes(q))).slice(0, 20);
  return (
    <details className="recomp-settings" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{recomp.name} mods</summary>
      {!data && !error && <p className="muted small">Loading mods…</p>}
      {data && (
        <>
          {data.installed.length > 0 && (
            <ul className="bios-list">
              {data.installed.map((m) => (
                <li key={m.full}>
                  <span className="ok">✓</span> {m.name} <span className="muted small">{m.version}{m.dep ? " · needed by another mod" : ""}{m.full.startsWith("gamebanana:") ? " · GameBanana" : ""}</span>{" "}
                  <button className="small ghost" disabled={!!busy} onClick={() => void act(m.full, () => desktop!.removeRecompMod!(recomp.id, m.full))}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data.others.length > 0 && <p className="muted small">Also in the mods folder, put there by hand: {data.others.join(", ")}</p>}
          {data.community && (
            <>
              <h4>Thunderstore</h4>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${data.available.length} mods`} aria-label="Search Thunderstore mods" />
              <ul className="bios-list">
                {shown.map((m) => (
                  <li key={m.full}>
                    {m.name} <span className="muted small">by {m.owner} · {m.version} · {m.downloads.toLocaleString()} downloads</span>{" "}
                    <button className="small" disabled={!!busy} onClick={() => void act(m.full, () => desktop!.installRecompMod!(recomp.id, m.full))}>
                      {busy === m.full ? "Installing…" : "Install"}
                    </button>
                    {m.description && <div className="muted small">{m.description}</div>}
                  </li>
                ))}
              </ul>
              <p className="muted small">
                From <a href={`https://thunderstore.io/c/${data.community}/`} target="_blank" rel="noreferrer">thunderstore.io/c/{data.community}</a>.
              </p>
            </>
          )}
          {data.gamebanana && desktop.gamebananaMods && desktop.installGamebananaMod && (
            <>
              <h4>GameBanana</h4>
              <form
                className="inline"
                onSubmit={(e) => {
                  e.preventDefault();
                  void searchBanana(bananaQuery);
                }}
              >
                <input value={bananaQuery} onChange={(e) => setBananaQuery(e.target.value)} placeholder="Search GameBanana" aria-label="Search GameBanana mods" />
                <button className="small" disabled={bananaBusy}>
                  {bananaBusy ? "Searching…" : "Search"}
                </button>
              </form>
              <ul className="bios-list">
                {(banana ?? []).filter((m) => !have.has(`gamebanana:${m.id}`)).slice(0, 20).map((m) => (
                  <li key={m.id}>
                    <a href={m.page} target="_blank" rel="noreferrer">{m.name}</a> <span className="muted small">by {m.owner}{m.category ? ` · ${m.category}` : ""} · {m.likes.toLocaleString()} likes</span>{" "}
                    <button className="small" disabled={!!busy} onClick={() => void act(`gamebanana:${m.id}`, () => desktop!.installGamebananaMod!(recomp.id, m.id))}>
                      {busy === `gamebanana:${m.id}` ? "Installing…" : "Install"}
                    </button>
                  </li>
                ))}
                {banana?.length === 0 && <li className="muted small">Nothing found.</li>}
              </ul>
              <p className="muted small">
                From <a href={`https://gamebanana.com/games/${data.gamebanana}`} target="_blank" rel="noreferrer">gamebanana.com</a>. Only files that passed GameBanana's virus scan are installed; mods that
                need more than copying files say how on their page.
              </p>
            </>
          )}
          <p className="muted small">Mods take effect the next time the game starts; turn them on or off in its own Mods menu.</p>
        </>
      )}
      {error && <p className="error small">{error}</p>}
    </details>
  );
}
