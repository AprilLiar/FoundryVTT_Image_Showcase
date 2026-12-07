import { h } from "../util/dom.mjs";
import { createFader } from "../util/fade.mjs";

const clamp01 = value => Math.min(1, Math.max(0, value));

/**
 * Media view for a video file. The video plays once from the beginning and uses its own audio.
 *
 * @param {import("./record.mjs").PresentationRecord} record
 * @param {object} [options]
 * @param {() => number} [options.volume]   Playback volume of this client, 0..1
 * @param {() => boolean} [options.muted]   Whether this client muted picture sounds
 * @returns {import("./media-view.mjs").MediaView}
 */
export function createVideoView(record, { volume = () => 1, muted = () => false } = {}) {
  const element = h("video", {
    class: "isc-media",
    playsinline: true,
    preload: "auto",
    disablepictureinpicture: true,
    disableremoteplayback: true,
    draggable: "false"
  });
  element.controls = false;
  element.loop = false;
  element.volume = 0;
  element.src = record.src;

  const fader = createFader(value => {
    element.volume = clamp01(value);
  });
  let destroyed = false;

  return {
    element,

    start(fadeMs) {
      element.muted = muted();
      const attempt = element.play();
      // Browsers may refuse to start a video with sound before the user has interacted with the page.
      // Play it muted rather than not at all.
      Promise.resolve(attempt)
        .catch(() => {
          if (destroyed) return;
          element.muted = true;
          return element.play();
        })
        .catch(() => {});
      fader.fadeTo(volume(), fadeMs);
    },

    stop(fadeMs) {
      fader.fadeTo(0, fadeMs);
    },

    onEnded(callback) {
      // A file that cannot be played is treated like a finished one, so the overlay does not hang.
      element.addEventListener("ended", callback);
      element.addEventListener("error", () => {
        if (!destroyed) callback();
      });
    },

    destroy() {
      destroyed = true;
      fader.cancel();
      element.pause();
      element.removeAttribute("src");
      element.load();
    }
  };
}
