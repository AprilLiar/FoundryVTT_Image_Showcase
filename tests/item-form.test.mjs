import assert from "node:assert/strict";

/**
 * Build the item form in the harness page. Exposes window.__form and records callbacks in window.__saved / __cancelled.
 */
async function build(page, { src = "worlds/w/pic.png", sounds = [], allowYoutube = true, entryOverrides = {}, withPicker = true } = {}) {
  await page.evaluate(
    async ({ src, sounds, allowYoutube, entryOverrides, withPicker }) => {
      const { buildItemForm } = await import("/scripts/ui/item-form.mjs");
      const { makeEntry } = await import("/scripts/data/entry.mjs");
      const entry = { ...makeEntry(3), src, ...entryOverrides };
      window.__saved = [];
      window.__cancelled = 0;
      window.__form = buildItemForm({
        entry,
        sounds,
        allowYoutube,
        pickFile: withPicker ? async () => "worlds/w/picked.gif" : null,
        onSave: saved => window.__saved.push(saved),
        onCancel: () => window.__cancelled++
      });
      document.getElementById("root").replaceChildren(window.__form.element);
    },
    { src, sounds, allowYoutube, entryOverrides, withPicker }
  );
}

const setSource = async (page, value) => {
  await page.fill('[name="src"]', value);
};

const state = page =>
  page.evaluate(() => {
    const q = selector => document.querySelector(selector);
    const row = name => q(`[data-row="${name}"]`);
    return {
      chip: q(".isc-chip").textContent,
      chipMedia: q(".isc-chip").dataset.media,
      durationHidden: row("duration").hidden,
      videoNoteHidden: row("video-note").hidden,
      fillDisabled: q('[name="fillType"]').disabled,
      fillOptions: [...q('[name="fillType"]').options].map(option => option.value),
      durationDisabled: q('[name="durationMs"]').disabled,
      soundDisabled: q('[name="sound"]').disabled,
      volumeDisabled: q('[name="soundVolume"]').disabled,
      opacityText: q('[name="bgOpacity"]').nextElementSibling.textContent
    };
  });

const SOUNDS = [
  { value: "p1:s1", label: "Thunder", group: "Weather", path: "sounds/thunder.ogg", playlistName: "Weather", soundName: "Thunder" },
  { value: "p1:s2", label: "Rain", group: "Weather", path: "sounds/rain.ogg", playlistName: "Weather", soundName: "Rain" },
  { value: "p2:s3", label: "Tavern Song", group: "Music", path: "sounds/tavern.mp3", playlistName: "Music", soundName: "Tavern Song" }
];

