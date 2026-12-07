import assert from "node:assert/strict";
import { hasFfmpeg } from "./server.mjs";

/*
 * Multi-client simulation. One page hosts several "clients", each with its own controller and its
 * own container element, sharing one fake world: the stored user records and a server clock.
 * Writing a record notifies every client, like Foundry's updateUser hook does.
 */
async function setupWorld(page, { allowLocalDismiss = true, allowYoutube = true } = {}) {
  await page.evaluate(
    async ({ allowLocalDismiss, allowYoutube }) => {
      const { PresentationController } = await import("/scripts/present/controller.mjs");
      const { Overlay } = await import("/scripts/present/overlay.mjs");
      const { createPictureButton } = await import("/scripts/present/picture-button.mjs");
      const { buildRecord } = await import("/scripts/present/record.mjs");

      const world = {
        t0: Date.now() - 100_000,
        store: new Map(),
        clients: new Map(),
        counter: 0,
        options: { allowLocalDismiss, allowYoutube },
        serverNow() {
          return Date.now() - this.t0;
        },
        broadcast() {
          setTimeout(() => {
            for (const client of this.clients.values()) client.controller.sync();
          }, 0);
        },
        addClient(name, userId, isGM = false) {
          const container = document.createElement("div");
          container.dataset.client = name;
          document.body.append(container);
          const notices = [];
          const env = {
            userId,
            isGM,
            now: () => world.serverNow(),
            wallNow: () => Date.now(),
            randomId: () => `rec${++world.counter}`,
            readRecords: () => [...world.store].map(([id, raw]) => ({ userId: id, raw })),
            async writeOwn(record, { ifId } = {}) {
              if (record) world.store.set(userId, JSON.parse(JSON.stringify(record)));
              else {
                const stored = world.store.get(userId);
                if (!stored) return;
                if (ifId && stored.id !== ifId) return;
                world.store.delete(userId);
              }
              world.broadcast();
            },
            async clearUser(id) {
              world.store.delete(id);
              world.broadcast();
            },
            createOverlay: (record, hooks) =>
              new Overlay(record, { now: () => world.serverNow(), parent: container, canForceClose: isGM && record.userId !== userId, hooks }),
            showPictureButton: onClick => createPictureButton({ onClick, parent: container }).remove,
            allowLocalDismiss: () => world.options.allowLocalDismiss,
            allowYoutube: () => world.options.allowYoutube,
            notify: (type, key) => notices.push(`${type}:${key}`)
          };
          const client = { name, userId, container, notices, controller: new PresentationController(env) };
          world.clients.set(name, client);
          return client;
        },
        removeClient(name) {
          const client = this.clients.get(name);
          client.controller.destroy();
          client.container.remove();
          this.clients.delete(name);
        },
        entry(overrides = {}) {
          return {
            name: "Dragon",
            mediaType: "image",
            src: "/fixtures/300x300-c0392b.png",
            youtubeId: "",
            showType: "fullscreen",
            fillType: "contain",
            fadeMs: 100,
            durationMs: 300,
            infinite: true,
            bgColor: "#000000",
            bgOpacity: 80,
            ...overrides
          };
        },
        buildRecord
      };
      window.__world = world;
    },
    { allowLocalDismiss, allowYoutube }
  );
}

const addClients = (page, list) =>
  page.evaluate(
    list => {
      for (const [name, userId, isGM] of list) window.__world.addClient(name, userId, isGM);
      for (const client of window.__world.clients.values()) client.controller.sync();
    },
    list
  );

const present = (page, client, overrides = {}) =>
  page.evaluate(
    ({ client, overrides }) => window.__world.clients.get(client).controller.present(window.__world.entry(overrides)),
    { client, overrides }
  );

const count = (page, client, selector) => page.locator(`[data-client="${client}"] ${selector}`).count();
const overlays = (page, client) => count(page, client, ".isc-overlay");
const buttons = (page, client) => count(page, client, ".isc-picture-button");
const stored = page => page.evaluate(() => [...window.__world.store.keys()]);

const waitOverlays = (page, client, expected, timeout = 2000) =>
  page.waitForFunction(
    ({ client, expected }) => document.querySelectorAll(`[data-client="${client}"] .isc-overlay`).length === expected,
    { client, expected },
    { timeout }
  );

const waitAll = (page, clients, expected, timeout) => Promise.all(clients.map(client => waitOverlays(page, client, expected, timeout)));

const press = (page, client) => page.dispatchEvent(`[data-client="${client}"] .isc-overlay`, "pointerdown");

