import assert from "node:assert/strict";
import { hasFfmpeg } from "./server.mjs";

/** Run a function in the page with the playback modules imported. */
const inPage = (page, fn, arg) =>
  page.evaluate(
    async ({ source, arg }) => {
      const mods = {
        fade: await import("/scripts/util/fade.mjs"),
        sound: await import("/scripts/present/sound-bite.mjs"),
        yt: await import("/scripts/present/youtube.mjs")
      };
      return new Function("mods", "arg", `return (${source})(mods, arg)`)(mods, arg);
    },
    { source: fn.toString(), arg }
  );

const BASE = {
  name: "Clip",
  mediaType: "image",
  src: "/fixtures/300x300-c0392b.png",
  youtubeId: "",
  showType: "fullscreen",
  fillType: "contain",
  fadeMs: 100,
  durationMs: 300,
  infinite: true,
  bgColor: "#000000",
  bgOpacity: 80
};

/**
 * Start an overlay in the harness. `media` is built in the page from a named fake:
 * "youtube" installs a fake YouTube player, otherwise `mediaOptions` are passed as they are.
 */
async function startOverlay(page, overrides, { mediaOptions = {}, fakeYoutube = null, canForceClose = false } = {}) {
  await page.evaluate(
    async ({ entry, mediaOptions, fakeYoutube, canForceClose }) => {
      const { Overlay } = await import("/scripts/present/overlay.mjs");
      const { buildRecord } = await import("/scripts/present/record.mjs");
      window.__events = [];
      window.__yt = { players: [], loadError: false };
      const media = { ...mediaOptions };
      if (fakeYoutube) {
        class FakePlayer {
          constructor(target, config) {
            this.config = config;
            this.log = [];
            this.volumes = [];
            window.__yt.players.push(this);
            this.iframe = document.createElement("iframe");
            this.iframe.className = "fake-youtube";
            target.replaceWith(this.iframe);
            setTimeout(() => config.events.onReady({ target: this }), 0);
          }
          mute() { this.log.push("mute"); }
          unMute() { this.log.push("unMute"); }
          playVideo() { this.log.push("play"); }
          setVolume(value) { this.volumes.push(value); }
          destroy() { this.log.push("destroy"); }
        }
        media.loadApi = () => (fakeYoutube.reject ? Promise.reject(new Error("offline")) : Promise.resolve({ Player: FakePlayer }));
        media.userActivated = () => fakeYoutube.activated !== false;
        if (fakeYoutube.volume !== undefined) media.volume = () => fakeYoutube.volume;
        if (fakeYoutube.muted) media.muted = () => true;
      }
      if (mediaOptions.volume !== undefined) media.volume = () => mediaOptions.volume;
      if (mediaOptions.muted !== undefined) media.muted = () => mediaOptions.muted;

      const record = buildRecord({ ...entry }, { id: "r1", userId: "u1", startedAt: Date.now(), wallStart: Date.now() });
      window.__overlay = new Overlay(record, {
        now: () => Date.now(),
        canForceClose,
        media,
        hooks: {
          onInput: () => window.__events.push("input"),
          onFinished: reason => window.__events.push(`finished:${reason}`),
          onForceClose: () => window.__events.push("force")
        }
      });
      window.__overlay.start();
    },
    { entry: { ...BASE, ...overrides }, mediaOptions, fakeYoutube, canForceClose }
  );
}

const events = page => page.evaluate(() => window.__events);
const gone = (page, timeout = 4000) => page.waitForFunction(() => !document.querySelector(".isc-overlay"), null, { timeout });
const box = (page, selector) =>
  page.evaluate(sel => {
    const rect = document.querySelector(sel).getBoundingClientRect();
    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
  }, selector);

const video = (overrides = {}) => ({ mediaType: "video", src: "/fixtures/clip-10.webm", ...overrides });
const youtube = (overrides = {}) => ({ mediaType: "youtube", src: "", youtubeId: "dQw4w9WgXcQ", ...overrides });

