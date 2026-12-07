/**
 * Shared constants for the module.
 * Keep the id in sync with "id" in module.json and with the module folder name.
 */

/** @type {string} Package id, also used as the namespace for settings and flags. */
export const MODULE_ID = "foundryvtt-image-showcase";

/** @type {string} Human-readable name used in log output. */
export const MODULE_TITLE = "FoundryVTT Image Showcase";

/** @type {string} Root key of this module's localization strings (see lang/en.json). */
export const I18N_ROOT = "IMAGESHOWCASE";

/**
 * Journal page subtype. Module subtypes are always namespaced "<module id>.<type>".
 * The short name must also be declared under "documentTypes" in module.json.
 */
export const PAGE_TYPE = `${MODULE_ID}.catalogue`;

/** Handlebars template used by the catalogue page sheet. */
export const CATALOGUE_TEMPLATE = `modules/${MODULE_ID}/templates/catalogue.hbs`;

/** User flag key under which the active presentation of a user is stored. */
export const FLAG_PRESENTATION = "presentation";

/** Setting keys registered under the MODULE_ID namespace. */
export const SETTINGS = Object.freeze({
  // World: defaults for new items
  DEFAULT_FADE_MS: "defaultFadeMs",
  DEFAULT_DURATION_MS: "defaultDurationMs",
  DEFAULT_SHOW_TYPE: "defaultShowType",
  DEFAULT_FILL_TYPE: "defaultFillType",
  DEFAULT_BG_COLOR: "defaultBgColor",
  DEFAULT_BG_OPACITY: "defaultBgOpacity",
  DEFAULT_INFINITE: "defaultInfinite",
  // World: behavior
  ALLOW_YOUTUBE: "allowYoutube",
  ALLOW_LOCAL_DISMISS: "allowLocalDismiss",
  // Client
  TILE_SIZE: "tileSize",
  NAME_STRIPE: "nameStripe",
  SOUND_VOLUME: "soundVolume",
  MUTE_SOUNDS: "muteSounds",
  REDUCE_MOTION: "reduceMotion",
  CONFIRM_DELETE: "confirmDelete",
  DEBUG: "debug"
});
