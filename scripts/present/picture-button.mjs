import { I18N_ROOT } from "../constants.mjs";
import { h } from "../util/dom.mjs";
import { t } from "../util/i18n.mjs";

/**
 * Create the glowing button, bottom-left of the screen, that brings back a picture the user
 * dismissed while it is still being shown to everyone else.
 * @param {object} config
 * @param {() => void} config.onClick
 * @param {boolean} [config.reduceMotion]  Skip the pulsing glow
 * @param {HTMLElement} [config.parent]
 * @returns {{element: HTMLButtonElement, remove: () => void}}
 */
export function createPictureButton({ onClick, reduceMotion = false, parent = document.body }) {
  const label = t(`${I18N_ROOT}.Presentation.PictureButton`);
  const element = h(
    "button",
    {
      type: "button",
      class: `isc-picture-button${reduceMotion ? " isc-reduce-motion" : ""}`,
      title: t(`${I18N_ROOT}.Presentation.PictureButtonHint`),
      "aria-label": label
    },
    h("i", { class: "fa-solid fa-image", "aria-hidden": "true" }),
    h("span", { text: label })
  );
  element.addEventListener("click", event => {
    event.preventDefault();
    onClick();
  });
  parent.append(element);
  return { element, remove: () => element.remove() };
}
