import { useMemo } from "react";
import { deriveGrowth } from "../growth.js";
import { day, dayShort, month } from "../taillight/tokens.js";
import { KV, Lamp, Pill, Range, Section, Segmented, Stat, Stats } from "../taillight/ui.jsx";
import { BarLanes, Scatter, TimeChart, cover, extent, lastIndex } from "../taillight/chart.jsx";
import OecdGrowthChart from "./OecdGrowthChart.jsx";
import State from "./State.jsx";

/* ---------- words and numbers ---------- */
const say = (s) => (s ? s[0] + s.slice(1).toLowerCase() : "—");
const num = (v, digits = 2, unit = "") => (Number.isFinite(v) ? `${v.toFixed(digits)}${unit}` : "—");
const signed = (v, digits = 2) => (Number.isFinite(v) ? `${v >= 0 ? "+" : ""}${v.toFixed(digits)}` : "—");
const quarter = (q) => { const m = /^(\d{4}):Q(\d)$/.exec(q ?? ""); return m ? `Q${m[2]} ${m[1]}` : q || "current quarter"; };
const iso = (d) => d.toISOString().slice(0, 10);
const isoMonth = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; // month ends made in local time
const col = (rows, key) => rows.map((r) => r[key] ?? null);

const MODES = [["NOWCAST", "Nowcast"], ["COINCIDENT", "Coincident"], ["LEADING", "Leading"], ["OECD", "OECD"]];
const MODELS = [["COINCIDENT", "Coincident"], ["LEADING", "Leading"], ["COMPOSITE", "Composite"], ["QUADRANT", "Quadrant"]];
const PARTS = [["pceGoods", "Goods"], ["pceServices", "Services"], ["fixedInv", "Fixed investment"], ["govt", "Government"], ["netExports", "Net exports"], ["inventories", "Inventories"]];

/* ---------- nowcast: Atlanta GDPNow, its parts, New York ---------- */
function Nowcast({ g, data, view, onView }) {
  const rows = g.gdpNowFiltered, dates = rows.map((r) => iso(r.date)), total = col(rows, "total"), real = col(rows, "nyReal"), held = col(rows, "nyFilled");
  const ny = data.current.nyNowcast != null ? num(data.current.nyNowcast, 3, "%") : undefined, last = lastIndex(held) > lastIndex(real) ? "held" : "real";
  return (
    <>
      <Section title="Atlanta Fed GDPNow" sub="Growth of this quarter, annualized" aside={<Range options={["6M", "1Y", "2Y", "MAX"]} value={view.chartRange} onChange={(v) => onView({ chartRange: v })} />}
        note={<>The New York line is dotted where the last release is carried on. In the lower part, every bar is what one part of GDP adds to the Atlanta figure, in points, all on the same scale; the number at the end is the latest.</>}>
        <TimeChart dates={dates} time height={250} label="GDPNow and the New York Fed nowcast"
          events={g.currentQtrStart ? [{ i: g.currentQtrStart, label: "Current quarter", low: true }] : []}
          panels={[{ domain: extent([total, real, held], 0.08), format: (v) => `${v}%`, count: 4, lines: [
            { name: "New York Fed", values: real, tone: "text", step: true, end: last === "real" && ny },
            { name: "New York Fed", values: held, tone: "text", step: true, dots: true, end: last === "held" && ny },
            { name: "Atlanta GDPNow", values: total, tone: "light", fish: true, end: num(g.latestG.total, 3, "%") },
          ] }]}
          keyItems={[{ name: "Atlanta GDPNow", tone: "light" }, { name: "New York Fed", tone: "text" }]}
          tip={(i) => ({ rows: [["Atlanta GDPNow", num(total[i], 3, "%"), true], (rows[i].nyReal ?? rows[i].nyFilled) != null && ["New York Fed", num(rows[i].nyReal ?? rows[i].nyFilled, 3, "%")], ...PARTS.map(([k, n]) => [n, signed(rows[i][k], 3)])] })} />
        <div style={{ marginTop: 18 }}>
          <BarLanes dates={dates} height={300} label="Parts of GDPNow" rows={PARTS.map(([k, name]) => ({ name, values: col(rows, k), sub: signed(g.latestG[k], 3) }))}
            tip={(i) => PARTS.map(([k, n]) => [n, signed(rows[i][k], 3)])} />
        </div>
      </Section>

      <Section title="What each part adds" sub="Points of the annualized growth rate, last 8 readings" note="Atlanta Fed, GDPTrackingModelDataAndForecasts.xlsx: TrackingArchives, CurrentQtrEvolution and ContribHistory. Daily.">
        <div className="tl-scroll"><table className="tl-table">
          <thead><tr><th scope="col">Date</th><th scope="col" className="r">GDPNow</th>{PARTS.map(([k, n]) => <th key={k} scope="col" className="r">{n}</th>)}</tr></thead>
          <tbody>
            {g.tableRows.map((r, k) => (
              <tr key={k}>
                <th scope="row">{dayShort(iso(r.date))}</th>
                <td className={`r ${k === 0 ? "lit" : "name"}`}>{signed(r.total, 3)}</td>
                {PARTS.map(([key]) => <td key={key} className={`r ${r[key] > 0.05 ? "up" : r[key] < -0.05 ? "down" : ""}`}>{signed(r[key], 3)}</td>)}
              </tr>
            ))}
          </tbody>
        </table></div>
      </Section>
    </>
  );
}

