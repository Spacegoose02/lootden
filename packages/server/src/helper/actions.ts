import { cleanSmartRules, HELPER_NAME, type User } from "@lootden/shared";
import type { AppContext } from "../context.js";

/**
 * Things Bandit can offer to do: send a game to a PC, wake a PC, make a shelf. He never does them
 * himself. His answer ends with an [[action {...}]] line, the app shows it as a button, and only
 * when the person presses it does the browser call POST /api/helper/action. That runs with the
 * person's own permissions, the same checks as doing it by hand.
 */
export type HelperAction =
  | { type: "install"; gameId: string; pc: string }
  | { type: "wake"; pc: string }
  | { type: "shelf"; name: string; emoji?: string; gameIds?: string[]; rules?: unknown; household?: boolean };

export const ACTION_PROMPT = `You can also offer to do things in LootDen for them. You never do them yourself: you offer, and LootDen shows a button they press to go ahead. To offer one, end your answer with exactly one line like this (JSON on one line, nothing after it):
[[action {"type":"install","gameId":"<id>","pc":"<PC name>"}]]   send a game to a PC to download and install
[[action {"type":"wake","pc":"<PC name>"}]]   switch a PC on (Wake-on-LAN)
[[action {"type":"shelf","name":"<name>","emoji":"<one emoji>","gameIds":["<id>",...]}]]   a shelf with these games
[[action {"type":"shelf","name":"<name>","rules":{...}}]]   a smart shelf that fills itself; rules can have genres (list), platform, tags (list), played (true/false), installed (true/false), together (true for co-op/party games), kidSafe, minRating (0-100), fromYear, toYear, addedDays, search, sort (title/added/rating/release/random), limit
Only use PC names from the house list below, and only game ids that search_library gave you. Say in words what the button will do, ask if they'd like it, and never say it's done. Offer at most one action per answer, and only when they ask for something to be done.`;

/** Most games one library search returns to the AI. */
const MAX_RESULTS = 25;

/** What the AI may ask search_library for. Every field is optional; all of them narrow the list. */
export interface LibrarySearch {
  query?: string;
  genre?: string;
  platform?: string;
  together?: boolean;
  installedOn?: string;
  sort?: "title" | "added" | "release" | "rating";
  limit?: number;
}

/** The search_library tool as the API sees it. */
export const LIBRARY_TOOL = {
  name: "search_library",
  description:
    "Searches the family's LootDen game library and returns matching games, one per line: id | title | platform | genres | release year | rating (0-100) | ways to play together | PCs it's installed on. " +
    "Use it before recommending or offering to install a game, to find what the family actually has and the game's id. Call it with no fields for a sample of the newest games. " +
    `Returns at most ${MAX_RESULTS} games per call and says how many matched, so narrow the search (genre, together, platform) rather than paging.`,
  input_schema: {
    type: "object" as const,
    properties: {
      query: { type: "string", description: "Words in the title, e.g. \"zelda\"" },
      genre: { type: "string", description: "One genre, e.g. \"Racing\", \"Platform\", \"Puzzle\"" },
      platform: { type: "string", description: "\"pc\", \"emulated\" (any console) or a console id such as \"snes\" or \"ps2\"" },
      together: { type: "boolean", description: "true for games people can play together (co-op, split screen, party)" },
      installedOn: { type: "string", description: "Only games installed on this PC (a name from the PC list)" },
      sort: { type: "string", enum: ["title", "added", "release", "rating"], description: "Order; the default is newest added first" },
      limit: { type: "integer", minimum: 1, maximum: MAX_RESULTS },
    },
    additionalProperties: false,
  },
};

/** The tool's input, checked: it came from the AI, so nothing is trusted. Throws on a wrong type. */
export function cleanLibrarySearch(raw: unknown): LibrarySearch {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("search_library takes an object");
  const r = raw as Record<string, unknown>;
  const out: LibrarySearch = {};
  for (const k of ["query", "genre", "platform", "installedOn"] as const) {
    if (r[k] === undefined || r[k] === null || r[k] === "") continue;
    if (typeof r[k] !== "string") throw new Error(`${k} is text`);
    out[k] = (r[k] as string).trim().slice(0, 100);
  }
  if (r.together !== undefined && r.together !== null) {
    if (typeof r.together !== "boolean") throw new Error("together is true or false");
    out.together = r.together;
  }
  if (r.sort !== undefined && r.sort !== null) {
    if (!["title", "added", "release", "rating"].includes(r.sort as string)) throw new Error("sort is title, added, release or rating");
    out.sort = r.sort as LibrarySearch["sort"];
  }
  if (r.limit !== undefined && r.limit !== null) {
    const n = Number(r.limit);
    if (!Number.isInteger(n) || n < 1) throw new Error(`limit is a whole number from 1 to ${MAX_RESULTS}`);
    out.limit = Math.min(n, MAX_RESULTS);
  }
  return out;
}

