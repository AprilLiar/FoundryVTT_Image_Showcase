import { h } from "../util/dom.mjs";
import { createVideoView } from "./video-view.mjs";
import { createYouTubeView } from "./youtube-view.mjs";

/**
 * The media element shown inside the overlay stage.
 *
 * @typedef {object} MediaView
 * @property {HTMLElement} element             Appended to the stage
 * @property {(fadeMs: number) => void} [start]  Called when the fade-in begins
 * @property {(fadeMs: number) => void} [stop] Called when the fade-out begins
 * @property {(callback: () => void) => void} [onEnded]  Registers a callback for media that ends by itself
 * @property {() => void} destroy              Release resources, called when the overlay is removed
 */

/**
 * Create the media view for a presentation record: an image (including GIF), a video file or a
 * YouTube embed.
 * @param {import("./record.mjs").PresentationRecord} record
 * @param {object} [options]  Playback options passed to the video and YouTube views
 * @returns {MediaView}
 */
export function createMediaView(record, options = {}) {
  if (record.mediaType === "video") return createVideoView(record, options);
  if (record.mediaType === "youtube") return createYouTubeView(record, options);
  return createImageView(record);
}

function createImageView(record) {
  const element = h("img", { class: "isc-media", alt: record.name, draggable: "false" });
  element.src = record.src;
  return {
    element,
    destroy() {
      element.removeAttribute("src");
    }
  };
}
