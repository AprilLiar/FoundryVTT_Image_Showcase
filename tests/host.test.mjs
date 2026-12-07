import assert from "node:assert/strict";
import { makeEntries } from "./grid.test.mjs";

/*
 * Foundry inserts a template part in one of two ways. Normally the part element is added to the
 * sheet element. For a "root" part (the view mode inside the Journal) the children of the part
 * element replace the children of the sheet element and the part element itself is dropped.
 * Both are simulated here with the real template file.
 */
async function insertTemplate(page, how) {
  return page.evaluate(async how => {
    const html = await (await fetch("/templates/catalogue.hbs")).text();
    const holder = document.createElement("template");
    holder.innerHTML = html.trim();
    if (holder.content.children.length !== 1) throw new Error("A template part must render a single element");
    const part = holder.content.firstElementChild;

    const sheet = document.getElementById("root");
    sheet.replaceChildren();
    if (how === "root") sheet.replaceChildren(...part.children);
    else if (how === "bare-root") sheet.replaceChildren(...[...part.children].flatMap(child => [...child.children]));
    else sheet.append(part);
    window.__sheet = sheet;
  }, how);
}

const mount = (page, entries) =>
  page.evaluate(async entries => {
    const { findHost } = await import("/scripts/ui/host.mjs");
    const { mountCatalogue } = await import("/scripts/ui/catalogue-grid.mjs");
    const host = findHost(window.__sheet);
    mountCatalogue(host, {
      entries,
      canManage: true,
      editMode: false,
      allowYoutube: true,
      prefs: { tileSize: 150, nameStripe: "always", reduceMotion: false },
      handlers: {}
    });
    return { sameAsSheet: host === window.__sheet, hostClass: host.className };
  }, entries);

const visible = page =>
  page.evaluate(() => ({
    toolbar: !!document.querySelector("#root .isc-toolbar"),
    tiles: document.querySelectorAll("#root .isc-tile").length,
    height: document.querySelector("#root").getBoundingClientRect().height
  }));

export default [
  {
    name: "the template part is inserted as it is: the catalogue is found and shown",
    async run({ page }) {
      await insertTemplate(page, "part");
      const result = await mount(page, makeEntries(3));
      assert.equal(result.sameAsSheet, false);
      assert.deepEqual(await page.evaluate(() => document.querySelectorAll("#root .isc-catalogue").length), 1);
      const seen = await visible(page);
      assert.equal(seen.toolbar, true);
      assert.equal(seen.tiles, 3);
    }
  },
  {
    name: "a root part drops the template's top element, and the catalogue is still found and shown",
    async run({ page }) {
      await insertTemplate(page, "root");
      const result = await mount(page, makeEntries(3));
      assert.equal(result.sameAsSheet, false, "the wrapper in the template keeps a host element");
      const seen = await visible(page);
      assert.equal(seen.toolbar, true);
      assert.equal(seen.tiles, 3);
      assert.ok(seen.height > 100);
    }
  },
  {
    name: "without any host element the sheet element itself becomes the catalogue",
    async run({ page }) {
      await insertTemplate(page, "bare-root");
      const result = await mount(page, makeEntries(3));
      assert.equal(result.sameAsSheet, true);
      assert.ok(result.hostClass.includes("isc-catalogue"));
      const seen = await visible(page);
      assert.equal(seen.toolbar, true);
      assert.equal(seen.tiles, 3);
    }
  },
  {
    name: "mounting again after a re-render replaces the content instead of duplicating it",
    async run({ page }) {
      await insertTemplate(page, "root");
      await mount(page, makeEntries(2));
      await insertTemplate(page, "root");
      await mount(page, makeEntries(4));
      const seen = await visible(page);
      assert.equal(seen.tiles, 4);
      assert.equal(await page.evaluate(() => document.querySelectorAll("#root .isc-toolbar").length), 1);
    }
  },
  {
    name: "no sheet element means no host",
    async run({ page }) {
      const result = await page.evaluate(async () => {
        const { findHost } = await import("/scripts/ui/host.mjs");
        return [findHost(null), findHost(undefined)];
      });
      assert.deepEqual(result, [null, null]);
    }
  }
];