/** Runs search_library for this person: kid profiles only find kid-safe games. */
export function searchLibrary(ctx: AppContext, user: User, search: LibrarySearch): string {
  const installed = new Map<string, string[]>();
  for (const pc of ctx.presence.copiesByPc()) for (const c of pc.copies) installed.set(c.gameId, [...(installed.get(c.gameId) ?? []), pc.device]);
  const sort = search.sort ?? "added";
  let games = ctx.library.list({
    ...(user.kidMode ? { kidSafe: true } : {}),
    ...(search.query ? { search: search.query } : {}),
    ...(search.genre ? { genre: search.genre } : {}),
    ...(search.platform ? { platform: search.platform } : {}),
    sort,
    order: sort === "title" ? "asc" : "desc",
  });
  if (search.together) games = games.filter((g) => g.together?.length);
  if (search.installedOn) {
    const pc = search.installedOn.toLowerCase();
    games = games.filter((g) => installed.get(g.id)?.some((d) => d.toLowerCase() === pc));
  }
  const shown = games.slice(0, search.limit ?? MAX_RESULTS);
  const lines = shown.map((g) =>
    [g.id, g.title, g.platform, g.genres.join(", ") || "-", g.releaseYear ?? "-", g.rating ?? "-", g.together?.join(", ") || "-", installed.get(g.id)?.join(", ") || "-"].join(" | "),
  );
  if (!games.length) return "No games in the library match that. Try fewer or broader filters.";
  return `${games.length} game${games.length === 1 ? "" : "s"} matched${games.length > shown.length ? `, showing ${shown.length}` : ""}:\n${lines.join("\n")}`;
}

/** What the house has, for the prompt: the PCs, and how to find games (the library is a tool, not a list). */
export function houseContext(ctx: AppContext, user: User): string {
  const pcs = ctx.presence.pcs().map((pc) => {
    const who = pc.lastUser ? `, used by ${pc.lastUser}` : "";
    const now = pc.playing[0] ? `, ${pc.playing[0].name} is playing ${pc.playing[0].title}` : "";
    return `${pc.name}: ${pc.online ? "on" : "off"}${who}${now}`;
  });
  const count = ctx.library.list(user.kidMode ? { kidSafe: true } : {}).length;
  return [
    ACTION_PROMPT,
    `The family's PCs:\n${pcs.join("\n") || "(none yet: the LootDen app hasn't run on any PC)"}`,
    `The game library has ${count} game${count === 1 ? "" : "s"}. Use search_library to see what's in it before you recommend, name or offer to install one of the family's games.`,
  ].join("\n\n");
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Checks an action from the browser (it came from the AI, so nothing is trusted). */
export function cleanAction(raw: unknown): HelperAction {
  const a = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (a.type === "install") {
    const gameId = str(a.gameId, 300);
    const pc = str(a.pc, 100);
    if (!gameId || !pc) throw new Error("Which game, and which PC?");
    return { type: "install", gameId, pc };
  }
  if (a.type === "wake") {
    const pc = str(a.pc, 100);
    if (!pc) throw new Error("Which PC?");
    return { type: "wake", pc };
  }
  if (a.type === "shelf") {
    const name = str(a.name, 60);
    if (!name) throw new Error("Give the shelf a name");
    const gameIds = Array.isArray(a.gameIds) ? [...new Set(a.gameIds.map((x) => str(x, 300)).filter(Boolean))].slice(0, 200) : undefined;
    const rules = cleanSmartRules(a.rules) ?? undefined;
    if (!rules && !gameIds?.length) throw new Error("The shelf needs games or rules");
    return { type: "shelf", name, emoji: str(a.emoji, 8) || undefined, gameIds: rules ? undefined : gameIds, rules, household: a.household === true };
  }
  throw new Error(`${HELPER_NAME} can't do that yet`);
}

/** Runs an action the person said yes to, with their own permissions. Returns what happened, in words. */
export async function runAction(ctx: AppContext, who: { user: User; admin: boolean }, action: HelperAction): Promise<{ text: string; link?: string }> {
  const { user, admin } = who;
  const pcOk = (pc: string) => {
    if (!ctx.presence.pcs().some((p) => p.name === pc)) throw new Error(`LootDen doesn't know a PC called ${pc}`);
    if (!admin && ctx.presence.lastUserOf(pc) !== user.id) throw new Error("You can do that on PCs you use. Ask a grown-up for the others.");
  };
  if (action.type === "install") {
    pcOk(action.pc);
    const game = ctx.library.get(action.gameId, false);
    if (!game || (user.kidMode && game.kidSafe !== true)) throw new Error("That game isn't in the library");
    if (game.kind !== "game") throw new Error("Updates and DLC are applied from the Updates page");
    ctx.presence.send(action.pc, user.displayName, { kind: "install", gameId: game.id, title: game.title });
    const on = ctx.presence.pcs().find((p) => p.name === action.pc)?.online;
    return { text: on ? `${game.title} is on its way to ${action.pc}.` : `${game.title} will install on ${action.pc} when it next comes on.`, link: `/games/${game.id}` };
  }
  if (action.type === "wake") {
    pcOk(action.pc);
    await ctx.presence.wakePc(action.pc);
    return { text: `Sent ${action.pc} the wake-up signal. It should be on in a minute.` };
  }
  const id = ctx.shelves.create(user.id, admin, { name: action.name, emoji: action.emoji ?? null, household: action.household === true && admin, rules: action.rules ?? null });
  let added = 0;
  for (const gameId of action.gameIds ?? []) {
    const g = ctx.library.get(gameId, false);
    if (!g || (user.kidMode && g.kidSafe !== true)) continue;
    ctx.shelves.addGame(id, user.id, admin, gameId);
    added++;
  }
  return { text: action.rules ? `Made the smart shelf "${action.name}". It fills itself as games match.` : `Made the shelf "${action.name}" with ${added} game${added === 1 ? "" : "s"}.`, link: "/library" };
}
