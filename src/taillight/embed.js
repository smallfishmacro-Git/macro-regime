// The apps inside the terminal. They drop their own logo row: the class tl-embedded on <html> says so.
// Source: smallfish-macro-terminal/taillight. The other apps hold copies written by sync.mjs.

/** What the terminal tells a channel that is opened, so that it looks for new data (see latest.js). A hidden frame does not notice by itself. */
export const OPENED = "smallfish:opened";

/** For a server-rendered head: runs before the first paint. */
export const EMBED_SCRIPT = "try{if(self!==top)document.documentElement.classList.add('tl-embedded')}catch(e){document.documentElement.classList.add('tl-embedded')}";

/** For the apps without one. */
export function markEmbedded() {
  let inside = true; try { inside = window.self !== window.top; } catch { /* another origin: embedded */ }
  document.documentElement.classList.toggle("tl-embedded", inside);
}
