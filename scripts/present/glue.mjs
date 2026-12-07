import { FLAG_PRESENTATION, I18N_ROOT, MODULE_ID, SETTINGS } from "../constants.mjs";
import { logger } from "../logger.mjs";
import { randomId } from "../util/ids.mjs";
import { t } from "../util/i18n.mjs";
import { PresentationController } from "./controller.mjs";
import { Overlay } from "./overlay.mjs";
import { createPictureButton } from "./picture-button.mjs";
import { createSoundBite } from "./sound-bite.mjs";

/*
 * Foundry-specific part of the presentation engine: it connects the controller to users, settings,
 * hooks and the keyboard. Nothing here can run outside of Foundry, so the logic lives in the
 * controller and this file stays thin.
 */

/** @type {PresentationController|null} */
let controller = null;

/** Keys that never count as "a key press" for closing a picture. */
const IGNORED_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock", "AltGraph", "Dead", "Process"]);

const setting = key => game.settings.get(MODULE_ID, key);

/** This client's picture sound volume as a factor from 0 to 1. */
const clientVolume = () => setting(SETTINGS.SOUND_VOLUME) / 100;

/** Foundry's interface volume, which also applies to videos, as a factor from 0 to 1. */
function interfaceVolume() {
  try {
    const slider = game.settings.get("core", "globalInterfaceVolume");
    const convert = foundry.audio?.AudioHelper?.inputToVolume;
    return typeof convert === "function" ? convert(slider) : slider ** 2;
  } catch {
    return 1;
  }
}

/** Create a sound on Foundry's interface channel, the same channel as other interface sounds. */
function createFoundrySound(src) {
  const context = game.audio?.interface;
  if (!context) return null;
  return game.audio.create({ src, context, singleton: false });
}

/** Build the controller environment from the running Foundry world. */
function createEnv() {
  return {
    get userId() {
      return game.user.id;
    },
    get isGM() {
      return game.user.isGM;
    },
    now: () => game.time.serverTime,
    wallNow: () => Date.now(),
    randomId,

    readRecords() {
      const result = [];
      for (const user of game.users) {
        const raw = user.flags?.[MODULE_ID]?.[FLAG_PRESENTATION];
        if (raw) result.push({ userId: user.id, raw });
      }
      return result;
    },

    async writeOwn(record, { ifId } = {}) {
      const user = game.user;
      if (record) {
        await user.setFlag(MODULE_ID, FLAG_PRESENTATION, record);
        return;
      }
      const stored = user.flags?.[MODULE_ID]?.[FLAG_PRESENTATION];
      if (!stored) return;
      // Never clear a newer picture because of an older one finishing.
      if (ifId && stored.id !== ifId) return;
      await user.unsetFlag(MODULE_ID, FLAG_PRESENTATION);
    },

    async clearUser(userId) {
      const user = game.users.get(userId);
      if (user?.flags?.[MODULE_ID]?.[FLAG_PRESENTATION]) await user.unsetFlag(MODULE_ID, FLAG_PRESENTATION);
    },

    createOverlay(record, hooks) {
      return new Overlay(record, {
        now: () => game.time.serverTime,
        canForceClose: game.user.isGM && record.userId !== game.user.id,
        media: {
          volume: () => clientVolume() * interfaceVolume(),
          muted: () => setting(SETTINGS.MUTE_SOUNDS)
        },
        createSound: soundRecord =>
          createSoundBite(soundRecord, {
            createSound: createFoundrySound,
            clientVolume,
            muted: () => setting(SETTINGS.MUTE_SOUNDS)
          }),
        hooks
      });
    },

    showPictureButton(onClick) {
      const button = createPictureButton({ onClick, reduceMotion: setting(SETTINGS.REDUCE_MOTION) });
      return button.remove;
    },

    allowLocalDismiss: () => setting(SETTINGS.ALLOW_LOCAL_DISMISS),
    allowYoutube: () => setting(SETTINGS.ALLOW_YOUTUBE),

    notify(type, key) {
      ui.notifications[type](t(`${I18N_ROOT}.Errors.${key}`));
    }
  };
}

/** Whether a key press may be used to close the picture. */
function isClosingKey(event) {
  if (event.repeat || event.isComposing || IGNORED_KEYS.has(event.key)) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target;
  if (target instanceof HTMLElement) {
    if (target.isContentEditable) return false;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return false;
  }
  return true;
}

/**
 * Start the presentation engine on this client. Call once, when the game is ready.
 * @returns {PresentationController}
 */
export function setupPresentation() {
  if (controller) return controller;
  controller = new PresentationController(createEnv());

  // Any change to the module flags of a user may start, replace or end a presentation.
  Hooks.on("updateUser", (user, changes) => {
    if (changes?.flags?.[MODULE_ID] !== undefined) controller.sync();
  });
  Hooks.on("deleteUser", () => controller.sync());

  window.addEventListener(
    "keydown",
    event => {
      if (!controller.overlay || !isClosingKey(event)) return;
      if (controller.onUserInput()) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true
  );

  controller.sync();
  logger.debug("Presentation engine started");
  return controller;
}

/** @returns {PresentationController|null} */
export function getController() {
  return controller;
}
