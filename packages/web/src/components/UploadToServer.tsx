import { useEffect, useState } from "react";
import { compareVersion, effectiveVersion, versionLabel as v, type GameDetail } from "@lootden/shared";
import { api } from "../api";
import { desktop, type InstalledGame } from "../desktop";

/**
 * Admin, on an installed game's page: put this PC's copy on the server as the library copy,
 * when it's newer. The same refresh as the Updates page's "Newer copies on your PCs", but it
 * works when LootDen can't tell the copy is newer (the game updated itself, and its exe isn't
 * numbered like the releases): the admin says which version it is.
 */
export function UploadToServer({ game, installed, disabled }: { game: GameDetail; installed: InstalledGame; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState("");
  const [device, setDevice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  useEffect(() => {
    void desktop?.info().then((i) => setDevice(i.hostname), () => {});
  }, []);

  const library = game.latestVersion ?? game.version;
  /** Matches the server: newer than the library copy, and at least its newest update (applying it makes a full copy of it). */
  const behind = (x: string) => (!!game.version && compareVersion(x, game.version) <= 0) || (!!game.latestVersion && compareVersion(x, game.latestVersion) < 0);
  const detected = effectiveVersion(installed).version;
  useEffect(() => {
    if (open && !version && detected && !behind(detected)) setVersion(detected);
  }, [open]);

  if (!device) return null;
  const clean = version.trim().replace(/^v(?=\d)/i, "");
  const tooOld = !!clean && behind(clean);

  const send = async () => {
    const ok = window.confirm(
      `Upload this PC's copy of ${game.title} (${v(clean)}) as the library copy?\n\n` +
        `The server's copy${library ? ` (${v(library)})` : ""} and the updates it makes unnecessary move to .replaced in the games folder once the upload is in. DLC stays.`,
    );
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await api.refreshFromPc(game.id, device, clean);
      setSent(clean);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (sent) return <p className="muted small">Zipping and uploading this PC's copy ({v(sent)}) starts within half a minute. Its progress shows here and on the activity board.</p>;
  if (!open)
    return (
      <p className="muted small">
        <button className="small ghost" disabled={disabled} onClick={() => setOpen(true)} title="Replace the server's copy with this PC's, when this PC has a newer version">
          Upload to server
        </button>{" "}
        This PC has a newer version than the server{library ? ` (${v(library)})` : ""}? Put its copy in the library for everyone.
      </p>
    );
  return (
    <div className="notice small">
      <p>
        Upload this PC's copy as the library copy. The server has {library ? v(library) : "no version recorded"}
        {detected ? `; LootDen reads this PC's copy as ${v(detected)}` : ""}. Enter the version this copy is really at (check the game's title screen or launcher).
      </p>
      <div className="inline">
        <label>
          Version{" "}
          <input value={version} placeholder="1.4" size={12} autoFocus onChange={(e) => setVersion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && clean && !tooOld && void send()} />
        </label>
        <button className="small" disabled={busy || disabled || !clean || tooOld} onClick={() => void send()}>
          {busy ? "Asking…" : "Upload and replace"}
        </button>
        <button className="small ghost" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {tooOld && <p className="error small">That isn't newer than the server's {library ? v(library) : "copy"}.</p>}
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
