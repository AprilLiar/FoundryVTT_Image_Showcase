import { I18N_ROOT, MODULE_ID, SETTINGS } from "../constants.mjs";
import { randomId } from "../util/ids.mjs";
import { t } from "../util/i18n.mjs";

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Built-in defaults, used when the world settings cannot be read. */
export const FALLBACK_DEFAULTS = Object.freeze({
  showType: "fullscreen",
  fillType: "contain",
  fadeMs: 1000,
  durationMs: 4000,
  infinite: true,
  bgColor: "#000000",
  bgOpacity: 80
});

/**
 * Round and clamp a value into an integer range.
 * @param {any} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback  Used when the value is not a finite number
 * @returns {number}
 */
export function clampInt(value, min, max, fallback) {
  const number = Number.parseInt(value, 10);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

/**
 * Normalize a color setting to "#rrggbb". Color fields may initialize to a Color object.
 * @param {any} value
 * @param {string} [fallback]
 * @returns {string}
 */
export function toHexColor(value, fallback = "#000000") {
  const candidate = typeof value === "string" ? value : (value?.css ?? value?.toString?.() ?? "");
  return HEX_COLOR.test(candidate) ? candidate.toLowerCase() : fallback;
}

/**
 * Read the world-level defaults for new items from the module settings.
 * @returns {typeof FALLBACK_DEFAULTS}
 */
export function readDefaults() {
  const get = key => game.settings.get(MODULE_ID, key);
  return {
    showType: get(SETTINGS.DEFAULT_SHOW_TYPE),
    fillType: get(SETTINGS.DEFAULT_FILL_TYPE),
    fadeMs: get(SETTINGS.DEFAULT_FADE_MS),
    durationMs: get(SETTINGS.DEFAULT_DURATION_MS),
    infinite: get(SETTINGS.DEFAULT_INFINITE),
    bgColor: toHexColor(get(SETTINGS.DEFAULT_BG_COLOR), FALLBACK_DEFAULTS.bgColor),
    bgOpacity: get(SETTINGS.DEFAULT_BG_OPACITY)
  };
}

/**
 * Default display name of the Nth picture of a catalogue.
 * @param {number} number
 * @returns {string}
 */
export function defaultName(number) {
  return t(`${I18N_ROOT}.Item.DefaultName`, { number });
}

/**
 * Create a new catalogue item with default settings. The source is filled in by the settings dialog.
 * @param {number} serial  Serial number of the item within its catalogue (1-based)
 * @param {typeof FALLBACK_DEFAULTS} [defaults]
 * @returns {object}
 */
export function makeEntry(serial, defaults = FALLBACK_DEFAULTS) {
  return {
    id: randomId(),
    name: defaultName(serial),
    mediaType: "image",
    src: "",
    youtubeId: "",
    showType: defaults.showType,
    fillType: defaults.fillType,
    fadeMs: defaults.fadeMs,
    durationMs: defaults.durationMs,
    infinite: defaults.infinite,
    bgColor: defaults.bgColor,
    bgOpacity: defaults.bgOpacity,
    sound: { path: "", playlistName: "", soundName: "", volume: 100, loop: true }
  };
}
