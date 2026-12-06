import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { DlcCandidate, DlcShareJob } from "@lootden/shared";
import { api } from "../api";
import { useLive } from "../live";

/**
 * Admin: DLC a household PC installed outside LootDen (the store's own DLC installer for a
 * DRM-free game) that the server doesn't have. Share asks that PC to upload the files the DLC
 * added, as a DLC package; the other PCs with the game then add it.
 */
export function DlcFromPc() {
  const [data, setData] = useState<{ candidates: DlcCandidate[]; jobs: DlcShareJob[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const load = () => api.libraryDlc().then(setData, () => {});
  useEffect(() => void load(), []);
  useLive("library", () => void load());

  if (!data || (!data.candidates.length && !data.jobs.length)) return null;
  const jobFor = (gameId: string) => data.jobs.find((j) => j.gameId === gameId && (j.state === "waiting" || j.state === "uploading"));

  const start = async (c: DlcCandidate, device: string) => {
    setBusy(c.gameId);
    setError("");
    try {
      await api.shareDlcFromPc(c.gameId, device);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const recent = data.jobs.filter((j) => j.state === "done" || j.state === "failed").slice(0, 5);
  return (
    <article className="panel pkg-group refresh-panel">
      <h2>DLC on your PCs</h2>
      <p className="muted small">
        DLC installed on a PC outside LootDen, such as with GOG's own DLC installer, that the server doesn't have yet. Share asks the PC to upload the files the DLC added; it then shows up here
        as DLC for the game, and the other PCs with the game add it.
      </p>
      {error && <p className="error small">{error}</p>}
      <ul className="pkg-list">
        {data.candidates.map((c) => {
          const job = jobFor(c.gameId);
          const sharers = c.pcs.filter((p) => p.shareable);
          return (
            <li key={c.gameId}>
              <div className="pkg-title">
                <Link to={`/games/${c.gameId}`}>{c.title}</Link>
                <span className="small">{c.dlc.map((d) => d.name).join(", ")}</span>
                <span className="muted small">
                  On {c.pcs.map((p) => `${p.device}${p.online ? "" : " (offline)"}`).join(", ")}
                  {!sharers.length && ". LootDen can't tell which files are the DLC on these PCs (the game was installed before LootDen kept file lists, or by a setup program); use Upload to server on the game's page there to upload the whole copy instead."}
                </span>
              </div>
              <div className="pkg-actions">
                {job ? (
                  <span className="muted small">{job.state === "waiting" ? `Waiting for ${job.device}…` : `${job.device} is uploading…`}</span>
                ) : (
                  sharers.slice(0, 3).map((p) => (
                    <button key={p.device} className="small" disabled={busy === c.gameId} onClick={() => void start(c, p.device)} title={p.online ? "" : "Starts when that PC comes on (within a day)"}>
                      Share from {p.device}
                    </button>
                  ))
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {recent.length > 0 && (
        <ul className="pkg-list">
          {recent.map((j) => (
            <li key={j.ticket}>
              <div className="pkg-title">
                {j.state === "done" && j.packageId ? <Link to={`/games/${j.packageId}`}>{j.title} DLC</Link> : <span>{j.title} DLC</span>}
                <span className={j.state === "failed" ? "error small" : "muted small"}>
                  {j.state === "done" ? `Shared from ${j.device}: ${j.names.join(", ")}` : `Couldn't share from ${j.device}`}
                  {j.message ? `: ${j.message}` : ""}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
