import { SendToPcButton } from "../components/SendToPc";
import { ChatButtons } from "../components/ChatButtons";
import { StreamButton } from "../components/Streaming";
import { EarnersAdmin, EarnLockBanner } from "../components/EarnLock";
import { useEffect, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ANDROID_PLATFORM, ARCADE_PLATFORM, browserRomFile, platformFor, isStardew, truckGameFor, type GameDetail as Game } from "@lootden/shared";
import { api, formatBytes, type ApiError, type Candidate, type Ps2BrowserStatus } from "../api";
import { useAuth } from "../auth";
import { Badges } from "../components/Badges";
import { Cover } from "../components/Cover";
import { EmptyState, LoadError } from "../components/States";
import { ArtworkEditor } from "../components/ArtworkEditor";
import { DesktopInstall } from "../components/DesktopInstall";
import { ReleaseLookup } from "../components/ReleaseLookup";
import { SavesPanel } from "../components/SavesPanel";
import { ShelfButton } from "../components/Shelves";
import { MarkButtons, TagsPanel } from "../components/Marks";
import { CompatBadges } from "../components/Integrations";
import { TOGETHER_TAGS } from "@lootden/shared";
import { UpdatesPanel } from "../components/UpdatesPanel";
import { PreparePanel } from "../components/PreparePanel";
import { JournalPanel, ModsPanel, WorkshopPanel, VersionBanner } from "../components/GameExtras";
import { GameAchievementsPanel, GameSessionsPanel } from "../components/Achievements";
import { LocalScreenshots } from "../components/LocalScreenshots";
import { ArcadePanel, StardewModsPanel, TruckModListPanel, TruckModsPanel } from "../components/LazyPanels";
import { androidApp, bridgeError, desktop, type LocalGameCopy } from "../desktop";
import { LocalGame } from "../components/LocalGame";
import { androidBrowser } from "../android";
import { launchStoreGame, storeKey, useStoreGames } from "../components/StoreGameCard";
import { KindBadge, UpdateActions, useInstalled, versionLabel } from "../components/UpdateActions";
import type { GameSummary } from "@lootden/shared";
import { useImageTint } from "../tint";
import { RomBadge } from "../components/RomChecks";
import { LicencesPanel } from "../components/Licences";
import { useHelperGame } from "../helperGame";
import { t } from "../i18n";
import { GuidesPanel } from "../components/GameGuides";
import { ManualAdmin, ManualsPanel, TrailerPanel } from "../components/GameManuals";

/** What a game card passes along, so the page can show the cover at once while the rest loads. */
type Preview = Pick<GameSummary, "id" | "title" | "coverUrl">;

