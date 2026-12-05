import { useEffect, useRef, useState } from "react";
import { api, formatBytes, type ClientFile, type ReleaseFetch } from "../api";

const OFFICIAL_REPO = "Spacegoose02/lootden";

/** Admin side of the Get the app page: upload builds, or pull the latest GitHub release. */
export function AdminApps({ onMessage }: { onMessage: (m: string) => void }) {
  const [files, setFiles] = useState<ClientFile[]>([]);
  const [repo, setRepo] = useState(() => {
    try {
      // The project's own releases unless you've pointed it at a fork; the repository was
      // called game-manager before the rename.
      return (localStorage.getItem("gm-release-repo") ?? OFFICIAL_REPO).replace(/^Spacegoose02\/game-manager$/i, OFFICIAL_REPO);
    } catch {
      return OFFICIAL_REPO;
    }
  });
  const [busy, setBusy] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Awaited<ReturnType<typeof api.clientSource>>>(null);
  const load = () => {
    api.clientSource().then(setSource, () => {});
    return api.clients().then(setFiles, (e: Error) => onMessage(e.message));
  };
  useEffect(() => {
    void load();
  }, []);

  const [progress, setProgress] = useState("");

  /** Follows a release fetch on the server until it's done; the downloads can take many minutes. */
  const follow = async (first: ReleaseFetch): Promise<string> => {
    let job: ReleaseFetch | null = first;
    let misses = 0;
    while (job?.running) {
      setProgress(job.total ? `Fetching ${job.tag ?? "the release"}: ${job.done} of ${job.total} files${job.current ? ` (${job.current})` : ""}…` : "Asking GitHub for the latest release…");
      await new Promise((r) => setTimeout(r, 2000));
      try {
        job = await api.releaseFetch();
        misses = 0;
      } catch (e) {
        // A blip (or the server restarting) shouldn't end it; give up after about a minute.
        if (++misses > 30) throw e;
      }
    }
    setProgress("");
    if (!job) return "The server restarted during the fetch. Try again.";
    if (job.error) throw new Error(job.error);
    const old = job.removed.length ? `, removed ${job.removed.length} older ${job.removed.length === 1 ? "build" : "builds"}` : "";
    return `Fetched ${job.files.length} files from ${job.tag}${old}`;
  };

  // A fetch still running from before (say, the page was reloaded) is picked up again.
  useEffect(() => {
    api.releaseFetch().then((job) => job?.running && void run("github", () => follow(job)), () => {});
  }, []);

  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label);
    try {
      onMessage(await fn());
      await load();
    } catch (e) {
      onMessage((e as Error).message);
    } finally {
      setProgress("");
      setBusy("");
    }
  };

  return (
    <section className="panel" id="apps">
      <h2>App downloads</h2>
      <p className="muted small">
        Files here show on the <a href="/apps">Get the app</a> page for everyone. They live in <code>/data/clients</code>, so you can also copy them
        there directly.
      </p>
      <p className="muted small">
        {source
          ? `From ${source.repo} ${source.tag}. Newer releases are fetched by themselves and replace the older builds (last checked ${new Date(source.checkedAt ?? source.fetchedAt).toLocaleString()}), and the desktop apps update from here.`
          : "Once you get a release from GitHub, newer ones are fetched by themselves, older builds are removed, and the desktop apps update from here."}
      </p>
      <div className="inline">
        <input placeholder={`GitHub repository, e.g. ${OFFICIAL_REPO}`} value={repo} onChange={(e) => setRepo(e.target.value)} style={{ flex: 1 }} />
        <button
          disabled={!!busy || !repo.trim()}
          onClick={() =>
            run("github", async () => {
              try {
                localStorage.setItem("gm-release-repo", repo.trim());
              } catch {
                // not remembered
              }
              return follow(await api.fetchRelease(repo.trim()));
            })
          }
        >
          {busy === "github" ? "Fetching…" : "Get latest release"}
        </button>
        <button className="secondary" disabled={!!busy} onClick={() => input.current?.click()}>
          {busy === "upload" ? "Uploading…" : "Upload files"}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const picked = [...(e.target.files ?? [])];
            e.target.value = "";
            if (picked.length)
              void run("upload", async () => {
                for (const f of picked) await api.uploadClient(f);
                return `Uploaded ${picked.length} file${picked.length > 1 ? "s" : ""}`;
              });
          }}
        />
      </div>
      {progress && <p className="muted small">{progress}</p>}
      <ul className="list">
        {files.map((f) => (
          <li key={f.name}>
            <span>
              {f.name} <small className="muted">({f.kind}, {formatBytes(f.size)})</small>
            </span>
            <button className="ghost" disabled={!!busy} onClick={() => confirm(`Remove ${f.name}?`) && run("rm", async () => (await api.deleteClient(f.name), `Removed ${f.name}`))}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
