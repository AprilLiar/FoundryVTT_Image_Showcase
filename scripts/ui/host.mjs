/**
 * Find the element that holds the catalogue inside a page sheet.
 *
 * In the page's own edit window the template part is inserted as it is, so the host is a descendant
 * of the sheet element. In view mode (embedded in the Journal) the part is a "root" part: Foundry
 * replaces the children of the sheet element with the children of the template's top element, so
 * the top element itself is not kept. The template therefore wraps the host in one more element.
 * If the host is still missing, the sheet element itself serves as the host, so the catalogue is
 * never silently left empty.
 *
 * @param {HTMLElement|null|undefined} element  The element of the page sheet
 * @returns {HTMLElement|null}
 */
export function findHost(element) {
  if (!element) return null;
  if (element.matches(".isc-catalogue")) return element;
  return element.querySelector(".isc-catalogue") ?? element;
}