export function GameDetail() {
  const { id = "" } = useParams();
  const { me } = useAuth();
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [params] = useSearchParams();
  /** Which tab under the game's header is open; LT and RT switch them on a controller. */
  const [tab, setTab] = useState(() => params.get("tab") ?? "overview");
  const [installed, refreshInstalled] = useInstalled();
  const preview = (useLocation().state as { preview?: Preview } | null)?.preview;
  const shown = game ?? (preview?.id === id ? preview : null);
  // The page takes on the cover's colour: the glow behind it and the hero's tint (fx.css).
  const tint = useImageTint(shown?.coverUrl);
  const tintStyle = tint ? ({ "--tint": tint } as CSSProperties) : undefined;

  /** This PC's copy, when the server doesn't have the game any more (or can't be reached). */
  const [local, setLocal] = useState<{ copy: LocalGameCopy; removed: boolean } | null>(null);
  // Bandit, the AI helper, knows which game this is.
  useHelperGame(game && game.id === id ? { ref: { gameId: id }, title: game.title } : null);

  const [attempt, setAttempt] = useState(0);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    setGame(null);
    setError("");
    setGone(false);
    setLocal(null);
    api.game(id).then(setGame, async (e: ApiError) => {
      const copy = await desktop?.localGame?.(id).catch(() => null);
      if (copy) setLocal({ copy, removed: e.status === 404 });
      else {
        setGone(e.status === 404);
        setError(e.message);
      }
    });
  }, [id, attempt]);

  if (local) return <LocalGame copy={local.copy} removed={local.removed} />;
  if (error && gone)
    return (
      <EmptyState icon="📦" title="This game isn't in the library any more">
        It may have been renamed or removed from the server's games folder.
        <div>
          <Link className="button secondary" to="/library?tab=all">
            Back to the library
          </Link>
        </div>
      </EmptyState>
    );
  if (error) return <LoadError what="this game" message={error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!game && shown)
    return (
      <article className="detail detail-loading" style={tintStyle}>
        <div className="detail-bg" style={shown.coverUrl ? { backgroundImage: `url(${shown.coverUrl})` } : undefined} />
        <div className="detail-head">
          <Cover game={shown} size="hero" />
          <div className="detail-info">
            <h1>{shown.title}</h1>
            <p className="muted">Loading…</p>
          </div>
        </div>
      </article>
    );
  if (!game)
    return (
      <article className="detail detail-loading" role="status" aria-label="Loading game">
        <div className="detail-head">
          <div className="skeleton skeleton-card detail-skeleton-cover" />
          <div className="detail-info">
            <div className="skeleton skeleton-line" style={{ height: "2rem", width: "60%" }} />
            <div className="skeleton skeleton-line" style={{ width: "40%" }} />
            <div className="skeleton skeleton-line" style={{ width: "80%" }} />
          </div>
        </div>
      </article>
    );
  const m = game.metadata;
  const command = `lootden install ${game.id}`;
  const isAddon = game.kind !== "game";

  return (
    <article className="detail" style={tintStyle}>
      <div className={`detail-bg${game.backgroundUrl ? " wide" : ""}`} style={game.backgroundUrl || game.coverUrl ? { backgroundImage: `url(${game.backgroundUrl ?? game.coverUrl})` } : undefined} />
      <div className="detail-head">
        <Cover game={game} size="hero" />
        <div className="detail-info">
          <h1>{game.title}</h1>
          <p className="muted">
            {[game.releaseYear, game.genres.join(", "), formatBytes(game.sizeBytes)].filter(Boolean).join(" · ")}
          </p>
          {isAddon && (
            <p className="pkg-for">
              {game.kindReason ? <KindBadge game={game} /> : <span className="badge badge-muted">{game.kind === "dlc" ? "DLC" : "Update"}</span>}{" "}
              {game.baseGame ? (
                <>
                  for <Link to={`/games/${game.baseGame.id}`}>{game.baseGame.title}</Link>
                </>
              ) : (
                "Update only: its game isn't on the server"
              )}
              {versionLabel(game) && <span className="muted"> · {versionLabel(game)}</span>}
              {game.kindReason && <span className="muted small"> · {game.kindReason.note.replace(/^[^:]+:\s*/, "")}</span>}
            </p>
          )}
          {!isAddon && game.kindReason && (
            <p className="pkg-for">
              <KindBadge game={game} detail />
            </p>
          )}
          <Badges game={game} />
          {me?.user && !isAddon && <EarnLockBanner gameId={game.id} />}
          {game.platform === "pc" && <CompatBadges steamAppId={game.metadata?.steamAppId} />}
          {game.platform !== "pc" && game.platform !== ANDROID_PLATFORM && !isAddon && <RomBadge gameId={game.id} isAdmin={me?.role === "admin"} />}
          {me?.user && !isAddon && <ShelfButton gameId={game.id} />}
          {me?.user && !isAddon && <MarkButtons gameKey={game.id} />}
          {me?.user && !isAddon && <SendToPcButton gameId={game.id} title={game.title} sizeBytes={game.sizeBytes} platform={game.platform} />}
          {me?.user && !isAddon && <ChatButtons gameId={game.id} />}
          {!isAddon && game.platform === "pc" && <StreamButton gameId={game.id} title={game.title} />}
          <AlsoOnStores gameId={game.id} />
          {game.platform === "pc" && !isAddon && <VersionBanner gameId={game.id} isAdmin={me?.role === "admin"} />}
          {m?.ageRatings.length ? (
            <p className="muted small">Age ratings: {m.ageRatings.map((r) => `${r.organization} ${r.rating}`).join(", ")}</p>
          ) : null}
          {m?.summary && <p className="summary">{m.summary}</p>}

          {browserRomFile(game.files, platformFor(game.platform)) && <PlayInBrowserButton game={game} />}

          {isAddon ? (
            <div className="install panel">
              <UpdateActions update={game} baseTitle={game.baseGame?.title ?? null} installed={installed} onChange={refreshInstalled} />
            </div>
          ) : desktop ? (
            <DesktopInstall game={game} autoFocus={params.get("install") === "1" || document.documentElement.dataset.nav === "pad"} />
          ) : androidBrowser ? (
            <div className="install panel">
              {game.platform === "pc" ? (
                <p className="muted small">PC games can't run on Android. Stream it from a PC with Moonlight, through the LootDen Android app.</p>
              ) : (
                <a className="button primary" href={`lootden://install/${game.id}`}>
                  {t("Install on this handheld")}
                </a>
              )}
              <p className="muted small">
                {game.platform === "pc" ? "" : "Opens the LootDen Android app on this game. "}
                No app yet? It's on <Link to="/apps">Get the app</Link>.
              </p>
            </div>
          ) : game.platform === ANDROID_PLATFORM ? (
            <div className="install panel">
              <p className="muted small">
                An Android game: it installs on an Android handheld or phone with the LootDen Android app (<Link to="/apps">Get the app</Link>). Send it to one, or
                open this page on the handheld.
              </p>
            </div>
          ) : (
          <div className="install panel">
            <a className="button primary" href={`lootden://install/${game.id}`}>
              {t("Install on this PC")}
            </a>
            <p className="muted small">
              Opens the LootDen app. Or run{" "}
              <code
                role="button"
                tabIndex={0}
                onClick={() => {
                  void navigator.clipboard?.writeText(command);
                  setCopied(true);
                }}
              >
                {command}
              </code>
              {copied ? " (copied)" : ""} with the command-line client. Archives are unpacked and removed automatically.
            </p>
          </div>
          )}
          {game.platform === ARCADE_PLATFORM && !isAddon && <ArcadePanel game={game} />}
          {!isAddon && <ReleaseLookup title={game.title} autoOpen={params.get("releases") === "1"} />}
        </div>
      </div>

      {(() => {
        // The rest of the page in tabs, so the d-pad isn't a long scroll past every panel.
        const tabs: Array<[string, string]> = [
          ["overview", t("Overview")],
          ["updates", game.platform === "pc" && !isAddon ? t("Updates & mods") : t("Updates")],
          ["files", t("Saves & files")],
          ...(me?.role === "admin" ? ([["admin", t("Admin")]] as Array<[string, string]>) : []),
        ];
        const open = tabs.some(([id]) => id === tab) ? tab : "overview";
        return (
          <>
            <div className="segmented detail-tabs" role="tablist" aria-label="Game sections">
              {tabs.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={open === id} className={open === id ? "active" : ""} onClick={() => setTab(id)}>
                  {label}
                </button>
              ))}
            </div>
            {open === "overview" && (
              <>
              {me?.user && !isAddon && <JournalPanel gameId={game.id} />}
              {me?.user && !isAddon && <GameAchievementsPanel gameId={game.id} journalId={game.id} />}
              {me?.user && !isAddon && <GameSessionsPanel gameId={game.id} />}
              {me?.user && !isAddon && <TagsPanel gameKey={game.id} />}
              {!isAddon && <ManualsPanel gameId={game.id} title={game.title} />}
              {!isAddon && <GuidesPanel gameId={game.id} title={game.title} isAdmin={me?.role === "admin"} canAdd={!!me?.user} />}
              {!isAddon && <TrailerPanel gameId={game.id} title={game.title} />}
              {!isAddon && <LocalScreenshots title={m?.name ?? game.title} steamAppId={m?.steamAppId ?? null} gameId={game.id} />}

              {m?.screenshots.length ? (
                <section className="row">
                  <h2>{t("Screenshots")}</h2>
                  <div className="row-track shots">
                    {m.screenshots.map((s) => (
                      <a key={s} href={s} target="_blank" rel="noreferrer">
                        <img src={s} alt="" loading="lazy" />
                      </a>
                    ))}
                  </div>
                </section>
              ) : null}
              </>
            )}
            {open === "updates" && (
              <>
              {game.addons.length > 0 && (
                <section className="panel">
                  <h2>Updates and DLC</h2>
                  <ul className="pkg-list">
                    {game.addons.map((u) => (
                      <li key={u.id}>
                        <div className="pkg-title">
                          <Link to={`/games/${u.id}`}>{u.title}</Link>
                          <KindBadge game={u} />
                          {versionLabel(u) && <span className="muted small">{versionLabel(u)}</span>}
                          <span className="muted small">{formatBytes(u.sizeBytes)}</span>
                        </div>
                        <UpdateActions update={u} baseTitle={game.title} installed={installed} onChange={refreshInstalled} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {!isAddon && <UpdatesPanel gameId={game.id} />}
              {game.platform === "pc" && !isAddon && <ModsPanel gameId={game.id} title={game.title} />}

              {game.platform === "pc" && !isAddon && !me?.user?.kidMode && <WorkshopPanel gameId={game.id} isAdmin={me?.role === "admin"} installedHere={!!installed?.some((g) => g.gameId === game.id)} />}
              {game.platform === "pc" && !me?.user?.kidMode && truckGameFor(game.metadata?.steamAppId, game.title) && <TruckModsPanel game={truckGameFor(game.metadata?.steamAppId, game.title)!} />}
              {game.platform === "pc" && !me?.user?.kidMode && truckGameFor(game.metadata?.steamAppId, game.title) && <TruckModListPanel game={truckGameFor(game.metadata?.steamAppId, game.title)!} />}
              {game.platform === "pc" && !isAddon && me?.user && !me.user.kidMode && isStardew(game.metadata?.steamAppId, game.title) && <StardewModsPanel admin={me.role === "admin"} />}
              </>
            )}
            {open === "files" && (
              <>
              {!isAddon && <PreparePanel game={game} />}

              {!isAddon && <SavesPanel game={game} onChange={setGame} />}
              {game.platform === "ps3" && !isAddon && <LicencesPanel gameId={game.id} isAdmin={me?.role === "admin"} />}
              <section className="panel">
                <h2>{t("Files")}</h2>
                <table className="table">
                  <tbody>
                    {game.files.map((f) => (
                      <tr key={f.index}>
                        <td>
                          <a href={`/api/games/${game.id}/files/${f.index}`} download>
                            {f.path}
                          </a>
                        </td>
                        <td className="muted">{f.archive ? f.archive.toUpperCase() : ""}</td>
                        <td className="num">{formatBytes(f.size)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              </>
            )}
            {open === "admin" && (
              <>
              {me?.role === "admin" && game.platform === "pc" && <PackageAdmin game={game} onChange={setGame} />}

              {me?.role === "admin" && <AdminTools game={game} onChange={setGame} />}
              {me?.role === "admin" && !isAddon && <EarnersAdmin gameId={game.id} />}
              {me?.role === "admin" && !isAddon && <ManualAdmin gameId={game.id} />}
              </>
            )}
          </>
        );
      })()}
    </article>
  );
}

function AdminTools({ game, onChange }: { game: Game; onChange: (g: Game) => void }) {
  const [query, setQuery] = useState(game.title);
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState(game.overrides.title ?? "");
  const [version, setVersion] = useState(game.overrides.version ?? "");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel admin-tools">
      <h2>Admin</h2>
      {error && <p className="error">{error}</p>}
      <p className="muted small">
        Folder: <code>{game.source}</code>
        {game.metadata ? ` · Metadata from ${game.metadata.provider}${game.metadata.locked ? " (matched by hand)" : ""}` : " · No metadata yet"}
      </p>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => setResults(await api.searchMetadata(game.id, query)));
        }}
      >
        <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search metadata" />
        <button disabled={busy}>Find metadata</button>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          title={game.metadata?.locked ? "Fetch the hand-picked match's details again" : "Match it again with the current sources and their priority"}
          onClick={() => run(async () => onChange(await api.refreshGameMetadata(game.id)))}
        >
          ⟳ Refresh metadata
        </button>
        {game.metadata && (
          <button type="button" className="ghost" disabled={busy} onClick={() => run(async () => { await api.clearMetadata(game.id); onChange(await api.game(game.id)); })}>
            Clear match
          </button>
        )}
      </form>
      {results && (
        <div className="candidates">
          {results.length === 0 && <p className="muted">Nothing found.</p>}
          {results.slice(0, 12).map((c) => (
            <button
              key={`${c.provider}:${c.providerId}`}
              className="candidate"
              disabled={busy}
              onClick={() => run(async () => { onChange(await api.applyMetadata(game.id, c.provider, c.providerId)); setResults(null); })}
            >
              {c.coverUrl ? <img src={c.coverUrl} alt="" /> : <span className="cover-mini" />}
              <span>
                {c.name} {c.year ? `(${c.year})` : ""}
                <br />
                <small className="muted">
                  {c.provider} · {Math.round(c.score * 100)}% match
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="inline">
        <input placeholder="Title override" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title override" />
        <button disabled={busy} onClick={() => run(async () => onChange(await api.updateGame(game.id, { title: title || null })))}>
          {title ? "Set title" : "Reset title"}
        </button>
      </div>
      {game.kind === "game" && (
        <div className="inline">
          <input
            placeholder={game.overrides.version || !game.version ? "Version, e.g. 1.2.3" : `Version (from the files: ${game.version})`}
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            aria-label="Version override"
          />
          <button disabled={busy} onClick={() => run(async () => onChange(await api.updateGame(game.id, { version: version.trim() || null })))}>
            {version.trim() ? "Set version" : "Reset version"}
          </button>
        </div>
      )}
      <div className="inline">
        <label>
          Kid-safe
          <select
            value={game.overrides.kidSafe === null ? "" : String(game.overrides.kidSafe)}
            onChange={(e) => run(async () => onChange(await api.updateGame(game.id, { kidSafe: e.target.value === "" ? null : e.target.value === "true" })))}
          >
            <option value="">Automatic ({game.metadata?.ageRatings.length ? (game.kidSafe ? "yes" : "no") : "unknown"})</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </label>
        <label>
          Controller
          <select
            value={game.overrides.controllerSupport ?? ""}
            onChange={(e) => run(async () => onChange(await api.updateGame(game.id, { controllerSupport: e.target.value || null })))}
          >
            <option value="">Automatic ({game.metadata?.controllerSupport ?? "unknown"})</option>
            <option value="full">Full</option>
            <option value="partial">Partial</option>
            <option value="none">None</option>
          </select>
        </label>
      </div>
      <fieldset className="together-edit">
        <legend>
          Play together{" "}
          <small className="muted">
            {game.overrides.together === null ? "(automatic from metadata)" : "(set by hand) "}
            {game.overrides.together !== null && (
              <button type="button" className="ghost small" disabled={busy} onClick={() => run(async () => onChange(await api.setTogether(game.id, null)))}>
                Back to automatic
              </button>
            )}
          </small>
        </legend>
        {TOGETHER_TAGS.map(([tag, label]) => {
          const on = (game.together ?? []).includes(tag);
          return (
            <label key={tag} className="check">
              <input
                type="checkbox"
                checked={on}
                disabled={busy}
                onChange={() => run(async () => onChange(await api.setTogether(game.id, on ? (game.together ?? []).filter((t) => t !== tag) : [...(game.together ?? []), tag])))}
              />
              {label}
            </label>
          );
        })}
      </fieldset>
      <ArtworkEditor game={game} onChange={onChange} />
      <DeleteGame game={game} />
    </section>
  );
}

/** Admin: take the game out of the library, keeping its files in .deleted unless asked not to. */
function DeleteGame({ game }: { game: Game }) {
  const navigate = useNavigate();
  const [permanent, setPermanent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remove = async () => {
    const what = permanent
      ? `Delete ${game.title} and its files (${formatBytes(game.sizeBytes)}) for good? This can't be undone.`
      : `Remove ${game.title} from the library? Its files move to .deleted in the games folder, so you can put them back or delete them later.`;
    if (!confirm(what)) return;
    setBusy(true);
    setError("");
    try {
      await api.deleteGame(game.id, permanent);
      navigate("/library", { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="delete-game">
      <h3>Delete game</h3>
      {error && <p className="error">{error}</p>}
      <div className="inline">
        <label className="check">
          <input type="checkbox" checked={permanent} onChange={(e) => setPermanent(e.target.checked)} />
          Also delete the files from the games folder
        </label>
        <button className="danger" disabled={busy} onClick={() => void remove()}>
          {permanent ? "Delete game and files" : "Delete game"}
        </button>
      </div>
      <p className="muted small">{permanent ? "Frees the space now and can't be undone." : <>The files go to <code>.deleted</code> in the games folder. Move them back to restore the game with its settings.</>}</p>
    </div>
  );
}

/** Admin: say what an entry is (game, update or DLC) and which game an update belongs to. */
function PackageAdmin({ game, onChange }: { game: Game; onChange: (g: Game) => void }) {
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [error, setError] = useState("");
  const isAddon = game.kind !== "game";
  useEffect(() => {
    if (isAddon) api.games({ platform: "pc" }).then(setGames, () => setGames([]));
  }, [isAddon]);
  const save = (patch: { kind?: string | null; baseGameId?: string | null; setup?: string | null }) => {
    setError("");
    api.setPackage(game.id, patch).then(onChange, (e: Error) => setError(e.message));
  };
  const auto = game.packageOverrides.kind === null;
  return (
    <section className="panel">
      <h2>Game, update or DLC</h2>
      <p className="muted small">
        {auto ? `Worked out from its ${game.kindReason ? { admin: "name", folder: "folder", name: "name", size: "size next to its game", content: "files" }[game.kindReason.by] : "name"}` : "Changed by an admin"}
        {game.kindReason && auto ? ` (${game.kindReason.note})` : ""}. Updates and DLC are kept out of the library, listed under Updates, and applied over the installed game.
      </p>
      <div className="inline">
        <label>
          This is{" "}
          <select value={game.packageOverrides.kind ?? ""} onChange={(e) => save({ kind: e.target.value || null })}>
            <option value="">Automatic ({game.kind === "dlc" ? "DLC" : game.kind})</option>
            <option value="game">A full game</option>
            <option value="update">An update</option>
            <option value="dlc">DLC</option>
          </select>
        </label>
        {isAddon && (
          <label>
            for{" "}
            <select value={game.packageOverrides.baseGameId ?? ""} onChange={(e) => save({ baseGameId: e.target.value || null })}>
              <option value="">Automatic{game.packageOverrides.baseGameId === null && game.baseGame ? ` (${game.baseGame.title})` : ""}</option>
              <option value="none">No game on the server</option>
              {(games ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {!isAddon && game.platform === "pc" && (
          <label>
            Files are{" "}
            <select value={game.packageOverrides.setup ?? ""} onChange={(e) => save({ setup: e.target.value || null })}>
              <option value="">Automatic ({game.packageOverrides.setup == null && game.needsSetup ? (game.needsSetup === "disc" ? "disc image" : "installer") : "ready to play"})</option>
              <option value="none">The game, ready to play</option>
              <option value="installer">An installer</option>
              <option value="disc">A disc image</option>
            </select>
          </label>
        )}
      </div>
      {error && <p className="error small">{error}</p>}
    </section>
  );
}

/** "You also have this on Steam": the same game on this person's other stores, with Play through that store. */
function AlsoOnStores({ gameId }: { gameId: string }) {
  const { games, installed, scanned } = useStoreGames();
  const [error, setError] = useState("");
  const same = (games ?? []).filter((g) => g.libraryGameId === gameId);
  if (!same.length) return null;
  return (
    <p className="also-on-stores small">
      <span className="muted">Also on </span>
      {same.map((g) => (
        <span key={storeKey(g)} className="also-on-store">
          <span className="badge">{g.store}</span>
          {(installed.get(storeKey(g))?.launchUrl ?? g.launchUrl) && (
            <button className="small ghost" onClick={() => launchStoreGame(g, installed.get(storeKey(g)), scanned).catch((e) => setError(bridgeError(e)))}>
              {scanned && !installed.has(storeKey(g)) ? "Install there" : "Play there"}
            </button>
          )}
        </span>
      ))}
      {error && <span className="error"> {error}</span>}
    </p>
  );
}

/**
 * EmulatorJS systems always offer it. PS2 runs in TabStationToo, which needs the server to have
 * it, a PS2 BIOS uploaded, and the admin's switch on; its play page is cross-origin isolated, so
 * it opens as a fresh page load instead of an in-app navigation.
 */
function PlayInBrowserButton({ game }: { game: Game }) {
  const ps2 = Boolean(platformFor(game.platform).browserPlayer);
  const [status, setStatus] = useState<Ps2BrowserStatus | null>(null);
  useEffect(() => {
    if (ps2) api.ps2Browser().then(setStatus, () => setStatus(null));
  }, [ps2, game.id]);
  if (!ps2)
    return (
      <div className="inline">
        <Link className="button primary" to={`/play/${game.id}`}>
          ▶ Play in the browser
        </Link>
        <span className="muted small">Your save carries over to and from the desktop app.</span>
      </div>
    );
  // Switched off or not in this image: nothing to offer. Only a missing BIOS is worth a word.
  if (!status || !status.enabled || !status.installed) return null;
  if (!status.available) return <p className="muted small">PS2 in the browser: {status.reason}</p>;
  // The Android app opens it on a secure page of its own, since the server is usually plain http.
  if (androidApp && desktop?.playInBrowser) return <AndroidPs2Button gameId={game.id} />;
  // The emulator's threads need a cross-origin isolated page, which browsers only allow over https
  // (or on localhost). Over http it would only stop with a confusing "service worker" message.
  if (!window.isSecureContext)
    return (
      <p className="muted small">
        PS2 in the browser needs LootDen opened over https, and this address is plain http, so the browser won't run the emulator.{" "}
        {androidApp
          ? "Update the LootDen app to play it in the app's own player, or install ARMSX2 and use Install above."
          : "Use the desktop app, or open LootDen through an https address."}
      </p>
    );
  return (
    <div className="inline">
      <a className="button primary" href={`/play/${game.id}`}>
        ▶ Play in the browser (experimental)
      </a>
      <span className="muted small">Needs a fast PC with Chrome or Edge. Memory card saves stay in this browser; the desktop app plays PS2 best.</span>
    </div>
  );
}

function AndroidPs2Button({ gameId }: { gameId: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setError("");
    setBusy(true);
    try {
      await desktop!.playInBrowser!(gameId);
    } catch (e) {
      setError(bridgeError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <div className="inline">
        <button className="primary" disabled={busy} onClick={() => void start()}>
          ▶ Play in the browser player (experimental)
        </button>
        <span className="muted small">Slower than ARMSX2 on this handheld. Memory card saves stay on the handheld; press back twice to quit.</span>
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
