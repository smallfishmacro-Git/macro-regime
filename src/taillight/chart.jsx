"use client";
// Tail Light charts. Drawing only: values, domains and signals come from the app that calls them.
// Source: smallfish-macro-terminal/taillight. The other apps hold copies written by sync.mjs.
//
// TimeChart: one or more panels over one date axis. The line that matters is lit and ends in the fish; the others are grey
// and carry their name at the end. Lanes: which state a series was in, one named lane per state, the current one lit.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FISH, EYE, TL, MON, alpha, day } from "./tokens.js";

export const TONE = { light: TL.light, text: TL.text, soft: TL.soft, g1: TL.g1, g2: TL.g2, g3: TL.g3, off: TL.off, quiet: TL.quiet };

export function useWidth(initial = 720) {
  const ref = useRef(null), [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const read = () => { const v = Math.floor(el.clientWidth); if (v > 0) setW(v); };
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ---------- scales and ticks ---------- */
export function niceTicks(lo, hi, n = 4) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.9), out = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) out.push(+(k * step).toPrecision(12));
  return out;
}
export function logTicks(lo, hi, n = 5) {
  const out = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= lo && v <= hi) out.push(+v.toPrecision(12)); }
  if (out.length > n + 1) { const tens = out.filter((v) => Number.isInteger(+Math.log10(v).toFixed(9))); return tens.length >= 3 ? tens : out.filter((_, i) => i % 2 === 0); }
  return out.length >= 3 ? out : niceTicks(lo, hi, n);
}
/** Whole years, quarters, months or days, whichever fit: [{ i, label }]. */
export function dateTicks(dates, width, gap = 62) {
  const n = dates.length; if (n < 2) return [];
  const ym = (s) => +s.slice(0, 4) * 12 + +s.slice(5, 7) - 1, a = ym(dates[0]), b = ym(dates[n - 1]), room = Math.max(2, Math.floor(width / gap)), out = [];
  if (b - a < 3 && dates[0].length > 7) {
    const every = Math.max(1, Math.ceil(n / Math.min(room, 7)));
    for (let i = Math.floor(every / 2); i < n; i += every) out.push({ i, label: `${+dates[i].slice(8, 10)} ${MON[+dates[i].slice(5, 7) - 1]}` });
    return out;
  }
  const step = [1, 2, 3, 6, 12, 24, 60, 120, 240, 600].find((s) => (b - a) / s <= room + 0.5) ?? 600;
  let i = 0;
  for (let m = Math.ceil((a + 0.5) / step) * step; m <= b; m += step) {
    while (i < n && ym(dates[i]) < m) i++;
    if (i >= n) break;
    out.push({ i, label: step >= 12 || m % 12 === 0 ? String(Math.floor(m / 12)) : MON[m % 12] });
  }
  return out;
}
// widths of the characters from space to ~, in hundredths of the type size
const WIDTHS = [22, 26, 42, 67, 66, 86, 77, 20, 36, 36, 31, 60, 22, 60, 21, 43, 62, 40, 57, 59, 64, 60, 62, 57, 60, 62, 21, 22, 60, 60, 60, 55, 91, 73, 70, 77, 75, 63, 62, 81, 79, 28, 41, 71, 57, 91, 78, 80, 67, 84, 72, 66, 63, 73, 74, 99, 75, 71, 63, 37, 41, 37, 60, 47, 27, 63, 63, 57, 63, 56, 35, 61, 62, 26, 26, 60, 26, 97, 62, 60, 63, 63, 40, 53, 39, 62, 56, 78, 60, 56, 52, 41, 29, 41, 60];
export const textWidth = (s, size = 12) => ([...String(s)].reduce((w, c) => w + (WIDTHS[c.charCodeAt(0) - 32] ?? 64), 0) * size) / 100;
export const lastIndex = (a) => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null && Number.isFinite(a[i])) return i; return -1; };
/** Stretches where test(value, i) holds: [[first, last], ...] */
export function stretches(values, test) {
  const out = []; let s = -1;
  values.forEach((v, i) => { const on = test(v, i); if (on && s < 0) s = i; if (!on && s >= 0) { out.push([s, i - 1]); s = -1; } });
  if (s >= 0) out.push([s, values.length - 1]); return out;
}
/** The dates written under a chart: where they fall, without touching each other or the edge. */
function dateLabels(dates, X, width, W, compact) {
  const out = []; let edge = -Infinity;
  for (const t of dateTicks(dates, width, compact ? 52 : 64)) { const half = textWidth(t.label) / 2, x = Math.max(X(t.i), half); if (x - half < edge + 8 || x + half > W) continue; edge = x + half; out.push({ ...t, x }); }
  return out;
}
/** Lowest and highest value over several series, with a margin (share of the spread). */
export function extent(series, margin = 0.04) {
  let lo = Infinity, hi = -Infinity; for (const a of series) for (const v of a) if (v != null && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo > hi) return [0, 1]; const m = (hi - lo) * margin || 1; return [lo - m, hi + m];
}

/** A fixed domain, opened where the data go beyond it. */
export function cover([lo, hi], series) {
  for (const a of series) for (const v of a) if (v != null && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo, hi];
}

