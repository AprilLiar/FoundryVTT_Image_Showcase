/** Option lists shared by the data model, the settings dialog and the overlay. */

/** Kinds of media a catalogue item can hold. */
export const MEDIA_TYPES = Object.freeze(["image", "video", "youtube"]);

/**
 * Show types. The value is the maximum box as a percentage of the viewport.
 * "original" shows the media at its native pixel size, capped to the viewport.
 */
export const SHOW_TYPES = Object.freeze({
  fullscreen: 100,
  large: 75,
  half: 50,
  small: 25,
  original: null
});

/** Fill types, using the CSS object-fit vocabulary. Only applies to the fullscreen show type. */
export const FILL_TYPES = Object.freeze(["contain", "cover", "fill", "none"]);

/** Fill types that a YouTube embed can support (fixed 16:9 frame). */
export const YOUTUBE_FILL_TYPES = Object.freeze(["contain", "cover"]);

/** How the name stripe of grid tiles is displayed. */
export const NAME_STRIPE_MODES = Object.freeze(["always", "hover"]);

/** Allowed numeric ranges. */
export const LIMITS = Object.freeze({
  fadeMs: Object.freeze({ min: 0, max: 60000, step: 100 }),
  durationMs: Object.freeze({ min: 0, max: 3600000, step: 100 }),
  percent: Object.freeze({ min: 0, max: 100, step: 1 }),
  tileSize: Object.freeze({ min: 60, max: 400, step: 10 })
});

/**
 * Fill types selectable for a media type.
 * @param {string} mediaType
 * @returns {readonly string[]}
 */
export function fillTypesFor(mediaType) {
  return mediaType === "youtube" ? YOUTUBE_FILL_TYPES : FILL_TYPES;
}

/**
 * Whether Show Duration and Infinite apply to a media type.
 * Videos run for their own length instead.
 * @param {string} mediaType
 * @returns {boolean}
 */
export function usesShowDuration(mediaType) {
  return mediaType === "image";
}

/**
 * Whether the Sound Bite applies to a media type. Videos use their own audio only.
 * @param {string} mediaType
 * @returns {boolean}
 */
export function allowsSoundBite(mediaType) {
  return mediaType === "image";
}
