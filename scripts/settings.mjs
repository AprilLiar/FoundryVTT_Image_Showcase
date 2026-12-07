import { I18N_ROOT, MODULE_ID, SETTINGS } from "./constants.mjs";

/**
 * Register all module settings. Must be called from the "init" hook.
 *
 * Scopes:
 *  - "client": stored in this browser only
 *  - "user":   stored per user account, follows the user across browsers
 *  - "world":  shared by everyone in the world (GM-editable)
 */
export function registerSettings() {
  game.settings.register(MODULE_ID, SETTINGS.DEBUG, {
    name: `${I18N_ROOT}.Settings.Debug.Name`,
    hint: `${I18N_ROOT}.Settings.Debug.Hint`,
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });
}
