import { I18N_ROOT, MODULE_ID, PAGE_TYPE } from "./constants.mjs";
import { CatalogueModel } from "./data/catalogue-model.mjs";
import { logger } from "./logger.mjs";
import { getController, setupPresentation } from "./present/glue.mjs";
import { registerSettings } from "./settings.mjs";
import { CatalogueSheet } from "./ui/catalogue-sheet.mjs";
import { ImageShowcaseEntrySheet } from "./ui/entry-sheet.mjs";

/*
 * Entry point, loaded through "esmodules" in module.json.
 *
 * Hook order on a client (Foundry V14): init -> i18nInit -> setup -> ready.
 *  - init:     register settings and data models; no documents or UI yet
 *  - i18nInit: translations are loaded, so sheet labels can be localized here
 *  - setup:    documents and settings are initialized, UI and canvas are not
 *  - ready:    everything is available, including game.user and the UI
 */

Hooks.once("init", () => {
  logger.info("Initializing");
  registerSettings();

  // The catalogue is a Journal page subtype. It is also declared under "documentTypes" in module.json.
  CONFIG.JournalEntryPage.dataModels[PAGE_TYPE] = CatalogueModel;
  CONFIG.JournalEntryPage.typeIcons ??= {};
  CONFIG.JournalEntryPage.typeIcons[PAGE_TYPE] = "fa-solid fa-images";

  // Public API for macros and other modules.
  game.modules.get(MODULE_ID).api = {};
});

Hooks.once("i18nInit", () => {
  const { DocumentSheetConfig } = foundry.applications.apps;
  DocumentSheetConfig.registerSheet(foundry.documents.JournalEntryPage, MODULE_ID, CatalogueSheet, {
    types: [PAGE_TYPE],
    makeDefault: true,
    label: game.i18n.localize(`${I18N_ROOT}.Sheet.Catalogue`)
  });

  // The alternative Journal sheet, named like the module. Not the default: the user picks it per entry.
  DocumentSheetConfig.registerSheet(foundry.documents.JournalEntry, MODULE_ID, ImageShowcaseEntrySheet, {
    makeDefault: false,
    label: game.i18n.localize(`${I18N_ROOT}.Sheet.Journal`)
  });
});

Hooks.once("ready", () => {
  const module = game.modules.get(MODULE_ID);
  logger.info(`Ready (version ${module?.version ?? "unknown"})`);
  logger.debug("Debug logging is enabled");

  const controller = setupPresentation();
  Object.assign(module.api, {
    /** Show a catalogue item (a plain item object) to everyone. */
    present: entry => controller.present(entry),
    /** Close the picture this user is presenting, for everyone. */
    close: () => controller.closeOwn(),
    /** GM only: close the active picture for everyone, whoever started it. */
    forceClose: () => controller.forceClose(),
    /** The record of the picture that is currently active for everyone, or null. */
    getActive: () => getController()?.active ?? null
  });
});
