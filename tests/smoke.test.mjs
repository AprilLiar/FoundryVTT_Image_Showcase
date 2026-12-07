import assert from "node:assert/strict";

/*
 * Smoke test of the Foundry glue. A tiny fake of the Foundry globals (Hooks, game, foundry, ui) is
 * installed, then the real entry point runs through init, i18nInit, setup and ready. This catches
 * wiring mistakes (typos, missing imports, wrong shapes) but cannot prove that real Foundry
 * accepts what the module does. See the README.
 */

/** Install the fakes and boot the module. Returns handles for the test to inspect. */
async function boot(page, { isGM = true, others = [], preset = null } = {}) {
  await page.evaluate(
    async ({ isGM, others, preset }) => {
      const hooks = { once: {}, on: {} };
      globalThis.Hooks = {
        once: (name, fn) => (hooks.once[name] = fn),
        on: (name, fn) => (hooks.on[name] ??= []).push(fn),
        callAll: (name, ...args) => (hooks.on[name] ?? []).forEach(fn => fn(...args))
      };

      const anyField = new Proxy({}, { get: () => class { constructor(...args) { this.args = args; } } });
      const registeredSheets = [];
      class FakeSheet { static EDIT_PARTS = { header: { template: "h" }, footer: { template: "f" } }; }
      globalThis.foundry = {
        data: { fields: anyField },
        abstract: { TypeDataModel: class { static defineSchema() { return {}; } } },
        applications: {
          api: {
            ApplicationV2: class { static DEFAULT_OPTIONS = {}; },
            HandlebarsApplicationMixin: Base => class extends Base {},
            DialogV2: {}
          },
          sheets: { journal: { JournalEntryPageHandlebarsSheet: FakeSheet, JournalEntrySheet: class { static DEFAULT_OPTIONS = {}; } } },
          apps: { DocumentSheetConfig: { registerSheet: (...args) => registeredSheets.push(args) } }
        },
        documents: { JournalEntryPage: { name: "JournalEntryPage" }, JournalEntry: { name: "JournalEntry" } },
        utils: { deepClone: value => structuredClone(value), randomID: () => Math.random().toString(36).slice(2, 18).padEnd(16, "x") },
        audio: { AudioHelper: { inputToVolume: value => value * value } }
      };
      globalThis.CONFIG = { JournalEntryPage: { dataModels: {}, typeIcons: {} } };

      const settingsStore = new Map();
      const notifications = [];
      globalThis.ui = { notifications: { warn: m => notifications.push(["warn", m]), info: m => notifications.push(["info", m]) } };

      const moduleEntry = { version: "0.1.0" };
      const makeUser = (id, gm) => ({
        id,
        isGM: gm,
        flags: {},
        async setFlag(scope, key, value) {
          (this.flags[scope] ??= {})[key] = structuredClone(value);
          Hooks.callAll("updateUser", this, { flags: { [scope]: { [key]: value } } }, {}, this.id);
        },
        async unsetFlag(scope, key) {
          delete this.flags[scope]?.[key];
          Hooks.callAll("updateUser", this, { flags: { [scope]: { [`-=${key}`]: null } } }, {}, this.id);
        }
      });
      const me = makeUser("me", isGM);
      const users = [me, ...others.map(([id, gm]) => makeUser(id, gm))];
      const lang = game.i18n;
      globalThis.game = {
        i18n: lang,
        modules: new Map([["foundryvtt-image-showcase", moduleEntry]]),
        settings: {
          register: (ns, key, data) => settingsStore.set(`${ns}.${key}`, data),
          get: (ns, key) => {
            if (ns === "core") return 0.5;
            const data = settingsStore.get(`${ns}.${key}`);
            if (!data) throw new Error(`setting not registered: ${ns}.${key}`);
            return data.default;
          }
        },
        users: Object.assign(users, { get: id => users.find(user => user.id === id) }),
        user: me,
        time: { serverTime: 50_000 },
        audio: undefined
      };
      // serverTime follows real time so durations behave like in a world.
      const t0 = Date.now() - 50_000;
      Object.defineProperty(game.time, "serverTime", { get: () => Date.now() - t0 });

      // A presentation that was stored before this client loaded (reconnect, reload or late join).
      if (preset) {
        const { buildRecord } = await import("/scripts/present/record.mjs");
        const owner = users.find(user => user.id === preset.userId);
        const record = buildRecord(preset.item, {
          id: "stored1",
          userId: preset.userId,
          startedAt: game.time.serverTime - preset.ageMs,
          wallStart: Date.now() - preset.ageMs
        });
        (owner.flags["foundryvtt-image-showcase"] ??= {}).presentation = record;
      }

      window.__smoke = { hooks, registeredSheets, settingsStore, notifications, users, me, moduleEntry };

      await import("/scripts/main.mjs");
      hooks.once.init();
      hooks.once.i18nInit();
      hooks.once.setup?.();
      hooks.once.ready();
    },
    { isGM, others, preset }
  );
}

