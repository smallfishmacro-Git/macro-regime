// What Employment, Housing and Inflation have in common: one index over time against a benchmark, the parts it is made of,
// two small charts and the method. Each tab keeps its own data, thresholds and words.
import { useState } from "react";
import { month } from "../taillight/tokens.js";
import { Bar, Pill, Range, Section, Segmented, Stat, Stats, ZoomSlider } from "../taillight/ui.jsx";
import { TimeChart, stretches } from "../taillight/chart.jsx";
import State from "./State.jsx";

const plain = (s) => String(s ?? "").replace(/\s*·\s*/g, ", ").replace(/^U\.S\./, "US");
const recessions = (rows) => stretches(rows.map((r) => r.r), (v) => v === 1).map(([from, to]) => ({ from, to }));
const RECESSION = { name: "NBER recession", shape: "band" };

/** Name of the index, the state of today in the header, what the numbers say in a sentence, five figures. */
export function IndexHead({ slot, meta, isDemo, demoTitle, regime, text, figures }) {
  return (
    <Section title={plain(meta.title)} sub={plain(meta.subtitle)}>
      <State slot={slot}>
        {isDemo && <span title={demoTitle}><Pill kind="ring">Demo figures</Pill></span>}
        <Pill kind={regime.kind}>{regime.label}</Pill><span>As of {month(meta.as_of)}, published {meta.published ? <Published date={meta.published} /> : "—"}</span>
      </State>
      <p className="tl-body index-text">{text} <span className="tl-quiet">{regime.note}.</span></p>
      <Stats min={150}>{figures.map((f) => <Stat key={f.label} {...f} />)}</Stats>
    </Section>
  );
}
function Published({ date }) { const [y, m, d] = date.split("-"); return `${+d} ${month(`${y}-${m}`)}`; }

/**
 * The index (lit, left scale) against a benchmark (right scale), recessions behind, a slider under it.
 * index: { name, format, domain, zones: [{ lo, hi, name }], rules: [{ y, name }] }. bench: { key, name, axis, fmt, tick, reversed }. rows: the months of the chosen range.
 */
export function BenchmarkChart({ rows, index, bench, benchDomain, benchLast, benches, onBench, ranges, range, onRange, tip, note, children }) {
  const [zoom, setZoom] = useState(null), fits = zoom?.count === rows.length, a = fits ? zoom.a : 0, b = fits ? zoom.b : rows.length - 1; // stays when the file is read again, but a new range starts at its full width
  const shown = rows.slice(a, b + 1), last = rows[rows.length - 1], has = (v) => v != null && !Number.isNaN(v), against = /^[A-Z][a-z]/.test(bench.name) ? bench.name[0].toLowerCase() + bench.name.slice(1) : bench.name;
  return (
    <Section title={`${index.name} against ${against}`} note={note} aside={<div className="index-choices">
      <Segmented label="Against" options={Object.keys(benches).map((k) => [k, benches[k].name])} value={bench.key} onChange={onBench} />
      <Range options={ranges} value={range} onChange={(r) => { if (r !== range) setZoom(null); onRange(r); }} />
    </div>}>
      <TimeChart dates={shown.map((r) => r.d)} height={380} label={`${index.name} against ${bench.name}`} bands={recessions(shown)}
        keyItems={[{ name: index.name, value: index.format(last.c), tone: "light", lit: true }, { name: `${bench.axis}, right scale${bench.reversed ? ", turned round" : ""}`, value: has(benchLast) ? bench.fmt(benchLast) : null, tone: "text" },
          ...(index.zones || []).map((z) => ({ name: z.name, shape: "zone" })), ...(index.rules || []).filter((u) => u.name).map((u) => ({ name: u.name, shape: "dash" })), RECESSION]}
        panels={[{ domain: index.domain, count: 5, zones: index.zones?.map(({ lo, hi }) => ({ lo, hi })), rules: index.rules?.map(({ y }) => ({ y })), right: { domain: benchDomain, format: bench.tick || String, reversed: bench.reversed }, lines: [
          { name: bench.name, values: shown.map((r) => r[bench.key] ?? null), tone: "text", right: true, end: "" }, { name: index.name, values: shown.map((r) => r.c), tone: "light", fish: true, end: "", area: 0.07, from: 0 }] }]}
        tip={(i) => ({ head: month(shown[i].d) + (shown[i].r ? ", recession" : ""), rows: tip(shown[i]) })} />
      <ZoomSlider totalCount={rows.length} zoomStart={a} zoomEnd={b} onChange={(x, y) => setZoom({ count: rows.length, a: x, b: y })} dates={rows.map((r) => r.d)} />
      {children && children(shown)}
    </Section>
  );
}

/** The parts of the index. parts: [{ name, title, sub, value, z, off }], limit: the z at which a bar is full. */
export function Parts({ title, sub, head, parts, limit, note }) {
  return (
    <Section title={title} sub={sub} note={note}>
      <table className="tl-table tight parts">
        <thead><tr><th scope="col">{head[0]}</th><th scope="col" className="c">{head[1]}</th><th scope="col" className="r">{head[2]}</th></tr></thead>
        <tbody>{parts.map((c) => (
          <tr key={c.name}>
            <th scope="row" title={c.title}>{c.name}<span className="under">{c.sub}</span></th>
            <td><Bar value={c.off ? null : c.z} max={limit} /></td>
            <td className={`r ${c.off ? "dim" : c.z != null && c.z >= 0 ? "up" : "down"}`}>{c.value}</td>
          </tr>
        ))}</tbody>
      </table>
    </Section>
  );
}

/** A small chart over the same months, with its own scale. lines as in TimeChart. */
export function SmallChart({ title, sub, rows, domain, ticks, format, lines, rules, tip, height = 176 }) {
  return (
    <Section title={title} sub={sub}>
      <TimeChart dates={rows.map((r) => r.d)} height={height} label={title} bands={recessions(rows)} panels={[{ domain, ticks, count: 3, format, rules, lines }]}
        tip={(i) => ({ head: month(rows[i].d) + (rows[i].r ? ", recession" : ""), rows: tip(rows[i]) })} />
    </Section>
  );
}
