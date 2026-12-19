import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { GameListing } from "@lootden/shared";
import { api, type ListingResult } from "../api";
import { useAuth } from "../auth";
import { discoverPath } from "../components/Listing";
import { RequestButton } from "./Requests";

const RANGES = [30, 90, 180] as const;
const PAST = [0, 30, 90] as const;
const VIEW_KEY = "lootden.calendarView";
const DAY_MS = 86400_000;
/** How far the month grid can page: the server looks at most a year either way. */
const MONTH_LIMIT = 11;

/** "YYYY-MM-DD" for a local date. */
function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Upcoming releases, as a list grouped by month and day, or as a month grid. */
export function Calendar() {
  const { me } = useAuth();
  const canRequest = me?.role !== "admin";
  const [view, setView] = useState<"grid" | "list">(() => (localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid"));
  const [days, setDays] = useState<number>(90);
  const [platform, setPlatform] = useState<"pc" | "all">("pc");
  const [past, setPast] = useState<number>(0);
  // The month the grid shows, counted from this month.
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [data, setData] = useState<(ListingResult & { error?: string }) | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [reload, setReload] = useState(0);
  const today = isoDay(new Date());

  const pickView = (v: "grid" | "list") => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };

  // The grid asks for exactly the month on screen; the list for its chosen range.
  const shown = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1, 12);
    const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0, 12);
    const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime();
    return {
      start,
      end,
      past: Math.max(0, Math.ceil((noon - start.getTime()) / DAY_MS) + 1),
      days: Math.max(7, Math.ceil((end.getTime() - noon) / DAY_MS) + 1),
    };
  }, [offset]);
  const query = view === "grid" ? { days: shown.days, past: shown.past } : { days, past };

  useEffect(() => {
    setError("");
    setData(null);
    let live = true;
    api.calendar(query.days, platform, query.past).then(
      (d) => live && setData(d),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [query.days, query.past, platform, reload]);

  const remove = async (id: string) => {
    try {
      await api.deleteCalendarEntry(id);
      setReload((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const months = useMemo(() => {
    const out = new Map<string, { dated: Map<string, GameListing[]>; vague: GameListing[] }>();
    const later: GameListing[] = [];
    for (const item of data?.items ?? []) {
      if (!item.releaseDate) {
        later.push(item);
        continue;
      }
      const month = item.releaseDate.slice(0, 7);
      if (!out.has(month)) out.set(month, { dated: new Map(), vague: [] });
      const m = out.get(month)!;
      m.dated.set(item.releaseDate, [...(m.dated.get(item.releaseDate) ?? []), item]);
    }
    return { months: [...out.entries()], later };
  }, [data]);

  return (
    <div className="calendar">
      <div className="inline" style={{ justifyContent: "space-between" }}>
        <h1>Release calendar</h1>
        <div className="inline">
          <div className="segmented" role="tablist" aria-label="View">
            {(["grid", "list"] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} className={view === v ? "active" : ""} onClick={() => pickView(v)}>
                {v === "grid" ? "Calendar" : "List"}
              </button>
            ))}
          </div>
          <div className="segmented" role="tablist" aria-label="Platforms">
            {(["pc", "all"] as const).map((p) => (
              <button key={p} role="tab" aria-selected={platform === p} className={platform === p ? "active" : ""} onClick={() => setPlatform(p)}>
                {p === "pc" ? "PC" : "All platforms"}
              </button>
            ))}
          </div>
          {view === "list" && (
          <>
          <div className="segmented" role="tablist" aria-label="Past">
            {PAST.map((d) => (
              <button key={d} role="tab" aria-selected={past === d} className={past === d ? "active" : ""} onClick={() => setPast(d)}>
                {d === 0 ? "From today" : d === 30 ? "Last month too" : "Last 3 months too"}
              </button>
            ))}
          </div>
          <div className="segmented" role="tablist" aria-label="Range">
            {RANGES.map((d) => (
              <button key={d} role="tab" aria-selected={days === d} className={days === d ? "active" : ""} onClick={() => setDays(d)}>
                {d === 30 ? "Month" : d === 90 ? "3 months" : "6 months"}
              </button>
            ))}
          </div>
          </>
          )}
          {!me?.user?.kidMode && (
            <button className="primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
              Add a date
            </button>
          )}
        </div>
      </div>
      {adding && (
        <AddEntry
          onAdded={() => {
            setAdding(false);
            setReload((n) => n + 1);
          }}
        />
      )}
      {data?.error && <p className="error small">Couldn't load store releases right now: {data.error}</p>}
      {data && data.source && (
        <p className="muted small">
          From {data.source}, plus your wishlist and dates people added.
          {data.source === "Steam" &&
            (me?.role === "admin" ? (
              <>
                {" "}
                Steam only lists PC games and often has no exact date; add an IGDB or RAWG key in <Link to="/settings/services">Settings</Link> for a fuller calendar.
              </>
            ) : (
              " Steam only lists PC games."
            ))}
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}
      {view === "grid" && (
        <MonthGrid
          start={shown.start}
          end={shown.end}
          today={today}
          items={data?.items ?? []}
          loading={!data && !error}
          offset={offset}
          onMove={(n) => {
            setOffset(n);
            setPicked(null);
          }}
          picked={picked}
          onPick={setPicked}
          renderGame={(i) => <CalendarGame key={`${i.provider}:${i.providerId}`} item={i} onDelete={remove} canRequest={canRequest} />}
        />
      )}
      {view === "list" && data && data.items.length === 0 && <p className="muted">Nothing announced for this range.</p>}
      {view === "list" && months.months.map(([month, m]) => (
        <section key={month} className="cal-month">
          <h2>{new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
          {[...m.dated.entries()].map(([date, items]) => (
            <div key={date} className={`cal-day${date < today ? " past" : date === today ? " today" : ""}`}>
              <div className="cal-date">
                <span className="cal-dow">{new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</span>
                <span className="cal-num">{Number(date.slice(8))}</span>
              </div>
              <div className="cal-games">
                {items.map((i) => (
                  <CalendarGame key={`${i.provider}:${i.providerId}`} item={i} onDelete={remove} canRequest={canRequest} />
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
      {view === "list" && months.later.length > 0 && (
        <section className="cal-month">
          <h2>Date to be confirmed</h2>
          <div className="cal-games loose">
            {months.later.map((i) => (
              <CalendarGame key={`${i.provider}:${i.providerId}`} item={i} onDelete={remove} canRequest={canRequest} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

const MAX_IN_CELL = 3;

/** One month as a grid of weeks; pick a day to see everything out on it. */
function MonthGrid({
  start,
  end,
  today,
  items,
  loading,
  offset,
  onMove,
  picked,
  onPick,
  renderGame,
}: {
  start: Date;
  end: Date;
  today: string;
  items: GameListing[];
  loading: boolean;
  offset: number;
  onMove: (offset: number) => void;
  picked: string | null;
  onPick: (day: string | null) => void;
  renderGame: (item: GameListing) => ReactNode;
}) {
  const byDay = useMemo(() => {
    const out = new Map<string, GameListing[]>();
    for (const i of items) if (i.releaseDate) out.set(i.releaseDate, [...(out.get(i.releaseDate) ?? []), i]);
    return out;
  }, [items]);
  const cells = useMemo(() => {
    const out: (string | null)[] = Array(start.getDay()).fill(null);
    for (let d = 1; d <= end.getDate(); d++) out.push(isoDay(new Date(start.getFullYear(), start.getMonth(), d, 12)));
    while (out.length % 7) out.push(null);
    return out;
  }, [start, end]);
  // Sunday first, in the reader's own language.
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, n) => new Date(2023, 0, 1 + n, 12).toLocaleDateString(undefined, { weekday: "short" })), []);
  const pickedItems = picked ? (byDay.get(picked) ?? []) : [];

  return (
    <section className="cal-grid-wrap">
      <div className="cal-grid-nav">
        <button className="ghost" onClick={() => onMove(offset - 1)} disabled={offset <= -MONTH_LIMIT} aria-label="Previous month">
          ‹
        </button>
        <h2>{start.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
        <button className="ghost" onClick={() => onMove(offset + 1)} disabled={offset >= MONTH_LIMIT} aria-label="Next month">
          ›
        </button>
        {offset !== 0 && (
          <button className="ghost small" onClick={() => onMove(0)}>
            This month
          </button>
        )}
        {loading && <span className="muted small">Loading…</span>}
      </div>
      <div className="cal-grid" role="grid">
        {weekdays.map((w) => (
          <div key={w} className="cal-grid-dow" role="columnheader">
            {w}
          </div>
        ))}
        {cells.map((day, n) => {
          if (!day) return <div key={`blank-${n}`} className="cal-cell blank" />;
          const games = byDay.get(day) ?? [];
          const cls = `cal-cell${day === today ? " today" : ""}${day === picked ? " picked" : ""}${games.length ? " has" : ""}`;
          return (
            <button key={day} className={cls} onClick={() => onPick(day === picked ? null : day)} aria-pressed={day === picked} aria-label={`${new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}: ${games.length} ${games.length === 1 ? "release" : "releases"}`}>
              <span className="cal-cell-num">{Number(day.slice(8))}</span>
              {games.length > 0 && <span className="cal-cell-count">{games.length}</span>}
              <span className="cal-cell-games">
                {games.slice(0, MAX_IN_CELL).map((g) => {
                  const image = g.coverUrl ?? g.imageUrl;
                  return (
                    <span key={`${g.provider}:${g.providerId}`} className={`cal-cell-game${g.provider === "custom" ? " custom" : ""}${g.libraryId ? " owned" : ""}`}>
                      {image ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="cal-cell-pin">{g.provider === "custom" ? "★" : ""}</span>}
                      <span className="cal-cell-name">{g.name}</span>
                    </span>
                  );
                })}
                {games.length > MAX_IN_CELL && <span className="cal-cell-more">+{games.length - MAX_IN_CELL} more</span>}
              </span>
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="cal-picked">
          <h3>
            {new Date(`${picked}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            {picked === today && " · today"}
          </h3>
          {pickedItems.length ? <div className="cal-games">{pickedItems.map(renderGame)}</div> : <p className="muted small">Nothing out this day.</p>}
        </div>
      )}
      {!picked && !loading && byDay.size > 0 && <p className="muted small">Pick a day to see everything out on it.</p>}
      {!loading && byDay.size === 0 && <p className="muted">Nothing announced for this month.</p>}
    </section>
  );
}

/** A date of your own: a launch party, a beta weekend, a sale ending. */
function AddEntry({ onAdded }: { onAdded: () => void }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.addCalendarEntry({ title, date, note, url });
      onAdded();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <form className="panel cal-add" onSubmit={submit}>
      <div className="inline wrap">
        <input placeholder="What's happening (e.g. Elden Ring DLC launch party)" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 2, minWidth: 220 }} autoFocus />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </div>
      <div className="inline wrap">
        <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
        <input type="url" placeholder="Link (optional)" value={url} onChange={(e) => setUrl(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
        <button className="primary" disabled={!title.trim() || !date}>
          Add
        </button>
      </div>
      {error && <p className="error small">{error}</p>}
    </form>
  );
}

function CalendarGame({ item, onDelete, canRequest }: { item: GameListing; onDelete: (id: string) => void; canRequest: boolean }) {
  const image = item.coverUrl ?? item.imageUrl;
  if (item.provider === "custom") {
    return (
      <div className="cal-game custom">
        <span className="cal-cover blank cal-pin" aria-hidden="true">
          ★
        </span>
        <span>
          <strong>{item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.name}</a> : item.name}</strong>
          {item.note && <span className="muted small">{item.note}</span>}
          <span className="tag">Custom date</span>
        </span>
        {item.canDelete && (
          <button className="ghost small" title="Remove this date" onClick={() => onDelete(item.providerId)}>
            Remove
          </button>
        )}
      </div>
    );
  }
  const inner = (
    <>
      {image ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className={item.coverUrl ? "cal-cover" : "cal-wide"} /> : <span className="cal-cover blank" />}
      <span>
        <strong>{item.name}</strong>
        <span className="muted small">{[item.dateText, item.platforms.slice(0, 4).join(", "), item.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</span>
        {item.libraryId && <span className="tag in-library">In library</span>}
        {item.wishlisted && <span className="tag wished">On wishlist</span>}
      </span>
    </>
  );
  const steamApp = item.provider === "wishlist" ? item.url?.match(/\/app\/(\d+)/)?.[1] : null;
  const to = item.libraryId ? `/games/${item.libraryId}` : item.provider === "wishlist" ? (steamApp ? `/discover/steam/${steamApp}` : "/wishlist") : discoverPath(item);
  const link = (
    <Link to={to} className="cal-game">
      {inner}
    </Link>
  );
  // Upcoming games can be asked for too: approved, they're searched for until they're out.
  if (!canRequest || item.libraryId) return link;
  return (
    <div className="cal-game-line">
      {link}
      <RequestButton game={{ name: item.name, url: item.url, coverUrl: item.coverUrl ?? item.imageUrl, provider: item.provider, providerId: item.providerId }} small />
    </div>
  );
}
