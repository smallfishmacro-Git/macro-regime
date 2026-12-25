"use client";
// Tail Light components. Presentation only: state, data and rules stay in the apps.
// Source: smallfish-macro-terminal/taillight. The other apps hold copies written by sync.mjs.
import { useEffect, useRef } from "react";
import { FISH, EYE, TL, day, moment } from "./tokens.js";
import { LOGO } from "./logo.js";

const cx = (...c) => c.filter(Boolean).join(" ");

/* ---------- brand ---------- */
export function Fish({ height = 20, eye = TL.page, color = TL.light, ...rest }) {
  return <svg viewBox="0 0 76 80" height={height} width={(height * 76) / 80} aria-hidden="true" {...rest}><path d={FISH} fill={color} /><circle {...EYE} fill={eye} /></svg>;
}
export function Logo({ height = 24, href = "https://smallfish-macro-terminal.vercel.app/" }) {
  const { fish } = LOGO;
  const mark = (
    <svg viewBox={LOGO.viewBox} height={height} width={(height * 831.5) / 104} role="img" aria-label="small fish macro">
      <g transform="translate(2 101.01)">
        <path d={LOGO.letters} fill={TL.text} />
        <g transform={`translate(${fish.x} ${fish.y}) scale(${fish.scale})`}><path d={FISH} fill={TL.light} /></g>
        <circle {...fish.eye} fill={TL.page} />
      </g>
    </svg>
  );
  return href ? <a href={href} aria-label="small fish macro, open the terminal">{mark}</a> : mark;
}
/** A headline that ends in the fish, whose line runs to the margin. */
export function Headline({ children }) {
  const text = String(children), cut = text.lastIndexOf(" ");
  return <h1 className="tl-h1">{cut > 0 ? text.slice(0, cut + 1) : ""}<span className="tl-nb">{cut > 0 ? text.slice(cut + 1) : text}<span className="tl-tail" aria-hidden="true"><svg viewBox="0 0 76 80" width="24" height="25"><path d={FISH} fill={TL.light} /><circle {...EYE} fill={TL.page} /></svg></span></span></h1>;
}

/* ---------- page ---------- */
/** Logo (only on its own page), headline, what the page says now, tabs, time of the data, refresh. */
export function Header({ title, state, tabs, tab, onTab, updated, onRefresh, refreshing, meta }) {
  const time = updated ? moment(updated) || String(updated) : "";
  return (
    <header className="tl-head">
      <div className="tl-brand"><Logo />{meta && <span className="tl-sub">{meta}</span>}</div>
      <div className="tl-title"><Headline>{title}</Headline>{state && <div className="tl-state">{state}</div>}</div>
      <Tabs items={tabs} value={tab} onChange={onTab} end={(time || onRefresh) && <>
        {time && <span className="tl-num">Updated {time}</span>}
        {onRefresh && <button type="button" className="tl-btn" onClick={onRefresh} disabled={refreshing}>{refreshing ? "Refreshing" : "Refresh"}</button>}
      </>} />
    </header>
  );
}
const pair = (o) => (Array.isArray(o) ? { value: o[0], label: o[1], title: o[2] } : typeof o === "object" && o !== null ? o : { value: o, label: String(o) });
export function Tabs({ items = [], value, onChange, end }) {
  const list = useRef(null);
  useEffect(() => { // keep the open tab in view on a narrow screen
    const box = list.current, on = box?.querySelector('[aria-selected="true"]'); if (!box || !on || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, [value]);
  const key = (e) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!step) return;
    const all = items.map(pair), i = all.findIndex((o) => o.value === value), next = all[(i + step + all.length) % all.length];
    e.preventDefault(); onChange(next.value); list.current?.querySelectorAll('[role="tab"]')[all.indexOf(next)]?.focus();
  };
  return (
    <div className={cx("tl-tabs", end && "has-end")}>
      <div className="tl-tablist" role="tablist" ref={list} onKeyDown={key}>
        {items.map(pair).map((o) => <button key={o.value} type="button" role="tab" className="tl-tab" aria-selected={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)}>{o.label}</button>)}
      </div>
      {end && <div className="tl-tabs-end">{end}</div>}
    </div>
  );
}
export function Footer({ children, links }) {
  return <footer className="tl-foot"><span>{children}</span>{links && <span style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>{links}</span>}</footer>;
}

