import { I18N_ROOT, MODULE_ID, SETTINGS } from "../constants.mjs";
import { t } from "../util/i18n.mjs";
import { buildItemForm } from "./item-form.mjs";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Window that edits the settings of one catalogue item. It hosts the form built by
 * {@link buildItemForm} and resolves a promise with the saved item, or null when cancelled.
 */
class ItemSettingsApp extends ApplicationV2 {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["isc-item-dialog"],
    window: { icon: "fa-solid fa-image", minimizable: false, resizable: false },
    position: { width: 540, height: "auto" }
  };

  #form;
  #resolve;
  #settled = false;

  /**
   * @param {object} config
   * @param {object} config.formConfig  Arguments for buildItemForm, without the callbacks
   * @param {(entry: object|null) => void} config.resolve
   * @param {object} [options]          ApplicationV2 options
   */
  constructor({ formConfig, resolve }, options = {}) {
    super(options);
    this.#resolve = resolve;
    this.#form = buildItemForm({
      ...formConfig,
      onSave: entry => this.#settle(entry),
      onCancel: () => this.#settle(null)
    });
  }

  #settle(value) {
    if (this.#settled) return;
    this.#settled = true;
    this.#resolve(value);
    this.close();
  }

  /** @override */
  async _renderHTML() {
    return this.#form.element;
  }

  /** @override */
  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#form.element.querySelector('[name="src"]')?.focus();
  }

  /** @override */
  _onClose(options) {
    super._onClose?.(options);
    if (this.#settled) return;
    this.#settled = true;
    this.#resolve(null);
  }
}

/**
 * Playlist sounds the current user may pick for a Sound Bite.
 * @returns {import("./item-form.mjs").SoundChoice[]}
 */
function collectSoundChoices() {
  const choices = [];
  for (const playlist of game.playlists?.contents ?? []) {
    if (!playlist.testUserPermission(game.user, "OBSERVER")) continue;
    const sounds = [...playlist.sounds.contents].sort((a, b) => a.name.localeCompare(b.name));
    for (const sound of sounds) {
      if (!sound.path) continue;
      choices.push({
        value: `${playlist.id}:${sound.id}`,
        label: sound.name,
        group: playlist.name,
        path: sound.path,
        playlistName: playlist.name,
        soundName: sound.name
      });
    }
  }
  return choices;
}

/**
 * Open the Foundry file browser for images and videos.
 * @param {string} current  Current path, used as the starting location
 * @returns {Promise<string|null>}  The chosen path. Never resolves if the browser is closed without a choice.
 */
function pickMediaFile(current) {
  return new Promise(resolve => {
    const FilePicker = foundry.applications.apps.FilePicker.implementation;
    new FilePicker({
      type: "imagevideo",
      current: current || undefined,
      allowUpload: true,
      callback: path => resolve(path || null)
    }).render({ force: true });
  });
}

/**
 * Open the item settings window.
 * @param {object} config
 * @param {object} config.entry   The item to edit (a fresh default item for "New")
 * @param {boolean} config.isNew
 * @returns {Promise<object|null>}  The edited item, or null when cancelled
 */
export function openItemSettings({ entry, isNew }) {
  return new Promise(resolve => {
    const title = t(`${I18N_ROOT}.Item.${isNew ? "TitleNew" : "TitleEdit"}`);
    const app = new ItemSettingsApp(
      {
        resolve,
        formConfig: {
          entry,
          sounds: collectSoundChoices(),
          allowYoutube: game.settings.get(MODULE_ID, SETTINGS.ALLOW_YOUTUBE),
          pickFile: pickMediaFile
        }
      },
      { window: { title } }
    );
    app.render({ force: true });
  });
}
