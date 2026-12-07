import assert from "node:assert/strict";

const COLORS = ["c0392b", "27ae60", "2980b9", "f39c12", "8e44ad", "16a085", "d35400", "7f8c8d", "2c3e50"];

/** Create catalogue items that point at generated fixture images. */
export const makeEntries = (count, overrides = () => ({})) =>
  Array.from({ length: count }, (_, i) => ({
    id: `e${i + 1}`,
    name: `Picture ${i + 1}`,
    mediaType: "image",
    src: `/fixtures/300x300-${COLORS[i % COLORS.length]}.png`,
    youtubeId: "",
    ...overrides(i)
  }));

/** Mount a catalogue in the harness and record handler calls in window.__calls. */
async function mount(page, { entries, width = 700, tile = 150, canManage = true, editMode = false, nameStripe = "always", reduceMotion = false, allowYoutube = true }) {
  await page.evaluate(
    async ({ entries, width, tile, canManage, editMode, nameStripe, reduceMotion, allowYoutube }) => {
      const { mountCatalogue } = await import("/scripts/ui/catalogue-grid.mjs");
      const root = document.getElementById("root");
      root.style.width = `${width}px`;
      window.__calls = [];
      const record = name => (...args) => window.__calls.push([name, ...args]);
      window.__remount = overrides =>
        mountCatalogue(root, {
          entries,
          canManage,
          editMode,
          allowYoutube,
          prefs: { tileSize: tile, nameStripe, reduceMotion },
          handlers: {
            onNew: record("new"),
            onToggleEdit: record("toggleEdit"),
            onDelete: record("delete"),
            onEdit: record("edit"),
            onPresent: record("present"),
            onReorder: record("reorder")
          },
          ...overrides
        });
      window.__remount();
    },
    { entries, width, tile, canManage, editMode, nameStripe, reduceMotion, allowYoutube }
  );
}

const calls = page => page.evaluate(() => window.__calls);

/** Number of tiles in the first row and the size of the first tile. */
const layout = page =>
  page.evaluate(() => {
    const tiles = [...document.querySelectorAll(".isc-tile")];
    const rects = tiles.map(tile => tile.getBoundingClientRect());
    const top = Math.min(...rects.map(rect => Math.round(rect.top)));
    return {
      columns: rects.filter(rect => Math.round(rect.top) === top).length,
      width: rects[0].width,
      height: rects[0].height,
      rows: new Set(rects.map(rect => Math.round(rect.top))).size
    };
  });

