import { MODULE_ID, MODULE_TITLE, SETTINGS } from "./constants.mjs";

const PREFIX = `${MODULE_TITLE} |`;

/**
 * Whether verbose logging is enabled. Safe to call before the setting is registered.
 * @returns {boolean}
 */
function isDebugEnabled() {
  try {
    return game.settings.get(MODULE_ID, SETTINGS.DEBUG) === true;
  } catch {
    return false;
  }
}

export const logger = Object.freeze({
  /** Always printed. */
  info: (...args) => console.log(PREFIX, ...args),
  /** Always printed. */
  warn: (...args) => console.warn(PREFIX, ...args),
  /** Always printed. */
  error: (...args) => console.error(PREFIX, ...args),
  /** Printed only when the "debug" client setting is enabled. */
  debug: (...args) => {
    if (isDebugEnabled()) console.debug(PREFIX, ...args);
  }
});
