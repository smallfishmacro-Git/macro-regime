// OECD G20 composite leading indicator, the OECD view of Growth. It reads its own file, written by oecd_cli.py.
// Upper panel: the G20 CLI. Lower panel: how many members rise, on the month and on the year (0 to 100%, half of them dashed).
import { useEffect, useMemo, useState } from "react";
import { day, month } from "../taillight/tokens.js";
import { Empty, Loading, Range, Section } from "../taillight/ui.jsx";
import { TimeChart } from "../taillight/chart.jsx";

const OECD_DATA_URL =
  "https://raw.githubusercontent.com/smallfishmacro-Git/macro-regime/main/data/oecd.json";

const RANGE_DAYS = { "10Y": 3650, "25Y": 9131, MAX: Infinity };
const NONE = [];

export default function OecdGrowthChart() {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [range, setRange] = useState("MAX");

  useEffect(() => {
    let alive = true;
    fetch(OECD_DATA_URL, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j) => alive && setState({ loading: false, error: null, data: j }))
      .catch(
        (e) =>
          alive &&
          setState({ loading: false, error: String(e.message || e), data: null })
      );
    return () => {
      alive = false;
    };
  }, []);

  const { loading, error, data } = state;
  const series = data?.series || NONE;

  // ---- range filter ----
  const chartData = useMemo(() => {
    if (!series.length) return [];
    const days = RANGE_DAYS[range] ?? Infinity;
    if (days === Infinity) return series;
    const cutoff = series[series.length - 1].t - days * 86400000;
    return series.filter((r) => r.t >= cutoff);
  }, [series, range]);

  // ---- CLI domain: zoomed to what is shown, with padding ----
  const cliDomain = useMemo(() => {
    let lo = Infinity,
      hi = -Infinity;
    for (const r of chartData)
      if (r.cli != null) {
        lo = Math.min(lo, r.cli);
        hi = Math.max(hi, r.cli);
      }
    if (!isFinite(lo)) return [90, 104];
    const pad = Math.max(0.5, (hi - lo) * 0.08);
    return [Math.floor(lo - pad), Math.ceil(hi + pad)];
  }, [chartData]);

  // ---- recessions as first and last row shown ----
  const recessions = useMemo(
    () => (data?.recessions || []).map(([a, b]) => {
      const x0 = Date.parse(a), x1 = Date.parse(b), from = chartData.findIndex((r) => r.t >= x0);
      return { from, to: chartData.findLastIndex((r) => r.t <= x1) };
    }).filter((r) => r.from >= 0 && r.to >= r.from),
    [data, chartData]
  );

  if (loading) return <Section title="OECD G20 leading indicator"><Loading>Fetching the OECD file</Loading></Section>;
  if (error || !series.length)
    return <Section title="OECD G20 leading indicator"><Empty title="The OECD file is not there yet">Run <b>python oecd_cli.py</b>, or start the daily-ingest workflow.</Empty></Section>;

  const last = series[series.length - 1], pct = (v) => (v == null ? "—" : `${v.toFixed(1)}%`), dates = chartData.map((r) => new Date(r.t).toISOString().slice(0, 10)), of = (k) => chartData.map((r) => r[k] ?? null);
  return (
    <Section title="OECD G20 leading indicator" sub="Composite, amplitude adjusted, and its breadth" aside={<Range options={["10Y", "25Y", "MAX"]} value={range} onChange={setRange} />}
      note={`OECD SDMX, ${data.n_countries} members, monthly, as of ${day(data.as_of)}. Breadth is the share of members whose indicator rises. Behind the chart: NBER recessions.`}>
      <TimeChart dates={dates} height={640} label="OECD G20 leading indicator and its breadth" bands={recessions}
        panels={[
          { title: "G20 CLI", share: 1.5, domain: cliDomain, count: 5, format: (v) => String(v), lines: [{ name: "G20 CLI", values: of("cli"), tone: "light", fish: true, end: last.cli != null ? last.cli.toFixed(2) : "—" }] },
          { title: "Members rising", domain: [0, 100], ticks: [0, 25, 50, 75, 100], format: (v) => `${v}%`, rules: [{ y: 50 }], lines: [{ name: "On the month", values: of("mom"), tone: "g3", width: 1.2, end: pct(last.mom) }, { name: "On the year", values: of("yoy"), tone: "text", end: pct(last.yoy) }] },
        ]}
        tip={(i) => ({ head: month(dates[i]), rows: [["G20 CLI", chartData[i].cli == null ? "—" : chartData[i].cli.toFixed(2), true], ["Rising on the month", pct(chartData[i].mom)], ["Rising on the year", pct(chartData[i].yoy)]] })} />
    </Section>
  );
}
