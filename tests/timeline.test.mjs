import assert from "node:assert/strict";

/** Run a function inside the page with the timeline and record modules imported. */
const inPage = (page, fn, arg) =>
  page.evaluate(
    async ({ source, arg }) => {
      const timeline = await import("/scripts/present/timeline.mjs");
      const record = await import("/scripts/present/record.mjs");
      return new Function("timeline", "record", "arg", `return (${source})(timeline, record, arg)`)(timeline, record, arg);
    },
    { source: fn.toString(), arg }
  );

const TIMED = { mediaType: "image", infinite: false, startedAt: 1000, wallStart: 5000, fadeMs: 500, durationMs: 2000, id: "a" };

export default [
  {
    name: "timed pictures: hold ends after fade-in plus duration, fully gone after the fade-out",
    async run({ page }) {
      const result = await inPage(page, (tl, rec, arg) => ({
        timed: tl.isTimed(arg),
        hold: tl.holdEndAt(arg),
        end: tl.endAt(arg),
        before: tl.isExpired(arg, 3999),
        after: tl.isExpired(arg, 4000)
      }), TIMED);
      assert.deepEqual(result, { timed: true, hold: 3500, end: 4000, before: false, after: true });
    }
  },
  {
    name: "infinite images and videos have no fixed end",
    async run({ page }) {
      const result = await inPage(page, (tl, rec, arg) => ({
        infiniteTimed: tl.isTimed({ ...arg, infinite: true }),
        infiniteEnd: tl.endAt({ ...arg, infinite: true }),
        infiniteExpired: tl.isExpired({ ...arg, infinite: true }, 1e12),
        videoTimed: tl.isTimed({ ...arg, mediaType: "video" }),
        videoEnd: tl.endAt({ ...arg, mediaType: "video" }),
        videoFresh: tl.isExpired({ ...arg, mediaType: "video" }, arg.startedAt + 60_000),
        videoOld: tl.isExpired({ ...arg, mediaType: "video" }, arg.startedAt + tl.MEDIA_MAX_AGE_MS + 1),
        youtubeOld: tl.isExpired({ ...arg, mediaType: "youtube" }, arg.startedAt + tl.MEDIA_MAX_AGE_MS + 1)
      }), TIMED);
      assert.deepEqual(result, {
        infiniteTimed: false,
        infiniteEnd: null,
        infiniteExpired: false,
        videoTimed: false,
        videoEnd: null,
        videoFresh: false,
        videoOld: true,
        youtubeOld: true
      });
    }
  },
  {
    name: "stale records: from an earlier launch (future start) or with a clock mismatch",
    async run({ page }) {
      const result = await inPage(page, (tl, rec, arg) => {
        const r = { startedAt: 100_000, wallStart: 1_700_000_000_000 };
        return {
          fresh: tl.isStale(r, 100_500, 1_700_000_000_500),
          slightlyAhead: tl.isStale(r, 96_000, 1_700_000_000_000),
          farFuture: tl.isStale(r, 10_000, 1_700_000_000_000),
          clockMismatch: tl.isStale(r, 100_500, 1_700_000_000_000 + 3_600_000),
          longRunningButConsistent: tl.isStale(r, 100_000 + 3_600_000, 1_700_000_000_000 + 3_600_000)
        };
      }, null);
      assert.deepEqual(result, {
        fresh: false,
        slightlyAhead: false,
        farFuture: true,
        clockMismatch: true,
        longRunningButConsistent: false
      });
    }
  },
  {
    name: "the most recently started record wins, ties are broken by id",
    async run({ page }) {
      const result = await inPage(page, (tl) => ({
        none: tl.pickWinner([]),
        latest: tl.pickWinner([
          { id: "a", startedAt: 10 },
          { id: "b", startedAt: 30 },
          { id: "c", startedAt: 20 }
        ]).id,
        tie: tl.pickWinner([
          { id: "a", startedAt: 10 },
          { id: "b", startedAt: 10 }
        ]).id
      }));
      assert.deepEqual(result, { none: null, latest: "b", tie: "b" });
    }
  },
  {
    name: "record: build then parse keeps every field",
    async run({ page }) {
      const result = await inPage(page, (tl, rec) => {
        const entry = {
          name: "Dragon",
          mediaType: "image",
          src: "/fixtures/300x300-c0392b.png",
          youtubeId: "",
          showType: "half",
          fillType: "contain",
          fadeMs: 700,
          durationMs: 2500,
          infinite: false,
          bgColor: "#112233",
          bgOpacity: 55,
          sound: { path: "sounds/roar.ogg", playlistName: "Beasts", soundName: "Roar", volume: 40, loop: false }
        };
        const built = rec.buildRecord(entry, { id: "r1", userId: "u1", startedAt: 123, wallStart: 456 });
        return { built, parsed: rec.parseRecord(JSON.parse(JSON.stringify(built))) };
      });
      assert.deepEqual(result.parsed, result.built);
      assert.equal(result.built.sound.volume, 40);
      assert.equal(result.built.sound.loop, false);
    }
  },
  {
    name: "record: unusable or unsafe data is rejected",
    async run({ page }) {
      const result = await inPage(page, (tl, rec) => {
        const ok = rec.buildRecord(
          { name: "x", mediaType: "image", src: "a.png", youtubeId: "", showType: "fullscreen", fillType: "contain", fadeMs: 1000, durationMs: 4000, infinite: true, bgColor: "#000000", bgOpacity: 80 },
          { id: "r", userId: "u", startedAt: 1, wallStart: 1 }
        );
        const withSrc = src => rec.parseRecord({ ...ok, src });
        return {
          valid: !!rec.parseRecord(ok),
          nothing: rec.parseRecord(null),
          text: rec.parseRecord("hello"),
          noId: rec.parseRecord({ ...ok, id: "" }),
          badTime: rec.parseRecord({ ...ok, startedAt: "soon" }),
          script: withSrc("javascript:alert(1)"),
          data: withSrc("data:image/png;base64,AAAA"),
          wrongKind: withSrc("clip.mp4"),
          badMediaType: rec.parseRecord({ ...ok, mediaType: "audio" }),
          badYoutube: rec.parseRecord({ ...ok, mediaType: "youtube", youtubeId: "short" })
        };
      });
      assert.equal(result.valid, true);
      for (const key of ["nothing", "text", "noId", "badTime", "script", "data", "wrongKind", "badMediaType", "badYoutube"]) {
        assert.equal(result[key], null, key);
      }
    }
  },
  {
    name: "record: numbers are clamped, enums fall back, sound source is checked",
    async run({ page }) {
      const result = await inPage(page, (tl, rec) => {
        const parsed = rec.parseRecord({
          id: "r",
          userId: "u",
          startedAt: 1,
          wallStart: 1,
          name: 42,
          mediaType: "image",
          src: "a.png",
          youtubeId: "ignored",
          showType: "gigantic",
          fillType: "nonsense",
          fadeMs: -50,
          durationMs: 1e12,
          infinite: false,
          bgColor: "red",
          bgOpacity: 900,
          sound: { path: "javascript:alert(1)", volume: 1000, loop: "yes" }
        });
        return parsed;
      });
      assert.equal(result.name, "");
      assert.equal(result.showType, "fullscreen");
      assert.equal(result.fillType, "contain");
      assert.equal(result.fadeMs, 0);
      assert.equal(result.durationMs, 3_600_000);
      assert.equal(result.bgColor, "#000000");
      assert.equal(result.bgOpacity, 100);
      assert.equal(result.sound.path, "");
      assert.equal(result.sound.volume, 100);
      assert.equal(result.youtubeId, "");
    }
  }
];
