import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { makePng } from "./png.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".hbs": "text/plain; charset=utf-8"
};

/** Whether ffmpeg is installed, which the video fixtures need. */
export const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

const clipDir = hasFfmpeg ? mkdtempSync(join(tmpdir(), "isc-clips-")) : null;
const clipCache = new Map();

/**
 * Generate a small webm clip (VP8 video plus an Opus tone) of the given length in tenths of a second.
 * @param {number} tenths
 * @returns {Promise<Buffer>}
 */
async function makeClip(tenths) {
  if (!clipCache.has(tenths)) {
    const file = join(clipDir, `clip-${tenths}.webm`);
    const seconds = (tenths / 10).toFixed(1);
    const result = spawnSync(
      "ffmpeg",
      ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `testsrc=size=160x90:rate=10:duration=${seconds}`, "-f", "lavfi", "-i", `sine=frequency=440:duration=${seconds}`, "-c:v", "libvpx", "-b:v", "100k", "-c:a", "libopus", "-shortest", file],
      { stdio: "ignore" }
    );
    if (result.status !== 0) throw new Error("ffmpeg could not create the test clip");
    clipCache.set(tenths, await readFile(file));
  }
  return clipCache.get(tenths);
}

/**
 * Start a static file server for the repository root.
 * Generated fixture images are served from /fixtures/<width>x<height>-<rrggbb>.png and short video
 * clips (needs ffmpeg) from /fixtures/clip-<tenths of a second>.webm.
 * @param {string} root  Repository root directory
 * @returns {Promise<{url: string, close: () => Promise<void>}>}
 */
export async function startServer(root) {
  const base = resolve(root);
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);

      const fixture = /^\/fixtures\/(\d+)x(\d+)-([0-9a-f]{6})\.png$/i.exec(path);
      if (fixture) {
        const [, w, h, hex] = fixture;
        const rgb = [0, 2, 4].map(i => Number.parseInt(hex.slice(i, i + 2), 16));
        response.writeHead(200, { "Content-Type": "image/png" });
        response.end(makePng(Number(w), Number(h), rgb));
        return;
      }

      const clip = /^\/fixtures\/clip-(\d+)\.webm$/.exec(path);
      if (clip && hasFfmpeg) {
        response.writeHead(200, { "Content-Type": "video/webm" });
        response.end(await makeClip(Number(clip[1])));
        return;
      }

      const file = normalize(join(base, path === "/" ? "/tests/harness.html" : path));
      if (!file.startsWith(base)) {
        response.writeHead(403).end();
        return;
      }
      const body = await readFile(file);
      response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end("not found");
    }
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise(done => server.close(done))
  };
}