/* ---------- coincident: the weekly economy against GDP and against the S&P 500 ---------- */
function Coincident({ g, view, onView }) {
  const a = g.leadingChartData, b = g.coincSpxChartData, one = { wei: col(a, "wei"), ma: col(a, "wei_ma13"), gdp: col(a, "gdp_yoy") }, two = { wei: col(b, "wei"), ma: col(b, "wei_ma13"), spx: col(b, "spx_yoy"), flat: col(b, "spx_yoy_fcst") };
  const wei = { name: "WEI", value: num(g.latestWeiRow?.wei), tone: "g3" }, ma = { name: "WEI, 13-week average", value: num(g.latestWeiRow?.wei_ma13), tone: "light", lit: true };
  const pct = (v) => `${v}%`, wave = [{ name: "WEI", values: null, tone: "g3", width: 1.2 }, { name: "WEI, 13-week average", values: null, tone: "light", fish: true, end: "" }];
  return (
    <>
      <Section title="The weekly economy against GDP" sub="WEI and real GDP, year on year" aside={<Range options={["1Y", "5Y", "MAX"]} value={view.leadingRange} onChange={(v) => onView({ leadingRange: v })} />}
        note="WEI: Dallas Fed, weekly. Real GDP: BEA, quarterly, drawn on until the next release. Both through FRED.">
        <TimeChart dates={a.map((r) => iso(r.date))} time height={390} label="WEI and real GDP"
          keyItems={[ma, wei, { name: "Real GDP, YoY", value: num(g.latestGdpRow?.gdp_yoy, 2, "%"), tone: "text" }]}
          panels={[{ domain: g.leadingYDomain, format: pct, count: 6, lines: [{ ...wave[0], values: one.wei }, { name: "Real GDP, YoY", values: one.gdp, tone: "text", step: true }, { ...wave[1], values: one.ma }] }]}
          tip={(i) => ({ rows: [one.ma[i] != null && ["WEI, 13-week average", num(one.ma[i]), true], one.wei[i] != null && ["WEI", num(one.wei[i])], one.gdp[i] != null && ["Real GDP, YoY", num(one.gdp[i], 2, "%")]] })} />
      </Section>

      <Section title={"The weekly economy against the S&P\u00a0500"} sub="WEI on the left scale, S&P 500 year on year on the right, zero at the same height"
        note="WEI: Dallas Fed, weekly. S&P 500: Yahoo Finance, weekly. The dotted line is where the year on year change goes if the index stays where it is for 12 months: to 0%.">
        <TimeChart dates={b.map((r) => iso(r.date))} time height={390} label="WEI and the S&P 500"
          keyItems={[ma, wei, { name: "S&P 500, YoY", value: num(g.latestSpxRow?.spx_yoy, 2, "%"), tone: "text" }, { name: "If prices stay flat for 12M", value: "to 0%", tone: "text", shape: "dots" }]}
          panels={[{ domain: g.coincSpxWeiDomain, format: pct, count: 6, right: { domain: g.coincSpxDomain, format: (v) => `${Math.round(v)}%` }, lines: [
            { ...wave[0], values: two.wei }, { name: "S&P 500, YoY", values: two.spx, tone: "text", right: true }, { values: two.flat, tone: "text", dots: true, right: true }, { ...wave[1], values: two.ma }] }]}
          tip={(i) => ({ rows: [two.ma[i] != null && ["WEI, 13-week average", num(two.ma[i]), true], two.wei[i] != null && ["WEI", num(two.wei[i])], two.spx[i] != null && ["S&P 500, YoY", num(two.spx[i], 2, "%")], two.flat[i] != null && ["If prices stay flat", num(two.flat[i], 2, "%")]] })} />
      </Section>
    </>
  );
}

