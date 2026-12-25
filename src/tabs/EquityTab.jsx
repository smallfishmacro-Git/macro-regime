import { useEffect, useMemo, useState } from "react";
import { day, month } from "../taillight/tokens.js";
import { Failure, Lamp, Loading, Pill, Range, Section, Stat, Stats, ZoomSlider } from "../taillight/ui.jsx";
import { TimeChart, cover, extent } from "../taillight/chart.jsx";
import State from "./State.jsx";

// ========================================================================
// DATA LAYER — fetch + normalize /data/equity_regime.json
// ========================================================================
// Producer (market-dashboard/equity_regime_updater.py) was patched 2026-05-29
// to emit valid JSON (null instead of NaN), so a plain .json() works now.
// Local dev uses public/data/equity_regime.json (fast, gitignored copy).
// Production fetches directly from the market-dashboard repo's raw URL —
// single source of truth, always reflects the daily pipeline output.
const EQUITY_REGIME_URL = import.meta.env.DEV
  ? "/data/equity_regime.json"
  : "https://raw.githubusercontent.com/smallfishmacro-Git/market-dashboard/main/data/datasets/equity_regime.json";

function useEquityRegimeData(turn) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  useEffect(() => {
    let cancelled = false;
    fetch(EQUITY_REGIME_URL, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${EQUITY_REGIME_URL}`);
        return r.json();
      })
      .then((raw) => {
        if (cancelled) return;
        const labelFmt = (d) =>
          d.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
            .replace(/(\w{3}) (\d{2})/, "$1 '$2");
        const series = (raw.series || []).map((d) => {
          const dateObj = new Date(d.date);
          return { ...d, dateObj, label: labelFmt(dateObj) };
        });
        const composite = (raw.composite || []).map((d) => {
          const dateObj = new Date(d.date);
          return { ...d, dateObj, label: labelFmt(dateObj) };
        });
        setState({ loading: false, error: null, data: { ...raw, series, composite } });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({ loading: false, error: err.message, data: null });
      });
    return () => { cancelled = true; };
  }, [turn]);
  return state;
}

// ========================================================================
// CONSTANTS / HELPERS
// ========================================================================
// US NBER-dated recessions, drawn behind the charts of the full series.
const RECESSIONS = [
  { x1: "2007-12-01", x2: "2009-06-30" },  // GFC
  { x1: "2020-02-01", x2: "2020-04-30" },  // COVID
];

// Hero-chart range filter — ms-window anchored to "now" (real wall clock).
const ONE_YEAR_MS  = 365 * 24 * 60 * 60 * 1000;
const FIVE_YEAR_MS = 5 * ONE_YEAR_MS;
const TEN_YEAR_MS  = 10 * ONE_YEAR_MS;

// First and last row that fall into each recession.
function recessionBandsForSeries(series) {
  return RECESSIONS.map(({ x1, x2 }) => {
    const d1 = new Date(x1).getTime();
    const d2 = new Date(x2).getTime();
    return {
      from: series.findIndex((r) => r.dateObj.getTime() >= d1),
      to: series.findLastIndex((r) => r.dateObj.getTime() <= d2),
    };
  }).filter((b) => b.from >= 0 && b.to >= b.from);
}

const NONE = [];

const fmtPct = (v, digits = 2) =>
  v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(digits)}%`;
const fmtUsd = (v, digits = 2) =>
  v == null ? "—" : `$${v.toFixed(digits)}`;
const say = (s) => (s ? s[0] + s.slice(1).toLowerCase() : "—");
const scoreOf = (s) => `${s >= 0 ? "+" : ""}${s}`;

// the lamp of a regime, of a score and of one factor: on = for equities, ring = against, off = neither
const regimeLamp = (regime) =>
  regime === "CONTRACTION" || regime === "WEAKENING" ? "ring" : regime === "IMPROVING" || regime === "EARNINGS EXPANSION" ? "on" : "off";
const factorLamp = (v) => (v === 1 ? "on" : v === -1 ? "ring" : "off");

// ========================================================================
// MAIN
// ========================================================================
export default function EquityTab({ slot, turn }) {
  const { loading, error, data } = useEquityRegimeData(turn);
  const [now] = useState(() => Date.now()); // the ranges count back from today
  const [equityChartRange, setEquityChartRange] = useState("MAX");
  const [zoom, setZoom] = useState(null); // the part of the range that is shown

  // ====================================================================
  // HOOKS — all useMemo calls must run before the early returns below.
  // React identifies hooks by call order; placing useMemo after a
  // conditional return breaks Rules of Hooks once data flips loading→loaded.
  // `series` / `composite` are null-safe locals so each memo body can run
  // on the first render (data still null) and short-circuit on empty input.
  // ====================================================================
  const series = data?.series ?? NONE;
  const composite = data?.composite ?? NONE;

  const forwardEpsRebased = useMemo(() => {
    if (!series.length) return [];
    const latestDate = series[series.length - 1].dateObj;
    const cutoff = new Date(latestDate);
    cutoff.setMonth(cutoff.getMonth() - 24);
    const window = series.filter((r) => r.dateObj >= cutoff);
    if (!window.length) return [];
    const findFirst = (key) => {
      for (const r of window) if (r[key] != null) return r[key];
      return null;
    };
    const base = {
      eps_cy:  findFirst("eps_cy"),
      eps_ny:  findFirst("eps_ny"),
      eps_q:   findFirst("eps_q"),
      eps_ttm: findFirst("eps_ttm"),
    };
    return window.map((r) => ({
      ...r,
      r_cy:  base.eps_cy  != null && r.eps_cy  != null ? (r.eps_cy  / base.eps_cy)  * 100 : null,
      r_ny:  base.eps_ny  != null && r.eps_ny  != null ? (r.eps_ny  / base.eps_ny)  * 100 : null,
      r_q:   base.eps_q   != null && r.eps_q   != null ? (r.eps_q   / base.eps_q)   * 100 : null,
      r_ttm: base.eps_ttm != null && r.eps_ttm != null ? (r.eps_ttm / base.eps_ttm) * 100 : null,
    }));
  }, [series]);

  // Hero-chart range-filtered slice. Anchors to today's wall clock so "5Y"
  // means "5 years back from now"; as new weekly rows append the window slides.
  const heroData = useMemo(() => {
    if (!series.length) return [];
    const cutoff = {
      "1Y":  now - ONE_YEAR_MS,
      "5Y":  now - FIVE_YEAR_MS,
      "10Y": now - TEN_YEAR_MS,
      "MAX": 0,
    }[equityChartRange];
    return series.filter((d) => d.dateObj.getTime() >= cutoff);
  }, [series, equityChartRange, now]);

  const scoreHistory = useMemo(() => {
    if (!composite.length) return [];
    const months = new Map();
    for (const r of composite) {
      const k = `${r.dateObj.getFullYear()}-${String(r.dateObj.getMonth() + 1).padStart(2, "0")}`;
      const prev = months.get(k);
      if (!prev || r.dateObj > prev.dateObj) months.set(k, r);
    }
    return Array.from(months.values()).sort((a, b) => a.dateObj - b.dateObj).slice(-24);
  }, [composite]);

  const recessionBands = useMemo(() => recessionBandsForSeries(series), [series]);

  if (loading) return <Loading>Fetching the earnings file</Loading>;
  if (error || !data) return <Failure title="The earnings file did not load" onRetry={() => window.location.reload()}>{error}</Failure>;

  const latest = data.latest || {};
  const breadthVsMedian = latest.rev_breadth != null && latest.rev_breadth_median_lt != null
    ? latest.rev_breadth - latest.rev_breadth_median_lt
    : null;
  const lastRebased = forwardEpsRebased[forwardEpsRebased.length - 1] || {};
  const qChg3m = (() => {
    if (series.length < 14 || latest.eps_q_yoy == null) return null;
    for (let i = series.length - 14; i >= 0; i--) {
      const v = series[i].eps_q_yoy;
      if (v != null) return latest.eps_q_yoy - v;
    }
    return null;
  })();

  const factorDefs = [
    { key: "growth",    name: "Growth",    desc: "Blended CY growth, YoY, above 0" },
    { key: "breadth",   name: "Breadth",   desc: `Above the 52-week median, ${latest.rev_breadth_baseline_52w != null ? latest.rev_breadth_baseline_52w.toFixed(1) : "—"}` },
    { key: "accel",     name: "Acceleration", desc: "Breadth rising over 4 weeks" },
    { key: "quarterly", name: "Quarterly", desc: "Quarterly EPS, YoY, above 0" },
  ];

  /* what the big chart shows: the range, and the part of it between the two handles */
  const fits = zoom && zoom.of === heroData, a = fits ? zoom.a : 0, b = fits ? zoom.b : heroData.length - 1;
  const hero = heroData.slice(a, b + 1), growth = hero.map((r) => r.eps_cny_yoy ?? null), breadth = hero.map((r) => r.rev_breadth ?? null);
  const quarterly = series.map((r) => r.eps_q_yoy ?? null), scores = scoreHistory.map((r) => r.score ?? 0);
  const LINES = [["r_ttm", "Trailing 12M", "g3"], ["r_q", "Quarter", "g2"], ["r_ny", "Next year", "text"], ["r_cy", "This year", "light"]];
  const change = (v) => (v != null ? `${(v - 100).toFixed(1)}%` : "—");

  return (
    <div className="tl-stack tl-first">
      <State slot={slot}><Pill kind={regimeLamp(latest.regime)}>{say(latest.regime)}</Pill><span>Score <b className="tl-num">{scoreOf(latest.score)} / 4</b></span><span>As of {day(latest.asof)}</span></State>

      <Section title="Earnings regime" sub="S&P 500 earnings per share, estimates and what analysts do with them">
        <Stats min={132}>
          <Stat label="CY1 EPS" value={fmtUsd(latest.eps_cny)} sub={`${fmtPct(latest.eps_cny_yoy)} YoY`} tone={latest.eps_cny_yoy == null || latest.eps_cny_yoy > 0 ? undefined : "dim"} />
          <Stat label="CY2 EPS" value={fmtUsd(latest.eps_ny)} sub="Next calendar year, blended" />
          <Stat label="Quarterly EPS" value={fmtUsd(latest.eps_q)} sub={`${fmtPct(latest.eps_q_yoy)} YoY`} tone={latest.eps_q_yoy == null || latest.eps_q_yoy > 0 ? undefined : "dim"} />
          <Stat label="Revisions breadth" value={latest.rev_breadth != null ? latest.rev_breadth.toFixed(1) : "—"} tone={latest.rev_breadth != null && latest.rev_breadth_baseline_52w != null && latest.rev_breadth < latest.rev_breadth_baseline_52w ? "dim" : undefined}
            sub={breadthVsMedian != null ? `${breadthVsMedian > 0 ? "+" : ""}${breadthVsMedian.toFixed(1)} points vs median` : "—"} />
          <Stat label="TTM EPS" value={fmtUsd(latest.eps_ttm)} sub="Trailing 12 months" />
          <Stat label="Regime score" value={`${scoreOf(latest.score)} / 4`} tone={latest.score >= 2 ? "lit" : latest.score >= 0 ? undefined : "dim"} sub="Composite of 4 factors" />
        </Stats>
      </Section>

      <Section title="Earnings growth against revisions breadth" sub={heroData.length ? `Weekly, from ${heroData[0].dateObj.getFullYear()} to today` : "Weekly"}
        aside={<Range options={["1Y", "5Y", "10Y", "MAX"]} value={equityChartRange} onChange={setEquityChartRange} />}>
        <TimeChart dates={hero.map((r) => r.date)} height={330} label="Earnings growth against revisions breadth" bands={recessionBandsForSeries(hero)}
          keyItems={[{ name: "Blended CY EPS, YoY", value: fmtPct(latest.eps_cny_yoy), tone: "light", lit: true }, { name: "Revisions breadth, right scale", value: latest.rev_breadth != null ? latest.rev_breadth.toFixed(1) : "—", tone: "text" }, { name: "NBER recession", shape: "band" }]}
          panels={[{ domain: cover([-50, 50], [growth]), ticks: [-50, -25, 0, 25, 50], format: (v) => `${v}%`, right: { domain: cover([10, 70], [breadth]), ticks: [10, 25, 40, 55, 70], format: String }, lines: [
            { name: "Revisions breadth", values: breadth, tone: "text", right: true, gaps: true, width: 1.2, end: "" }, { name: "Blended CY EPS, YoY", values: growth, tone: "light", fish: true, gaps: true, end: "" }] }]}
          tip={(i) => ({ rows: [["Blended CY EPS, YoY", growth[i] == null ? "—" : fmtPct(growth[i], 1), true], ["Revisions breadth", breadth[i] == null ? "—" : breadth[i].toFixed(1)]] })} />
        <ZoomSlider totalCount={heroData.length} zoomStart={a} zoomEnd={b} onChange={(x, y) => setZoom({ of: heroData, a: x, b: y })} dates={heroData.map((r) => r.date)} />
      </Section>

      <div className="tl-cols" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1fr)" }}>
        <Section title="Quarterly EPS" sub="Change on the year" note={<>Now <b>{fmtPct(latest.eps_q_yoy)}</b>{qChg3m != null && <>, <b>{qChg3m >= 0 ? "+" : ""}{qChg3m.toFixed(2)} points</b> over 3 months</>}.</>}>
          <TimeChart dates={series.map((r) => r.date)} height={210} label="Quarterly EPS, change on the year" bands={recessionBands}
            panels={[{ domain: cover([-80, 80], [quarterly]), ticks: [-80, -40, 0, 40, 80], format: (v) => `${v}%`, lines: [{ name: "Quarterly EPS", values: quarterly, tone: "light", fish: true, gaps: true, end: latest.eps_q_yoy == null ? "" : fmtPct(latest.eps_q_yoy, 1) }] }]}
            tip={(i) => ({ rows: [["Quarterly EPS, YoY", quarterly[i] == null ? "—" : fmtPct(quarterly[i]), true]] })} />
        </Section>

        <Section title="EPS estimates, rebased" sub="Last 24 months, start at 100">
          <TimeChart dates={forwardEpsRebased.map((r) => r.date)} height={240} label="EPS estimates, rebased to 100"
            panels={[{ domain: extent(LINES.map(([k]) => forwardEpsRebased.map((r) => r[k])), 0.06), count: 4, format: String, rules: [{ y: 100 }], lines: LINES.map(([k, name, tone]) => ({ name, values: forwardEpsRebased.map((r) => r[k]), tone, fish: tone === "light", dots: k === "r_ttm", end: change(lastRebased[k]) })) }]}
            tip={(i) => ({ rows: [...LINES].reverse().map(([k, name, tone]) => [name, forwardEpsRebased[i][k] == null ? "—" : forwardEpsRebased[i][k].toFixed(1), tone === "light"]) })} />
        </Section>
      </div>

      <Section title="Regime score" sub="4 factors, each worth one point for or against">
        <div className="tl-cols" style={{ "--cols": "minmax(0, 1fr) minmax(0, 1fr)" }}>
          <Stats min={124} bare>
            {factorDefs.map((f) => {
              const v = latest.components?.[f.key] ?? 0;
              return <Stat key={f.key} label={f.name} value={<span className="factor"><Lamp kind={factorLamp(v)} />{v > 0 ? "+1" : v < 0 ? "-1" : "0"}</span>} tone={v < 0 ? "dim" : undefined} sub={f.desc} />;
            })}
          </Stats>
          <div>
            <h3 className="tl-h3" style={{ marginBottom: 6 }}>The last 24 months<span className="tl-sub">Score at the end of each</span></h3>
            <TimeChart dates={scoreHistory.map((r) => r.date.slice(0, 7))} height={170} label="Regime score at the end of each month"
              panels={[{ domain: [-4.4, 4.4], ticks: [-4, -2, 0, 2, 4], format: (v) => (v > 0 ? `+${v}` : String(v)), bars: [{ values: scores, fill: 0.7, tone: (v, i) => (i === scores.length - 1 ? "light" : v > 0 ? "g2" : "g3") }], marks: scores.map((v, i) => ({ v, i })).filter((s) => s.v === 0).map((s) => ({ i: s.i, y: 0, kind: s.i === scores.length - 1 ? "on" : "dot", r: 3.4 })) }]}
              tip={(i) => ({ head: month(scoreHistory[i].date), rows: [["Score", scoreOf(scores[i]), i === scores.length - 1]] })} />
          </div>
        </div>
      </Section>
    </div>
  );
}