/* ---------- marks ---------- */
const r1 = (v) => Math.round(v * 10) / 10;
function linePath(values, X, Y, { step, gaps, dense }) {
  const pts = []; let col = null, box = null;
  const flush = () => { if (!box) return; const k = [box.first, box.lo, box.hi, box.last].sort((p, q) => p[2] - q[2]); k.forEach((p, i) => { if (!i || p[2] !== k[i - 1][2]) pts.push(p); }); box = null; };
  for (let i = 0; i < values.length; i++) {
    const v = values[i]; if (v == null || !Number.isFinite(v)) { if (gaps) { flush(); col = null; pts.push(null); } continue; }
    const p = [X(i), Y(v), i]; if (!Number.isFinite(p[1])) continue;
    if (!dense) { pts.push(p); continue; }
    const c = Math.round(p[0]); // more days than pixels: keep first, lowest, highest and last of each pixel column
    if (c !== col) { flush(); col = c; box = { first: p, last: p, lo: p, hi: p }; } else { box.last = p; if (p[1] < box.lo[1]) box.lo = p; if (p[1] > box.hi[1]) box.hi = p; }
  }
  flush();
  let d = "", pen = false; for (const p of pts) { if (!p) { pen = false; continue; } d += pen ? (step ? `H${r1(p[0])}V${r1(p[1])}` : `L${r1(p[0])} ${r1(p[1])}`) : `M${r1(p[0])} ${r1(p[1])}`; pen = true; }
  return d;
}
/** Bars from a base line, as one shape per tone. More bars than pixels: the tallest of each pixel column. */
function barPaths(bar, X, Y, base, slot) {
  const wide = slot >= 1.25, w = wide ? Math.min(24, Math.max(1, slot * (bar.fill ?? 0.72))) : 1, out = {}, seen = new Map(), y0 = Y(base);
  bar.values.forEach((v, i) => {
    if (v == null || !Number.isFinite(v) || v === base) return; const x = wide ? X(i) - w / 2 : Math.round(X(i)), tone = typeof bar.tone === "function" ? bar.tone(v, i) : bar.tone || "off";
    if (!wide) { const k = seen.get(x); if (k && Math.abs(k.v - base) >= Math.abs(v - base)) return; seen.set(x, { v, tone, x }); return; }
    (out[tone] ||= []).push(`M${r1(x)} ${r1(y0)}V${r1(Y(v))}h${r1(w)}V${r1(y0)}z`);
  });
  for (const { v, tone, x } of seen.values()) (out[tone] ||= []).push(`M${x} ${r1(y0)}V${r1(Y(v))}h1V${r1(y0)}z`);
  return Object.entries(out).map(([tone, d]) => [tone, d.join("")]);
}
/** The fish at the end of a line: nose on the last point. edge: a dark rim, where it swims over coloured dots. */
export function Tail({ x, y, height = 22, eye = TL.page, color = TL.light, edge }) {
  const k = height / 80; return <g transform={`translate(${r1(x)} ${r1(y)}) scale(${k}) translate(-2 -40)`} pointerEvents="none">{edge && <path d={FISH} fill={TL.page} stroke={TL.page} strokeWidth={5 / k} strokeLinejoin="round" />}<path d={FISH} fill={color} /><circle {...EYE} fill={eye} /></g>;
}
/** kind: on (lit), ring (against), armed (outlined light), dot (grey), event (white). */
export function Mark({ x, y, r = 4, kind = "on", title }) {
  const s = { on: { fill: TL.light, stroke: TL.page, strokeWidth: 1.5 }, event: { fill: TL.text, stroke: TL.page, strokeWidth: r < 3 ? 0.7 : 1.5 }, dot: { fill: TL.g2, stroke: TL.page, strokeWidth: 1.2 }, ring: { fill: TL.page, stroke: TL.quiet, strokeWidth: 1.7 }, armed: { fill: TL.page, stroke: TL.light, strokeWidth: 1.9 } }[kind];
  return <circle cx={r1(x)} cy={r1(y)} r={r} {...s}>{title && <title>{title}</title>}</circle>;
}
const halo = { paintOrder: "stroke", stroke: TL.page, strokeWidth: 4, strokeLinejoin: "round" };

/** Names for the lines, above a chart. Items: { name, value, tone, shape: line | dots | dash | bar | band (a period) | zone (between two values) | on | ring | armed | dot | event, lit }. */
export function Key({ items, style }) {
  const shape = (o) => {
    const c = TONE[o.tone] || o.tone || TL.g2;
    if (o.shape === "bar") return <svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" rx="2" fill={c} /></svg>;
    if (o.shape === "band") return <svg width="9" height="15" aria-hidden="true"><rect width="9" height="15" fill={TL.raised} /></svg>;
    if (o.shape === "zone") return <svg width="19" height="9" aria-hidden="true"><rect width="19" height="9" fill={TL.raised} /></svg>;
    if (o.shape === "dash") return <svg width="19" height="10" aria-hidden="true"><path d="M1 5H18" stroke={TL.quiet} strokeWidth="1.5" strokeDasharray="4.5 3.5" /></svg>;
    if (["on", "ring", "armed", "dot", "event"].includes(o.shape)) return <svg width="12" height="12" aria-hidden="true"><Mark x={6} y={6} r={o.r || 4.6} kind={o.shape} /></svg>;
    return <svg width="18" height="10" aria-hidden="true"><path d="M1 5H17" stroke={c} strokeWidth={o.tone === "light" ? 3 : 2.2} strokeLinecap="round" strokeDasharray={o.shape === "dots" ? "0.1 4.4" : undefined} /></svg>;
  };
  return <div className="tl-key" style={style}>{items.filter(Boolean).map((o) => <span key={o.name} className="tl-key-item">{shape(o)}{o.name}{o.value != null && <b className={o.lit ? "tl-lit" : undefined}>{o.value}</b>}</span>)}</div>;
}

