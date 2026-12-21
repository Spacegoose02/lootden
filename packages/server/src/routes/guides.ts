import type { FastifyInstance, FastifyRequest } from "fastify";
import { HttpProblem, requireUser, type AppContext } from "../context.js";
import { GuideForbidden, GuideNotFound, type GuideInput, type GuideViewer } from "../users/guides.js";

/** Guides and quick links on a game's page: shared ones from admins, and each profile's own. */
export function guideRoutes(app: FastifyInstance, ctx: AppContext) {
  const viewer = (req: FastifyRequest): GuideViewer => {
    const p = requireUser(req);
    return { userId: p.user?.id ?? null, admin: p.role === "admin" };
  };
  /** Same rule as the game page: kids only reach kid-safe games. */
  const visible = (req: FastifyRequest, id: string) => {
    const g = ctx.library.get(id);
    if (!g || (requireUser(req).kidMode && g.kidSafe !== true)) throw new HttpProblem(404, "Game not found");
    return g;
  };
  const run = <T>(fn: () => T): T => {
    try {
      return fn();
    } catch (err) {
      if (err instanceof HttpProblem) throw err;
      if (err instanceof GuideNotFound) throw new HttpProblem(404, err.message);
      if (err instanceof GuideForbidden) throw new HttpProblem(403, err.message);
      throw new HttpProblem(400, (err as Error).message);
    }
  };
  const input = (body: unknown): GuideInput => {
    const b = (body ?? {}) as Record<string, unknown>;
    const text = (v: unknown) => (v === null ? null : typeof v === "string" ? v : undefined);
    return { title: typeof b.title === "string" ? b.title : undefined, url: text(b.url), body: text(b.body) };
  };

  app.get<{ Params: { id: string } }>("/api/games/:id/guides", async (req) => {
    const game = visible(req, req.params.id);
    return ctx.guides.list(game.id, viewer(req));
  });

  app.post<{ Params: { id: string }; Body: GuideInput & { shared?: boolean } }>("/api/games/:id/guides", async (req, reply) => {
    const game = visible(req, req.params.id);
    const guide = run(() => ctx.guides.add(game.id, input(req.body), req.body?.shared === true, viewer(req)));
    return reply.code(201).send(guide);
  });

  /** Guides by id: the game is checked too, so a kid can't edit their notes on a game they can no longer see. */
  const guideGame = (req: FastifyRequest, id: number) => {
    const gameId = ctx.guides.gameOf(id);
    if (!gameId) throw new HttpProblem(404, "No such guide");
    visible(req, gameId);
  };

  app.patch<{ Params: { id: string }; Body: GuideInput }>("/api/guides/:id", async (req) => {
    const id = Number(req.params.id);
    guideGame(req, id);
    return run(() => ctx.guides.update(id, input(req.body), viewer(req)));
  });

  app.delete<{ Params: { id: string } }>("/api/guides/:id", async (req) => {
    const id = Number(req.params.id);
    guideGame(req, id);
    run(() => ctx.guides.remove(id, viewer(req)));
    return { ok: true };
  });
}
