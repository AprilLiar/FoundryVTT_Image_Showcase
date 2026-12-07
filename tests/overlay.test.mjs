import assert from "node:assert/strict";

const FIXTURE = "/fixtures/300x300-c0392b.png";

/**
 * Start an overlay in the harness. Events are collected in window.__events.
 * `startOffset` moves the record start into the past (a viewer joining late).
 */
async function startOverlay(page, overrides = {}, options = {}) {
  await page.evaluate(
    async ({ overrides, options }) => {
      const { Overlay } = await import("/scripts/present/overlay.mjs");
      const { buildRecord } = await import("/scripts/present/record.mjs");
      const entry = {
        name: "Dragon",
        mediaType: "image",
        src: "/fixtures/300x300-c0392b.png",
        youtubeId: "",
        showType: "fullscreen",
        fillType: "contain",
        fadeMs: 200,
        durationMs: 300,
        infinite: true,
        bgColor: "#112233",
        bgOpacity: 55,
        ...overrides
      };
      const { startOffset = 0, withSound = false, ...rest } = options;
      if (withSound) {
        window.__sound = [];
        rest.createSound = () => ({
          start: fade => window.__sound.push(`start:${fade}`),
          stop: fade => window.__sound.push(`stop:${fade}`)
        });
      }
      const record = buildRecord(entry, { id: "r1", userId: "u1", startedAt: Date.now() - startOffset, wallStart: Date.now() });
      window.__events = [];
      window.__overlay = new Overlay(record, {
        now: () => Date.now(),
        hooks: {
          onInput: () => window.__events.push("input"),
          onFinished: reason => window.__events.push(`finished:${reason}`),
          onForceClose: () => window.__events.push("force")
        },
        ...rest
      });
      window.__overlay.start();
    },
    { overrides, options }
  );
}

const events = page => page.evaluate(() => window.__events);
const phase = page => page.evaluate(() => window.__overlay.phase);
const opacity = page => page.evaluate(() => Number.parseFloat(getComputedStyle(document.querySelector(".isc-overlay")).opacity));
const exists = page => page.evaluate(() => !!document.querySelector(".isc-overlay"));
const box = (page, selector) =>
  page.evaluate(sel => {
    const rect = document.querySelector(sel).getBoundingClientRect();
    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
  }, selector);