/* ---------- time chart ---------- */
/**
 * panels: [{ title, share, domain: [lo, hi], scale: "log", ticks, count, format, base,
 *   lines: [{ name, values, tone, dots, step, gaps, width, fish, end, area }],   end: text at the end of the line, "" for the fish alone
 *   bars: [{ values, tone or (value, i) => tone, base }], rules: [{ y, label, tone }],
 *   marks: [{ i, y, kind, r, dy, title }], bands: [{ from, to, fill, opacity, lit }], strips: [{ from, to, tone }] under the panel,
 *   zones: [{ lo, hi, label }] between two values, right: { domain, format, ticks, reversed } a second scale for lines and rules with right: true }]
 * time: the distance between two dates is drawn as it is, for rows that are not evenly spaced. bands: behind every panel. events: [{ i, label, low }], low puts the label at the foot of the first panel. tip(i): { head, rows: [[name, value, lit]] }.
 */
export function TimeChart({ dates, panels, height = 360, bands = [], events = [], tip, label, keyItems, time }) {
  const [ref, W] = useWidth(), n = dates.length;
  if (n < 2) return <div className="tl-chart" ref={ref}><p className="tl-sub" style={{ padding: "18px 0" }}>No data for this period.</p></div>;
  const g = layout({ dates, panels, height, W, n, time });
  const names = keyItems || (g.compact && g.P.some((p) => (p.lines || []).filter((l) => l.name).length > 1) ? g.P.flatMap((p) => p.lines || []).filter((l) => l.name).reverse().map((l) => ({ name: l.name, tone: l.tone || "g2", shape: l.dots ? "dots" : "line" })) : null);
  return (
    <div>
      {names && <Key items={names} />}
      <div className="tl-chart" ref={ref}>
        <Plot g={g} bands={bands} events={events} />
        <Hover g={g} dates={dates} tip={tip} label={label} />
      </div>
    </div>
  );
}
function layout({ dates, panels, height, W, n, time }) {
  const compact = W < 560, small = height < 240, fishH = compact || small ? 17 : 23, gap = 22, padB = 26;
  const P = panels.map((p) => {
    const [lo, hi] = p.domain, log = p.scale === "log", format = p.format || ((v) => v.toLocaleString("en-US"));
    return { ...p, lo, hi, log, format, ticks: p.ticks || (log ? logTicks(lo, hi, p.count) : niceTicks(lo, hi, p.count)) };
  });
  const padL = Math.ceil(Math.max(18, ...P.flatMap((p) => p.ticks.map((t) => textWidth(p.format(t)))))) + 11;
  const total = P.reduce((s, p) => s + (p.share || 1), 0), heads = P.reduce((s, p) => s + (p.title ? 20 : 6), 0), room = height - heads - gap * (P.length - 1) - padB;
  const tail = (fishH * 76) / 80; let y = 0;
  P.forEach((p) => {
    y += p.title ? 20 : 6; p.top = y; p.h = (room * (p.share || 1)) / total; y += p.h + gap;
    const pos = p.log ? (v) => (v > 0 ? (Math.log(v) - Math.log(p.lo)) / (Math.log(p.hi) - Math.log(p.lo)) : NaN) : (v) => (v - p.lo) / (p.hi - p.lo);
    p.Y = (v) => p.top + p.h - pos(v) * p.h;
    if (p.right) { const [a, b] = p.right.domain, at = (v) => (v - a) / (b - a); p.YR = (v) => (p.right.reversed ? p.top + at(v) * p.h : p.top + p.h - at(v) * p.h); p.rticks = p.right.ticks || niceTicks(a, b, p.count); }
    p.on = (l) => (l.right && p.YR ? p.YR : p.Y);
    p.ends = (p.lines || []).filter((l) => l.end != null && l.end !== false).map((l) => { const i = lastIndex(l.values); return { l, i, y: i < 0 ? 0 : p.on(l)(l.values[i]), text: String(l.end === true ? p.format(l.values[i]) : l.end) }; }).filter((e) => e.i >= 0).sort((a, b) => a.y - b.y);
    p.two = !compact && p.ends.length <= 2 && p.h > 90;
    // names keep a distance: the one of the fish stays level with it, the others make room
    const all = p.ends.filter((e) => e.text), f = all.findIndex((e) => e.l.fish), step = p.two ? 37 : f < 0 ? 19 : Math.max(19, fishH / 2 + 10);
    for (const e of p.ends) e.ty = e.y;
    for (let k = f - 1; k >= 0; k--) all[k].ty = Math.min(all[k].y, all[k + 1].ty - step);
    for (let k = Math.max(f, 0) + 1; k < all.length; k++) all[k].ty = Math.max(all[k].y, all[k - 1].ty + step);
    let edge = p.top + 2; for (const e of all) { e.ty = Math.max(e.ty, edge); edge = e.ty + step; }
    edge = p.top + p.h + (p.two ? 0 : 16); for (const e of [...all].reverse()) { e.ty = Math.min(e.ty, edge); edge = e.ty - step; }
    for (const e of p.ends) {
      const v = textWidth(e.text, 15) * 1.05, nm = compact || !e.l.name || !e.text ? 0 : textWidth(e.l.name, 12.5);
      e.dx = e.l.fish ? tail + 7 : 9; e.w = p.two ? Math.max(v, nm) : v + (nm ? nm + 7 : 0);
    }
  });
  const x0 = padL, gapR = tail + 9, T = time ? dates.map((d) => Date.parse(d)) : null, far = T ? T[n - 1] - T[0] || 1 : n - 1, share = (i) => (T ? T[i] - T[0] : i) / far;
  const inset = P.some((p) => (p.bars || []).length) ? Math.min(14, (W - padL) / n / 2) : 0; let x1 = W; const X = (i) => x0 + inset + share(i) * (x1 - x0 - 2 * inset); // half a bar of room at both ends
  const fit = () => { x1 = W - Math.min(Math.ceil(Math.max(8, ...P.flatMap((p) => p.ends.map((e) => X(e.i) - x1 + e.dx + e.w + 2)), ...P.filter((p) => p.right).map((p) => gapR + Math.max(...p.rticks.map((t) => textWidth((p.right.format || p.format)(t)))) + 4))), W * 0.36); };
  fit(); fit();
  for (const p of P) { // a name that would still run into the fish goes behind it
    const f = p.ends.find((e) => e.l.fish); if (!f) continue;
    for (const e of p.ends) if (e !== f && e.text && X(e.i) + 9 < X(f.i) + tail + 3 && X(e.i) + 9 + e.w > X(f.i) - 3 && e.ty - 11 < f.y + fishH / 2 && e.ty + (p.two && e.l.name ? 23 : 6) > f.y - fishH / 2) { e.dx = X(f.i) - X(e.i) + tail + 7; fit(); }
  }
  const slot = (x1 - x0 - 2 * inset) / (n - 1), a0 = X(0), a1 = X(n - 1);
  const nearest = T ? (x) => { const t = T[0] + ((x - a0) / (a1 - a0)) * far; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] < t) a = m; else b = m; } return t - T[a] < T[b] - t ? a : b; } : null;
  const bottom = P[P.length - 1].top + P[P.length - 1].h;
  const xt = dateLabels(dates, X, x1 - x0, W, compact);
  return { P, W, n, height, x0, x1, a0, a1, X, slot, compact, fishH, bottom, xt, nearest, gapR, dense: n > (x1 - x0) * 2 };
}
function Plot({ g, bands, events }) {
  const { P, W, height, x0, x1, X, slot, xt, fishH, bottom, dense, gapR } = g, half = Math.min(slot / 2, 4), left = (i) => Math.max(x0, X(i) - half), right = (i) => Math.min(x1, X(i) + half);
  const band = (b, k, top, h) => <g key={k}><rect x={r1(left(b.from))} y={top} width={r1(Math.max(1, right(b.to) - left(b.from)))} height={h} fill={b.fill || TL.band} opacity={b.opacity ?? 1} shapeRendering="crispEdges" />{b.lit && <rect x={r1(left(b.from))} y={top} width={r1(Math.max(1, right(b.to) - left(b.from)))} height="2" fill={b.lit === true ? TL.light : b.lit} />}</g>;
  return (
    <svg width={W} height={height} aria-hidden="true">
      {bands.map((b, k) => band(b, k, P[0].top, bottom - P[0].top))}
      {P.map((p, k) => <g key={k}>{(p.bands || []).map((b, j) => band(b, j, p.top, p.h))}</g>)}
      {P.map((p, k) => <g key={k}>{(p.zones || []).map((z, j) => <rect key={j} x={x0} width={r1(x1 - x0)} y={r1(p.Y(Math.min(z.hi, p.hi)))} height={r1(Math.max(0, p.Y(Math.max(z.lo, p.lo)) - p.Y(Math.min(z.hi, p.hi))))} fill={TL.raised} opacity="0.55" />)}</g>)}
      {P.map((p, k) => <g key={k}>
        {p.right && p.rticks.map((t) => <text key={`r${t}`} className="tl-ax" x={r1(x1 + gapR)} y={r1(p.YR(t)) + 4}>{(p.right.format || p.format)(t)}</text>)}
        {p.ticks.map((t) => { const y = Math.round(p.Y(t)) + 0.5; return <g key={t}><line x1={x0} x2={x1} y1={y} y2={y} stroke={t === (p.base ?? 0) && p.lo < 0 ? TL.base : TL.grid} strokeWidth={t === (p.base ?? 0) && p.lo < 0 ? 1.5 : 1} /><text className="tl-ax" x={x0 - 9} y={y + 4} textAnchor="end">{p.format(t)}</text></g>; })}
        {p.title && <text className="tl-pt" x={x0} y={p.top - 8}>{p.title}</text>}
        {(p.bars || []).map((b, j) => barPaths(b, X, p.Y, b.base ?? Math.max(p.lo, 0), slot).map(([tone, d]) => <path key={`${j}${tone}`} d={d} fill={TONE[tone] || tone} shapeRendering="crispEdges" />))}
        {(p.lines || []).filter((l) => l.area).map((l, j) => { const d = linePath(l.values, X, p.on(l), { step: l.step, dense }), a = l.values.findIndex((v) => v != null && Number.isFinite(v)); return a >= 0 && <path key={j} d={`${d}V${r1(p.Y(Math.max(p.lo, l.from ?? (p.lo < 0 && p.hi <= 0 ? p.hi : Math.max(p.lo, 0)))))}H${r1(X(a))}Z`} fill={alpha(TONE[l.tone] || TL.g2, l.area === true ? 0.1 : l.area)} />; })}
        {(p.rules || []).map((u, j) => <line key={j} x1={x0} x2={x1} y1={r1(p.on(u)(u.y))} y2={r1(p.on(u)(u.y))} stroke={TONE[u.tone] || TL.quiet} strokeWidth="1.5" strokeDasharray="5 5" opacity="0.8" />)}
        {(p.lines || []).map((l, j) => <path key={j} d={linePath(l.values, X, p.on(l), { step: l.step, gaps: l.gaps, dense })} fill="none" stroke={TONE[l.tone] || l.tone || TL.g2} strokeWidth={l.width || (l.tone === "light" ? (dense ? 1.9 : 2.5) : dense ? 1.4 : 1.8)} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={l.dots ? "0.1 4.6" : undefined} />)}
        {(p.strips || []).map((b, j) => <rect key={j} x={r1(left(b.from))} y={r1(p.top + p.h + 3)} width={r1(Math.max(1, right(b.to) - left(b.from)))} height="4" fill={TONE[b.tone] || TL.g3} />)}
        {(p.marks || []).map((m, j) => <Mark key={j} x={X(m.i)} y={p.Y(m.y) + (m.dy || 0)} r={m.r} kind={m.kind} title={m.title} />)}
        {(p.rules || []).filter((u) => u.label).map((u, j) => <text key={j} className="tl-ax" x={u.at === "end" ? x1 - 4 : x0 + 4} textAnchor={u.at === "end" ? "end" : "start"} y={r1(p.on(u)(u.y)) + (u.below ? 15 : -6)} style={halo}>{u.label}</text>)}
        {(p.zones || []).filter((z) => z.label).map((z, j) => <text key={j} className="tl-ax" x={x0 + 6} y={r1(p.Y(Math.min(z.hi, p.hi))) + 15}>{z.label}</text>)}
        {p.ends.map((e, j) => { const x = X(e.i), lx = x + e.dx, lit = e.l.tone === "light"; return <g key={j}>
          {e.l.fish ? <Tail x={x} y={e.y} height={fishH} /> : <circle cx={r1(x)} cy={r1(e.y)} r="3.2" fill={TONE[e.l.tone] || TL.g2} />}
          {Math.abs(e.ty - e.y) > 7 && <path d={`M${r1(x + (e.l.fish ? e.dx - 6 : 4))} ${r1(e.y)}L${r1(lx - 3)} ${r1(e.ty)}`} stroke={TL.wake} strokeWidth="1.2" />}
          {e.text && <text className={`tl-end-v${lit ? " lit" : e.l.tone === "text" ? "" : " soft"}`} x={r1(lx)} y={r1(e.ty + 5)}>{e.text}{!p.two && !g.compact && e.l.name && <tspan className="tl-end-n" dx="7" style={{ letterSpacing: 0, fontStretch: "100%" }}>{e.l.name}</tspan>}</text>}
          {p.two && e.l.name && e.text && <text className="tl-end-n" x={r1(lx)} y={r1(e.ty + 21)}>{e.l.name}</text>}
        </g>; })}
      </g>)}
      {events.map((e, k) => <g key={k}><line x1={r1(X(e.i))} x2={r1(X(e.i))} y1={P[0].top} y2={bottom} stroke={TL.off} strokeWidth="1.5" strokeDasharray="3 5" />{e.label && <text className="tl-ax" x={r1(X(e.i)) + (X(e.i) > (x0 + x1) / 2 ? -7 : 7)} textAnchor={X(e.i) > (x0 + x1) / 2 ? "end" : "start"} y={e.low ? P[0].top + P[0].h - 9 : P[0].top + 13} style={{ ...halo, fill: TL.soft }}>{e.label}</text>}</g>)}
      {xt.map((t) => <text key={t.i} className="tl-ax" x={r1(t.x)} y={height - 7} textAnchor="middle">{t.label}</text>)}
    </svg>
  );
}
/** The reading under the pointer, the finger or the arrow keys. */
export function useReading(n, x0, x1, nearest) {
  const [i, set] = useState(null), box = useRef(null);
  useEffect(() => { if (i == null) return undefined; const out = (e) => { if (!box.current?.contains(e.target)) set(null); }; document.addEventListener("pointerdown", out); return () => document.removeEventListener("pointerdown", out); }, [i]);
  const read = (e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; set(Math.max(0, Math.min(n - 1, nearest ? nearest(x) : Math.round(((x - x0) / (x1 - x0)) * (n - 1))))); };
  const on = {
    onPointerMove: read, onPointerDown: read, onPointerLeave: (e) => { if (e.pointerType !== "touch") set(null); }, onBlur: () => set(null),
    onKeyDown: (e) => { const d = { ArrowLeft: -1, ArrowRight: 1, PageUp: -21, PageDown: 21 }[e.key]; if (e.key === "Escape") set(null); if (!d) return; e.preventDefault(); set((k) => Math.max(0, Math.min(n - 1, (k ?? n - 1) + (k == null ? 0 : d)))); },
  };
  return [i != null && i < n ? i : null, on, box];
}
/** The reading beside its line. Where the screen ends sooner it goes to the other side of the line, or moves in from the edge. */
export function Tip({ x, W, top = 0, head, rows }) {
  const side = x > W * 0.55 ? { right: Math.max(0, W - x + 13) } : { left: x + 13 }, box = useRef(null);
  useLayoutEffect(() => {
    const e = box.current; e.style.transform = "";
    const r = e.getBoundingClientRect(), a = 8, b = document.documentElement.clientWidth - 8, over = r.right - b, under = a - r.left, flip = r.width + 26;
    const dx = over > 0 ? (r.left - flip >= a ? -flip : -over) : under > 0 ? (r.right + flip <= b ? flip : under) : 0;
    if (dx) e.style.transform = `translateX(${Math.round(dx)}px)`;
  });
  return <div className="tl-tip" ref={box} style={{ top, ...side }}><div className="tl-tip-head">{head}</div>{rows.filter(Boolean).map(([name, value, lit], k) => <div key={k} className={`tl-tip-row${lit ? " lit" : ""}`}><span>{name}</span><span>{value}</span></div>)}</div>;
}
function Hover({ g, dates, tip, label }) {
  const { P, W, height, X, a0, a1, bottom, n, nearest } = g, [i, on, box] = useReading(n, a0, a1, nearest), t = i != null ? (tip ? tip(i) : { rows: P.flatMap((p) => (p.lines || []).filter((l) => l.name && l.values[i] != null).map((l) => [l.name, p.format(l.values[i]), l.tone === "light"])) }) : null;
  return (
    <div className="tl-hit" ref={box} tabIndex={0} role="group" aria-label={label ? `${label}. Arrow keys read the values.` : "Chart. Arrow keys read the values."} {...on}>
      {i != null && <>
        <svg width={W} height={height} aria-hidden="true">
          <line x1={r1(X(i))} x2={r1(X(i))} y1={P[0].top} y2={bottom} stroke={TL.quiet} strokeWidth="1" opacity="0.7" />
          {P.flatMap((p, k) => (p.lines || []).filter((l) => l.values[i] != null && Number.isFinite(p.on(l)(l.values[i]))).map((l, j) => <circle key={`${k}-${j}`} cx={r1(X(i))} cy={r1(p.on(l)(l.values[i]))} r="4.2" fill={TONE[l.tone] || TL.g2} stroke={TL.page} strokeWidth="2" />))}
        </svg>
        <Tip x={X(i)} W={W} top={P[0].top} head={t.head ?? day(dates[i])} rows={t.rows || []} />
      </>}
    </div>
  );
}

