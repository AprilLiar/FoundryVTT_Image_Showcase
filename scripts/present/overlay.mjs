import { I18N_ROOT } from "../constants.mjs";
import { SHOW_TYPES } from "../data/options.mjs";
import { h } from "../util/dom.mjs";
import { t } from "../util/i18n.mjs";
import { createMediaView } from "./media-view.mjs";
import { holdEndAt, isTimed } from "./timeline.mjs";

/**
 * Convert "#rrggbb" and a percentage into a CSS rgba() color.
 * @param {string} hex
 * @param {number} opacityPercent  0 (invisible) to 100 (solid)
 * @returns {string}
 */
export function hexToRgba(hex, opacityPercent) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacityPercent / 100})`;
}

/**
 * @typedef {object} OverlayOptions
 * @property {() => number} [now]            Server time, for synchronizing the end of timed pictures
 * @property {HTMLElement} [parent]          Where the overlay is added. Defaults to document.body
 * @property {boolean} [canForceClose]       Show the "Close for everyone" button (GMs viewing someone else's picture)
 * @property {object} [media]               Playback options for video and YouTube (volume, muted, ...)
 * @property {(record: object, media?: object) => import("./media-view.mjs").MediaView} [createMedia]  Replaces the media view factory (tests)
 * @property {(record: object) => ({start: (fadeMs: number) => void, stop: (fadeMs: number) => void}|null)} [createSound]
 * @property {object} [hooks]
 * @property {() => void} [hooks.onInput]    The user clicked the overlay
 * @property {(reason: string, overlay: Overlay) => void} [hooks.onFinished]  The overlay has faded out and was removed
 * @property {() => void} [hooks.onForceClose]
 */

/**
 * A full-screen overlay that shows one presentation record.
 *
 * Phases: idle -> in (fade in) -> hold -> out (fade out) -> done.
 * The overlay is a plain element above all other UI, not an application window, so it has no header.
 */
export class Overlay {
  #record;
  #opts;
  #root = null;
  #media = null;
  #sound = null;
  #phase = "idle";
  #timers = new Set();

  /**
   * @param {import("./record.mjs").PresentationRecord} record
   * @param {OverlayOptions} [options]
   */
  constructor(record, options = {}) {
    this.#record = record;
    this.#opts = { now: () => Date.now(), parent: document.body, canForceClose: false, createSound: null, hooks: {}, ...options };
  }

  get record() {
    return this.#record;
  }

  /** @returns {"idle"|"in"|"hold"|"out"|"done"} */
  get phase() {
    return this.#phase;
  }

  get element() {
    return this.#root;
  }

  /** Add the overlay to the page and start the fade-in. */
  start() {
    if (this.#phase !== "idle") return;
    const { record } = this;
    const { hooks } = this.#opts;
    const fade = record.fadeMs;

    this.#media = (this.#opts.createMedia ?? createMediaView)(record, this.#opts.media);
    const stage = h("div", { class: "isc-stage" }, this.#media.element);
    this.#root = h(
      "div",
      {
        class: `isc-overlay isc-show-${record.showType} isc-fill-${record.fillType}`,
        role: "dialog",
        "aria-label": record.name,
        dataset: { media: record.mediaType, show: record.showType, fill: record.fillType }
      },
      stage
    );
    const percent = SHOW_TYPES[record.showType];
    this.#root.style.setProperty("--isc-fade", `${fade}ms`);
    this.#root.style.setProperty("--isc-bg", hexToRgba(record.bgColor, record.bgOpacity));
    this.#root.style.setProperty("--isc-box", percent === null ? "auto" : `${percent}%`);
    this.#root.style.setProperty("--isc-fit", record.fillType);

    this.#root.addEventListener("pointerdown", () => hooks.onInput?.());
    this.#root.addEventListener("contextmenu", event => event.preventDefault());

    if (this.#opts.canForceClose) {
      const button = h(
        "button",
        { type: "button", class: "isc-force-close", title: t(`${I18N_ROOT}.Presentation.ForceCloseHint`) },
        h("i", { class: "fa-solid fa-xmark", "aria-hidden": "true" }),
        ` ${t(`${I18N_ROOT}.Presentation.ForceClose`)}`
      );
      button.addEventListener("pointerdown", event => event.stopPropagation());
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        hooks.onForceClose?.();
      });
      this.#root.append(button);
    }

    this.#opts.parent.append(this.#root);
    // Force a style flush so the opacity transition starts from 0.
    void this.#root.offsetWidth;
    this.#root.classList.add("isc-visible");
    this.#phase = "in";

    this.#sound = this.#opts.createSound?.(record) ?? null;
    this.#media.start?.(fade);
    this.#sound?.start(fade);

    this.#after(fade, () => {
      if (this.#phase === "in") this.#phase = "hold";
    });

    if (isTimed(record)) {
      // The end time is shared by everyone, so a late viewer sees the same end as the presenter.
      const remaining = holdEndAt(record) - this.#opts.now();
      this.#after(Math.max(fade, remaining), () => this.#beginOut("timeout"));
    } else if (this.#media.onEnded) {
      this.#media.onEnded(() => this.#beginOut("ended"));
    }
  }

  /**
   * Skip to the fade-out, cutting any remaining show duration.
   * @param {string} [reason]
   */
  skip(reason = "skipped") {
    this.#beginOut(reason);
  }

  /** Remove the overlay immediately without a fade and without notifying the hooks. */
  destroy() {
    this.#clearTimers();
    this.#sound?.stop(0);
    this.#media?.destroy();
    this.#root?.remove();
    this.#phase = "done";
  }

  #beginOut(reason) {
    if (this.#phase === "idle" || this.#phase === "out" || this.#phase === "done") return;
    const fade = this.#record.fadeMs;
    this.#clearTimers();
    this.#phase = "out";
    this.#root.style.pointerEvents = "none";
    this.#root.classList.remove("isc-visible");
    this.#media.stop?.(fade);
    this.#sound?.stop(fade);
    this.#after(fade, () => this.#finish(reason));
  }

  #finish(reason) {
    this.#media?.destroy();
    this.#root?.remove();
    this.#phase = "done";
    this.#opts.hooks.onFinished?.(reason, this);
  }

  #after(ms, callback) {
    const timer = setTimeout(() => {
      this.#timers.delete(timer);
      callback();
    }, Math.max(0, ms));
    this.#timers.add(timer);
  }

  #clearTimers() {
    for (const timer of this.#timers) clearTimeout(timer);
    this.#timers.clear();
  }
}
