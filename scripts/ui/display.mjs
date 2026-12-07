import { MODULE_ID, SETTINGS } from "../constants.mjs";

/** Client display preferences that affect how catalogue grids look. */
export const DEFAULT_DISPLAY_PREFS = Object.freeze({ tileSize: 150, nameStripe: "always", reduceMotion: false });

/**
 * Read the display preferences from the client settings.
 * @returns {{tileSize: number, nameStripe: string, reduceMotion: boolean}}
 */
export function readDisplayPrefs() {
  const get = key => game.settings.get(MODULE_ID, key);
  return {
    tileSize: get(SETTINGS.TILE_SIZE),
    nameStripe: get(SETTINGS.NAME_STRIPE),
    reduceMotion: get(SETTINGS.REDUCE_MOTION)
  };
}

/**
 * Apply display preferences to a catalogue host element.
 * @param {HTMLElement} host
 * @param {{tileSize: number, nameStripe: string, reduceMotion: boolean}} prefs
 */
export function applyDisplayPrefs(host, prefs) {
  host.style.setProperty("--isc-tile", `${prefs.tileSize}px`);
  host.classList.toggle("isc-name-hover", prefs.nameStripe === "hover");
  host.classList.toggle("isc-reduce-motion", !!prefs.reduceMotion);
}

/** Re-apply the current preferences to every catalogue currently in the document. */
export function applyDisplayPrefsEverywhere() {
  const prefs = readDisplayPrefs();
  for (const host of document.querySelectorAll(".isc-catalogue")) applyDisplayPrefs(host, prefs);
}
