import { buildRecord, parseRecord } from "./record.mjs";
import { endAt, isExpired, isStale, pickWinner } from "./timeline.mjs";

/**
 * Everything the controller needs from the outside. Foundry provides the real implementation
 * (see glue.mjs), the tests provide a fake one.
 *
 * @typedef {object} ControllerEnv
 * @property {string} userId                         The current user
 * @property {boolean} isGM
 * @property {() => number} now                      Server time in ms
 * @property {() => number} wallNow                  Date.now()
 * @property {() => Array<{userId: string, raw: any}>} readRecords   The stored record of every user that has one
 * @property {(record: object|null, options?: {ifId?: string}) => Promise<void>} writeOwn   Store or clear the current user's record
 * @property {(userId: string) => Promise<void>} clearUser           GM only: clear another user's record
 * @property {(record: object, hooks: object) => import("./overlay.mjs").Overlay} createOverlay
 * @property {(onClick: () => void) => (() => void)} showPictureButton  Returns a function that removes the button
 * @property {() => boolean} allowLocalDismiss
 * @property {() => boolean} allowYoutube
 * @property {() => string} randomId
 * @property {(type: "warn"|"info", key: string) => void} notify
 */

/**
 * Decides what is shown on this client. It reads the records stored by all users, picks the
 * latest one and keeps one overlay in step with it.
 */
export class PresentationController {
  #env;
  #overlay = null;
  #active = null;
  #dismissedId = null;
  #offerButton = false;
  #removeButton = null;
  #expiryTimer = null;
  #clearing = new Set();

  /** @param {ControllerEnv} env */
  constructor(env) {
    this.#env = env;
  }

  /** @returns {import("./record.mjs").PresentationRecord|null} The record currently active for everyone. */
  get active() {
    return this.#active;
  }

  /** Whether an overlay is currently on screen (fading in, holding or fading out). */
  get overlay() {
    return this.#overlay;
  }