/* ---------- leading: the RecessionAlert composite, the G20 and the central banks ---------- */
function Leading({ g, view, onView }) {
  const rows = g.leadingTabChartData, v = (k) => col(rows, k), lei = v("usmlei"), avg = v("avg"), g20 = v("pct_g20_rising"), cuts = v("cb_net_cutters"), pct = (x) => `${x}%`;
  return (
    <Section title="US leading indicators" sub="RecessionAlert composite" aside={<Range options={["5Y", "10Y", "MAX"]} value={view.leadingTabRange} onChange={(x) => onView({ leadingTabRange: x })} />}
      note="USMLEI is monthly, the average weekly: both RecessionAlert. The share of G20 countries with a rising leading indicator (OECD) is drawn 8 months ahead, the net share of central banks that cut rates 12 months ahead, because that is how far they tend to lead.">
      <TimeChart dates={rows.map((r) => iso(r.date))} time height={720} label="Leading indicators"
        panels={[
          { title: "USMLEI and its weekly average", share: 1.7, domain: cover(g.leadingTabLeftDomain, [lei, avg]), count: 5, lines: [{ name: "Weekly average", values: avg, tone: "g2", width: 1.2, end: num(g.latestRaWeekly?.avg) }, { name: "USMLEI", values: lei, tone: "light", fish: true, end: num(g.latestUsmleiRow?.usmlei) }] },
          { title: "G20 countries rising, 8 months ahead", domain: g.leadingTabG20Domain, format: pct, count: 3, lines: [{ name: "G20 rising", values: g20, tone: "text", step: true, end: num(g.latestUsmleiRow?.pct_g20_rising, 1, "%") }] },
          { title: "Central banks cutting, net, 12 months ahead", domain: g.leadingTabCbankDomain, format: pct, count: 3, lines: [{ name: "Net cutters", values: cuts, tone: "text", step: true, end: num(g.latestUsmleiRow?.cb_net_cutters, 1, "%") }] },
        ]}
        tip={(i) => ({ head: month(iso(rows[i].date)), rows: [lei[i] != null && ["USMLEI", num(lei[i]), true], avg[i] != null && ["Weekly average", num(avg[i])], g20[i] != null && ["G20 rising", num(g20[i], 1, "%")], cuts[i] != null && ["Net cutters", num(cuts[i], 1, "%")]] })} />
    </Section>
  );
}

