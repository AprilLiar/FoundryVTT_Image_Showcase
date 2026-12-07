import { logger } from "../logger.mjs";
import { h } from "../util/dom.mjs";
import { createFader } from "../util/fade.mjs";
import { EMBED_HOST, YT_STATE, loadYouTubeApi } from "./youtube.mjs";

const defaultUserActivated = () => navigator.userActivation?.hasBeenActive ?? true;

/**
 * Media view for a YouTube video, using the privacy-enhanced embed. The player has no controls and
 * never receives clicks (the overlay handles them). The video plays once and ends the overlay.
 *
 * @param {import("./record.mjs").PresentationRecord} record
 * @param {object} [options]
 * @param {() => Promise<any>} [options.loadApi]
 * @param {() => number} [options.volume]          Playback volume of this client, 0..1
 * @param {() => boolean} [options.muted]          Whether this client muted picture sounds
 * @param {() => boolean} [options.userActivated]  Whether the browser lets the page play sound
 * @returns {import("./media-view.mjs").MediaView}
 */
export function createYouTubeView(record, { loadApi = loadYouTubeApi, volume = () => 1, muted = () => false, userActivated = defaultUserActivated } = {}) {
  const target = h("div", { class: "isc-yt-target" });
  const element = h("div", { class: "isc-media isc-yt" }, target);

  let player = null;
  let destroyed = false;
  let startFade = null;
  let endedCallback = null;
  let finished = false;

  const fader = createFader(value => {
    if (player?.setVolume) player.setVolume(Math.round(Math.min(1, Math.max(0, value)) * 100));
  });

  const finish = () => {
    if (finished || destroyed) return;
    finished = true;
    endedCallback?.();
  };

  const begin = () => {
    if (!player || startFade === null) return;
    const silent = muted() || !userActivated() || !(volume() > 0);
    fader.set(0);
    if (silent) player.mute?.();
    else player.unMute?.();
    player.playVideo?.();
    if (!silent) fader.fadeTo(volume(), startFade);
  };

  loadApi()
    .then(YT => {
      if (destroyed) return;
      player = new YT.Player(target, {
        host: EMBED_HOST,
        videoId: record.youtubeId,
        width: "100%",
        height: "100%",
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          origin: globalThis.location?.origin
        },
        events: {
          onReady: begin,
          onStateChange: event => {
            if (event.data === YT_STATE.ENDED) finish();
          },
          onAutoplayBlocked: () => {
            player?.mute?.();
            player?.playVideo?.();
          },
          onError: event => {
            logger.warn("YouTube could not play the video", event?.data);
            finish();
          }
        }
      });
    })
    .catch(error => {
      logger.warn("YouTube is not available", error);
      finish();
    });

  return {
    element,

    start(fadeMs) {
      startFade = fadeMs;
      begin();
    },

    stop(fadeMs) {
      fader.fadeTo(0, fadeMs);
    },

    onEnded(callback) {
      endedCallback = callback;
    },

    destroy() {
      destroyed = true;
      fader.cancel();
      try {
        player?.destroy?.();
      } catch (error) {
        logger.debug("Could not destroy the YouTube player", error);
      }
      player = null;
    }
  };
}