  /**
   * Bring this client in line with the stored records. Safe to call at any time and as often as
   * needed: on startup, whenever a user changes, and when a timed picture expires.
   */
  sync() {
    const env = this.#env;
    const now = env.now();
    const wall = env.wallNow();

    const valid = [];
    for (const { userId, raw } of env.readRecords()) {
      const record = parseRecord(raw);
      const usable = record && record.userId === userId && !isStale(record, now, wall) && !isExpired(record, now);
      if (usable) valid.push(record);
      else if (userId === env.userId && raw) this.#clearOwn(typeof raw.id === "string" ? raw.id : null);
    }

    const winner = pickWinner(valid);
    for (const record of valid) {
      // Only one picture is active at a time. A newer picture from someone else replaces mine.
      if (record.userId === env.userId && record.id !== winner.id) this.#clearOwn(record.id);
    }
    this.#active = winner;

    if (!winner) {
      this.#teardown();
      return;
    }

    if (this.#overlay?.record.id === winner.id) {
      this.#scheduleExpiry(winner);
      return;
    }
    if (this.#dismissedId === winner.id) {
      if (this.#offerButton) this.#showButton();
      this.#scheduleExpiry(winner);
      return;
    }
    this.#show(winner);
  }

  /**
   * Show a catalogue item to everyone. Replaces whatever is currently shown.
   * @param {object} entry  A catalogue item
   * @returns {Promise<boolean>} false when the item cannot be shown
   */
  async present(entry) {
    const env = this.#env;
    if (entry.mediaType === "youtube" && !env.allowYoutube()) {
      env.notify("warn", "YoutubeDisabled");
      return false;
    }
    const record = buildRecord(entry, {
      id: env.randomId(),
      userId: env.userId,
      startedAt: env.now(),
      wallStart: env.wallNow()
    });
    if (!parseRecord(record)) {
      env.notify("warn", "PresentFailed");
      return false;
    }
    try {
      await env.writeOwn(record);
    } catch (error) {
      env.notify("warn", "PresentFailed");
      return false;
    }
    this.sync();
    return true;
  }

  /**
   * The user clicked or pressed a key while a picture is on screen.
   * The presenter closes it for everyone, other users dismiss it for themselves.
   * @returns {boolean} Whether the input was used
   */
  onUserInput() {
    const overlay = this.#overlay;
    if (!overlay || overlay.phase === "idle" || overlay.phase === "out" || overlay.phase === "done") return false;
    if (overlay.record.userId === this.#env.userId) {
      // Clear the stored record right away so every client starts fading out together.
      overlay.skip("closed");
      this.#clearOwn(overlay.record.id);
      return true;
    }
    if (!this.#env.allowLocalDismiss() && !this.#env.isGM) return false;
    overlay.skip("dismissed");
    return true;
  }

  /** Bring back a picture the user dismissed, from the beginning. */
  reopen() {
    const record = this.#active;
    if (!record || isExpired(record, this.#env.now())) {
      this.#hideButton();
      return;
    }
    this.#show(record);
  }

  /** GM only: end the active presentation for everyone, whoever started it. */
  async forceClose() {
    const record = this.#active;
    if (!record || !this.#env.isGM) return;
    this.#active = null;
    this.#teardown();
    if (record.userId === this.#env.userId) await this.#env.writeOwn(null, { ifId: record.id });
    else await this.#env.clearUser(record.userId);
  }

  /** Close for everyone if this user is the presenter. Used by the module API. */
  async closeOwn() {
    const record = this.#active;
    if (!record || record.userId !== this.#env.userId) return;
    this.#overlay?.skip("closed");
    if (!this.#overlay) await this.#env.writeOwn(null, { ifId: record.id });
  }

  /** Remove everything this controller put on the screen, without fades. */
  destroy() {
    clearTimeout(this.#expiryTimer);
    this.#hideButton();
    this.#overlay?.destroy();
    this.#overlay = null;
  }

  // ------------------------------------------------------------------------------------------------

  #show(record) {
    const env = this.#env;
    this.#hideButton();
    this.#dismissedId = null;
    this.#offerButton = false;
    const previous = this.#overlay;

    let overlay;
    const hooks = {
      onInput: () => this.onUserInput(),
      onFinished: reason => this.#onFinished(overlay, reason),
      onForceClose: () => this.forceClose()
    };
    overlay = env.createOverlay(record, hooks);
    this.#overlay = overlay;

    // The old picture fades out while the new one fades in.
    previous?.skip("replaced");
    overlay.start();
    this.#scheduleExpiry(record);
  }

  #onFinished(overlay, reason) {
    if (this.#overlay !== overlay) return;
    this.#overlay = null;
    const record = overlay.record;

    if (record.userId === this.#env.userId) {
      // The presenter's picture is over, so it is over for everyone.
      this.#clearOwn(record.id);
      return;
    }
    const active = this.#active;
    if (active?.id === record.id && !isExpired(record, this.#env.now())) {
      this.#dismissedId = record.id;
      // A picture that ran to its own end is over for this user, so there is nothing to bring back.
      this.#offerButton = reason !== "ended" && reason !== "timeout";
      if (this.#offerButton) this.#showButton();
    }
  }

  #teardown() {
    clearTimeout(this.#expiryTimer);
    this.#hideButton();
    this.#dismissedId = null;
    this.#offerButton = false;
    const overlay = this.#overlay;
    this.#overlay = null;
    overlay?.skip("closed");
  }

  #showButton() {
    if (this.#removeButton) return;
    this.#removeButton = this.#env.showPictureButton(() => this.reopen());
  }

  #hideButton() {
    this.#removeButton?.();
    this.#removeButton = null;
  }

  /** @param {string|null} id  The record to clear, or null to clear whatever is stored */
  #clearOwn(id) {
    const key = id ?? "";
    if (this.#clearing.has(key)) return;
    this.#clearing.add(key);
    Promise.resolve(this.#env.writeOwn(null, id ? { ifId: id } : {}))
      .catch(() => {})
      .finally(() => setTimeout(() => this.#clearing.delete(key), 2000));
  }

  #scheduleExpiry(record) {
    clearTimeout(this.#expiryTimer);
    const end = endAt(record);
    if (end === null) return;
    this.#expiryTimer = setTimeout(() => this.sync(), Math.max(0, end - this.#env.now()) + 50);
  }
}