const videoTest = (name, run) => ({
  name,
  async run(context) {
    if (!hasFfmpeg) {
      console.log("       (skipped: ffmpeg is not installed, so the video fixtures cannot be generated)");
      return;
    }
    await run(context);
  }
});

export default [
  // ---- fader ---------------------------------------------------------------------------------------
  {
    name: "fader moves smoothly to the target and resolves when done",
    async run({ page }) {
      const result = await inPage(page, async mods => {
        const values = [];
        const fader = mods.fade.createFader(v => values.push(v));
        const started = performance.now();
        await fader.fadeTo(1, 300);
        return { values, elapsed: performance.now() - started, final: fader.value };
      });
      assert.equal(result.final, 1);
      assert.ok(result.elapsed >= 290 && result.elapsed < 700, `elapsed ${result.elapsed}`);
      assert.ok(result.values.length >= 4, "several steps");
      assert.deepEqual([...result.values].sort((a, b) => a - b), result.values, "monotonic");
      assert.equal(result.values.at(-1), 1);
    }
  },
  {
    name: "fader: zero duration jumps, set cancels a running fade, a new fade starts from the current value",
    async run({ page }) {
      const result = await inPage(page, async mods => {
        const values = [];
        const fader = mods.fade.createFader(v => values.push(v));
        await fader.fadeTo(0.8, 0);
        const jumped = fader.value;
        const running = fader.fadeTo(0, 1000);
        await new Promise(r => setTimeout(r, 100));
        fader.set(0.5);
        await running;
        await new Promise(r => setTimeout(r, 100));
        return { jumped, afterSet: fader.value, last: values.at(-1) };
      });
      assert.equal(result.jumped, 0.8);
      assert.equal(result.afterSet, 0.5);
      assert.equal(result.last, 0.5);
    }
  },

  // ---- sound bite ---------------------------------------------------------------------------------
  {
    name: "sound bite plays at the item volume times the client volume, looping, with the fade",
    async run({ page }) {
      const result = await inPage(page, async mods => {
        const calls = [];
        const sound = { play: o => (calls.push(["play", o]), Promise.resolve()), stop: o => (calls.push(["stop", o]), Promise.resolve()) };
        const record = { mediaType: "image", sound: { path: "sounds/roar.ogg", volume: 50, loop: true } };
        const bite = mods.sound.createSoundBite(record, { createSound: src => (calls.push(["create", src]), sound), clientVolume: () => 0.5 });
        bite.start(700);
        await new Promise(r => setTimeout(r, 20));
        bite.stop(300);
        await new Promise(r => setTimeout(r, 20));
        return calls;
      });
      assert.deepEqual(result, [
        ["create", "sounds/roar.ogg"],
        ["play", { volume: 0.25, loop: true, fade: 700 }],
        ["stop", { fade: 300 }]
      ]);
    }
  },
  {
    name: "sound bite is not created for videos, YouTube, missing or muted sounds, or zero volume",
    async run({ page }) {
      const result = await inPage(page, mods => {
        const make = (record, options = {}) =>
          mods.sound.createSoundBite(
            { mediaType: "image", sound: { path: "a.ogg", volume: 100, loop: true }, ...record },
            { createSound: () => ({}), ...options }
          );
        return {
          image: make({}) !== null,
          video: make({ mediaType: "video" }),
          youtube: make({ mediaType: "youtube" }),
          noPath: make({ sound: { path: "", volume: 100, loop: true } }),
          muted: make({}, { muted: () => true }),
          silentItem: make({ sound: { path: "a.ogg", volume: 0, loop: true } }),
          silentClient: make({}, { clientVolume: () => 0 })
        };
      });
      assert.equal(result.image, true);
      for (const key of ["video", "youtube", "noPath", "muted", "silentItem", "silentClient"]) assert.equal(result[key], null, key);
    }
  },
  {
    name: "a sound that is still loading when the picture closes fades out as soon as it starts",
    async run({ page }) {
      const result = await inPage(page, async mods => {
        const calls = [];
        let release;
        const sound = {
          play: () => new Promise(resolve => (release = resolve)).then(() => calls.push("playing")),
          stop: o => (calls.push(`stop:${o.fade}`), Promise.resolve())
        };
        const bite = mods.sound.createSoundBite({ mediaType: "image", sound: { path: "a.ogg", volume: 100, loop: false } }, { createSound: () => sound });
        bite.start(500);
        bite.stop(500);
        calls.push("closed");
        release();
        await new Promise(r => setTimeout(r, 20));
        return calls;
      });
      assert.deepEqual(result, ["closed", "playing", "stop:500"]);
    }
  },
  {
    name: "a sound that fails to play does not break the picture",
    async run({ page }) {
      const result = await inPage(page, async mods => {
        const bite = mods.sound.createSoundBite(
          { mediaType: "image", sound: { path: "a.ogg", volume: 100, loop: false } },
          { createSound: () => ({ play: () => Promise.reject(new Error("decode error")), stop: () => Promise.reject(new Error("nope")) }) }
        );
        bite.start(100);
        bite.stop(100);
        await new Promise(r => setTimeout(r, 20));
        return "survived";
      });
      assert.equal(result, "survived");
    }
  },

  // ---- GIF -----------------------------------------------------------------------------------------
  {
    name: "GIF files are shown as images",
    async run({ page }) {
      await startOverlay(page, { src: "/fixtures/300x300-c0392b.png".replace(".png", ".gif"), mediaType: "image" });
      assert.equal(await page.locator(".isc-overlay img.isc-media").count(), 1);
      assert.equal(await page.getAttribute(".isc-media", "src"), "/fixtures/300x300-c0392b.gif");
    }
  },

  // ---- video ---------------------------------------------------------------------------------------
  videoTest("a video plays once, then the overlay fades out by itself", async ({ page }) => {
    const started = Date.now();
    await startOverlay(page, video(), { mediaOptions: { volume: 1 } });
    assert.equal(await page.locator(".isc-overlay video.isc-media").count(), 1);
    await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.2, null, { timeout: 4000 });
    await gone(page);
    const elapsed = Date.now() - started;
    assert.deepEqual(await events(page), ["finished:ended"]);
    assert.ok(elapsed >= 1000, `ended before the clip did: ${elapsed}`);
    assert.ok(elapsed < 3500, `took too long: ${elapsed}`);
  }),
  videoTest("a video ignores Show Duration and Infinite", async ({ page }) => {
    await startOverlay(page, video({ infinite: false, durationMs: 0 }), { mediaOptions: { volume: 1 } });
    await page.waitForTimeout(500);
    assert.equal(await page.locator(".isc-overlay").count(), 1, "still playing although the duration is 0");
  }),
  videoTest("clicking skips the rest of a video", async ({ page }) => {
    await startOverlay(page, video({ src: "/fixtures/clip-100.webm" }), { mediaOptions: { volume: 1 } });
    await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1, null, { timeout: 4000 });
    await page.evaluate(() => window.__overlay.skip("closed"));
    await gone(page, 1500);
    assert.deepEqual(await events(page), ["finished:closed"]);
  }),
  videoTest("video audio follows the client volume and fades in", async ({ page }) => {
    await startOverlay(page, video({ src: "/fixtures/clip-100.webm", fadeMs: 400 }), { mediaOptions: { volume: 0.5 } });
    const early = await page.evaluate(() => document.querySelector("video").volume);
    assert.ok(early < 0.5, `starts quiet: ${early}`);
    await page.waitForTimeout(700);
    const settled = await page.evaluate(() => document.querySelector("video").volume);
    assert.ok(Math.abs(settled - 0.5) < 0.02, `settles at the client volume: ${settled}`);
  }),
  videoTest("a muted client plays the video without sound", async ({ page }) => {
    await startOverlay(page, video({ src: "/fixtures/clip-100.webm" }), { mediaOptions: { volume: 1, muted: true } });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => document.querySelector("video").muted), true);
    assert.equal(await page.evaluate(() => document.querySelector("video").paused), false);
  }),
  videoTest("a video file that cannot be loaded ends the overlay instead of hanging", async ({ page }) => {
    await startOverlay(page, video({ src: "/fixtures/does-not-exist.webm" }), { mediaOptions: { volume: 1 } });
    await gone(page, 3000);
    assert.deepEqual(await events(page), ["finished:ended"]);
  }),
  videoTest("video fill types and show types apply to the video element", async ({ page }) => {
    await startOverlay(page, video({ src: "/fixtures/clip-100.webm", fillType: "cover" }), { mediaOptions: { volume: 1 } });
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("video")).objectFit), "cover");
    await page.evaluate(() => window.__overlay.destroy());
    await startOverlay(page, video({ src: "/fixtures/clip-100.webm", showType: "half" }), { mediaOptions: { volume: 1 } });
    const stage = await box(page, ".isc-stage");
    assert.deepEqual([Math.round(stage.w), Math.round(stage.h)], [640, 400]);
  }),

  // ---- YouTube -------------------------------------------------------------------------------------
  {
    name: "youtube: the player is created on the privacy-enhanced host without controls",
    async run({ page }) {
      await startOverlay(page, youtube(), { fakeYoutube: {} });
      await page.waitForFunction(() => window.__yt.players.length === 1);
      const config = await page.evaluate(() => {
        const c = window.__yt.players[0].config;
        return { host: c.host, videoId: c.videoId, vars: c.playerVars };
      });
      assert.equal(config.host, "https://www.youtube-nocookie.com");
      assert.equal(config.videoId, "dQw4w9WgXcQ");
      assert.equal(config.vars.controls, 0);
      assert.equal(config.vars.autoplay, 1);
      assert.equal(config.vars.disablekb, 1);
      assert.equal(config.vars.rel, 0);
    }
  },
  {
    name: "youtube: starts playing and fades the volume in to the client volume",
    async run({ page }) {
      await startOverlay(page, youtube({ fadeMs: 300 }), { fakeYoutube: { volume: 0.6 } });
      await page.waitForTimeout(600);
      const player = await page.evaluate(() => ({ log: window.__yt.players[0].log, volumes: window.__yt.players[0].volumes }));
      assert.deepEqual(player.log, ["unMute", "play"]);
      assert.equal(player.volumes.at(-1), 60);
      assert.ok(player.volumes.length >= 3, "fades in steps");
      assert.ok(player.volumes[0] < 60);
    }
  },
  {
    name: "youtube: plays muted when sound is muted or the browser has no user activation",
    async run({ page }) {
      await startOverlay(page, youtube(), { fakeYoutube: { muted: true } });
      await page.waitForTimeout(100);
      assert.deepEqual(await page.evaluate(() => window.__yt.players[0].log), ["mute", "play"]);
      await page.evaluate(() => window.__overlay.destroy());

      await startOverlay(page, youtube(), { fakeYoutube: { activated: false } });
      await page.waitForTimeout(100);
      assert.deepEqual(await page.evaluate(() => window.__yt.players[0].log), ["mute", "play"]);
    }
  },
  {
    name: "youtube: the end of the video, an error or an unavailable API ends the overlay",
    async run({ page }) {
      await startOverlay(page, youtube(), { fakeYoutube: {} });
      await page.waitForFunction(() => window.__yt.players.length === 1);
      await page.evaluate(() => window.__yt.players[0].config.events.onStateChange({ data: 0 }));
      await gone(page, 1500);
      assert.deepEqual(await events(page), ["finished:ended"]);

      await startOverlay(page, youtube(), { fakeYoutube: {} });
      await page.waitForFunction(() => window.__yt.players.length === 1);
      await page.evaluate(() => window.__yt.players[0].config.events.onError({ data: 101 }));
      await gone(page, 1500);
      assert.deepEqual(await events(page), ["finished:ended"]);

      await startOverlay(page, youtube(), { fakeYoutube: { reject: true } });
      await gone(page, 1500);
      assert.deepEqual(await events(page), ["finished:ended"]);
    }
  },
  {
    name: "youtube: other player states do not end the overlay, and the player is destroyed with it",
    async run({ page }) {
      await startOverlay(page, youtube(), { fakeYoutube: {} });
      await page.waitForFunction(() => window.__yt.players.length === 1);
      await page.evaluate(() => {
        const { onStateChange } = window.__yt.players[0].config.events;
        for (const data of [-1, 1, 2, 3, 5]) onStateChange({ data });
      });
      await page.waitForTimeout(200);
      assert.equal(await page.locator(".isc-overlay").count(), 1);
      await page.evaluate(() => window.__overlay.skip("closed"));
      await gone(page, 1500);
      assert.ok((await page.evaluate(() => window.__yt.players[0].log)).includes("destroy"));
    }
  },
  {
    name: "youtube: clicks go to the overlay, not into the embed",
    async run({ page }) {
      await startOverlay(page, youtube(), { fakeYoutube: {} });
      await page.waitForFunction(() => window.__yt.players.length === 1);
      await page.mouse.click(640, 400);
      assert.deepEqual(await events(page), ["input"]);
    }
  },
  {
    name: "youtube: best fit keeps the whole 16:9 frame in view, cover fills the screen",
    async run({ page }) {
      const sizes = {};
      for (const [label, overrides] of [
        ["fullscreen-contain", { fillType: "contain" }],
        ["fullscreen-cover", { fillType: "cover" }],
        ["half-contain", { showType: "half", fillType: "contain" }],
        ["half-cover", { showType: "half", fillType: "cover" }],
        ["original", { showType: "original", fillType: "contain" }]
      ]) {
        await startOverlay(page, youtube(overrides), { fakeYoutube: {} });
        await page.waitForSelector(".isc-yt iframe");
        sizes[label] = await box(page, ".isc-yt");
        await page.evaluate(() => window.__overlay.destroy());
      }
      const round = size => [Math.round(size.w), Math.round(size.h), Math.round(size.x + size.w / 2), Math.round(size.y + size.h / 2)];
      assert.deepEqual(round(sizes["fullscreen-contain"]), [1280, 720, 640, 400]);
      assert.deepEqual(round(sizes["fullscreen-cover"]), [1422, 800, 640, 400]);
      assert.deepEqual(round(sizes["half-contain"]), [640, 360, 640, 400]);
      assert.deepEqual(round(sizes["half-cover"]), [640, 360, 640, 400], "smaller show types always keep the whole frame");
      assert.deepEqual(round(sizes.original), [640, 360, 640, 400]);
    }
  },
  {
    name: "youtube: loading the API once, chaining an existing ready callback, and failing cleanly",
    async run({ page, server }) {
      await page.route("https://www.youtube.com/iframe_api", route =>
        route.fulfill({
          status: 200,
          contentType: "text/javascript",
          body: "window.YT = { Player: function () {} }; setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 10);"
        })
      );
      const result = await page.evaluate(async () => {
        const { loadYouTubeApi } = await import("/scripts/present/youtube.mjs");
        let previousCalled = false;
        window.onYouTubeIframeAPIReady = () => (previousCalled = true);
        const [a, b] = await Promise.all([loadYouTubeApi(), loadYouTubeApi()]);
        const again = await loadYouTubeApi();
        return {
          same: a === b && b === again,
          hasPlayer: typeof a.Player === "function",
          previousCalled,
          scripts: document.querySelectorAll('script[src="https://www.youtube.com/iframe_api"]').length
        };
      });
      assert.deepEqual(result, { same: true, hasPlayer: true, previousCalled: true, scripts: 1 });
    }
  },
  {
    name: "youtube: an API that cannot be loaded rejects",
    async run({ page }) {
      await page.route("https://www.youtube.com/iframe_api", route => route.abort());
      const message = await page.evaluate(async () => {
        const { loadYouTubeApi } = await import("/scripts/present/youtube.mjs");
        try {
          await loadYouTubeApi({ timeoutMs: 3000 });
          return "loaded";
        } catch (error) {
          return error.message;
        }
      });
      assert.notEqual(message, "loaded");
    }
  }
];
