import { CATALOGUE_TEMPLATE, I18N_ROOT, MODULE_ID, SETTINGS } from "../constants.mjs";
import { makeEntry, readDefaults } from "../data/entry.mjs";
import { escapeHtml } from "../util/dom.mjs";
import { t } from "../util/i18n.mjs";
import { mountCatalogue } from "./catalogue-grid.mjs";
import { readDisplayPrefs } from "./display.mjs";
import { openItemSettings } from "./item-dialog.mjs";

const { JournalEntryPageHandlebarsSheet } = foundry.applications.sheets.journal;

/**
 * UUIDs of catalogue pages that are in edit mode. Kept outside the sheet instances because
 * the Journal sheet may create a fresh page sheet when it re-renders.
 * @type {Set<string>}
 */
const EDIT_MODE = new Set();

/**
 * Page sheet of the catalogue subtype: a toolbar and a grid of media tiles.
 * The same content is shown in view mode and in the page's own edit mode.
 */
export class CatalogueSheet extends JournalEntryPageHandlebarsSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["isc-sheet"],
    window: { icon: "fa-solid fa-images" }
  };

  /** @override */
  static EDIT_PARTS = {
    header: super.EDIT_PARTS.header,
    content: {
      template: CATALOGUE_TEMPLATE,
      classes: ["isc-edit-content", "scrollable"],
      scrollable: [""]
    },
    footer: super.EDIT_PARTS.footer
  };

  /** @override */
  static VIEW_PARTS = {
    content: { template: CATALOGUE_TEMPLATE, root: true }
  };

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#mount();
  }

  /**
   * The element that holds the catalogue. With a root part the application element can be the
   * catalogue element itself, otherwise it is a descendant.
   * @returns {HTMLElement|null}
   */
  #host() {
    const element = this.element;
    if (!element) return null;
    return element.matches(".isc-catalogue") ? element : element.querySelector(".isc-catalogue");
  }

  /** @returns {object[]} A deep copy of the items, safe to modify. */
  #entries() {
    return foundry.utils.deepClone(this.page.system.entries ?? []);
  }

  #mount() {
    const host = this.#host();
    if (!host) return;
    const page = this.page;
    mountCatalogue(host, {
      entries: this.#entries(),
      canManage: page.isOwner,
      editMode: EDIT_MODE.has(page.uuid),
      allowYoutube: game.settings.get(MODULE_ID, SETTINGS.ALLOW_YOUTUBE),
      prefs: readDisplayPrefs(),
      handlers: {
        onNew: () => this.#onNew(),
        onToggleEdit: () => this.#onToggleEdit(),
        onDelete: id => this.#onDelete(id),
        onEdit: id => this.#onEdit(id),
        onPresent: id => this.#onPresent(id),
        onReorder: ids => this.#onReorder(ids)
      }
    });
  }

  #onToggleEdit() {
    const uuid = this.page.uuid;
    if (!EDIT_MODE.delete(uuid)) EDIT_MODE.add(uuid);
    this.#mount();
  }

  async #onNew() {
    const serial = this.page.system.serial + 1;
    const entry = await openItemSettings({ entry: makeEntry(serial, readDefaults()), isNew: true });
    if (!entry) return;
    await this.page.update({ system: { serial, entries: [...this.#entries(), entry] } });
  }

  async #onEdit(id) {
    const entries = this.#entries();
    const index = entries.findIndex(entry => entry.id === id);
    if (index < 0) return;
    const edited = await openItemSettings({ entry: entries[index], isNew: false });
    if (!edited) return;
    // Re-read the list, because it may have changed while the dialog was open.
    const latest = this.#entries();
    const position = latest.findIndex(entry => entry.id === id);
    if (position < 0) return;
    latest[position] = edited;
    await this.page.update({ system: { entries: latest } });
  }

  async #onDelete(id) {
    const entries = this.#entries();
    const target = entries.find(entry => entry.id === id);
    if (!target) return;
    if (game.settings.get(MODULE_ID, SETTINGS.CONFIRM_DELETE)) {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: t(`${I18N_ROOT}.Delete.Title`) },
        content: `<p>${escapeHtml(t(`${I18N_ROOT}.Delete.Confirm`, { name: target.name }))}</p>`,
        rejectClose: false,
        modal: true
      });
      if (!confirmed) return;
    }
    await this.page.update({ system: { entries: this.#entries().filter(entry => entry.id !== id) } });
  }

  async #onReorder(ids) {
    const byId = new Map(this.#entries().map(entry => [entry.id, entry]));
    const reordered = ids.map(id => byId.get(id)).filter(Boolean);
    // Keep any item that was added concurrently.
    for (const [id, entry] of byId) if (!ids.includes(id)) reordered.push(entry);
    await this.page.update({ system: { entries: reordered } });
  }

  #onPresent(id) {
    const entry = this.#entries().find(candidate => candidate.id === id);
    if (!entry) return;
    const api = game.modules.get(MODULE_ID)?.api;
    if (api?.present) api.present(entry);
    else ui.notifications.info(t(`${I18N_ROOT}.Errors.PresentingUnavailable`));
  }
}