export default [
  {
    name: "starts with the item's defaults",
    async run({ page }) {
      await build(page);
      const values = await page.evaluate(() => ({
        src: document.querySelector('[name="src"]').value,
        name: document.querySelector('[name="name"]').value,
        show: document.querySelector('[name="showType"]').value,
        fill: document.querySelector('[name="fillType"]').value,
        fade: document.querySelector('[name="fadeMs"]').value,
        duration: document.querySelector('[name="durationMs"]').value,
        infinite: document.querySelector('[name="infinite"]').checked,
        color: document.querySelector('[name="bgColor"]').value,
        opacity: document.querySelector('[name="bgOpacity"]').value,
        loop: document.querySelector('[name="soundLoop"]').checked
      }));
      assert.deepEqual(values, {
        src: "worlds/w/pic.png", name: "Picture 3", show: "fullscreen", fill: "contain", fade: "1000",
        duration: "4000", infinite: true, color: "#000000", opacity: "80", loop: true
      });
      const ui = await state(page);
      assert.equal(ui.chip, "Image / GIF");
      assert.equal(ui.durationDisabled, true, "show duration is greyed out while infinite is on");
      assert.equal(ui.opacityText, "80%");
    }
  },
  {
    name: "turning off infinite enables the show duration",
    async run({ page }) {
      await build(page);
      await page.uncheck('[name="infinite"]');
      assert.equal((await state(page)).durationDisabled, false);
      await page.check('[name="infinite"]');
      assert.equal((await state(page)).durationDisabled, true);
    }
  },
  {
    name: "fill type is only available for the fullscreen show type",
    async run({ page }) {
      await build(page);
      assert.equal((await state(page)).fillDisabled, false);
      await page.selectOption('[name="showType"]', "half");
      assert.equal((await state(page)).fillDisabled, true);
      await page.selectOption('[name="showType"]', "fullscreen");
      assert.equal((await state(page)).fillDisabled, false);
    }
  },
  {
    name: "offers the expected show types and fill types",
    async run({ page }) {
      await build(page);
      const options = await page.evaluate(() => ({
        show: [...document.querySelector('[name="showType"]').options].map(option => option.value),
        fill: [...document.querySelector('[name="fillType"]').options].map(option => [option.value, option.textContent])
      }));
      assert.deepEqual(options.show, ["fullscreen", "large", "half", "small", "original"]);
      assert.deepEqual(options.fill, [
        ["contain", "Best fit"], ["cover", "Cover (crop to fill)"], ["fill", "Stretch"], ["none", "Original size"]
      ]);
    }
  },
  {
    name: "a video file hides the duration and disables the sound bite",
    async run({ page }) {
      await build(page, { sounds: SOUNDS });
      await setSource(page, "worlds/w/clip.webm");
      const ui = await state(page);
      assert.equal(ui.chip, "Video file");
      assert.equal(ui.durationHidden, true);
      assert.equal(ui.videoNoteHidden, false);
      assert.equal(ui.soundDisabled, true);
      assert.equal(ui.volumeDisabled, true);
      await setSource(page, "worlds/w/pic.gif");
      const back = await state(page);
      assert.equal(back.durationHidden, false);
      assert.equal(back.soundDisabled, false);
    }
  },
  {
    name: "a YouTube link hides the duration, limits fill types and is canonicalized",
    async run({ page }) {
      await build(page);
      await setSource(page, "https://youtu.be/dQw4w9WgXcQ?si=zzz");
      const ui = await state(page);
      assert.equal(ui.chip, "YouTube");
      assert.equal(ui.durationHidden, true);
      assert.deepEqual(ui.fillOptions, ["contain", "cover"]);
      const result = await page.evaluate(() => window.__form.read());
      assert.equal(result.ok, true);
      assert.equal(result.entry.mediaType, "youtube");
      assert.equal(result.entry.youtubeId, "dQw4w9WgXcQ");
      assert.equal(result.entry.src, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    }
  },
  {
    name: "rejects unsupported sources and shows the error",
    async run({ page }) {
      await build(page);
      await setSource(page, "notes/readme.txt");
      assert.equal((await state(page)).chipMedia, "unknown");
      await page.click('[data-action="save"]');
      assert.equal((await page.evaluate(() => window.__saved)).length, 0);
      assert.match(await page.textContent(".isc-form-error"), /supported file/);
      assert.equal(await page.isVisible(".isc-form-error"), true);
      await setSource(page, "worlds/w/ok.png");
      assert.equal(await page.isVisible(".isc-form-error"), false);
    }
  },
  {
    name: "refuses YouTube links when they are disabled in the world",
    async run({ page }) {
      await build(page, { allowYoutube: false });
      await setSource(page, "https://youtu.be/dQw4w9WgXcQ");
      await page.click('[data-action="save"]');
      assert.equal((await page.evaluate(() => window.__saved)).length, 0);
      assert.match(await page.textContent(".isc-form-error"), /disabled/);
    }
  },
  {
    name: "saves the edited values",
    async run({ page }) {
      await build(page, { sounds: SOUNDS });
      await page.fill('[name="name"]', "Dragon Lair");
      await page.selectOption('[name="showType"]', "fullscreen");
      await page.selectOption('[name="fillType"]', "cover");
      await page.fill('[name="fadeMs"]', "2500");
      await page.uncheck('[name="infinite"]');
      await page.fill('[name="durationMs"]', "6000");
      await page.fill('[name="bgColor"]', "#ff0000");
      await page.fill('[name="bgOpacity"]', "55");
      await page.selectOption('[name="sound"]', "p2:s3");
      await page.fill('[name="soundVolume"]', "40");
      await page.uncheck('[name="soundLoop"]');
      await page.click('[data-action="save"]');
      const saved = await page.evaluate(() => window.__saved);
      assert.equal(saved.length, 1);
      const entry = saved[0];
      assert.equal(entry.name, "Dragon Lair");
      assert.equal(entry.fillType, "cover");
      assert.equal(entry.fadeMs, 2500);
      assert.equal(entry.infinite, false);
      assert.equal(entry.durationMs, 6000);
      assert.equal(entry.bgColor, "#ff0000");
      assert.equal(entry.bgOpacity, 55);
      assert.deepEqual(entry.sound, { path: "sounds/tavern.mp3", playlistName: "Music", soundName: "Tavern Song", volume: 40, loop: false });
      assert.equal(entry.id.length > 0, true);
    }
  },
  {
    name: "a blank name falls back to the default name",
    async run({ page }) {
      await build(page);
      await page.fill('[name="name"]', "   ");
      await page.click('[data-action="save"]');
      assert.equal((await page.evaluate(() => window.__saved))[0].name, "Picture 3");
    }
  },
  {
    name: "numbers are clamped into their allowed range",
    async run({ page }) {
      await build(page);
      await page.fill('[name="fadeMs"]', "999999");
      await page.uncheck('[name="infinite"]');
      await page.fill('[name="durationMs"]', "-50");
      await page.click('[data-action="save"]');
      const entry = (await page.evaluate(() => window.__saved))[0];
      assert.equal(entry.fadeMs, 60000);
      assert.equal(entry.durationMs, 0);
    }
  },
  {
    name: "keeps a stored sound that is no longer in the user's playlists",
    async run({ page }) {
      await build(page, {
        sounds: SOUNDS,
        entryOverrides: { sound: { path: "sounds/gone.ogg", playlistName: "Old", soundName: "Gone", volume: 70, loop: true } }
      });
      const selected = await page.$eval('[name="sound"]', select => select.selectedOptions[0].textContent);
      assert.match(selected, /Old \/ Gone/);
      await page.click('[data-action="save"]');
      assert.deepEqual((await page.evaluate(() => window.__saved))[0].sound, {
        path: "sounds/gone.ogg", playlistName: "Old", soundName: "Gone", volume: 70, loop: true
      });
    }
  },
  {
    name: "groups sounds by playlist and preselects the stored sound",
    async run({ page }) {
      await build(page, {
        sounds: SOUNDS,
        entryOverrides: { sound: { path: "sounds/rain.ogg", playlistName: "Weather", soundName: "Rain", volume: 100, loop: true } }
      });
      const info = await page.evaluate(() => ({
        groups: [...document.querySelectorAll('[name="sound"] optgroup')].map(group => group.label),
        selected: document.querySelector('[name="sound"]').value
      }));
      assert.deepEqual(info.groups, ["Weather", "Music"]);
      assert.equal(info.selected, "p1:s2");
    }
  },
  {
    name: "Browse fills in the picked file",
    async run({ page }) {
      await build(page);
      await page.click('[data-action="browse"]');
      assert.equal(await page.inputValue('[name="src"]'), "worlds/w/picked.gif");
      assert.equal((await state(page)).chip, "Image / GIF");
    }
  },
  {
    name: "Cancel calls the cancel handler",
    async run({ page }) {
      await build(page);
      await page.click('[data-action="cancel"]');
      assert.equal(await page.evaluate(() => window.__cancelled), 1);
      assert.equal((await page.evaluate(() => window.__saved)).length, 0);
    }
  },
  {
    name: "the sound bite of a video is cleared when saved",
    async run({ page }) {
      await build(page, {
        sounds: SOUNDS,
        entryOverrides: { sound: { path: "sounds/rain.ogg", playlistName: "Weather", soundName: "Rain", volume: 100, loop: true } }
      });
      await setSource(page, "worlds/w/clip.mp4");
      await page.click('[data-action="save"]');
      const entry = (await page.evaluate(() => window.__saved))[0];
      assert.equal(entry.mediaType, "video");
      assert.equal(entry.sound.path, "");
    }
  }
];
