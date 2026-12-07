import { MODULE_ID } from "./constants.mjs";
import { logger } from "./logger.mjs";
import { registerSettings } from "./settings.mjs";

/*
 * Entry point, loaded through "esmodules" in module.json.
 *
 * Hook order on a client (Foundry V14): init -> i18nInit -> setup -> ready.
 *  - init:     register settings, sheets, CONFIG entries; no documents or UI yet
 *  - i18nInit: translations are loaded (use game.i18n here, not earlier)
 *  - setup:    documents and settings are initialized, UI and canvas are not
 *  - ready:    everything is available, including game.user and the UI
 */

Hooks.once("init", () => {
  logger.info("Initializing");
  registerSettings();
});

Hooks.once("ready", () => {
  const module = game.modules.get(MODULE_ID);
  logger.info(`Ready (version ${module?.version ?? "unknown"})`);
  logger.debug("Debug logging is enabled");
});