/* ---------- regime model ---------- */
const QUADRANTS = { ACCELERATING: "Accelerating", SLOWING: "Slowing", CONTRACTION: "Contraction", RECOVERY: "Recovery" };
const quadrantOf = (p) => (p.lead_z >= 0 && p.coinc_z >= 0 ? "ACCELERATING" : p.lead_z < 0 && p.coinc_z >= 0 ? "SLOWING" : p.lead_z < 0 && p.coinc_z < 0 ? "CONTRACTION" : "RECOVERY");

// The same scale on both axes, so the four parts stay the same size.
function quadrantDomain(range, path) {
  if (!path.length) return [-3, 3];
  const absMax = Math.max(...path.map((p) => Math.max(Math.abs(p.lead_z), Math.abs(p.coinc_z))));
  const half = range === "FULL" ? Math.max(3, absMax) : range === "TIGHT" ? Math.max(1.5, absMax) : Math.max(0.3, absMax + 0.3);
  return [-half, half];
}

function QuadrantPath({ g, view, onView }) {
  const path = g.quadrantTrajectory, domain = quadrantDomain(view.quadrantRange, path), at = domain[1] * 0.93, now = path[path.length - 1];
  const place = { ACCELERATING: [at, at, "end"], SLOWING: [-at, at, "start"], CONTRACTION: [-at, -at, "start"], RECOVERY: [at, -at, "end"] };
  return (
    <>
      <div className="tl-bar" style={{ paddingTop: 0 }}>
        <span className="tl-kvs"><span>Leading <b className="tl-num">{signed(g.latestLeadZQuadrant)}</b></span><span>Coincident <b className="tl-num">{signed(g.latestCoincZQuadrant)}</b></span></span>
        <Segmented label="Zoom" options={[["FULL", "Full"], ["TIGHT", "Tight"], ["AUTO", "Auto"]]} value={view.quadrantRange} onChange={(v) => onView({ quadrantRange: v })} className="tl-bar-end" />
      </div>
      <Scatter label={`Leading against coincident score, now ${QUADRANTS[g.currentQuadrant] || "unknown"}`} height={330} r={5.5}
        points={path.map((p) => ({ x: p.lead_z, y: p.coinc_z, date: iso(p.date).slice(0, 7) }))} path={path.map((p) => ({ x: p.lead_z, y: p.coinc_z }))} now={now && { x: now.lead_z, y: now.coinc_z }}
        xDomain={domain} yDomain={domain} xTitle="Leading, z-score" yTitle="Coincident, z-score" format={(v) => String(+v.toFixed(2))}
        regions={Object.entries(place).map(([id, [x, y, anchor]]) => ({ x, y, anchor, text: QUADRANTS[id], lit: id === g.currentQuadrant }))}
        tip={(p) => [["Leading", signed(p.x)], ["Coincident", signed(p.y)], [QUADRANTS[quadrantOf({ lead_z: p.x, coinc_z: p.y })], ""]]} />
    </>
  );
}

function RegimeScores({ g, view, onView }) {
  const rows = g.regimePanelData, mode = view.modelMode, wei = col(rows, "wei_z"), avg = col(rows, "avg_z"), coinc = mode !== "LEADING", lead = mode !== "COINCIDENT", both = coinc && lead;
  const latestLead = g.leadAvail ? signed(g.latestAvgZ) : "—";
  return (
    <>
      <div className="tl-bar" style={{ paddingTop: 0 }}><Range options={["6M", "1Y", "5Y", "10Y", "MAX"]} value={view.regimeRange} onChange={(v) => onView({ regimeRange: v })} /></div>
      <TimeChart dates={rows.map((r) => isoMonth(r.date))} height={250} label="Scores of the regime model"
        keyItems={[coinc && { name: "Coincident, WEI", value: signed(g.latestWeiZ), tone: "light", lit: true }, lead && { name: "Leading, RecessionAlert average", value: latestLead, tone: both ? "text" : "light", shape: both ? "dots" : "line", lit: !both }]}
        panels={[{ domain: cover([-2.5, 2.5], [coinc ? wei : [], lead ? avg : []]), count: 5, zones: [{ lo: -0.5, hi: 0.5 }], lines: [
          lead && { name: "Leading", values: avg, tone: both ? "text" : "light", dots: both, fish: !both, end: "" }, coinc && { name: "Coincident", values: wei, tone: "light", fish: true, end: "" }].filter(Boolean) }]}
        tip={(i) => ({ rows: [coinc && wei[i] != null && ["Coincident", signed(wei[i]), true], lead && avg[i] != null && ["Leading", signed(avg[i]), !both]] })} />
    </>
  );
}