/* ---------- lanes ---------- */
/**
 * Which state held on which day. states: one number per day (null for none). lanes: [{ id, name, sub, color }].
 * The lane of the current state is lit, the others are grey: the place says which state it is, not a colour.
 * color is only for states whose colour is a code of its own (the curve regimes): then every lane wears its colour.
 */
export function Lanes({ dates, states, lanes, current, tip, label, laneHeight = 24 }) {
  const [ref, W] = useWidth(), n = dates.length, longest = Math.max(...lanes.map((l) => textWidth(l.name, 13.2))) + 16, compact = longest > W * 0.46;
  const nameW = compact ? 0 : longest, subW = Math.max(0, ...lanes.map((l) => (l.sub ? textWidth(l.sub, 13) + 14 : 0)));
  const x0 = nameW, x1 = W - (compact ? 0 : subW), rowH = compact ? laneHeight + 16 : laneHeight, H = lanes.length * rowH + 24, X = (i) => x0 + (i / Math.max(1, n - 1)) * (x1 - x0), slot = (x1 - x0) / Math.max(1, n - 1);
  const [i, on, box] = useReading(n, x0, x1), at = i != null ? lanes.findIndex((l) => l.id === states[i]) : -1;
  const xt = dateLabels(dates, X, x1 - x0, W, compact);
  return (
    <div className="tl-chart" ref={ref}>
      <svg width={W} height={H} aria-hidden="true">
        {lanes.map((l, k) => {
          const lit = l.id === current, y = k * rowH + (compact ? 20 : rowH / 2), runs = stretches(states, (s) => s === l.id);
          return <g key={l.id}>
            <line x1={x0} x2={x1} y1={y + 0.5} y2={y + 0.5} stroke={TL.grid} />
            <path d={runs.map(([a, b]) => `M${r1(X(a) - slot / 2)} ${y - 5}h${r1(Math.max(1.2, X(b) - X(a) + slot))}v11h-${r1(Math.max(1.2, X(b) - X(a) + slot))}z`).join("")} fill={l.color || (lit ? TL.light : TL.g2)} />
            <text x={0} y={compact ? y - 9 : y + 4.5} style={{ fontSize: 13, fontWeight: lit ? 720 : 560, fill: lit ? TL.text : TL.soft }}>{l.name}</text>
            {l.sub && <text x={W} y={compact ? y - 9 : y + 4.5} textAnchor="end" style={{ fontSize: 13, fontWeight: lit ? 720 : 560, fill: lit ? l.color || TL.light : TL.quiet, fontVariantNumeric: "tabular-nums" }}>{l.sub}</text>}
          </g>;
        })}
        {xt.map((t) => <text key={t.i} className="tl-ax" x={r1(t.x)} y={H - 5} textAnchor="middle">{t.label}</text>)}
      </svg>
      <div className="tl-hit" ref={box} tabIndex={0} role="group" aria-label={label ? `${label}. Arrow keys read the days.` : "Timeline. Arrow keys read the days."} {...on}>
        {i != null && <>
          <svg width={W} height={H} aria-hidden="true"><line x1={r1(X(i))} x2={r1(X(i))} y1={0} y2={H - 22} stroke={TL.quiet} opacity="0.7" /></svg>
          <Tip x={X(i)} W={W} top={at > lanes.length / 2 ? 0 : Math.min(H - 60, (at + 1) * rowH + 6)} head={day(dates[i])} rows={tip ? tip(i) : [[at >= 0 ? lanes[at].name : "No reading", ""]]} />
        </>}
      </div>
    </div>
  );
}