const overlayCount = page => page.locator(".isc-overlay").count();

const ITEM = {
  id: "item1",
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
  sound: { path: "", playlistName: "", soundName: "", volume: 100, loop: true }
};

export default [
  {
    name: "boot: settings, data model, sheets and API are registered",
    async run({ page }) {
      await boot(page);
      const info = await page.evaluate(() => {
        const s = window.__smoke;
        return {
          settings: [...s.settingsStore.keys()].sort(),
          model: typeof CONFIG.JournalEntryPage.dataModels["foundryvtt-image-showcase.catalogue"],
          icon: CONFIG.JournalEntryPage.typeIcons["foundryvtt-image-showcase.catalogue"],
          sheets: s.registeredSheets.map(([documentClass, scope, , options]) => [documentClass.name, scope, options.makeDefault, options.label, options.types ?? null]),
          api: Object.keys(s.moduleEntry.api).sort(),
          hooks: Object.keys(s.hooks.on).sort()
        };
      });
      assert.equal(info.settings.length, 16);
      assert.ok(info.settings.includes("foundryvtt-image-showcase.allowYoutube"));
      assert.equal(info.model, "function");
      assert.equal(info.icon, "fa-solid fa-images");
      assert.deepEqual(info.sheets, [
        ["JournalEntryPage", "foundryvtt-image-showcase", true, "Image Showcase Catalogue", ["foundryvtt-image-showcase.catalogue"]],
        ["JournalEntry", "foundryvtt-image-showcase", false, "FoundryVTT Image Showcase", null]
      ]);
      assert.deepEqual(info.api, ["close", "forceClose", "getActive", "present"]);
      assert.deepEqual(info.hooks, ["deleteUser", "updateUser"]);
    }
  },
  {
    name: "api: present stores the record in the user's flags, shows it, and close clears it",
    async run({ page }) {
      await boot(page);
      const shown = await page.evaluate(item => window.__smoke.moduleEntry.api.present(item), ITEM);
      assert.equal(shown, true);
      await page.waitForSelector(".isc-overlay");
      const record = await page.evaluate(() => window.__smoke.me.flags["foundryvtt-image-showcase"].presentation);
      assert.equal(record.name, "Dragon");
      assert.equal(record.userId, "me");
      assert.equal(await page.evaluate(() => window.__smoke.moduleEntry.api.getActive()?.id), record.id);

      await page.waitForTimeout(250);
      await page.evaluate(() => window.__smoke.moduleEntry.api.close());
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 2000 });
      assert.equal(await page.evaluate(() => window.__smoke.me.flags["foundryvtt-image-showcase"]?.presentation ?? null), null);
      assert.equal(await page.evaluate(() => window.__smoke.moduleEntry.api.getActive()), null);
    }
  },
  {
    name: "a presentation started by someone else while this client is open is shown",
    async run({ page }) {
      await boot(page, { isGM: false, others: [["gm", true]] });
      await page.evaluate(async item => {
        const gm = window.__smoke.users.find(user => user.id === "gm");
        const { buildRecord } = await import("/scripts/present/record.mjs");
        const record = buildRecord(item, { id: "remote1", userId: "gm", startedAt: game.time.serverTime, wallStart: Date.now() });
        await gm.setFlag("foundryvtt-image-showcase", "presentation", record);
      }, ITEM);
      await page.waitForSelector(".isc-overlay");
      assert.equal(await page.locator(".isc-force-close").count(), 0, "players get no force close button");
      assert.equal(await page.evaluate(() => window.__smoke.moduleEntry.api.getActive().id), "remote1");
    }
  },
  {
    name: "a presentation stored before the world loaded is shown on ready",
    async run({ page }) {
      await boot(page, { isGM: false, others: [["gm", true]], preset: { userId: "gm", item: ITEM, ageMs: 5000 } });
      await page.waitForSelector(".isc-overlay");
      assert.equal(await page.evaluate(() => window.__smoke.moduleEntry.api.getActive().id), "stored1");
    }
  },
  {
    name: "the presenter sees their own stored picture again after reconnecting",
    async run({ page }) {
      await boot(page, { isGM: true, preset: { userId: "me", item: ITEM, ageMs: 5000 } });
      await page.waitForSelector(".isc-overlay");
      assert.equal(await page.evaluate(() => window.__smoke.me.flags["foundryvtt-image-showcase"].presentation.id), "stored1");
    }
  },
  {
    name: "a timed presentation that already ended is not shown and the presenter's record is cleared",
    async run({ page }) {
      await boot(page, { isGM: true, preset: { userId: "me", item: { ...ITEM, infinite: false, durationMs: 200 }, ageMs: 60_000 } });
      await page.waitForTimeout(300);
      assert.equal(await overlayCount(page), 0);
      assert.equal(await page.evaluate(() => window.__smoke.me.flags["foundryvtt-image-showcase"]?.presentation ?? null), null);
    }
  },
  {
    name: "a GM sees the force close button on someone else's picture and can end it",
    async run({ page }) {
      await boot(page, { isGM: true, others: [["p1", false]] });
      await page.evaluate(async item => {
        const player = window.__smoke.users.find(user => user.id === "p1");
        const { buildRecord } = await import("/scripts/present/record.mjs");
        const record = buildRecord(item, { id: "remote2", userId: "p1", startedAt: game.time.serverTime, wallStart: Date.now() });
        await player.setFlag("foundryvtt-image-showcase", "presentation", record);
      }, ITEM);
      await page.waitForSelector(".isc-force-close");
      await page.waitForTimeout(150);
      await page.click(".isc-force-close");
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 2000 });
      assert.equal(await page.evaluate(() => window.__smoke.users.find(user => user.id === "p1").flags["foundryvtt-image-showcase"]?.presentation ?? null), null);
    }
  },
  {
    name: "a key press closes the presenter's picture, but typing in a text field does not",
    async run({ page }) {
      await boot(page);
      await page.evaluate(item => window.__smoke.moduleEntry.api.present(item), ITEM);
      await page.waitForSelector(".isc-overlay");
      await page.waitForTimeout(250);

      await page.evaluate(() => {
        const input = document.createElement("input");
        input.id = "chat";
        document.body.append(input);
        input.focus();
      });
      await page.keyboard.type("hello");
      assert.equal(await overlayCount(page), 1, "typing in an input is ignored");

      await page.evaluate(() => document.getElementById("chat").blur());
      await page.keyboard.press("Shift");
      assert.equal(await overlayCount(page), 1, "a modifier alone is ignored");

      await page.keyboard.press("Space");
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 2000 });
    }
  },
  {
    name: "presenting a YouTube item while YouTube is disabled shows a warning and nothing else",
    async run({ page }) {
      await boot(page);
      const result = await page.evaluate(async item => {
        window.__smoke.settingsStore.get("foundryvtt-image-showcase.allowYoutube").default = false;
        const shown = await window.__smoke.moduleEntry.api.present({ ...item, mediaType: "youtube", src: "", youtubeId: "dQw4w9WgXcQ" });
        return { shown, notes: window.__smoke.notifications };
      }, ITEM);
      assert.equal(result.shown, false);
      assert.equal(result.notes.length, 1);
      assert.equal(result.notes[0][0], "warn");
      assert.equal(await overlayCount(page), 0);
    }
  }
];
