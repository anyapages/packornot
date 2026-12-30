// How long the page waits for a desk's own site. The runtime waits for as long as the browser
// does, which can be minutes. After this many seconds the desk counts as one that did not answer.
import { DESKS } from "./desks.js";

const PATIENCE = { say: 5, stop: 15 };

/** Desks whose site could not be reached since this was last cleared. */
export const silent = new Set();

/** The desk one address belongs to, or "". */
const deskAt = (url) => { const { origin } = new URL(url, location.href); return Object.keys(DESKS).find((desk) => new URL(DESKS[desk].origin).origin === origin) || ""; };

/** Give every file asked from a desk's site an end to the wait. Nothing else is touched. */
export function losePatience(onSlow) {
  const plain = window.fetch.bind(window);
  window.fetch = async (request, options = {}) => {
    const desk = deskAt(request.url || request);
    if (!desk || options.signal) return plain(request, options);
    const slow = setTimeout(() => onSlow(desk, PATIENCE.stop), PATIENCE.say * 1000);
    try {
      return await plain(request, { ...options, signal: AbortSignal.timeout(PATIENCE.stop * 1000) });
    } catch (error) {
      silent.add(desk);
      throw error;
    } finally {
      clearTimeout(slow);
    }
  };
}
