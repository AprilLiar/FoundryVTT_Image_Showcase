/*
 * Test runner. It serves the repository, opens the harness page in headless Chromium and runs
 * every test module in this folder. The Foundry-specific glue (sheets, data model, hooks) cannot
 * run here, only the pure DOM and logic modules can.
 *
 * Requirements: Node 20+ and Playwright (`require("playwright")` must resolve).
 * Run:  node tests/run.mjs [name-filter]
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { startServer } from "./server.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const filter = process.argv[2] ?? "";

const MODULES = [
  "./media.test.mjs",
  "./grid.test.mjs",
  "./item-form.test.mjs",
  "./timeline.test.mjs",
  "./overlay.test.mjs",
  "./presentation.test.mjs",
  "./media-playback.test.mjs",
  "./smoke.test.mjs",
  "./host.test.mjs"
];

const server = await startServer(root);
const browser = await chromium.launch();
let failed = 0;
let passed = 0;

try {
  for (const file of MODULES) {
    let tests;
    try {
      tests = (await import(file)).default;
    } catch (error) {
      if (error.code === "ERR_MODULE_NOT_FOUND" && String(error.message).includes(file.slice(2))) continue;
      throw error;
    }
    for (const test of tests) {
      const title = `${file.slice(2, -9)}: ${test.name}`;
      if (filter && !title.includes(filter)) continue;
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      try {
        await page.goto(`${server.url}/tests/harness.html`);
        await page.waitForFunction(() => globalThis.harnessReady === true);
        await test.run({ page, server, errors });
        if (errors.length) throw new Error(`Uncaught page errors: ${errors.join(" | ")}`);
        passed++;
        console.log(`  ok   ${title}`);
      } catch (error) {
        failed++;
        console.log(`  FAIL ${title}\n       ${String(error.message ?? error).split("\n").join("\n       ")}`);
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
