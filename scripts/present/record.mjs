import { HEX_COLOR, clampInt } from "../data/entry.mjs";
import { classifySource, isSafeSource } from "../data/media.mjs";
import { LIMITS, MEDIA_TYPES, SHOW_TYPES, fillTypesFor } from "../data/options.mjs";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * A presentation record is everything a client needs to show one item. It is stored in the
 * presenting user's flags and read by every client, so it carries full copies of the item's
 * settings: clients that cannot see the Journal still have to show the item.
 *
 * @typedef {object} PresentationRecord
 * @property {string} id            Unique per presentation
 * @property {string} userId        The presenting user
 * @property {number} startedAt     Server time of the start
 * @property {number} wallStart     `Date.now()` of the presenter at the start (used to spot stale records)
 * @property {string} name
 * @property {"image"|"video"|"youtube"} mediaType
 * @property {string} src
 * @property {string} youtubeId
 * @property {string} showType
 * @property {string} fillType
 * @property {number} fadeMs
 * @property {number} durationMs
 * @property {boolean} infinite
 * @property {string} bgColor
 * @property {number} bgOpacity
 * @property {{path: string, playlistName: string, soundName: string, volume: number, loop: boolean}} sound
 */

/**
 * Build the record of a new presentation from a catalogue item. Every key is always present, so
 * writing it over an earlier record through a merging update leaves nothing stale behind.
 * @param {object} entry
 * @param {{id: string, userId: string, startedAt: number, wallStart: number}} meta
 * @returns {PresentationRecord}
 */
export function buildRecord(entry, { id, userId, startedAt, wallStart }) {
  const sound = entry.sound ?? {};
  return {
    id,
    userId,
    startedAt,
    wallStart,
    name: String(entry.name ?? ""),
    mediaType: entry.mediaType,
    src: String(entry.src ?? ""),
    youtubeId: String(entry.youtubeId ?? ""),
    showType: entry.showType,
    fillType: entry.fillType,
    fadeMs: entry.fadeMs,
    durationMs: entry.durationMs,
    infinite: !!entry.infinite,
    bgColor: entry.bgColor,
    bgOpacity: entry.bgOpacity,
    sound: {
      path: String(sound.path ?? ""),
      playlistName: String(sound.playlistName ?? ""),
      soundName: String(sound.soundName ?? ""),
      volume: sound.volume ?? 100,
      loop: sound.loop ?? true
    }
  };
}

/**
 * Validate and normalize data read from a user flag. The data comes from other clients, so
 * nothing in it is trusted: sources must be safe, numbers are clamped, enums are checked.
 * @param {any} raw
 * @returns {PresentationRecord|null}  null when the data is unusable
 */
export function parseRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const text = value => (typeof value === "string" ? value : "");
  const finite = value => typeof value === "number" && Number.isFinite(value);

  const id = text(raw.id);
  const userId = text(raw.userId);
  if (!id || !userId || !finite(raw.startedAt) || !finite(raw.wallStart)) return null;

  const mediaType = MEDIA_TYPES.includes(raw.mediaType) ? raw.mediaType : null;
  if (!mediaType) return null;

  const src = text(raw.src);
  const youtubeId = text(raw.youtubeId);
  if (mediaType === "youtube") {
    if (!YOUTUBE_ID.test(youtubeId)) return null;
  } else if (!isSafeSource(src) || classifySource(src)?.mediaType !== mediaType) {
    return null;
  }

  const showType = Object.hasOwn(SHOW_TYPES, raw.showType) ? raw.showType : "fullscreen";
  const fills = fillTypesFor(mediaType);
  const rawSound = raw.sound && typeof raw.sound === "object" ? raw.sound : {};
  const soundPath = text(rawSound.path);

  return {
    id,
    userId,
    startedAt: raw.startedAt,
    wallStart: raw.wallStart,
    name: text(raw.name),
    mediaType,
    src: mediaType === "youtube" ? "" : src,
    youtubeId: mediaType === "youtube" ? youtubeId : "",
    showType,
    fillType: fills.includes(raw.fillType) ? raw.fillType : "contain",
    fadeMs: clampInt(raw.fadeMs, LIMITS.fadeMs.min, LIMITS.fadeMs.max, 1000),
    durationMs: clampInt(raw.durationMs, LIMITS.durationMs.min, LIMITS.durationMs.max, 4000),
    infinite: raw.infinite !== false,
    bgColor: HEX_COLOR.test(text(raw.bgColor)) ? raw.bgColor.toLowerCase() : "#000000",
    bgOpacity: clampInt(raw.bgOpacity, LIMITS.percent.min, LIMITS.percent.max, 80),
    sound: {
      path: isSafeSource(soundPath) ? soundPath : "",
      playlistName: text(rawSound.playlistName),
      soundName: text(rawSound.soundName),
      volume: clampInt(rawSound.volume, LIMITS.percent.min, LIMITS.percent.max, 100),
      loop: rawSound.loop !== false
    }
  };
}
