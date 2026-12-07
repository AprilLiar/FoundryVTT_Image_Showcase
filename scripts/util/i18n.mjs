/**
 * Thin wrapper around Foundry's localization so pure UI modules can also run
 * outside Foundry (the test harness provides a stub `game.i18n`).
 *
 * @param {string} key              Localization key
 * @param {Record<string, any>} [data]  Values for {placeholders}
 * @returns {string}
 */
export function t(key, data) {
  const i18n = globalThis.game?.i18n;
  if (!i18n) return key;
  return data ? i18n.localize(key, data) : i18n.localize(key);
}
