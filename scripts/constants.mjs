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

/** Setting keys registered under the MODULE_ID namespace. */
export const SETTINGS = Object.freeze({
  DEBUG: "debug"
});