export default [
  {
    name: "shows 4 columns at the default sheet width",
    async run({ page }) {
      await mount(page, { entries: makeEntries(12), width: 700 });
      const result = await layout(page);
      assert.equal(result.columns, 4);
      assert.equal(result.width, 150);
      assert.equal(result.height, 150);
      assert.equal(result.rows, 3);
    }
  },
  {
    name: "adds columns when the sheet is wider and keeps the tile size",
    async run({ page }) {
      await mount(page, { entries: makeEntries(20), width: 1000 });
      const wide = await layout(page);
      assert.equal(wide.columns, 6);
      assert.equal(wide.width, 150);
      await mount(page, { entries: makeEntries(20), width: 420 });
      const narrow = await layout(page);
      assert.equal(narrow.columns, 2);
      assert.equal(narrow.width, 150);
    }
  },
  {
    name: "supports many rows",
    async run({ page }) {
      await mount(page, { entries: makeEntries(200) });
      const result = await layout(page);
      assert.equal(result.columns, 4);
      assert.equal(result.rows, 50);
    }
  },
  {
    name: "name stripe is one fifth of the tile and cut with an ellipsis",
    async run({ page }) {
      const entries = makeEntries(2, i => (i === 1 ? { name: "A very long picture name that cannot possibly fit in the stripe" } : {}));
      await mount(page, { entries });
      const stripe = await page.evaluate(() => {
        const tile = document.querySelectorAll(".isc-tile")[1];
        const name = tile.querySelector(".isc-name");
        const span = name.querySelector("span");
        const style = getComputedStyle(span);
        return {
          tileWidth: tile.getBoundingClientRect().width,
          stripeWidth: name.getBoundingClientRect().width,
          stripeHeight: name.getBoundingClientRect().height,
          overflow: style.overflow,
          textOverflow: style.textOverflow,
          whiteSpace: style.whiteSpace,
          clipped: span.scrollWidth > span.clientWidth
        };
      });
      assert.equal(stripe.stripeWidth, stripe.tileWidth);
      assert.equal(stripe.stripeHeight, 30);
      assert.equal(stripe.textOverflow, "ellipsis");
      assert.equal(stripe.whiteSpace, "nowrap");
      assert.equal(stripe.overflow, "hidden");
      assert.equal(stripe.clipped, true);
    }
  },
  {
    name: "name stripe can be limited to hover",
    async run({ page }) {
      await mount(page, { entries: makeEntries(2), nameStripe: "hover" });
      const offset = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".isc-name")).transform).m42);
      assert.ok((await offset()) > 0, "stripe is pushed out of the tile while not hovered");
      await page.hover(".isc-tile");
      await page.waitForTimeout(250);
      assert.equal(await offset(), 0);
    }
  },
  {
    name: "owners see New and Edit buttons, observers see none",
    async run({ page }) {
      await mount(page, { entries: makeEntries(2), canManage: true });
      assert.deepEqual(await page.$$eval(".isc-toolbar button", buttons => buttons.map(button => button.textContent)), ["+ New", "Edit"]);
      await mount(page, { entries: makeEntries(2), canManage: false });
      assert.equal(await page.$(".isc-toolbar"), null);
    }
  },
  {
    name: "toolbar buttons call their handlers and Edit becomes Done",
    async run({ page }) {
      await mount(page, { entries: makeEntries(2) });
      await page.click('[data-action="new"]');
      await page.click('[data-action="toggle-edit"]');
      assert.deepEqual(await calls(page), [["new"], ["toggleEdit"]]);
      await mount(page, { entries: makeEntries(2), editMode: true });
      assert.equal(await page.textContent('[data-action="toggle-edit"]'), "Done");
    }
  },
  {
    name: "a click shows the picture for owners, but not in edit mode or for observers",
    async run({ page }) {
      await mount(page, { entries: makeEntries(3) });
      await page.click('.isc-tile[data-id="e2"]');
      assert.deepEqual(await calls(page), [["present", "e2"]]);

      await mount(page, { entries: makeEntries(3), editMode: true });
      await page.click('.isc-tile[data-id="e2"]', { force: true });
      assert.deepEqual(await calls(page), []);

      await mount(page, { entries: makeEntries(3), canManage: false });
      await page.click('.isc-tile[data-id="e2"]');
      assert.deepEqual(await calls(page), []);
    }
  },
  {
    name: "edit mode shakes tiles and shows a delete button at the top right",
    async run({ page }) {
      await mount(page, { entries: makeEntries(3), editMode: true });
      const info = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll(".isc-tile")];
        return tiles.map(tile => {
          const button = tile.querySelector(".isc-delete");
          const tileRect = tile.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          return {
            animation: getComputedStyle(tile).animationName,
            running: tile.getAnimations().length > 0,
            size: button.offsetWidth,
            text: button.textContent,
            fromRight: Math.round(tileRect.right - buttonRect.right),
            fromTop: Math.round(buttonRect.top - tileRect.top)
          };
        });
      });
      assert.equal(info.length, 3);
      for (const tile of info) {
        assert.equal(tile.animation, "isc-shake");
        assert.equal(tile.running, true);
        assert.equal(tile.size, 28);
        assert.equal(tile.text, "−");
        assert.ok(tile.fromRight >= 0 && tile.fromRight <= 12, `right offset ${tile.fromRight}`);
        assert.ok(tile.fromTop >= 0 && tile.fromTop <= 12, `top offset ${tile.fromTop}`);
      }
    }
  },
  {
    name: "tiles are still and have no delete button outside edit mode",
    async run({ page }) {
      await mount(page, { entries: makeEntries(3) });
      assert.equal(await page.$(".isc-delete"), null);
      assert.equal(await page.$eval(".isc-tile", tile => getComputedStyle(tile).animationName), "none");
    }
  },
  {
    name: "reduce motion stops the shaking",
    async run({ page }) {
      await mount(page, { entries: makeEntries(3), editMode: true, reduceMotion: true });
      assert.equal(await page.$eval(".isc-tile", tile => getComputedStyle(tile).animationName), "none");
    }
  },
  {
    name: "delete button removes only its tile, double click opens settings",
    async run({ page }) {
      await mount(page, { entries: makeEntries(3), editMode: true });
      await page.click('.isc-tile[data-id="e2"] .isc-delete', { force: true });
      assert.deepEqual(await calls(page), [["delete", "e2"]]);
      await page.dblclick('.isc-tile[data-id="e3"]', { position: { x: 60, y: 60 }, force: true });
      assert.deepEqual((await calls(page)).at(-1), ["edit", "e3"]);
      assert.ok(!(await calls(page)).some(call => call[0] === "present"));
    }
  },
  {
    name: "double click does nothing outside edit mode",
    async run({ page }) {
      await mount(page, { entries: makeEntries(2) });
      await page.dblclick('.isc-tile[data-id="e1"]');
      assert.ok(!(await calls(page)).some(call => call[0] === "edit"));
    }
  },
  {
    name: "dragging a tile in edit mode reorders",
    async run({ page }) {
      await mount(page, { entries: makeEntries(4), editMode: true });
      await page.dragAndDrop('.isc-tile[data-id="e1"]', '.isc-tile[data-id="e3"]', { targetPosition: { x: 130, y: 60 }, force: true });
      const recorded = (await calls(page)).filter(call => call[0] === "reorder");
      assert.equal(recorded.length, 1);
      assert.deepEqual(recorded[0][1], ["e2", "e3", "e1", "e4"]);
    }
  },
  {
    name: "shows a notice when empty",
    async run({ page }) {
      await mount(page, { entries: [], canManage: true });
      assert.match(await page.textContent(".isc-empty"), /\+ New/);
      await mount(page, { entries: [], canManage: false });
      assert.equal(await page.textContent(".isc-empty"), "This catalogue is empty.");
    }
  },
  {
    name: "renders video and YouTube tiles and respects the YouTube switch",
    async run({ page }) {
      const entries = makeEntries(2, i => (i === 0
        ? { mediaType: "video", src: "/fixtures/none.webm" }
        : { mediaType: "youtube", src: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", youtubeId: "dQw4w9WgXcQ" }));
      await mount(page, { entries });
      assert.equal(await page.$$eval('.isc-tile[data-media="video"] video', nodes => nodes.length), 1);
      assert.equal(await page.$eval('.isc-tile[data-media="youtube"] img', img => img.getAttribute("src")), "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
      await mount(page, { entries, allowYoutube: false });
      assert.equal(await page.$('.isc-tile[data-media="youtube"] img'), null);
      assert.equal(await page.$$eval(".isc-thumb-blocked", nodes => nodes.length), 1);
    }
  },
  {
    name: "names are shown as text, never parsed as markup",
    async run({ page }) {
      await mount(page, { entries: makeEntries(1, () => ({ name: '<img src=x onerror="window.__xss=1">' })) });
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => window.__xss), undefined);
      assert.equal(await page.textContent(".isc-name span"), '<img src=x onerror="window.__xss=1">');
    }
  }
];
