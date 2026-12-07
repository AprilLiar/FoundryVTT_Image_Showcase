/**
 * Tiny DOM helpers shared by the UI modules. They avoid innerHTML so user-provided
 * strings (names, paths) are never parsed as markup.
 */

/**
 * Create an element.
 * Special props: `class`, `dataset` (object), `text` (textContent). Everything else becomes an attribute.
 * Attributes set to false, null or undefined are skipped, `true` becomes an empty attribute.
 * @param {string} tag
 * @param {Record<string, any>} [props]
 * @param {...(Node|string|number|null|undefined|false|Array<any>)} children
 * @returns {HTMLElement}
 */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  const flat = children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false);
  node.append(...flat.map(child => (typeof child === "number" ? String(child) : child)));
  return node;
}

/**
 * Escape text for safe insertion into an HTML string.
 * @param {string} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
