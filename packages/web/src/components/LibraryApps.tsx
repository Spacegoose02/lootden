import { useEffect, useState } from "react";
import { bridgeError, desktop, type LibraryApp } from "../desktop";

/**
 * The Library's Apps: the game launchers found on this PC and apps added by hand (Claude,
 * Discord, OBS...). Only those: the PC's other programs are never listed.
 */
export function LibraryApps() {
  const [apps, setApps] = useState<LibraryApp[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);
  // Electron has no window.prompt, so renaming is a box on the tile.
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const bridge = desktop;

  const run = async (fn: () => Promise<LibraryApp[] | void>) => {
    setError("");
    try {
      const next = await fn();
      if (next) setApps(next);
    } catch (e) {
      setError(bridgeError(e));
    }
  };
  useEffect(() => {
    if (bridge?.apps) void run(() => bridge.apps!());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!bridge?.apps) return <p className="muted">Apps are in the LootDen app for Windows and Linux. Update the app on this PC to get them.</p>;

  const launch = (a: LibraryApp) =>
    run(async () => {
      setStarting(a.id);
      try {
        await bridge.launchApp!(a.id);
      } finally {
        setTimeout(() => setStarting((s) => (s === a.id ? null : s)), 2500);
      }
    });
  const rename = () => {
    const r = renaming;
    setRenaming(null);
    const a = list.find((x) => x.id === r?.id);
    if (r && a && r.name.trim() && r.name.trim() !== a.name) void run(() => bridge.editApp!(r.id, { name: r.name.trim() }));
  };

  const list = apps ?? [];
  const shown = list.filter((a) => showHidden || editing || !a.hidden);
  const launchers = shown.filter((a) => a.kind === "launcher");
  const custom = shown.filter((a) => a.kind === "custom");
  const hiddenCount = list.filter((a) => a.hidden).length;

  const tiles = (items: LibraryApp[]) => (
    <div className="app-tiles" data-nav-zone>
      {items.map((a) => (
        <div key={a.id} className={`app-tile${a.hidden ? " hidden-app" : ""}${a.missing ? " missing" : ""}`}>
          <button className="app-launch" onClick={() => void launch(a)} disabled={editing || starting === a.id || a.missing} title={a.missing ? `Not found at ${a.path}` : a.path ?? a.name}>
            {a.icon ? <img className={a.customPicture ? "app-picture" : undefined} src={a.icon} alt="" /> : <span className="app-initial" aria-hidden="true">{a.name.slice(0, 1).toUpperCase()}</span>}
            <span className="app-name">{a.name}</span>
            {starting === a.id && <span className="muted small">Starting…</span>}
            {a.missing && <span className="muted small">File not found</span>}
          </button>
          {editing && renaming?.id === a.id ? (
            <form
              className="app-edit"
              onSubmit={(e) => {
                e.preventDefault();
                rename();
              }}
            >
              <input autoFocus value={renaming.name} maxLength={60} aria-label="Name" onChange={(e) => setRenaming({ id: a.id, name: e.target.value })} />
              <button className="small" type="submit">
                Save
              </button>
              <button className="ghost small" type="button" onClick={() => setRenaming(null)}>
                Cancel
              </button>
            </form>
          ) : editing && (
            <div className="app-edit">
              {a.kind === "custom" && (
                <button className="ghost small" onClick={() => setRenaming({ id: a.id, name: a.name })}>
                  Rename
                </button>
              )}
              {bridge.setAppPicture && (
                <button className="ghost small" onClick={() => void run(() => bridge.setAppPicture!(a.id))}>
                  Picture
                </button>
              )}
              {a.customPicture && bridge.resetAppPicture && (
                <button className="ghost small" title="Go back to the program's own icon" onClick={() => void run(() => bridge.resetAppPicture!(a.id))}>
                  Reset picture
                </button>
              )}
              <button className="ghost small" onClick={() => void run(() => bridge.editApp!(a.id, { hidden: !a.hidden }))}>
                {a.hidden ? "Show" : "Hide"}
              </button>
              {a.kind === "custom" && (
                <button className="ghost small danger" onClick={() => void run(() => bridge.removeApp!(a.id))}>
                  Remove
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="library-apps">
      <div className="filters panel">
        <button onClick={() => void run(() => bridge.addApp!())}>+ Add an app</button>
        <button className={editing ? "secondary active" : "ghost"} aria-pressed={editing} onClick={() => { setEditing(!editing); setRenaming(null); }}>
          {editing ? "Done" : "Edit"}
        </button>
        <button className="ghost" onClick={() => void run(() => bridge.apps!(true))}>
          Look for launchers again
        </button>
        {hiddenCount > 0 && !editing && (
          <label className="check">
            <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
            Show hidden ({hiddenCount})
          </label>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {apps === null ? (
        <p className="muted">Looking for launchers…</p>
      ) : (
        <>
          <h3>Game launchers</h3>
          {launchers.length ? tiles(launchers) : <p className="muted">No game launchers found on this PC{hiddenCount && !showHidden ? " that aren't hidden" : ""}.</p>}
          <h3>My apps</h3>
          {custom.length ? (
            tiles(custom)
          ) : (
            <p className="muted">Add the apps you want next to your games, like Claude, Discord or OBS: pick the program or a shortcut to it. Only what you add shows here.</p>
          )}
        </>
      )}
    </div>
  );
}
