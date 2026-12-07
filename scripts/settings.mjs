import { I18N_ROOT, MODULE_ID, SETTINGS } from "./constants.mjs";
import { FILL_TYPES, LIMITS, NAME_STRIPE_MODES, SHOW_TYPES } from "./data/options.mjs";
import { applyDisplayPrefsEverywhere } from "./ui/display.mjs";

/** Build a { value: "<i18n key>" } map for select-style settings. */
function choiceLabels(group, values) {
  return Object.fromEntries(values.map(value => [value, `${I18N_ROOT}.${group}.${value}`]));
}

/**
 * Register all module settings. Must be called from the "init" hook.
 *
 * Scopes:
 *  - "world":  shared by everyone in the world (GM-editable)
 *  - "client": stored in this browser only
 */
export function registerSettings() {
  const f = foundry.data.fields;

  const register = (key, scope, data) =>
    game.settings.register(MODULE_ID, key, {
      name: `${I18N_ROOT}.Settings.${key}.Name`,
      hint: `${I18N_ROOT}.Settings.${key}.Hint`,
      scope,
      config: true,
      ...data
    });

  const integer = (initial, { min, max, step }) =>
    new f.NumberField({ required: true, nullable: false, integer: true, min, max, step, initial });

  // ---- World: defaults for new items ----------------------------------------------------------
  register(SETTINGS.DEFAULT_FADE_MS, "world", {
    type: integer(1000, LIMITS.fadeMs),
    default: 1000
  });
  register(SETTINGS.DEFAULT_DURATION_MS, "world", {
    type: integer(4000, LIMITS.durationMs),
    default: 4000
  });
  register(SETTINGS.DEFAULT_SHOW_TYPE, "world", {
    type: String,
    choices: choiceLabels("ShowType", Object.keys(SHOW_TYPES)),
    default: "fullscreen"
  });
  register(SETTINGS.DEFAULT_FILL_TYPE, "world", {
    type: String,
    choices: choiceLabels("FillType", FILL_TYPES),
    default: "contain"
  });
  register(SETTINGS.DEFAULT_BG_COLOR, "world", {
    type: new f.ColorField({ required: true, nullable: false, initial: "#000000" }),
    default: "#000000"
  });
  register(SETTINGS.DEFAULT_BG_OPACITY, "world", {
    type: integer(80, LIMITS.percent),
    default: 80
  });
  register(SETTINGS.DEFAULT_INFINITE, "world", {
    type: Boolean,
    default: true
  });

  // ---- World: behavior -------------------------------------------------------------------------
  register(SETTINGS.ALLOW_YOUTUBE, "world", {
    type: Boolean,
    default: true
  });
  register(SETTINGS.ALLOW_LOCAL_DISMISS, "world", {
    type: Boolean,
    default: true
  });

  // ---- Client ----------------------------------------------------------------------------------
  register(SETTINGS.TILE_SIZE, "client", {
    type: integer(150, LIMITS.tileSize),
    default: 150,
    onChange: applyDisplayPrefsEverywhere
  });
  register(SETTINGS.NAME_STRIPE, "client", {
    type: String,
    choices: choiceLabels("NameStripe", NAME_STRIPE_MODES),
    default: "always",
    onChange: applyDisplayPrefsEverywhere
  });
  register(SETTINGS.SOUND_VOLUME, "client", {
    type: integer(100, LIMITS.percent),
    default: 100
  });
  register(SETTINGS.MUTE_SOUNDS, "client", {
    type: Boolean,
    default: false
  });
  register(SETTINGS.REDUCE_MOTION, "client", {
    type: Boolean,
    default: false,
    onChange: applyDisplayPrefsEverywhere
  });
  register(SETTINGS.CONFIRM_DELETE, "client", {
    type: Boolean,
    default: true
  });
  register(SETTINGS.DEBUG, "client", {
    type: Boolean,
    default: false
  });
}
