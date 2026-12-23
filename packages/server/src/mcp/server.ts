import { HELPER_NAME, type User } from "@lootden/shared";
import type { AppContext } from "../context.js";
import { cleanAction, cleanLibrarySearch, LIBRARY_TOOL, runAction, searchLibrary } from "../helper/actions.js";

/**
 * LootDen as an MCP server: AI apps (Claude Desktop, Claude Code, Home Assistant's assistant)
 * can search the family's library, see the PCs and send a game to a PC, as the person whose
 * API token they use, with that person's permissions and kid-safe filter.
 *
 * It speaks MCP's Streamable HTTP transport in its simplest form: stateless, one JSON-RPC
 * request per POST, a JSON reply, no server-sent events. That's all these tools need.
 */

/** Newest first; a client asking for one of these gets it, anything else gets the newest. */
export const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

type Json = Record<string, unknown>;

export interface McpCaller {
  user: User;
  admin: boolean;
}

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Json;
  annotations: Json;
  run(ctx: AppContext, who: McpCaller, args: Json): Promise<string> | string;
}

const text = (v: unknown, what: string): string => {
  if (typeof v !== "string" || !v.trim()) throw new Error(`${what} is required`);
  return v.trim();
};

const TOOLS: Tool[] = [
  {
    name: LIBRARY_TOOL.name,
    title: "Search the game library",
    description: LIBRARY_TOOL.description,
    inputSchema: LIBRARY_TOOL.input_schema,
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (ctx, who, args) => searchLibrary(ctx, who.user, cleanLibrarySearch(args)),
  },
  {
    name: "game_details",
    title: "A game's details",
    description: "One game from the library by id (from search_library): what it's about, genres, modes, age suitability, size, versions, and which PCs have it installed.",
    inputSchema: { type: "object", properties: { gameId: { type: "string", description: "The game's id from search_library" } }, required: ["gameId"], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (ctx, who, args) => {
      const id = text(args.gameId, "gameId");
      const g = ctx.library.get(id);
      if (!g || (who.user.kidMode && g.kidSafe !== true)) throw new Error("No game with that id; use search_library to find one");
      const on = ctx.presence
        .copiesByPc()
        .filter((pc) => pc.copies.some((c) => c.gameId === g.id))
        .map((pc) => pc.device);
      return JSON.stringify(
        {
          id: g.id,
          title: g.title,
          platform: g.platform,
          kind: g.kind,
          summary: g.metadata?.summary ?? null,
          genres: g.genres,
          modes: g.metadata?.gameModes ?? [],
          themes: g.metadata?.themes ?? [],
          releaseYear: g.releaseYear,
          rating: g.rating,
          kidSafe: g.kidSafe,
          controllerSupport: g.controllerSupport,
          together: g.together ?? [],
          version: g.version,
          sizeBytes: g.sizeBytes,
          installedOn: on,
        },
        null,
        2,
      );
    },
  },
  {
    name: "household_status",
    title: "The family's PCs",
    description: "The family's PCs: which are on, who used each last, and what's being played on them right now.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (ctx) => {
      const pcs = ctx.presence.pcs().map((pc) => ({ name: pc.name, online: pc.online, lastUser: pc.lastUser, lastSeenAt: pc.lastSeenAt, playing: pc.playing.map((p) => ({ who: p.name, title: p.title, since: p.startedAt })) }));
      return JSON.stringify({ pcs }, null, 2);
    },
  },
  {
    name: "send_to_pc",
    title: "Install a game on a PC",
    description:
      "Sends a game to one of the family's PCs to download and install (Send to PC). It starts when the PC's LootDen app is running. " +
      "Only for PCs the person uses, unless they're an admin. Confirm with the person first.",
    inputSchema: {
      type: "object",
      properties: { gameId: { type: "string", description: "The game's id from search_library" }, pc: { type: "string", description: "The PC's name from household_status" } },
      required: ["gameId", "pc"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (ctx, who, args) => (await runAction(ctx, who, cleanAction({ type: "install", gameId: args.gameId, pc: args.pc }))).text,
  },
  {
    name: "wake_pc",
    title: "Switch a PC on",
    description: "Switches one of the family's PCs on with Wake-on-LAN. Only for PCs the person uses, unless they're an admin.",
    inputSchema: { type: "object", properties: { pc: { type: "string", description: "The PC's name from household_status" } }, required: ["pc"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (ctx, who, args) => (await runAction(ctx, who, cleanAction({ type: "wake", pc: args.pc }))).text,
  },
];

const INSTRUCTIONS = `LootDen is this family's self-hosted game library. Use search_library to find games (and their ids) before talking about what the family has, game_details for one game, and household_status for the PCs. send_to_pc and wake_pc act on real PCs in the house: say what you're about to do and check with the person first. ${HELPER_NAME} is LootDen's own helper; you are a separate assistant.`;

const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/**
 * Answers one JSON-RPC message. Returns null for a notification (nothing to send back).
 * Tool failures are results with isError, so the model sees what went wrong; protocol
 * mistakes are JSON-RPC errors.
 */
export async function handleMcp(ctx: AppContext, who: McpCaller, message: unknown, version: string): Promise<Json | null> {
  if (!message || typeof message !== "object" || Array.isArray(message)) return rpcError(null, -32600, "Send one JSON-RPC request per POST");
  const m = message as Json;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return rpcError(m.id, -32600, "Not a JSON-RPC 2.0 request");
  const isNotification = m.id === undefined;
  const params = (m.params && typeof m.params === "object" ? m.params : {}) as Json;
  if (isNotification) return null;
  const ok = (result: Json) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return ok({
        protocolVersion: MCP_PROTOCOL_VERSIONS.includes(asked) ? asked : MCP_PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "lootden", title: "LootDen", version },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS.map(({ run: _run, ...t }) => t) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return rpcError(m.id, -32602, `Unknown tool: ${String(params.name)}`);
      const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Json;
      try {
        return ok({ content: [{ type: "text", text: await tool.run(ctx, who, args) }], isError: false });
      } catch (err) {
        return ok({ content: [{ type: "text", text: (err as Error).message }], isError: true });
      }
    }
    default:
      return rpcError(m.id, -32601, `Method not found: ${m.method}`);
  }
}
