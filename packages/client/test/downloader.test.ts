import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { downloadFile } from "../src/downloader.js";

/** A file server that honours Range and If-Range like LootDen's, serving whatever `body` is now. */
function fileServer(state: { body: string; etag: string; requests: Array<Record<string, string | undefined>> }): Server {
  return createServer((req, res) => {
    state.requests.push({ range: req.headers.range, ifRange: req.headers["if-range"] as string | undefined });
    const m = /^bytes=(\d+)-$/.exec(req.headers.range ?? "");
    const ifRange = req.headers["if-range"];
    if (m && (!ifRange || ifRange === state.etag)) {
      const start = Number(m[1]);
      res.writeHead(206, { etag: state.etag, "content-range": `bytes ${start}-${state.body.length - 1}/${state.body.length}` }).end(state.body.slice(start));
      return;
    }
    res.writeHead(200, { etag: state.etag }).end(state.body);
  });
}

describe("downloadFile", () => {
  let work: string;
  let server: Server;
  let url = "";
  const state = { body: "", etag: "", requests: [] as Array<Record<string, string | undefined>> };

  before(async () => {
    work = await mkdtemp(path.join(os.tmpdir(), "gm-download-"));
    server = fileServer(state);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const a = server.address();
    url = `http://127.0.0.1:${typeof a === "object" && a ? a.port : 0}/f`;
  });
  after(async () => {
    await new Promise<void>((r) => server.close(() => r()));
    await rm(work, { recursive: true, force: true });
  });

  it("resumes a .part of the same version, sending If-Range with the ETag it saved", async () => {
    const dest = path.join(work, "same.bin");
    state.body = "AAAAABBBBB";
    state.etag = '"v1"';
    state.requests = [];
    // A first try that stopped after 5 bytes, made by a download that saved the ETag.
    await writeFile(`${dest}.part`, "AAAAA");
    await writeFile(`${dest}.part.etag`, '"v1"');
    assert.equal(await downloadFile({ url, headers: {}, dest, expectedSize: 10 }), true);
    assert.deepEqual(state.requests, [{ range: "bytes=5-", ifRange: '"v1"' }]);
    assert.equal(await readFile(dest, "utf8"), "AAAAABBBBB");
    await assert.rejects(stat(`${dest}.part.etag`), "the saved ETag is cleaned up");
  });

  it("starts over instead of splicing when the file was replaced since the .part was made", async () => {
    const dest = path.join(work, "replaced.bin");
    await writeFile(`${dest}.part`, "AAAAA");
    await writeFile(`${dest}.part.etag`, '"v1"');
    state.body = "CCCCCDDDDD";
    state.etag = '"v2"';
    state.requests = [];
    assert.equal(await downloadFile({ url, headers: {}, dest, expectedSize: 10 }), true);
    assert.equal(await readFile(dest, "utf8"), "CCCCCDDDDD", "the new file whole, not AAAAA + DDDDD");
  });

  it("saves the ETag of a fresh download while it runs, so an interrupted one can resume safely", async () => {
    const dest = path.join(work, "fresh.bin");
    state.body = "EEEEEFFFFF";
    state.etag = '"v3"';
    let seen: string | null = null;
    const onProgress = () => {
      seen ??= readFileSync(`${dest}.part.etag`, "utf8");
    };
    assert.equal(await downloadFile({ url, headers: {}, dest, expectedSize: 10, onProgress }), true);
    assert.equal(seen, '"v3"');
    assert.equal(await readFile(dest, "utf8"), "EEEEEFFFFF");
  });
});