export default [
  {
    name: "covers the whole screen above everything, with no window header",
    async run({ page }) {
      await startOverlay(page);
      const info = await page.evaluate(() => {
        const el = document.querySelector(".isc-overlay");
        const style = getComputedStyle(el);
        return { position: style.position, z: Number(style.zIndex), header: !!el.querySelector("header, .window-header"), rect: el.getBoundingClientRect().toJSON() };
      });
      assert.equal(info.position, "fixed");
      assert.ok(info.z >= 1_000_000);
      assert.equal(info.header, false);
      assert.deepEqual([info.rect.x, info.rect.y, info.rect.width, info.rect.height], [0, 0, 1280, 800]);
    }
  },
  {
    name: "show types size the picture box and keep it centered",
    async run({ page }) {
      const expected = { fullscreen: [1280, 800], large: [960, 600], half: [640, 400], small: [320, 200] };
      for (const [showType, [w, h]] of Object.entries(expected)) {
        await startOverlay(page, { showType });
        const stage = await box(page, ".isc-stage");
        assert.equal(Math.round(stage.w), w, `${showType} width`);
        assert.equal(Math.round(stage.h), h, `${showType} height`);
        assert.equal(Math.round(stage.x + stage.w / 2), 640, `${showType} centered horizontally`);
        assert.equal(Math.round(stage.y + stage.h / 2), 400, `${showType} centered vertically`);
        await page.evaluate(() => window.__overlay.destroy());
      }
    }
  },
  {
    name: "original size shows natural pixels, centered, and shrinks when larger than the screen",
    async run({ page }) {
      await startOverlay(page, { showType: "original", fillType: "none" });
      await page.waitForFunction(() => document.querySelector(".isc-media")?.complete);
      let media = await box(page, ".isc-media");
      assert.equal(Math.round(media.w), 300);
      assert.equal(Math.round(media.h), 300);
      assert.equal(Math.round(media.x + media.w / 2), 640);
      assert.equal(Math.round(media.y + media.h / 2), 400);
      await page.evaluate(() => window.__overlay.destroy());

      await page.evaluate(async () => {
        const { Overlay } = await import("/scripts/present/overlay.mjs");
        const { buildRecord } = await import("/scripts/present/record.mjs");
        const record = buildRecord(
          { name: "Big", mediaType: "image", src: "/fixtures/3000x2000-27ae60.png", showType: "original", fillType: "none", fadeMs: 0, durationMs: 0, infinite: true, bgColor: "#000000", bgOpacity: 80 },
          { id: "r2", userId: "u1", startedAt: Date.now(), wallStart: Date.now() }
        );
        window.__overlay = new Overlay(record, {});
        window.__overlay.start();
      });
      await page.waitForFunction(() => document.querySelector(".isc-media")?.complete);
      media = await box(page, ".isc-media");
      assert.ok(media.w <= 1280 && media.h <= 800, `${media.w}x${media.h}`);
    }
  },
  {
    name: "fullscreen fill types: best fit, cover, stretch map to object-fit",
    async run({ page }) {
      for (const [fillType, expected] of [["contain", "contain"], ["cover", "cover"], ["fill", "fill"], ["none", "none"]]) {
        await startOverlay(page, { fillType });
        const fit = await page.evaluate(() => getComputedStyle(document.querySelector(".isc-media")).objectFit);
        assert.equal(fit, expected, fillType);
        await page.evaluate(() => window.__overlay.destroy());
      }
    }
  },
  {
    name: "smaller show types always keep the whole picture in view",
    async run({ page }) {
      await startOverlay(page, { showType: "half", fillType: "cover" });
      const fit = await page.evaluate(() => getComputedStyle(document.querySelector(".isc-media")).objectFit);
      assert.equal(fit, "contain");
    }
  },
  {
    name: "background color and opacity are applied",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 0 });
      await page.waitForTimeout(50);
      const color = await page.evaluate(() => getComputedStyle(document.querySelector(".isc-overlay")).backgroundColor);
      assert.equal(color, "rgba(17, 34, 51, 0.55)");
    }
  },
  {
    name: "fades in from transparent and reaches the hold phase",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 400 });
      assert.equal(await phase(page), "in");
      const early = await opacity(page);
      assert.ok(early < 0.6, `early opacity ${early}`);
      await page.waitForTimeout(600);
      assert.equal(await phase(page), "hold");
      assert.equal(await opacity(page), 1);
    }
  },
  {
    name: "infinite pictures stay until skipped, then fade out and are removed",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 150, infinite: true, durationMs: 100 });
      await page.waitForTimeout(600);
      assert.equal(await phase(page), "hold");
      assert.equal(await exists(page), true);

      await page.evaluate(() => window.__overlay.skip("closed"));
      assert.equal(await phase(page), "out");
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 2000 });
      assert.deepEqual(await events(page), ["finished:closed"]);
      assert.equal(await phase(page), "done");
    }
  },
  {
    name: "timed pictures fade in, hold for the duration, fade out and finish by themselves",
    async run({ page }) {
      const started = Date.now();
      await startOverlay(page, { fadeMs: 150, infinite: false, durationMs: 300 });
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 3000 });
      const elapsed = Date.now() - started;
      // fade-in 150 + duration 300 + fade-out 150 = 600ms
      assert.ok(elapsed >= 580, `ended too early: ${elapsed}`);
      assert.ok(elapsed < 1600, `ended too late: ${elapsed}`);
      assert.deepEqual(await events(page), ["finished:timeout"]);
    }
  },
  {
    name: "a late viewer sees the same end time as the presenter",
    async run({ page }) {
      // Started 500ms ago: hold ends at 150 + 300 = 450ms after start, so the fade-out is already due.
      const started = Date.now();
      await startOverlay(page, { fadeMs: 150, infinite: false, durationMs: 300 }, { startOffset: 400 });
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 3000 });
      const elapsed = Date.now() - started;
      assert.ok(elapsed < 600, `late viewer ran too long: ${elapsed}`);
      assert.deepEqual(await events(page), ["finished:timeout"]);
    }
  },
  {
    name: "skipping a timed picture during the hold cuts straight to the fade-out",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 100, infinite: false, durationMs: 5000 });
      await page.waitForTimeout(300);
      await page.evaluate(() => window.__overlay.skip("closed"));
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 1500 });
      assert.deepEqual(await events(page), ["finished:closed"]);
    }
  },
  {
    name: "skipping during the fade-in works and is only reported once",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 200 });
      await page.evaluate(() => {
        window.__overlay.skip("closed");
        window.__overlay.skip("closed");
      });
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 2000 });
      assert.deepEqual(await events(page), ["finished:closed"]);
    }
  },
  {
    name: "a click reports input once per click and the context menu is blocked",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 0 });
      await page.mouse.click(400, 300);
      await page.mouse.click(500, 300);
      assert.deepEqual(await events(page), ["input", "input"]);
      const prevented = await page.evaluate(() => {
        const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        document.querySelector(".isc-overlay").dispatchEvent(event);
        return event.defaultPrevented;
      });
      assert.equal(prevented, true);
    }
  },
  {
    name: "a fading-out overlay no longer reacts to clicks",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 600 });
      await page.evaluate(() => window.__overlay.skip("closed"));
      const pointer = await page.evaluate(() => getComputedStyle(document.querySelector(".isc-overlay")).pointerEvents);
      assert.equal(pointer, "none");
    }
  },
  {
    name: "force close button exists only when allowed and does not count as a click",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 0 });
      assert.equal(await page.locator(".isc-force-close").count(), 0);
      await page.evaluate(() => window.__overlay.destroy());

      await startOverlay(page, { fadeMs: 0 }, { canForceClose: true });
      assert.equal(await page.locator(".isc-force-close").count(), 1);
      await page.locator(".isc-force-close").click();
      assert.deepEqual(await events(page), ["force"]);
    }
  },
  {
    name: "destroy removes the overlay immediately and reports nothing",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 500 });
      await page.evaluate(() => window.__overlay.destroy());
      assert.equal(await exists(page), false);
      await page.waitForTimeout(700);
      assert.deepEqual(await events(page), []);
    }
  },
  {
    name: "sound hooks start with the fade-in and stop with the fade-out",
    async run({ page }) {
      await startOverlay(page, { fadeMs: 120 }, { withSound: true });
      await page.evaluate(() => window.__overlay.skip("closed"));
      await page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout: 2000 });
      assert.deepEqual(await page.evaluate(() => window.__sound), ["start:120", "stop:120"]);
    }
  }
];