/* ---------- selectors ---------- */
/** One choice out of a few. Options are values, [value, label] pairs or { value, label, disabled }. */
export function Segmented({ label, options, value, onChange, className, ariaLabel }) {
  return (
    <div className={cx("tl-seg", className)} role="group" aria-label={ariaLabel || label || undefined}>
      {label && <span className="tl-seg-label">{label}</span>}
      {options.map(pair).map((o) => <button key={String(o.value)} type="button" title={o.title} disabled={o.disabled} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}
const rangeName = (v) => (v === "ALL" ? "All" : v === "MAX" ? "Max" : v);
/** The usual ranges, 1M to all. */
export function Range({ label = "Range", options, value, onChange, count, unit = "days", className }) {
  return (
    <div className={cx("tl-seg", className)} role="group" aria-label={label}>
      <span className="tl-seg-label">{label}</span>
      {options.map(pair).map((o) => <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{rangeName(o.label)}</button>)}
      {count != null && <span className="tl-quiet tl-num" style={{ marginLeft: 8, fontWeight: 520 }}>{count.toLocaleString("en-US")} {unit}</span>}
    </div>
  );
}

/** Two handles over the whole period, under a chart. Positions are row numbers. */
export function ZoomSlider({ totalCount, zoomStart, zoomEnd, onChange, dates, format = day }) {
  const track = useRef(null), last = Math.max(1, totalCount - 1);
  const zoomed = zoomStart > 0 || zoomEnd < totalCount - 1;
  const left = (zoomStart / last) * 100, right = (Math.min(zoomEnd, last) / last) * 100;
  const span = Math.max(2, (10 / Math.max(1, totalCount)) * 100); // at least ten points stay in view
  const row = (pct) => Math.round((pct / 100) * last);
  const move = (kind, l0, r0, d) => {
    if (kind === "left") onChange(row(Math.max(0, Math.min(l0 + d, r0 - span))), zoomEnd);
    else if (kind === "right") onChange(zoomStart, row(Math.min(100, Math.max(r0 + d, l0 + span))));
    else { const w = r0 - l0, l = Math.max(0, Math.min(l0 + d, 100 - w)); onChange(row(l), row(l + w)); }
  };
  const grab = (kind) => (e) => {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, l0 = left, r0 = right;
    const go = (ev) => { const w = track.current?.getBoundingClientRect().width; if (w) move(kind, l0, r0, ((ev.clientX - x0) / w) * 100); };
    const stop = () => { window.removeEventListener("pointermove", go); window.removeEventListener("pointerup", stop); window.removeEventListener("pointercancel", stop); };
    window.addEventListener("pointermove", go); window.addEventListener("pointerup", stop); window.addEventListener("pointercancel", stop);
  };
  const keys = (kind) => (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key]; if (!d) return;
    e.preventDefault(); move(kind, left, right, d);
  };
  const at = (i) => (dates && dates[i] != null ? format(dates[i]) : "");
  const grip = (kind, pct, i) => <div role="slider" tabIndex={0} className="tl-zoom-grip" style={{ left: `${pct}%` }} onPointerDown={grab(kind)} onKeyDown={keys(kind)} aria-label={kind === "left" ? "First day shown" : "Last day shown"} aria-valuemin={0} aria-valuemax={last} aria-valuenow={i} aria-valuetext={at(i)} />;
  return (
    <div className={cx("tl-zoom", zoomed && "is-zoomed")}>
      <div className="tl-zoom-track" ref={track}>
        <div className="tl-zoom-span" style={{ left: `${left}%`, width: `${Math.max(0, right - left)}%` }} onPointerDown={grab("track")} />
        {grip("left", left, zoomStart)}{grip("right", right, zoomEnd)}
      </div>
      <div className="tl-zoom-text"><span>{at(zoomStart)}</span>{zoomed && <button type="button" onClick={() => onChange(0, totalCount - 1)}>Show the full range</button>}<span>{at(Math.min(zoomEnd, last))}</span></div>
    </div>
  );
}

/* ---------- content ---------- */
export function Section({ title, sub, aside, note, bare, className, style, children, id }) {
  return (
    <section className={cx("tl-sec", bare && "bare", className)} style={style} id={id}>
      {(title || aside) && <div className="tl-sec-head"><div className="tl-sec-title">{title && <h2 className="tl-h2">{title}</h2>}{sub && <span className="tl-sub">{sub}</span>}</div>{aside}</div>}
      {children}
      {note && <Note>{note}</Note>}
    </section>
  );
}
/** Numbered steps, for rules that are read in order. */
export function Steps({ items }) { return <ol className="tl-steps">{items.map((t, i) => <li key={i}><span className="tl-item-no">{i + 1}</span><span>{t}</span></li>)}</ol>; }
export function Note({ children, style }) { return <p className="tl-note" style={style}>{children}</p>; }
export function Stats({ children, min = 150, bare, style }) { return <div className={cx("tl-stats", bare && "bare")} style={{ "--min": `${min}px`, ...style }}>{children}</div>; }
/** tone: lit for the one number that matters, dim for what is against or absent. */
export function Stat({ label, value, sub, tone, size }) {
  return <div className="tl-stat"><div className="tl-stat-label">{label}</div><div className={cx("tl-stat-value", tone, size)}>{value}</div>{sub != null && sub !== "" && <div className="tl-stat-sub">{sub}</div>}</div>;
}
/** A line of facts: what it is, a word of explanation under it, the value on the right. */
export function KV({ label, sub, children }) { return <div className="tl-kv"><span>{label}{sub && <span className="tl-kv-sub">{sub}</span>}</span><span>{children}</span></div>; }
export function Lamp({ kind = "off", style }) { return <span className={cx("tl-lamp", kind)} style={style} aria-hidden="true" />; }
/** kind: on (lit), ring (against), armed (about to light), off. */
export function Signal({ kind = "off", children }) { return <span className={cx("tl-signal", (kind === "on" || kind === "armed") && "on")}><Lamp kind={kind} />{children}</span>; }
export function Pill({ kind, children }) { return <span className="tl-pill">{kind && <Lamp kind={kind} />}{children}</span>; }
export function Chevron({ open }) { return <svg className={cx("tl-chevron", open && "open")} viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4.2 4L4 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
export function OutIcon({ size = 11 }) { return <svg viewBox="0 0 12 12" width={size} height={size} aria-hidden="true" style={{ verticalAlign: "-0.04em" }}><path d="M3 9.2L9.2 3M4.4 2.8h5v5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
/** A row that opens to show more. aside: what stands on the right (wide: on a phone it goes under the name). line: a sentence that is always visible. */
export function Item({ no, name, sub, aside, wide, line, open, onToggle, children }) {
  return (
    <div className="tl-item">
      <button type="button" className={cx("tl-item-head", wide && "wide")} aria-expanded={open} onClick={onToggle}>
        {no != null && <span className="tl-item-no">{no}</span>}
        <span className="tl-item-name">{name}{sub && <span className="tl-sub">{sub}</span>}</span>
        {aside && <span className="tl-item-aside">{aside}</span>}<Chevron open={open} />
      </button>
      {line && <p className="tl-item-line" style={{ paddingLeft: no != null ? 32 : 0 }}>{line}</p>}
      {open && <div className="tl-item-body">{children}</div>}
    </div>
  );
}

/** A few figures of which one is chosen, to be drawn below. Options: { value, label, figure, note, disabled }. */
export function Picks({ options, value, onChange, ariaLabel }) {
  return (
    <div className="tl-picks" role="group" aria-label={ariaLabel} style={{ "--n": options.length }}>
      {options.map((o) => <button key={o.value} type="button" className="tl-pick" disabled={o.disabled} aria-pressed={o.value === value} onClick={() => onChange(o.value)}><span>{o.label}</span><b>{o.figure}</b>{o.note && <i>{o.note}</i>}</button>)}
    </div>
  );
}
/** A bar that starts in the middle: to the right for a plus, to the left for a minus. */
export function Bar({ value, max, lit }) {
  const w = value == null || !max ? 0 : Math.min(50, (Math.abs(value) / max) * 50);
  return <span className={cx("tl-beam", lit && "lit")} aria-hidden="true">{w > 0 && <i style={value >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />}</span>;
}

/* ---------- moments ---------- */
export function Loading({ children = "Fetching the latest data" }) {
  return <div className="tl-moment" role="status"><h2 className="tl-h2"><Lamp kind="busy" />Loading</h2><p className="tl-body">{children}</p></div>;
}
export function Failure({ title = "The data did not load", children, onRetry }) {
  return <div className="tl-moment" role="alert"><h2 className="tl-h2"><Lamp kind="ring" />{title}</h2><p className="tl-body">{children}</p>{onRetry && <button type="button" className="tl-btn" style={{ marginTop: 6 }} onClick={onRetry}>Try again</button>}</div>;
}
export function Empty({ title, children }) {
  return <div className="tl-moment"><h2 className="tl-h2">{title}</h2>{children && <p className="tl-body">{children}</p>}</div>;
}
/** A dialog over the page: closes on Escape, on the ground behind it, and with its button. */
export function Dialog({ title, sub, width, onClose, aside, children }) {
  const box = useRef(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const before = document.activeElement, scroll = document.body.style.overflow; document.body.style.overflow = "hidden"; box.current?.focus();
    const key = (e) => { if (e.key === "Escape") close.current(); };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = scroll; before?.focus?.(); };
  }, []);
  return (
    <div className="tl-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tl-dialog" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box} style={{ "--width": width ? `${width}px` : undefined, outline: "none" }}>
        <div className="tl-sec-head" style={{ alignItems: "center" }}><div className="tl-sec-title"><h2 className="tl-h2">{title}</h2>{sub && <span className="tl-sub">{sub}</span>}</div><div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>{aside}<button type="button" className="tl-btn" onClick={onClose}>Close</button></div></div>
        {children}
      </div>
    </div>
  );
}
