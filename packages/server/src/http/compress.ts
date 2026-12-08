import type { FastifyInstance } from "fastify";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const br = promisify(brotliCompress);
const gz = promisify(gzip);

/** Content types worth compressing. Not text/event-stream (the live stream must arrive at once) and not games or pictures. */
const COMPRESSIBLE = /^(application\/(json|javascript|xml|manifest\+json)|text\/(html|css|plain|javascript|xml|calendar)|image\/svg\+xml)\b/;
/** Below this the headers cost more than compression saves. */
const MIN_BYTES = 1024;

/** The best encoding the client accepts: brotli, then gzip ("br;q=0" turns one off). */
export function pickEncoding(accept: string | undefined): "br" | "gzip" | null {
  const allowed = new Map<string, number>();
  for (const part of (accept ?? "").toLowerCase().split(",")) {
    const [name, ...params] = part.trim().split(";");
    if (!name) continue;
    const q = params.map((p) => /^\s*q=([\d.]+)/.exec(p)?.[1]).find(Boolean);
    allowed.set(name, q === undefined ? 1 : Number(q));
  }
  const ok = (n: string) => (allowed.get(n) ?? allowed.get("*") ?? 0) > 0;
  return ok("br") ? "br" : ok("gzip") ? "gzip" : null;
}

/**
 * Compresses the API's JSON and other text on the way out, so a big library list reaches phones
 * and handhelds on Wi-Fi at a fraction of its size. Streams (game files, images, the live event
 * stream) are left alone; the web UI's own files are compressed when it's built (see the static
 * route's preCompressed).
 */
export function compressResponses(app: FastifyInstance): void {
  app.addHook("onSend", async (req, reply, payload) => {
    if (typeof payload !== "string" && !Buffer.isBuffer(payload)) return payload;
    if (reply.hasHeader("content-encoding") || req.method === "HEAD") return payload;
    if (!COMPRESSIBLE.test(String(reply.getHeader("content-type") ?? ""))) return payload;
    const body = typeof payload === "string" ? Buffer.from(payload) : payload;
    if (body.length < MIN_BYTES) return payload;
    const vary = reply.getHeader("vary");
    reply.header("vary", vary ? `${String(vary)}, Accept-Encoding` : "Accept-Encoding");
    const encoding = pickEncoding(req.headers["accept-encoding"]);
    if (!encoding) return payload;
    // Brotli's default level is far too slow to run per request; 4 is about gzip's speed and still smaller.
    const out = encoding === "br" ? await br(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } }) : await gz(body, { level: 6 });
    reply.header("content-encoding", encoding);
    reply.removeHeader("content-length");
    return out;
  });
}
