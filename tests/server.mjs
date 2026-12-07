import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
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

/**
 * Start a static file server for the repository root.
 * Generated fixture images are served from /fixtures/<width>x<height>-<rrggbb>.png.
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
