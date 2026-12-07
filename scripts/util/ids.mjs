const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Generate a random 16 character id. Uses Foundry's generator when available.
 * @returns {string}
 */
export function randomId() {
  const fromFoundry = globalThis.foundry?.utils?.randomID;
  if (typeof fromFoundry === "function") return fromFoundry(16);
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join("");
}
