import type { FastifyInstance, FastifyReply } from "fastify";
import { HttpProblem, requirePerson, requireUser, type AppContext } from "../context.js";
import { handleMcp } from "../mcp/server.js";

/**
 * POST /api/mcp: LootDen's MCP endpoint (see mcp/server.ts). Signs in like the rest of the API,
 * normally with a personal API token from Profile as "Authorization: Bearer ...".
 */
export function mcpRoutes(app: FastifyInstance, ctx: AppContext, version: string) {
  app.post("/api/mcp", async (req, reply) => {
    // A page on another site must not drive this with the person's cookie (MCP asks servers to check Origin).
    const origin = req.headers.origin;
    if (origin) {
      let host = "";
      try {
        host = new URL(origin).host;
      } catch {
        host = "";
      }
      if (host !== req.headers.host) throw new HttpProblem(403, "Requests from other sites aren't allowed");
    }
    const principal = requireUser(req);
    const user = requirePerson(req);
    const answer = await handleMcp(ctx, { user, admin: principal.role === "admin" }, req.body, version);
    if (!answer) return reply.code(202).send();
    return answer;
  });
  // Stateless: no server-to-client stream and no sessions to end.
  const notHere = async (_req: unknown, reply: FastifyReply) => reply.code(405).header("allow", "POST").send({ error: "LootDen's MCP endpoint takes POST only" });
  app.get("/api/mcp", notHere);
  app.delete("/api/mcp", notHere);
}
