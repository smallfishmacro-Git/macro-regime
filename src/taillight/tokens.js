// Tail Light tokens for code that draws: SVG, canvas, chart libraries. The same values as the variables in taillight.css.
// Source: smallfish-macro-terminal/taillight. The other apps hold copies written by sync.mjs.
export const TL = {
  page: "#14212A", // the page
  deep: "#101B22", // inputs, tooltips
  band: "#1D2C36", // a period behind a chart
  grid: "#22323C", // chart grid
  row: "#26343C", // line between table rows
  rule: "#2A3943", // line a section hangs from
  raised: "#2C3E49", // callout, selected control
  base: "#3A4E59", // chart baseline
  off: "#40555F", // unlit lamp, quiet bars
  wake: "#465A65", // the line the fish draws
  g3: "#5C727E", // greys for the other series, dark to light
  g2: "#7F939D",
  g1: "#9FB1B9",
  quiet: "#8FA2AA", // labels, axes, notes
  soft: "#B7C5CB", // running text
  text: "#F1F5F3", // headings and values
  light: "#3DFFC0", // the one light
  ink: "#14212A", // text on the light or on paper
  paper: "#EEF2F1",
  font: '"Tail Light Sans", "Mona Sans", "Helvetica Neue", Helvetica, Arial, sans-serif',
};

/** A token with transparency, for fills behind other marks. */
export function alpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Step t (0 to 1) on the slate ramp used for heat tables: page to soft grey. */
export function slate(t) {
  const a = [0x1a, 0x29, 0x33], b = [0x7f, 0x93, 0x9d], k = Math.max(0, Math.min(1, t));
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(", ")})`;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parts = (iso) => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(iso ?? "")); return m ? [+m[1], +m[2] - 1, m[3] ? +m[3] : null] : null; };
/** 2026-12-24 becomes 24 Dec 2026, 2026-12 becomes Dec 2026. Anything else is returned as it came. */
export function day(iso) { const p = parts(iso); return p ? `${p[2] ? `${p[2]} ` : ""}${MON[p[1]]} ${p[0]}` : iso ?? ""; }
/** 24 Dec, for places where the year is obvious. */
export function dayShort(iso) { const p = parts(iso); return p ? `${p[2] ? `${p[2]} ` : ""}${MON[p[1]]}` : iso ?? ""; }
/** Dec 2026 */
export function month(iso) { const p = parts(iso); return p ? `${MON[p[1]]} ${p[0]}` : iso ?? ""; }
/** A moment, in the reader's own time zone: 25 Dec 2026, 18:42 */
export function moment(v) {
  const d = new Date(v); if (!v || Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
export { MON };

// The fish. Nose at (2, 40), tail tips at x = 74, in a 76 by 80 box.
export const FISH = "M2 40C8.52 31.85 13.23 26.58 22.26 21.28C30.43 16.49 38.38 12.83 47.28 9.58C55.55 6.57 65.39 4.05 74 2.16L74 9.74C68.78 13.79 63.06 18.2 58.52 22.98C53.15 28.63 50.73 33.05 47.51 40C50.73 46.95 53.15 51.37 58.52 57.02C63.06 61.8 68.78 66.21 74 70.26L74 77.84C65.39 75.95 55.55 73.43 47.28 70.42C38.38 67.17 30.43 63.51 22.26 58.72C13.23 53.42 8.52 48.15 2 40Z";
export const EYE = { cx: 27.92, cy: 37.35, r: 5.22 };