export default [
  {
    name: "presenting shows the picture on every client",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false], ["p2", "u3", false]]);
      assert.equal(await present(page, "gm"), true);
      await waitAll(page, ["gm", "p1", "p2"], 1);
      assert.deepEqual(await stored(page), ["u1"]);
    }
  },
  {
    name: "the presenter clicking closes the picture for everyone",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false], ["p2", "u3", false]]);
      await present(page, "gm");
      await waitAll(page, ["gm", "p1", "p2"], 1);
      await page.waitForTimeout(250);
      await press(page, "gm");
      await waitAll(page, ["gm", "p1", "p2"], 0);
      assert.deepEqual(await stored(page), []);
      assert.equal(await buttons(page, "p1"), 0);
    }
  },
  {
    name: "a viewer can dismiss locally, then bring the picture back with the Picture button",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm");
      await waitAll(page, ["gm", "p1"], 1);
      await page.waitForTimeout(250);

      await press(page, "p1");
      await waitOverlays(page, "p1", 0);
      assert.equal(await overlays(page, "gm"), 1, "presenter still sees it");
      await page.waitForSelector('[data-client="p1"] .isc-picture-button');
      assert.deepEqual(await stored(page), ["u1"]);

      // Several clients share this page, so another client's overlay would cover a real mouse click.
      await page.dispatchEvent('[data-client="p1"] .isc-picture-button', "click");
      await waitOverlays(page, "p1", 1);
      assert.equal(await buttons(page, "p1"), 0);
    }
  },
  {
    name: "the Picture button disappears when the presenter closes the picture",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm");
      await waitAll(page, ["gm", "p1"], 1);
      await page.waitForTimeout(250);
      await press(page, "p1");
      await page.waitForSelector('[data-client="p1"] .isc-picture-button');
      await press(page, "gm");
      await page.waitForFunction(() => !document.querySelector('[data-client="p1"] .isc-picture-button'), null, { timeout: 2000 });
      await waitAll(page, ["gm", "p1"], 0);
    }
  },
  {
    name: "local dismissal can be disabled for players but not for the GM",
    async run({ page }) {
      await setupWorld(page, { allowLocalDismiss: false });
      await addClients(page, [["p1", "u2", false], ["gm", "u1", true], ["p2", "u3", false]]);
      await present(page, "p1");
      await waitAll(page, ["gm", "p1", "p2"], 1);
      await page.waitForTimeout(250);

      await press(page, "p2");
      await page.waitForTimeout(400);
      assert.equal(await overlays(page, "p2"), 1, "player cannot dismiss");

      await press(page, "gm");
      await waitOverlays(page, "gm", 0);
      assert.equal(await overlays(page, "p2"), 1);
    }
  },
  {
    name: "a client that joins late sees the active picture",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true]]);
      await present(page, "gm");
      await waitOverlays(page, "gm", 1);
      await addClients(page, [["late", "u4", false]]);
      await waitOverlays(page, "late", 1);
    }
  },
  {
    name: "timed pictures end by themselves everywhere and leave no Picture button",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm", { infinite: false, durationMs: 200 });
      await waitAll(page, ["gm", "p1"], 1);
      await waitAll(page, ["gm", "p1"], 0, 3000);
      assert.equal(await buttons(page, "p1"), 0);
      assert.deepEqual(await stored(page), []);
    }
  },
  {
    name: "a timed picture joined late is gone once its end time has passed",
    async run({ page }) {
      await setupWorld(page);
      await page.evaluate(() => {
        const w = window.__world;
        const record = w.buildRecord(w.entry({ infinite: false, durationMs: 200 }), {
          id: "old",
          userId: "u1",
          startedAt: w.serverNow() - 10_000,
          wallStart: Date.now() - 10_000
        });
        w.store.set("u1", record);
      });
      await addClients(page, [["gm", "u1", true], ["late", "u4", false]]);
      await page.waitForTimeout(300);
      assert.equal(await overlays(page, "late"), 0);
      assert.equal(await overlays(page, "gm"), 0);
      assert.deepEqual(await stored(page), [], "the presenter clears the expired record");
    }
  },
  {
    name: "a record from an earlier world launch (start time in the future) is ignored and cleared",
    async run({ page }) {
      await setupWorld(page);
      await page.evaluate(() => {
        const w = window.__world;
        w.store.set(
          "u1",
          w.buildRecord(w.entry(), { id: "ghost", userId: "u1", startedAt: w.serverNow() + 3_600_000, wallStart: Date.now() - 3_600_000 })
        );
      });
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await page.waitForTimeout(300);
      assert.equal(await overlays(page, "gm"), 0);
      assert.equal(await overlays(page, "p1"), 0);
      assert.deepEqual(await stored(page), []);
    }
  },
  {
    name: "a second picture replaces the first with a crossfade",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm", { name: "First", fadeMs: 400 });
      await waitAll(page, ["gm", "p1"], 1);
      await page.waitForTimeout(500);

      await present(page, "gm", { name: "Second", fadeMs: 400 });
      await page.waitForFunction(() => document.querySelectorAll('[data-client="p1"] .isc-overlay').length === 2, null, { timeout: 1500 });
      await waitAll(page, ["gm", "p1"], 1);
      const label = await page.getAttribute('[data-client="p1"] .isc-overlay', "aria-label");
      assert.equal(label, "Second");
    }
  },
  {
    name: "the most recent picture wins when two users present, and the older one is cleared",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm", { name: "From GM" });
      await waitAll(page, ["gm", "p1"], 1);
      await page.waitForTimeout(50);
      await present(page, "p1", { name: "From player" });
      await page.waitForFunction(() => window.__world.store.size === 1, null, { timeout: 2000 });
      await waitAll(page, ["gm", "p1"], 1);
      await page.waitForTimeout(400);
      assert.equal(await page.getAttribute('[data-client="gm"] .isc-overlay', "aria-label"), "From player");
      assert.deepEqual(await stored(page), ["u2"]);
    }
  },
  {
    name: "when the presenter disconnects the picture stays, and the presenter sees it again on return",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "p1");
      await waitAll(page, ["gm", "p1"], 1);

      await page.evaluate(() => window.__world.removeClient("p1"));
      await page.waitForTimeout(500);
      assert.equal(await overlays(page, "gm"), 1, "still shown to the others");

      await addClients(page, [["p1", "u2", false]]);
      await waitOverlays(page, "p1", 1);
    }
  },
  {
    name: "a timed picture still ends on schedule when the presenter has disconnected",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "p1", { infinite: false, durationMs: 300 });
      await waitAll(page, ["gm", "p1"], 1);
      await page.evaluate(() => window.__world.removeClient("p1"));
      await waitOverlays(page, "gm", 0, 3000);
      assert.equal(await buttons(page, "gm"), 0);
    }
  },
  {
    name: "the GM can force close a picture started by someone else",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false], ["p2", "u3", false]]);
      await present(page, "p1");
      await waitAll(page, ["gm", "p1", "p2"], 1);
      await page.waitForTimeout(250);
      assert.equal(await count(page, "gm", ".isc-force-close"), 1);
      assert.equal(await count(page, "p2", ".isc-force-close"), 0);
      assert.equal(await count(page, "p1", ".isc-force-close"), 0);

      await page.dispatchEvent('[data-client="gm"] .isc-force-close', "click");
      await waitAll(page, ["gm", "p1", "p2"], 0);
      assert.deepEqual(await stored(page), []);
      assert.equal(await buttons(page, "gm"), 0);
    }
  },
  {
    name: "YouTube items are refused when YouTube is disabled in the world",
    async run({ page }) {
      await setupWorld(page, { allowYoutube: false });
      await addClients(page, [["gm", "u1", true]]);
      const shown = await present(page, "gm", { mediaType: "youtube", youtubeId: "dQw4w9WgXcQ", src: "", fillType: "contain" });
      assert.equal(shown, false);
      assert.deepEqual(await page.evaluate(() => window.__world.clients.get("gm").notices), ["warn:YoutubeDisabled"]);
      assert.deepEqual(await stored(page), []);
    }
  },
  {
    name: "items without a usable source are refused",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true]]);
      const shown = await present(page, "gm", { src: "javascript:alert(1)" });
      assert.equal(shown, false);
      assert.deepEqual(await page.evaluate(() => window.__world.clients.get("gm").notices), ["warn:PresentFailed"]);
      assert.deepEqual(await stored(page), []);
    }
  },
  {
    name: "closing from the module API clears the presenter's own picture",
    async run({ page }) {
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm");
      await waitAll(page, ["gm", "p1"], 1);
      await page.evaluate(() => window.__world.clients.get("p1").controller.closeOwn());
      await page.waitForTimeout(150);
      assert.equal(await overlays(page, "gm"), 1, "a viewer cannot close it through the presenter API");
      await page.evaluate(() => window.__world.clients.get("gm").controller.closeOwn());
      await waitAll(page, ["gm", "p1"], 0);
      assert.deepEqual(await stored(page), []);
    }
  },
  {
    name: "a video that plays to its end is over for everyone and leaves no Picture button",
    async run({ page }) {
      if (!hasFfmpeg) {
        console.log("       (skipped: ffmpeg is not installed, so the video fixtures cannot be generated)");
        return;
      }
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm", { mediaType: "video", src: "/fixtures/clip-10.webm" });
      await waitAll(page, ["gm", "p1"], 1);
      await waitAll(page, ["gm", "p1"], 0, 5000);
      assert.equal(await buttons(page, "p1"), 0);
      assert.deepEqual(await stored(page), []);
    }
  },
  {
    name: "a viewer's video that ends first does not offer the Picture button while the others still watch",
    async run({ page }) {
      if (!hasFfmpeg) {
        console.log("       (skipped: ffmpeg is not installed, so the video fixtures cannot be generated)");
        return;
      }
      await setupWorld(page);
      await addClients(page, [["gm", "u1", true], ["p1", "u2", false]]);
      await present(page, "gm", { mediaType: "video", src: "/fixtures/clip-30.webm" });
      await waitAll(page, ["gm", "p1"], 1);
      // Simulate the viewer's video ending earlier than the presenter's.
      await page.evaluate(() => document.querySelector('[data-client="p1"] video').dispatchEvent(new Event("ended")));
      await waitOverlays(page, "p1", 0);
      assert.equal(await buttons(page, "p1"), 0);
      assert.equal(await overlays(page, "gm"), 1);
    }
  }
];
