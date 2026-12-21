import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GameGuide } from "@lootden/shared";
import { api } from "../api";
import { t } from "../i18n";

/**
 * Guides & links on a game's page: one click to a wiki, a walkthrough video or your own notes.
 * Shared ones come from admins and show for everyone; the rest are the profile's own.
 */
export function GuidesPanel({ gameId, title, isAdmin, canAdd }: { gameId: string; title: string; isAdmin: boolean; canAdd: boolean }) {
  const [guides, setGuides] = useState<GameGuide[] | null>(null);
  const [reading, setReading] = useState<GameGuide | null>(null);
  const [editing, setEditing] = useState<GameGuide | "new" | null>(null);
  const load = () => api.guides(gameId).then(setGuides, () => setGuides([]));
  useEffect(() => {
    setGuides(null);
    setEditing(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);
  if (!guides) return null;
  // Nothing to show and nothing to add (the service token): stay out of the way.
  if (!guides.length && !canAdd && !isAdmin) return null;
  return (
    <section className="panel guides">
      <div className="guides-head">
        <h2>{t("Guides & links")}</h2>
        {(canAdd || isAdmin) && editing === null && (
          <button className="ghost small" onClick={() => setEditing("new")}>
            ＋ {t("Add")}
          </button>
        )}
      </div>
      {!guides.length && editing === null && <p className="muted small">{t("Keep a wiki page, a walkthrough video or your own notes here, one click away.")}</p>}
      {guides.length > 0 && (
        <ul className="guide-list">
          {guides.map((g) => (
            <li key={g.id}>
              {g.body ? (
                <button className="secondary guide-open" onClick={() => setReading(g)}>
                  📝 {g.title}
                </button>
              ) : (
                <a className="button secondary guide-open" href={g.url!} target="_blank" rel="noreferrer">
                  🔗 {g.title}
                </a>
              )}
              {g.shared ? <span className="badge" title={t("Everyone sees this one")}>{t("Everyone")}</span> : null}
              {g.canEdit && (
                <button className="ghost small" aria-label={`${t("Edit")} ${g.title}`} onClick={() => setEditing(g)}>
                  ✎
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing !== null && (
        <GuideForm
          gameId={gameId}
          guide={editing === "new" ? null : editing}
          isAdmin={isAdmin}
          canAddOwn={canAdd}
          onDone={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
      {reading && <GuideReader guide={reading} gameTitle={title} onClose={() => setReading(null)} />}
    </section>
  );
}

/** A written guide over the page, like the manual reader. B or Esc closes it; the right stick scrolls it. */
function GuideReader({ guide, gameTitle, onClose }: { guide: GameGuide; gameTitle: string; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    // Capture, and mark it handled, so the same Esc doesn't also go back a page once the reader is gone.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  // On the body, not in the panel: a panel's backdrop blur would make "fixed" mean "inside the panel".
  return createPortal(
    <div className="manual-viewer guide-reader" role="dialog" aria-modal="true" aria-label={`${gameTitle}: ${guide.title}`}>
      <div className="manual-bar">
        <strong>
          {gameTitle} · {guide.title}
        </strong>
        {guide.url && (
          <a className="button ghost" href={guide.url} target="_blank" rel="noreferrer">
            🔗 {t("Open the link")}
          </a>
        )}
        <button ref={close} className="secondary" onClick={onClose}>
          {t("Close")}
        </button>
      </div>
      <div className="guide-text" data-pad-scroll="">
        {guide.body}
      </div>
    </div>,
    document.body,
  );
}

/** Add or edit a guide: a name, a link, some text, or a link with notes. */
function GuideForm({ gameId, guide, isAdmin, canAddOwn, onDone }: { gameId: string; guide: GameGuide | null; isAdmin: boolean; canAddOwn: boolean; onDone: () => void }) {
  const [name, setName] = useState(guide?.title ?? "");
  const [url, setUrl] = useState(guide?.url ?? "");
  const [body, setBody] = useState(guide?.body ?? "");
  // The service token (an admin with no profile) can only add shared ones.
  const [shared, setShared] = useState(guide?.shared ?? !canAddOwn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const fields = { title: name, url: url.trim() || null, body: body.trim() || null };
  return (
    <form
      className="guide-form"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => (guide ? api.updateGuide(guide.id, fields) : api.addGuide(gameId, { ...fields, shared })));
      }}
    >
      <label className="field">
        <span className="field-label">{t("Name")}</span>
        <input ref={first} value={name} maxLength={200} placeholder={t("Walkthrough, wiki, cheats…")} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">{t("Link")}</span>
        <input inputMode="url" value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} />
      </label>
      <label className="field wide">
        <span className="field-label">{t("Your guide or notes")}</span>
        <textarea rows={5} value={body} placeholder={t("Paste a guide, or write the steps you always forget")} onChange={(e) => setBody(e.target.value)} />
      </label>
      {!guide && isAdmin && canAddOwn && (
        <label className="toggle-row">
          <span>{t("Show for everyone")}</span>
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
        </label>
      )}
      {error && <p className="error small">{error}</p>}
      <div className="row-actions">
        <button disabled={busy || (!url.trim() && !body.trim())}>{guide ? t("Save") : t("Add")}</button>
        <button type="button" className="ghost" disabled={busy} onClick={onDone}>
          {t("Cancel")}
        </button>
        {guide && (
          <button type="button" className="ghost danger" disabled={busy} onClick={() => void run(() => api.deleteGuide(guide.id))}>
            {t("Delete")}
          </button>
        )}
      </div>
    </form>
  );
}
