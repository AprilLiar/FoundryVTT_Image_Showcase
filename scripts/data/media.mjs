/** Helpers to classify the source of a catalogue item (file path, URL or YouTube link). */

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "jfif", "webp", "gif", "apng", "avif", "svg", "bmp"]);
const VIDEO_EXTENSIONS = new Set(["webm", "mp4", "m4v", "ogv"]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Lower-case file extension of a path or URL, ignoring query string and hash.
 * @param {string} src
 * @returns {string}
 */
export function getExtension(src) {
  const clean = String(src ?? "").split(/[?#]/)[0];
  const match = /\.([a-z0-9]+)$/i.exec(clean);
  return match ? match[1].toLowerCase() : "";
}

/**
 * A source is safe to assign to an element when it is a relative path or an http(s) URL.
 * This rejects javascript:, data: and similar schemes.
 * @param {string} src
 * @returns {boolean}
 */
export function isSafeSource(src) {
  const value = String(src ?? "").trim();
  if (!value) return false;
  return !/^[a-z][a-z0-9+.-]*:/i.test(value) || /^https?:/i.test(value);
}

/**
 * Extract the video id from a YouTube link. Supports watch, youtu.be, embed, shorts and live links.
 * @param {string} input
 * @returns {string|null}
 */
export function parseYouTubeId(input) {
  const text = String(input ?? "").trim();
  if (!text) return null;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.split("/")[1];
    return YOUTUBE_ID.test(id ?? "") ? id : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") {
      const id = url.searchParams.get("v");
      return YOUTUBE_ID.test(id ?? "") ? id : null;
    }
    const match = /^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:[/?]|$)/.exec(url.pathname);
    return match ? match[1] : null;
  }
  return null;
}

/**
 * Thumbnail image for a YouTube video.
 * @param {string} id
 * @returns {string}
 */
export function youtubeThumbnailUrl(id) {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

/**
 * Work out what a user-entered source is.
 * @param {string} input  A file path, URL or YouTube link
 * @returns {{mediaType: "image"|"video"|"youtube", src: string, youtubeId: string}|null}  null when unsupported
 */
export function classifySource(input) {
  const text = String(input ?? "").trim();
  if (!text) return null;

  const youtubeId = parseYouTubeId(text);
  if (youtubeId) {
    return { mediaType: "youtube", src: `https://www.youtube.com/watch?v=${youtubeId}`, youtubeId };
  }

  if (!isSafeSource(text)) return null;
  const ext = getExtension(text);
  if (IMAGE_EXTENSIONS.has(ext)) return { mediaType: "image", src: text, youtubeId: "" };
  if (VIDEO_EXTENSIONS.has(ext)) return { mediaType: "video", src: text, youtubeId: "" };
  return null;
}