/* ---------- bar lanes ---------- */
/** What a total is made of: small bars around a zero line, one row per part, all on the same scale. rows: [{ name, values, sub }]. */
export function BarLanes({ dates, rows, tip, label, height = 260 }) {
  const [ref, W] = useWidth(), n = dates.length, compact = W < 520;
  const box = rows.map((o) => { const v = o.values.filter((x) => x != null && Number.isFinite(x)); return [Math.min(0, ...v), Math.max(0, ...v)]; });
  const nameW = compact ? 0 : Math.max(...rows.map((o) => textWidth(o.name, 13.2))) + 18, subW = Math.max(0, ...rows.map((o) => textWidth(o.sub || "", 13) + 14)), head = compact ? 20 : 0, gap = 9;
  const x0 = nameW, x1 = W - (compact ? 0 : subW), unit = (height - 26 - rows.length * (gap + head)) / Math.max(1e-9, box.reduce((s, [a, b]) => s + b - a, 0)), least = compact ? 16 : 20;
  const X = (i) => x0 + ((i + 0.5) / n) * (x1 - x0), slot = (x1 - x0) / n, tops = []; let H = 0;
  for (const [a, b] of box) { const h = Math.max(least, (b - a) * unit); tops.push([H + head, h, H + head + (h - (b - a) * unit) / 2 + b * unit]); H += head + h + gap; }
  const [i, on, hit] = useReading(n, x0 + slot / 2, x1 - slot / 2), xt = dateLabels(dates, X, x1 - x0, W, compact);
  return (
    <div className="tl-chart" ref={ref}>
      <svg width={W} height={H + 24} aria-hidden="true">
        {rows.map((o, k) => { const [top, h, zero] = tops[k], text = compact ? top - 7 : Math.min(top + h - 4, Math.max(top + 13, zero + 4.5)); return <g key={o.name}>
          {barPaths({ values: o.values, fill: 0.8, tone: (v) => (v >= 0 ? "g2" : "g3") }, X, (v) => zero - v * unit, 0, slot).map(([tone, d]) => <path key={tone} d={d} fill={TONE[tone]} shapeRendering="crispEdges" />)}
          <line x1={x0} x2={x1} y1={Math.round(zero) + 0.5} y2={Math.round(zero) + 0.5} stroke={TL.base} />
          <text x={0} y={text} style={{ fontSize: 13, fontWeight: 560, fill: TL.soft }}>{o.name}</text>
          {o.sub && <text x={W} y={text} textAnchor="end" style={{ fontSize: 13, fontWeight: 680, fill: TL.text, fontVariantNumeric: "tabular-nums" }}>{o.sub}</text>}
        </g>; })}
        {xt.map((t) => <text key={t.i} className="tl-ax" x={r1(t.x)} y={H + 17} textAnchor="middle">{t.label}</text>)}
      </svg>
      <div className="tl-hit" ref={hit} tabIndex={0} role="group" aria-label={`${label || "Parts of the total"}. Arrow keys read the days.`} {...on}>
        {i != null && <>
          <svg width={W} height={H} aria-hidden="true"><line x1={r1(X(i))} x2={r1(X(i))} y1={0} y2={H} stroke={TL.quiet} opacity="0.7" /></svg>
          <Tip x={X(i)} W={W} top={0} head={day(dates[i])} rows={tip ? tip(i) : rows.map((o) => [o.name, o.values[i]?.toFixed(2) ?? "–"])} />
        </>}
      </div>
    </div>
  );
}

