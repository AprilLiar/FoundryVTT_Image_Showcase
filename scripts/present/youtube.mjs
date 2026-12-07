/** Loading of the YouTube IFrame Player API. */

const API_URL = "https://www.youtube.com/iframe_api";

/** Privacy-enhanced embed domain: no tracking cookies until the video is played. */
export const EMBED_HOST = "https://www.youtube-nocookie.com";

/** Values of `YT.PlayerState` that matter here. */
export const YT_STATE = Object.freeze({ ENDED: 0, PLAYING: 1 });

let pending = null;

/**
 * Load the YouTube IFrame API once and resolve with the global `YT` object.
 * Rejects when the script cannot be loaded (offline, blocked by an extension or a network rule).
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<any>}
 */
export function loadYouTubeApi({ timeoutMs = 15_000 } = {}) {
  if (globalThis.YT?.Player) return Promise.resolve(globalThis.YT);
  if (pending) return pending;

  pending = new Promise((resolve, reject) => {
    const previous = globalThis.onYouTubeIframeAPIReady;
    const fail = error => {
      clearTimeout(timer);
      pending = null;
      reject(error);
    };
    const timer = setTimeout(() => fail(new Error("The YouTube API did not load in time")), timeoutMs);

    globalThis.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      if (typeof previous === "function") previous();
      resolve(globalThis.YT);
    };

    const script = document.createElement("script");
    script.src = API_URL;
    script.async = true;
    script.addEventListener("error", () => {
      script.remove();
      fail(new Error("The YouTube API could not be loaded"));
    });
    document.head.append(script);
  });
  return pending;
}