const Fact = ({ name, from, children }) => <KV label={<>{name}<span className="fact-from">{from}</span></>}>{children}</KV>;
const GROWING = (v) => (v == null ? null : <Lamp kind={v >= 1 ? "on" : "ring"} style={{ marginRight: 8 }} />);

/* ---------- the tab ---------- */
export default function GrowthTab({ data, view, onView, slot, turn }) {
  const g = useMemo(() => deriveGrowth(data, view), [data, view]), cur = data.current, { latestG, regime, hedge, leadAvail } = g;
  const target = quarter(cur.nyTargetQtr), hedgeText = hedge.ratio == null ? "—" : `${hedge.ratio}%`, dated = (rows) => (rows.length ? day(iso(rows[rows.length - 1].date)) : null);
  const coincTo = dated(data.weiZSeries), leadTo = dated(data.avgZSeries), missing = "Drop the xlsx in data/recessionalert/raw/", lead = Number.isFinite(g.latest.lead) && leadAvail ? g.latest.lead : null;
  const title = { COMPOSITE: "Composite score", COINCIDENT: "Coincident score", LEADING: "Leading score" }[view.modelMode], coinc = Number.isFinite(g.latest.coinc) ? g.latest.coinc : 0;
  return (
    <div className="tl-cols tl-first" style={{ "--cols": "minmax(0, 1.5fr) minmax(0, 1fr)" }}>
      <State slot={slot}><Pill kind={hedge.kind}>{say(regime.level)}, {regime.direction.toLowerCase()}</Pill><span>Hedge <b className="tl-num">{hedgeText}</b></span><span>GDPNow <b className="tl-num">{num(latestG.total, 2, "%")}</b></span></State>

      <div className="tl-stack">
        <Section title="US growth" aside={<Segmented ariaLabel="Growth view" options={MODES} value={view.chartMode} onChange={(v) => onView({ chartMode: v })} />}>
          <Stats min={118}>
            <Stat label="Atlanta GDPNow" value={num(latestG.total, 3, "%")} tone={latestG.total > 2 ? "lit" : latestG.total == null || latestG.total < 0.5 ? "dim" : undefined} sub={`${target}, daily`} />
            <Stat label="New York Fed" value={num(cur.nyNowcast, 2, "%")} tone={cur.nyNowcast == null ? "dim" : undefined} sub={g.nyDivergence ? g.nyDivergence.text[0].toUpperCase() + g.nyDivergence.text.slice(1) : `${target}, weekly`} />
            <Stat label="GDPNow, 1M change" value={signed(g.m1Delta)} tone={g.m1Delta >= 0 ? undefined : "dim"} sub="Against about 22 readings ago" />
            <Stat label="WEI" value={num(cur.wei)} sub="Dallas Fed, weekly" />
            <Stat label="World" value={num(cur.unctadWorld, 2, "%")} sub="UNCTAD, monthly" />
          </Stats>
        </Section>
        {view.chartMode === "COINCIDENT" ? <Coincident g={g} view={view} onView={onView} />
          : view.chartMode === "LEADING" ? <Leading g={g} view={view} onView={onView} />
          : view.chartMode === "OECD" ? <OecdGrowthChart turn={turn} />
          : <Nowcast g={g} data={data} view={view} onView={onView} />}
      </div>

      <div className="tl-stack">
        <Section title="Regime model" aside={<Segmented ariaLabel="Regime view" options={MODELS} value={view.modelMode} onChange={(v) => onView({ modelMode: v })} />}
          note={view.modelMode === "QUADRANT"
            ? "Leading is the RecessionAlert average, coincident is WEI, both as 5-year z-scores. The path is the last 12 months, the fish is the latest."
            : <>Z-scores over 5 years. Above +0.5 is <b>high</b>, below −0.5 is <b>low</b>, the lighter band between them is <b>normal</b>.</>}>
          <h3 className="tl-h3" style={{ marginBottom: 8 }}>{view.modelMode === "QUADRANT" ? QUADRANTS[g.currentQuadrant] || "No quadrant" : title}<span className="tl-sub">{[coincTo && `Coincident to ${coincTo}`, leadTo && `leading to ${leadTo}`].filter(Boolean).join(", ")}</span></h3>
          {view.modelMode === "QUADRANT" ? <QuadrantPath g={g} view={view} onView={onView} /> : <RegimeScores g={g} view={view} onView={onView} />}
        </Section>

        <Section title="Regime state" sub={leadAvail ? `Full signal${leadTo ? `, leading data to ${leadTo}` : ""}` : "Partial signal, leading data absent"} note="The level compares this week with 10 years of history, as z-scores. The direction is the change over 8 weeks.">
          <KV label="Level"><Lamp kind={hedge.kind} style={{ marginRight: 8 }} />{say(regime.level)}</KV>
          <KV label="Direction">{say(regime.direction)}</KV>
          <KV label="Hedge" sub={hedge.posture}>{hedgeText}</KV>
        </Section>

        <Section title="Key indicators" sub="Lamp on: growth of 1% or more">
          <Fact name="Atlanta GDPNow" from="Atlanta Fed, daily">{GROWING(latestG.total)}{num(latestG.total, 2, "%")}</Fact>
          <Fact name="New York Fed" from={`Weekly, ${target}`}>{GROWING(cur.nyNowcast)}{num(cur.nyNowcast, 2, "%")}</Fact>
          <Fact name="WEI" from="Dallas Fed, weekly">{num(cur.wei)}</Fact>
          <Fact name="World" from="UNCTAD, added by hand, weekly">{num(cur.unctadWorld, 2, "%")}</Fact>
          <Fact name="WLA" from={leadAvail ? "RecessionAlert, weekly" : missing}>{num(cur.wla)}</Fact>
          <Fact name="Global LEI, 8M ahead" from={leadAvail ? "RecessionAlert, monthly" : missing}>{num(cur.globalLei8m)}</Fact>
        </Section>

        <Section title="Coincident against leading" sub="This week, 10-year z-scores" note={lead == null ? "There is no leading score for this week, so the fish sits at zero on that axis." : "The dashed lines are the thresholds of the level, −0.5 and +0.5."}>
          <Scatter label="Coincident against leading score this week" height={250} points={[{ x: coinc, y: lead ?? 0, date: g.latest.date && iso(g.latest.date) }]} now={{ x: coinc, y: lead ?? 0 }} tip={() => [["Coincident", signed(coinc)], ["Leading", lead == null ? "no score" : signed(lead)]]} xDomain={[-2.5, 2.5]} yDomain={[-2.5, 2.5]} xRules={[-0.5, 0.5]} xTitle="Coincident" yTitle="Leading"
            regions={[[-2.4, 2.1, "Low, accelerating", "start"], [2.4, 2.1, "High, accelerating", "end"], [-2.4, -2.1, "Low, slowing", "start"], [2.4, -2.1, "High, slowing", "end"]].map(([x, y, text, anchor]) => ({ x, y, text, anchor, lit: lead != null && x > 0 === coinc > 0 && y > 0 === lead > 0 }))} />
        </Section>
      </div>
    </div>
  );
}
