import { allowsSoundBite } from "../data/options.mjs";
import { logger } from "../logger.mjs";

/**
 * @typedef {object} SoundLike
 * @property {(options: {volume: number, loop: boolean, fade: number}) => Promise<any>|any} play
 * @property {(options: {fade: number}) => Promise<any>|any} stop
 */

/**
 * @typedef {object} SoundBiteOptions
 * @property {(src: string) => SoundLike|null} createSound   Creates a sound for a file path
 * @property {() => number} [clientVolume]                   This client's picture sound volume, 0..1
 * @property {() => boolean} [muted]                         Whether this client muted picture sounds
 */

/**
 * Create the Sound Bite of a presentation: a sound that fades in with the picture, plays (looping
 * if configured) while it is shown, and fades out with it. Returns null when the item has no sound
 * to play on this client.
 *
 * @param {import("./record.mjs").PresentationRecord} record
 * @param {SoundBiteOptions} options
 * @returns {{start: (fadeMs: number) => void, stop: (fadeMs: number) => void}|null}
 */
export function createSoundBite(record, { createSound, clientVolume = () => 1, muted = () => false }) {
  if (!allowsSoundBite(record.mediaType)) return null;
  const { path, volume, loop } = record.sound;
  if (!path || muted()) return null;
  const level = (volume / 100) * clientVolume();
  if (!(level > 0)) return null;

  let sound = null;
  let started = false;
  let playing = false;
  let stopped = false;
  let stopFade = 0;

  return {
    start(fadeMs) {
      if (started || stopped) return;
      started = true;
      try {
        sound = createSound(path);
      } catch (error) {
        logger.warn("Could not create the sound", error);
        return;
      }
      if (!sound) return;
      Promise.resolve(sound.play({ volume: level, loop, fade: fadeMs }))
        .then(() => {
          playing = true;
          // The picture closed while the file was still loading: fade it out now that it plays.
          if (stopped) return sound.stop({ fade: stopFade });
        })
        .catch(error => logger.warn("Could not play the sound", error));
    },

    stop(fadeMs) {
      if (stopped) return;
      stopped = true;
      stopFade = fadeMs;
      if (!sound || !playing) return;
      Promise.resolve(sound.stop({ fade: fadeMs })).catch(error => logger.warn("Could not stop the sound", error));
    }
  };
}