/* ---------- scatter ---------- */
/**
 * Days in a plane. points: [{ x, y, date, on, color }], on: the state of today, a lighter grey; color instead of on where the colour is a code, as in Lanes.
 * path: the way to now, now: { x, y }, where the fish is. regions: [{ x, y, text, lit, anchor, color }] names the parts of the plane. xRules, yRules: values with a dashed line. diagonal: the line x = y, where it is a border.
 */
export function Scatter({ points, path, now, xDomain, yDomain, xTicks, yTicks, xTitle, yTitle, regions = [], xRules = [], yRules = [], diagonal, height = 420, r = 3.4, format = (v) => String(v), tip, label }) {
  const [ref, W] = useWidth(), [i, set] = useState(null), xt = xTicks || niceTicks(xDomain[0], xDomain[1], W < 460 ? 4 : 7), yt = yTicks || niceTicks(yDomain[0], yDomain[1], 6);
  const x0 = Math.ceil(Math.max(...yt.map((t) => textWidth(format(t))))) + 28, x1 = W - 10, y0 = 8, y1 = height - 44;
  const X = (v) => x0 + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * (x1 - x0), Y = (v) => y1 - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (y1 - y0);
  const dots = (test) => points.filter(test).map((p) => `M${r1(X(p.x))} ${r1(Y(p.y))}h0`).join(""), colors = [...new Set(points.map((p) => p.color).filter(Boolean))], at = i != null ? points[i] : null;
  const read = (e) => {
    const b = e.currentTarget.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; let best = 400, k = null; // at most 20 pixels away
    points.forEach((p, j) => { const d = (X(p.x) - mx) ** 2 + (Y(p.y) - my) ** 2; if (d < best) { best = d; k = j; } }); set(k);
  };
  const lo = Math.max(xDomain[0], yDomain[0]), hi = Math.min(xDomain[1], yDomain[1]);
  const place = (r) => { // inside the plane, and above or below the fish where it would cover the name
    const w = textWidth(r.text, 13), x = r.anchor ? X(r.x) : Math.max(x0 + w / 2, Math.min(x1 - w / 2, X(r.x))), left = x - (r.anchor === "start" ? 0 : r.anchor === "end" ? w : w / 2); let y = Y(r.y);
    if (now) { const fx = X(now.x), fy = Y(now.y); if (left < fx + 27 && left + w > fx - 4 && y - 11 < fy + 14 && y + 4 > fy - 14) y = Math.max(y0 + 11, Math.min(y1 - 5, y - 4 < fy ? fy - 19 : fy + 27)); }
    return { x: r1(x), y: r1(y) };
  };
  return (
    <div className="tl-chart" ref={ref} role="img" aria-label={label}>
      <svg width={W} height={height}>
        {xt.map((t) => <g key={`x${t}`}><line x1={r1(X(t))} x2={r1(X(t))} y1={y0} y2={y1} stroke={t === 0 ? TL.base : TL.grid} strokeWidth={t === 0 ? 1.5 : 1} /><text className="tl-ax" x={r1(X(t))} y={y1 + 18} textAnchor="middle">{format(t)}</text></g>)}
        {yt.map((t) => <g key={`y${t}`}><line x1={x0} x2={x1} y1={r1(Y(t))} y2={r1(Y(t))} stroke={t === 0 ? TL.base : TL.grid} strokeWidth={t === 0 ? 1.5 : 1} /><text className="tl-ax" x={x0 - 9} y={r1(Y(t)) + 4} textAnchor="end">{format(t)}</text></g>)}
        {diagonal && hi > lo && <line x1={r1(X(lo))} y1={r1(Y(lo))} x2={r1(X(hi))} y2={r1(Y(hi))} stroke={TL.off} strokeWidth="1.5" strokeDasharray="3 5" />}
        {xRules.map((v) => <line key={v} x1={r1(X(v))} x2={r1(X(v))} y1={y0} y2={y1} stroke={TL.off} strokeWidth="1.5" strokeDasharray="3 5" />)}
        {yRules.map((v) => <line key={v} x1={x0} x2={x1} y1={r1(Y(v))} y2={r1(Y(v))} stroke={TL.off} strokeWidth="1.5" strokeDasharray="3 5" />)}
        <g fill="none" strokeLinecap="round" strokeWidth={r}>{colors.length ? colors.map((c) => <path key={c} d={dots((p) => p.color === c)} stroke={c} opacity="0.8" />) : <><path d={dots((p) => !p.on)} stroke={TL.g3} opacity="0.62" /><path d={dots((p) => p.on)} stroke={TL.g1} opacity="0.8" /></>}</g>
        {path && <path d={path.map((p, k) => `${k ? "L" : "M"}${r1(X(p.x))} ${r1(Y(p.y))}`).join("")} fill="none" stroke={TL.text} strokeWidth="1.1" strokeLinejoin="round" opacity="0.75" />}
        {regions.map((r) => <text key={r.text} {...place(r)} textAnchor={r.anchor || "middle"} style={{ ...halo, fontSize: 13, fontWeight: r.lit ? 720 : 600, fill: r.color || (r.lit ? TL.light : TL.soft) }}>{r.text}</text>)}
        {now && <Tail x={X(now.x)} y={Y(now.y)} height={23} edge={colors.length > 0} />}
        {at && <circle cx={r1(X(at.x))} cy={r1(Y(at.y))} r="4.6" fill="none" stroke={TL.text} strokeWidth="1.8" />}
        <text className="tl-ax" x={(x0 + x1) / 2} y={height - 5} textAnchor="middle">{xTitle}</text>
        <text className="tl-ax" transform={`rotate(-90 12 ${(y0 + y1) / 2})`} x={12} y={(y0 + y1) / 2 + 4} textAnchor="middle">{yTitle}</text>
      </svg>
      <div className="tl-hit" onPointerMove={read} onPointerDown={read} onPointerLeave={() => set(null)}>
        {at && tip && <Tip x={X(at.x)} W={W} top={Math.max(0, Math.min(height - 110, Y(at.y) - 40))} head={day(at.date)} rows={tip(at)} />}
      </div>
    </div>
  );
}
