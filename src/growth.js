// The growth data: how it is read, and what the charts are made from. No looks in this file.
import { useEffect, useState } from "react";

// lamp of the hedge: on = little hedge needed, armed = building, ring = against
export const HEDGE_MAP = {
  LOW_SLOWING:         { ratio: 70, posture: "Long puts, VIX calls, delta-hedged", kind: "ring" },
  LOW_ACCELERATING:    { ratio: 25, posture: "Roll off puts, beta back on",        kind: "armed" },
  NORMAL_SLOWING:      { ratio: 45, posture: "Building put position",              kind: "armed" },
  NORMAL_ACCELERATING: { ratio: 20, posture: "Light hedge",                        kind: "on" },
  HIGH_SLOWING:        { ratio: 40, posture: "Initiating puts (cheap entry)",      kind: "armed" },
  HIGH_ACCELERATING:   { ratio: 10, posture: "Minimal hedge, sell vol",            kind: "on" },
};

// ======================================================================
// DATA LAYER — fetches /data/growth.json and normalizes it to the shape
// the charts and tables expect.
//
// Wire format (backend) → in-memory shape (frontend):
//   - date strings ("2026-04-21")  → JS Date instances
//   - missing 'label' field        → derived via toLocaleDateString
//   - {coinc_z, lead_z}            → {coinc, lead, composite}
//   - null leading-block fields    → wrapped with .available flag so render
//                                     code branches on availability, not nulls
// ======================================================================
export function normalizeGrowthPayload(raw) {
  const fmtDay  = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  // "Mar '21" — apostrophe disambiguates from "Mar 21" (day form).
  const fmtWeek = (d) => {
    const s = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    // toLocaleDateString returns "Mar 21" or "Mar 21" — we want "Mar '21"
    return s.replace(/(\w{3}) (\d{2})/, "$1 '$2");
  };

  // Note: label is computed at chart render time based on the active
  // chartRange (see src/App.jsx body). We keep `label` here for backwards
  // compatibility with the recent-contributions table, which uses the
  // short "Sep 1" form regardless of chart range.
  const gdpNow = (raw.gdpnow_components || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      label: fmtDay(d),  // short form — used by recent-contributions table
      total: r.total,
      pceGoods:    r.pceGoods,
      pceServices: r.pceServices,
      fixedInv:    r.fixedInv,
      govt:        r.govt,
      netExports:  r.netExports,
      inventories: r.inventories,
    };
  });

  const compZ = (raw.composite_z || []).map((r) => {
    const d = new Date(r.date);
    const c = r.coinc_z;
    const l = r.lead_z;
    return {
      date: d,
      label: fmtWeek(d),
      coinc: c,
      lead:  l,
      composite: (c != null && l != null) ? (c + l) / 2 : (c ?? l ?? null),
    };
  });

  // NY Fed Staff Nowcast — weekly cadence (Fridays), 2023-04 onward.
  // We render this as a step-after line on the same chart as Atlanta's
  // headline. Drop rows missing ny_nowcast; ny_backcast/ny_next_q are
  // captured in JSON for future use but unused in v1 render.
  const nyFed = (raw.ny_fed_nowcast || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      ny: r.ny_nowcast,
      ny_target: r.target_quarter,
    };
  }).filter((r) => r.ny != null);

  // Dallas Fed-style WEI vs GDP YoY data for the LEADING tab chart.
  // wei_series: weekly observations of WEI + 13wk MA.
  // gdp_yoy_series: quarterly observations of Real GDP YoY %.
  const weiSeries = (raw.wei_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      wei: r.wei,
      wei_ma13: r.wei_ma13,
    };
  });
  const gdpYoySeries = (raw.gdp_yoy_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      gdp_yoy: r.gdp_yoy,
    };
  }).filter((r) => r.gdp_yoy != null);
  const spxYoySeries = (raw.spx_yoy_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      spx_yoy: r.spx_yoy,
    };
  }).filter((r) => r.spx_yoy != null);
  const spxYoyFcstSeries = (raw.spx_yoy_forecast_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      spx_yoy_fcst: r.spx_yoy_fcst,
    };
  }).filter((r) => r.spx_yoy_fcst != null);

  // RecessionAlert leading composite — monthly cadence: USMLEI, %G20, %CBANK.
  const raLeadingSeries = (raw.ra_leading_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      usmlei: r.usmlei,
      pct_g20_rising: r.pct_g20_rising,
      cb_net_cutters: r.cb_net_cutters,
    };
  });
  // RecessionAlert weekly AVG — weekly cadence, higher-resolution overlay.
  const raWeeklyAvgSeries = (raw.ra_weekly_avg_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      avg: r.avg,
    };
  }).filter((r) => r.avg != null);

  // WEI z-score (5Y rolling) — for REGIME MODEL panel COINCIDENT pill.
  const weiZSeries = (raw.wei_z_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      wei_z: r.wei_z,
    };
  }).filter((r) => r.wei_z != null);
  // RA weekly AVG z-score (5Y rolling) — for REGIME MODEL panel LEADING pill.
  const avgZSeries = (raw.avg_z_series || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      avg_z: r.avg_z,
    };
  }).filter((r) => r.avg_z != null);

  // QUADRANT panel trajectory — 12 most recent monthly observations of
  // (lead_z = USMLEI z, coinc_z = GDP YoY z). Hybrid sourcing: regime
  // panel uses high-frequency WEI/AVG; quadrant uses slower-moving
  // USMLEI/GDP for trajectory stability.
  const quadrantTrajectory = (raw.quadrant_trajectory || []).map((r) => {
    const d = new Date(r.date);
    return {
      date: d,
      lead_z: r.lead_z,
      coinc_z: r.coinc_z,
    };
  }).filter((r) => r.lead_z != null && r.coinc_z != null);

  const sigAv = (raw.meta && raw.meta.signal_availability) || { coincident: true, leading: true };
  const cur = raw.current || {};
  const reg = cur.regime || { level: "NORMAL", direction: "UNKNOWN" };

  return {
    meta: raw.meta || {},
    signalAvailability: { coincident: !!sigAv.coincident, leading: !!sigAv.leading },
    current: {
      regime:        reg,
      hedgeRatio:    cur.hedge_ratio,        // may be null when leading absent
      hedgePosture:  cur.hedge_posture,
      gdpnow:        cur.gdpnow,
      nyNowcast:     cur.ny_nowcast,         // NY Fed current-quarter nowcast
      nyTargetQtr:   cur.ny_target_qtr,      // string e.g. "2026:Q2"
      wei:           cur.wei,
      unctadWorld:   cur.unctad_world,
      wla:           cur.wla,                // null when RA absent
      globalLei8m:   cur.global_lei_8m,      // null when RA absent
      coincZ:        cur.coinc_z,
      leadZ:         cur.lead_z,             // 0.0 default when leading absent — guard via signalAvailability.leading
      weiZ:          cur.wei_z,              // 5Y rolling z of WEI — REGIME MODEL COINCIDENT pill
      avgZ:          cur.avg_z,              // 5Y rolling z of RA weekly AVG — REGIME MODEL LEADING pill
      leadZQuadrant:  cur.lead_z_quadrant,   // USMLEI z — QUADRANT panel X axis
      coincZQuadrant: cur.coinc_z_quadrant,  // GDP YoY z — QUADRANT panel Y axis
      quadrant:       cur.quadrant,          // "ACCELERATING" / "SLOWING" / "CONTRACTION" / "RECOVERY" / null
    },
    gdpNow,
    compZ,
    nyFed,
    weiSeries,
    gdpYoySeries,
    spxYoySeries,
    spxYoyFcstSeries,
    raLeadingSeries,
    raWeeklyAvgSeries,
    weiZSeries,
    avgZSeries,
    quadrantTrajectory,
  };
}

/** turn: a number that goes up by one to read the file again. The old figures stay until the new ones are there. */
export function useGrowthData(turn) {
  const [state, setState] = useState({ loading: true, error: null, data: null, turn: 0 });
  useEffect(() => {
    let cancelled = false;
    fetch("/data/growth.json", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} fetching /data/growth.json`);
        return r.json();
      })
      .then((raw) => {
        if (cancelled) return;
        setState({ loading: false, error: null, data: normalizeGrowthPayload(raw), turn });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({ loading: false, error: err.message, data: null, turn });
      });
    return () => { cancelled = true; };
  }, [turn]);
  return { ...state, refreshing: state.turn !== turn };
}

// ======================================================================
// EVERYTHING THE GROWTH TAB SHOWS, for the chosen ranges
// ======================================================================
export function deriveGrowth(data, { chartRange, leadingRange, leadingTabRange, regimeRange }) {
  // Normalized data — see normalizeGrowthPayload() for shape.
  const gdpNow = data.gdpNow;
  const compZ  = data.compZ;
  const nyFed  = data.nyFed || [];
  const weiSeries = data.weiSeries || [];
  const gdpYoySeries = data.gdpYoySeries || [];
  const spxYoySeries = data.spxYoySeries || [];
  const spxYoyFcstSeries = data.spxYoyFcstSeries || [];
  const raLeadingSeries = data.raLeadingSeries || [];
  const raWeeklyAvgSeries = data.raWeeklyAvgSeries || [];
  const weiZSeries = data.weiZSeries || [];
  const avgZSeries = data.avgZSeries || [];
  const quadrantTrajectory = data.quadrantTrajectory || [];
  const currentQuadrant = data.current.quadrant || null;
  const latestLeadZQuadrant = data.current.leadZQuadrant ?? null;
  const latestCoincZQuadrant = data.current.coincZQuadrant ?? null;
  const latestG = gdpNow[gdpNow.length - 1] || {};

  // Divergence indicator: NY Fed vs Atlanta on the current quarter.
  // Tone and text vary with the size of the gap — caller uses these for the
  // text under the NY figure.
  const nyDivergence = (() => {
    const atl = data.current.gdpnow;
    const ny = data.current.nyNowcast;
    if (atl == null || ny == null) return null;
    const spread = ny - atl;
    const abs = Math.abs(spread);
    let tone, text;
    if (abs > 1.0) {
      tone = "diverge";
      text = `${spread >= 0 ? "+" : ""}${spread.toFixed(2)} points vs Atlanta`;
    } else if (abs <= 0.5) {
      tone = "aligned";
      text = "in line with Atlanta";
    } else {
      tone = "neutral";
      text = `${spread >= 0 ? "+" : ""}${spread.toFixed(2)} points vs Atlanta`;
    }
    return { spread, tone, text };
  })();
  const prevG   = gdpNow[Math.max(0, gdpNow.length - 22)] || latestG;
  const m1Delta = (latestG.total != null && prevG.total != null)
    ? +(latestG.total - prevG.total).toFixed(2)
    : 0;
  const tableRows = gdpNow.slice(-8).reverse();

  // ----- Chart range filtering -----
  // Map RANGE selection to a number of days back from the latest date.
  // MAX = full history. We slice gdpNow rather than filtering by a date
  // threshold so the visual is always anchored to "the latest date in
  // the dataset minus N days" — robust to data refreshes.
  const RANGE_DAYS = { "6M": 183, "1Y": 365, "2Y": 730, "MAX": Infinity };
  const rangeDays = RANGE_DAYS[chartRange] ?? 365;
  const gdpNowFiltered = (() => {
    if (!gdpNow.length) return [];
    const longLabel = chartRange === "2Y" || chartRange === "MAX";
    const labelFmt = longLabel
      ? (d) => d.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      : (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    let slice;
    if (rangeDays === Infinity) {
      slice = gdpNow;
    } else {
      const latestDate = gdpNow[gdpNow.length - 1].date;
      const cutoff = new Date(latestDate.getTime() - rangeDays * 86400000);
      slice = gdpNow.filter((d) => d.date >= cutoff);
    }

    // Build a Map of NY Fed values keyed by ISO date for O(1) lookup.
    const nyByDate = new Map();
    for (const r of nyFed) {
      const k = r.date.toISOString().slice(0, 10);
      nyByDate.set(k, r.ny);
    }

    // Determine NY's last actual release date — used for the
    // solid-vs-dotted handoff. Beyond this date, the New York line is
    // forward-filled (dotted) rather than reflecting actual NY observations.
    const nyLastDate = nyFed.length > 0
      ? nyFed.reduce((max, r) => (r.date > max ? r.date : max), nyFed[0].date)
      : null;
    const nyLastValue = nyLastDate
      ? nyByDate.get(nyLastDate.toISOString().slice(0, 10))
      : null;

    // Atlanta-driven join: each Atlanta row gets:
    //   ny       — original combined field (kept for backward compat / legend)
    //   nyReal   — actual NY observation if this date has one, else null
    //   nyFilled — last-known NY value held flat at-or-after nyLastDate, else null
    // The two split fields are separate lines in the chart, so actual data
    // is solid and the forward-fill is dotted.
    const atlSliceDates = new Set(slice.map((d) => d.date.toISOString().slice(0, 10)));
    const merged = slice.map((d) => {
      const k = d.date.toISOString().slice(0, 10);
      const actualNy = nyByDate.has(k) ? nyByDate.get(k) : null;

      const nyReal = actualNy;

      const nyFilled = (nyLastDate && d.date >= nyLastDate)
        ? nyLastValue
        : null;

      return {
        ...d,
        label: labelFmt(d.date),
        ny: actualNy,
        nyReal,
        nyFilled,
      };
    });

    // Pad with NY-only rows for any NY release date in the visible range
    // that has no matching Atlanta date. Each NY-only row forward-fills
    // total + components from the prior Atlanta business day (see below),
    // so Atlanta's line and bars remain continuous.
    const cutoffStart = rangeDays === Infinity
      ? new Date(0)
      : new Date(slice[0].date.getTime());

    // Build NY-only rows. For each NY Friday with no matching Atlanta
    // date, find the most recent Atlanta row with a date strictly less
    // than the NY date, and inherit its total + component values. This
    // keeps the bars continuous and the line unbroken.
    // The forward-fill is honest: we're saying "Atlanta hadn't published
    // a new value yet, so the visible bar represents the latest known
    // estimate" — same convention Bloomberg uses for daily charts with
    // missing trading days.
    const nyOnlyRows = nyFed
      .filter((r) => r.date >= cutoffStart && !atlSliceDates.has(r.date.toISOString().slice(0, 10)))
      .map((r) => {
        // Find the most recent Atlanta row strictly before this NY date.
        // slice is sorted by date, so we walk backwards from the end.
        let priorAtl = null;
        for (let i = slice.length - 1; i >= 0; i--) {
          if (slice[i].date < r.date) {
            priorAtl = slice[i];
            break;
          }
        }
        // Fallback: if no prior Atlanta row in slice (NY date is before
        // any Atlanta in the visible range), use the first Atlanta row
        // in the full series instead. Edge case for very early-range NY.
        if (!priorAtl && gdpNow.length > 0) {
          priorAtl = gdpNow[0];
        }
        return {
          date: r.date,
          label: labelFmt(r.date),
          total: priorAtl ? priorAtl.total : null,
          pceGoods: priorAtl ? priorAtl.pceGoods : null,
          pceServices: priorAtl ? priorAtl.pceServices : null,
          fixedInv: priorAtl ? priorAtl.fixedInv : null,
          govt: priorAtl ? priorAtl.govt : null,
          netExports: priorAtl ? priorAtl.netExports : null,
          inventories: priorAtl ? priorAtl.inventories : null,
          ny: r.ny,
          nyReal: r.ny,
          nyFilled: null,
        };
      });

    return [...merged, ...nyOnlyRows].sort((a, b) => a.date - b.date);
  })();

  // ----- Current-quarter boundary -----
  // Marks the first data point of the calendar quarter the latest reading
  // belongs to (e.g. latest=2026-04-21 → boundary at first row >= 2026-04-01).
  // Pre-Step 6d we used "first row with non-null pceGoods" as a proxy, but
  // ContribArchives now fills components for the full history, so that proxy
  // resolves to the leftmost visible point on every range.
  const currentQtrStart = (() => {
    if (!gdpNowFiltered.length) return null;
    const latest = gdpNowFiltered[gdpNowFiltered.length - 1].date;
    const qStartMonth = Math.floor(latest.getMonth() / 3) * 3;  // 0,3,6,9
    const qStart = new Date(latest.getFullYear(), qStartMonth, 1);
    const firstInQtr = gdpNowFiltered.find((d) => d.date >= qStart);
    return firstInQtr ? gdpNowFiltered.indexOf(firstInQtr) : null;
  })();

  // Composite z's: last weekly observation, plus 8w-ago lead for direction context.
  // Backend already classifies regime (and emits "UNKNOWN" when leading absent),
  // so we don't re-derive — just read from data.current.
  const latest = compZ[compZ.length - 1] || { coinc: 0, lead: 0 };
  const regime = data.current.regime;                 // {level, direction}
  const regimeKey = `${regime.level}_${regime.direction}`;
  const hedge = HEDGE_MAP[regimeKey] || { ratio: data.current.hedgeRatio, posture: data.current.hedgePosture, kind: "armed" };

  // Convenience for degraded-state rendering.
  const leadAvail = data.signalAvailability.leading;

  // ---- LEADING chart data preparation ----
  // Merge WEI (weekly) + GDP YoY (quarterly) onto a single time-sorted
  // array. Each row carries date + (wei | wei_ma13 | gdp_yoy), with
  // nulls where a series doesn't have a value at that date. The lines
  // are drawn across those gaps.
  const LEADING_RANGE_DAYS = { "1Y": 365, "5Y": 1825, "MAX": Infinity };
  const leadingRangeDays = LEADING_RANGE_DAYS[leadingRange] ?? 1825;

  const leadingChartData = (() => {
    if (!weiSeries.length && !gdpYoySeries.length) return [];

    // Range filter — anchor to "today" (latest date in either series)
    const latestWei = weiSeries.length ? weiSeries[weiSeries.length - 1].date : null;
    const latestGdp = gdpYoySeries.length ? gdpYoySeries[gdpYoySeries.length - 1].date : null;
    const latestDate = (latestWei && latestGdp)
      ? (latestWei > latestGdp ? latestWei : latestGdp)
      : (latestWei || latestGdp);

    const WEI_START = new Date("2008-01-01"); // WEI history starts Jan 2008 — clip everything before
    const cutoff = leadingRangeDays === Infinity
      ? WEI_START
      : new Date(Math.max(latestDate.getTime() - leadingRangeDays * 86400000, WEI_START.getTime()));

    const weiInRange = weiSeries.filter((r) => r.date >= cutoff);
    const gdpInRange = gdpYoySeries.filter((r) => r.date >= cutoff);

    // Range-aware date labels — short for 1Y, longer for 5Y/MAX
    const longLabel = leadingRange === "5Y" || leadingRange === "MAX";
    const labelFmt = longLabel
      ? (d) => d.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      : (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    // Build a Map keyed by ISO date for union-merge
    const merged = new Map();
    for (const r of weiInRange) {
      const k = r.date.toISOString().slice(0, 10);
      merged.set(k, { date: r.date, label: labelFmt(r.date), wei: r.wei, wei_ma13: r.wei_ma13, gdp_yoy: null });
    }
    for (const r of gdpInRange) {
      const k = r.date.toISOString().slice(0, 10);
      const existing = merged.get(k);
      if (existing) {
        existing.gdp_yoy = r.gdp_yoy;
      } else {
        merged.set(k, { date: r.date, label: labelFmt(r.date), wei: null, wei_ma13: null, gdp_yoy: r.gdp_yoy });
      }
    }

    // Sort by date
    const sortedData = Array.from(merged.values()).sort((a, b) => a.date - b.date);

    // Extend the most recent GDP YoY value forward by one quarter (~3 months).
    // A quarterly print applies until the next one is released, so the stepAfter
    // bar should reach exactly one quarter past the latest point — not the current
    // calendar quarter-end, which can span two quarters for a stale print.
    const lastGdp = gdpYoySeries.length ? gdpYoySeries[gdpYoySeries.length - 1] : null;
    if (lastGdp && lastGdp.gdp_yoy != null) {
      // UTC math to stay consistent with how dates are parsed/keyed elsewhere.
      const extendTo = new Date(lastGdp.date);
      extendTo.setUTCMonth(extendTo.getUTCMonth() + 3);
      const extendKey = extendTo.toISOString().slice(0, 10);
      const existing = merged.get(extendKey);
      if (existing) {
        // A charted row already lands on that date — carry the GDP value onto it.
        if (existing.gdp_yoy == null) existing.gdp_yoy = lastGdp.gdp_yoy;
      } else {
        // +3 months can fall before the latest (weekly WEI) date, so insert then re-sort.
        sortedData.push({
          date: extendTo,
          label: labelFmt(extendTo),
          wei: null,
          wei_ma13: null,
          gdp_yoy: lastGdp.gdp_yoy,
        });
        sortedData.sort((a, b) => a.date - b.date);
      }
    }

    return sortedData;
  })();

  // Compute y-axis domain for LEADING chart with padding
  const leadingYDomain = (() => {
    if (!leadingChartData.length) return [-2, 5];
    let yMin = Infinity, yMax = -Infinity;
    for (const r of leadingChartData) {
      for (const v of [r.wei, r.wei_ma13, r.gdp_yoy]) {
        if (v != null) {
          if (v < yMin) yMin = v;
          if (v > yMax) yMax = v;
        }
      }
    }
    if (yMin === Infinity) return [-2, 5];
    const pad = Math.max(0.5, (yMax - yMin) * 0.1);
    return [Math.floor((yMin - pad) * 2) / 2, Math.ceil((yMax + pad) * 2) / 2];
  })();

  // Latest values for legend/tile display
  const latestWeiRow = weiSeries.length ? weiSeries[weiSeries.length - 1] : null;
  const latestGdpRow = gdpYoySeries.length ? gdpYoySeries[gdpYoySeries.length - 1] : null;
  const latestSpxRow = spxYoySeries.length ? spxYoySeries[spxYoySeries.length - 1] : null;

  // ---- COINCIDENT second chart: WEI vs S&P 500 weekly YoY ----
  // Mirrors leadingChartData: same range selector, same Jan-2008 floor.
  // spx_yoy_series rows are week-ending-Saturday, matching WEI dates 1:1.
  const coincSpxChartData = (() => {
    if (!weiSeries.length && !spxYoySeries.length) return [];

    const latestWei = weiSeries.length ? weiSeries[weiSeries.length - 1].date : null;
    const latestSpx = spxYoySeries.length ? spxYoySeries[spxYoySeries.length - 1].date : null;
    const latestDate = (latestWei && latestSpx)
      ? (latestWei > latestSpx ? latestWei : latestSpx)
      : (latestWei || latestSpx);

    const WEI_START = new Date("2008-01-01");
    const cutoff = leadingRangeDays === Infinity
      ? WEI_START
      : new Date(Math.max(latestDate.getTime() - leadingRangeDays * 86400000, WEI_START.getTime()));

    const weiInRange = weiSeries.filter((r) => r.date >= cutoff);
    const spxInRange = spxYoySeries.filter((r) => r.date >= cutoff);
    const fcstInRange = spxYoyFcstSeries.filter((r) => r.date >= cutoff);

    const longLabel = leadingRange === "5Y" || leadingRange === "MAX";
    const labelFmt = longLabel
      ? (d) => d.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      : (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    const merged = new Map();
    for (const r of weiInRange) {
      const k = r.date.toISOString().slice(0, 10);
      merged.set(k, { date: r.date, label: labelFmt(r.date), wei: r.wei, wei_ma13: r.wei_ma13, spx_yoy: null });
    }
    for (const r of spxInRange) {
      const k = r.date.toISOString().slice(0, 10);
      const existing = merged.get(k);
      if (existing) {
        existing.spx_yoy = r.spx_yoy;
      } else {
        merged.set(k, { date: r.date, label: labelFmt(r.date), wei: null, wei_ma13: null, spx_yoy: r.spx_yoy });
      }
    }

    for (const r of fcstInRange) {
      const k = r.date.toISOString().slice(0, 10);
      const existing = merged.get(k);
      if (existing) {
        existing.spx_yoy_fcst = r.spx_yoy_fcst;
      } else {
        merged.set(k, { date: r.date, label: labelFmt(r.date), wei: null, wei_ma13: null, spx_yoy: null, spx_yoy_fcst: r.spx_yoy_fcst });
      }
    }

    return Array.from(merged.values()).sort((a, b) => a.date - b.date);
  })();

  // Dual y-axis domains — WEI (left) and SPX YoY (right), zero-aligned.
  // The SPX domain is the WEI domain scaled by one factor k, so 0 sits
  // at the same pixel on both axes and every gridline coincides.
  const coincSpxWeiDomain = (() => {
    let yMin = Infinity, yMax = -Infinity;
    for (const r of coincSpxChartData) {
      for (const v of [r.wei, r.wei_ma13]) {
        if (v != null) { if (v < yMin) yMin = v; if (v > yMax) yMax = v; }
      }
    }
    if (yMin === Infinity) return [-2, 5];
    const pad = Math.max(0.5, (yMax - yMin) * 0.1);
    let lo = Math.floor((yMin - pad) * 2) / 2;
    let hi = Math.ceil((yMax + pad) * 2) / 2;
    // Force the domain to span zero so alignment is well-defined
    if (lo > -0.5) lo = -0.5;
    if (hi < 0.5) hi = 0.5;
    return [lo, hi];
  })();
  const coincSpxDomain = (() => {
    let yMin = Infinity, yMax = -Infinity;
    for (const r of coincSpxChartData) {
      for (const v of [r.spx_yoy, r.spx_yoy_fcst]) {
        if (v != null) { if (v < yMin) yMin = v; if (v > yMax) yMax = v; }
      }
    }
    if (yMin === Infinity) return [-20, 40];
    const pad = Math.max(2, (yMax - yMin) * 0.1);
    let sLo = yMin - pad;
    let sHi = yMax + pad;
    if (sLo > -1) sLo = -1;
    if (sHi < 1) sHi = 1;
    // Smallest scale factor that still contains the SPX data on both sides
    const [wLo, wHi] = coincSpxWeiDomain;
    const k = Math.max(sHi / wHi, sLo / wLo);
    return [k * wLo, k * wHi];
  })();

  // ---- LEADING tab chart data preparation ----
  // Merge RA monthly (USMLEI, %G20, %CBANK) + weekly AVG into one
  // date-sorted array. Each row carries date + (usmlei | pct_g20_rising |
  // cb_net_cutters | avg), with nulls where a series doesn't have a
  // value at that date. The lines are drawn across those gaps.
  const LEADING_TAB_RANGE_DAYS = { "5Y": 1825, "10Y": 3650, "MAX": Infinity };
  const leadingTabRangeDays = LEADING_TAB_RANGE_DAYS[leadingTabRange] ?? 3650;

  const leadingTabChartData = (() => {
    if (!raLeadingSeries.length && !raWeeklyAvgSeries.length) return [];

    // Lead times (in months) for forward-shifted series.
    // RecessionAlert's reference chart shifts %G20 RISING by 8 months
    // (their stated empirical lead time on coincident activity).
    // We additionally shift %CBANK CUTTERS by 12 months — global rate
    // policy typically affects real economy with a ~1yr lag.
    const G20_LEAD_MONTHS = 8;
    const CBANK_LEAD_MONTHS = 12;

    // Helper to shift a date forward by N months (preserves day-of-month
    // when possible; falls back to month-end if target month is shorter).
    const shiftMonths = (d, n) => {
      const out = new Date(d.getTime());
      out.setMonth(out.getMonth() + n);
      return out;
    };

    // Range filter — anchor to latest date across all source series.
    // Note: forward-shifted observations land at native_date + lead, so
    // the displayed chart will extend further right than latestNativeDate.
    // The cutoff still uses native dates (we want N years of history
    // ending at "today", regardless of forward projection).
    const latestMonthly = raLeadingSeries.length ? raLeadingSeries[raLeadingSeries.length - 1].date : null;
    const latestWeekly  = raWeeklyAvgSeries.length ? raWeeklyAvgSeries[raWeeklyAvgSeries.length - 1].date : null;
    const latestNativeDate = (latestMonthly && latestWeekly)
      ? (latestMonthly > latestWeekly ? latestMonthly : latestWeekly)
      : (latestMonthly || latestWeekly);

    const cutoff = leadingTabRangeDays === Infinity
      ? new Date(0)
      : new Date(latestNativeDate.getTime() - leadingTabRangeDays * 86400000);

    const monthlyInRange = raLeadingSeries.filter((r) => r.date >= cutoff);
    const weeklyInRange = raWeeklyAvgSeries.filter((r) => r.date >= cutoff);

    // Range-aware date labels — note: labels reflect the SHIFTED date
    // for forward series, native date for non-shifted series.
    const longLabel = leadingTabRange === "10Y" || leadingTabRange === "MAX";
    const labelFmt = longLabel
      ? (d) => d.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      : (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    // Union-merge via Map keyed by ISO date.
    // Forward-shifted variants land at separate keys (date + lead_months).
    // USMLEI and AVG stay at native dates. The Map automatically handles
    // merging when multiple series happen to land on the same shifted date.
    const merged = new Map();

    // Add USMLEI at native dates (no shift)
    for (const r of monthlyInRange) {
      const k = r.date.toISOString().slice(0, 10);
      const existing = merged.get(k);
      if (existing) {
        existing.usmlei = r.usmlei;
      } else {
        merged.set(k, {
          date: r.date,
          label: labelFmt(r.date),
          usmlei: r.usmlei,
          pct_g20_rising: null,
          cb_net_cutters: null,
          avg: null,
        });
      }
    }

    // Add %G20 at shifted dates (date + 8 months)
    for (const r of monthlyInRange) {
      if (r.pct_g20_rising == null) continue;
      const shiftedDate = shiftMonths(r.date, G20_LEAD_MONTHS);
      const k = shiftedDate.toISOString().slice(0, 10);
      const existing = merged.get(k);
      if (existing) {
        existing.pct_g20_rising = r.pct_g20_rising;
      } else {
        merged.set(k, {
          date: shiftedDate,
          label: labelFmt(shiftedDate),
          usmlei: null,
          pct_g20_rising: r.pct_g20_rising,
          cb_net_cutters: null,
          avg: null,
        });
      }
    }

    // Add %CBANK at shifted dates (date + 12 months)
    for (const r of monthlyInRange) {
      if (r.cb_net_cutters == null) continue;
      const shiftedDate = shiftMonths(r.date, CBANK_LEAD_MONTHS);
      const k = shiftedDate.toISOString().slice(0, 10);
      const existing = merged.get(k);
      if (existing) {
        existing.cb_net_cutters = r.cb_net_cutters;
      } else {
        merged.set(k, {
          date: shiftedDate,
          label: labelFmt(shiftedDate),
          usmlei: null,
          pct_g20_rising: null,
          cb_net_cutters: r.cb_net_cutters,
          avg: null,
        });
      }
    }

    // Add weekly AVG at native dates (no shift)
    for (const r of weeklyInRange) {
      const k = r.date.toISOString().slice(0, 10);
      const existing = merged.get(k);
      if (existing) {
        existing.avg = r.avg;
      } else {
        merged.set(k, {
          date: r.date,
          label: labelFmt(r.date),
          usmlei: null,
          pct_g20_rising: null,
          cb_net_cutters: null,
          avg: r.avg,
        });
      }
    }

    return Array.from(merged.values())
      .sort((a, b) => a.date - b.date)
      .map((r) => ({ ...r, t: r.date.getTime() }));
  })();

  // Domains for the LEADING tab chart — three panels over one date axis:
  //   first:  USMLEI + AVG, FIXED bounds for visual stability
  //           across range views.
  //   second: %G20 RISING, AUTO-ZOOMED to visible-range data so
  //           the line uses the full height.
  //   third:  %CBANK CUTTERS, AUTO-ZOOMED similarly.
  //
  // Each leading series gets its own scale because their absolute scales
  // aren't directly comparable. Turning-point alignment is achieved by
  // the forward-shift transformation (8mo for %G20, 12mo for %CBANK)
  // applied in leadingTabChartData; magnitude alignment isn't meaningful
  // and would require visual compression to enforce.
  const leadingTabLeftDomain = [-100, 80];

  // Compute auto-zoom domain for a given column from leadingTabChartData.
  // Returns [floor(min - pad), ceil(max + pad)] rounded to nearest 5.
  // Padding is 10% of range, with a 2-unit floor.
  const autoZoomDomain = (col, fallback = [0, 100]) => {
    if (!leadingTabChartData.length) return fallback;
    let yMin = Infinity, yMax = -Infinity;
    for (const r of leadingTabChartData) {
      const v = r[col];
      if (v != null) {
        if (v < yMin) yMin = v;
        if (v > yMax) yMax = v;
      }
    }
    if (yMin === Infinity) return fallback;
    const pad = Math.max(2, (yMax - yMin) * 0.1);
    return [Math.floor((yMin - pad) / 5) * 5, Math.ceil((yMax + pad) / 5) * 5];
  };
  const leadingTabG20Domain = autoZoomDomain("pct_g20_rising", [0, 100]);
  const leadingTabCbankDomain = autoZoomDomain("cb_net_cutters", [-50, 50]);

  // Latest values for legend display
  const latestUsmleiRow = raLeadingSeries.length ? raLeadingSeries[raLeadingSeries.length - 1] : null;
  const latestRaWeekly = raWeeklyAvgSeries.length ? raWeeklyAvgSeries[raWeeklyAvgSeries.length - 1] : null;

  // Regime panel chart data — resamples WEI z-score + RA AVG z-score to monthly
  // EOM so both series align on the same row (raw cadence is weekly but on
  // different weekdays, so a date-keyed merge would be sparse). Per Step 13b
  // spec: monthly resample is for visual smoothness only; the regime
  // classifier still uses weekly z internally.
  const regimePanelData = (() => {
    if (!weiZSeries.length && !avgZSeries.length) return [];
    const fmtWeek = (d) => d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }).replace(/(\w{3}) (\d{2})/, "$1 '$2");
    const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const months = new Map();
    const ensure = (d) => {
      const k = monthKey(d);
      let bucket = months.get(k);
      if (!bucket) {
        bucket = { key: k, lastWeiDate: null, lastWeiZ: null, lastAvgDate: null, lastAvgZ: null };
        months.set(k, bucket);
      }
      return bucket;
    };
    for (const r of weiZSeries) {
      const b = ensure(r.date);
      if (!b.lastWeiDate || r.date > b.lastWeiDate) {
        b.lastWeiDate = r.date;
        b.lastWeiZ = r.wei_z;
      }
    }
    for (const r of avgZSeries) {
      const b = ensure(r.date);
      if (!b.lastAvgDate || r.date > b.lastAvgDate) {
        b.lastAvgDate = r.date;
        b.lastAvgZ = r.avg_z;
      }
    }
    const rows = Array.from(months.values()).map((b) => {
      const [y, m] = b.key.split("-").map(Number);
      const eom = new Date(y, m, 0); // day=0 of next month = last day of this month
      return {
        date: eom,
        label: fmtWeek(eom),
        wei_z: b.lastWeiZ,
        avg_z: b.lastAvgZ,
      };
    }).sort((a, b) => a.date - b.date);

    // Apply selected range — slice off rows older than (latest - rangeDays).
    const REGIME_RANGE_DAYS = { "6M": 183, "1Y": 365, "5Y": 1825, "10Y": 3650, "MAX": Infinity };
    const rangeDays = REGIME_RANGE_DAYS[regimeRange] ?? 3650;
    if (rangeDays === Infinity || !rows.length) return rows;
    const cutoff = new Date(rows[rows.length - 1].date.getTime() - rangeDays * 86400000);
    return rows.filter((r) => r.date >= cutoff);
  })();

  // Latest scalar values for the regime panel header subtitle.
  const latestWeiZ = data.current.weiZ ?? (weiZSeries.length ? weiZSeries[weiZSeries.length - 1].wei_z : null);
  const latestAvgZ = data.current.avgZ ?? (avgZSeries.length ? avgZSeries[avgZSeries.length - 1].avg_z : null);

  return {
    gdpNow, latestG, nyDivergence, m1Delta, tableRows, gdpNowFiltered, currentQtrStart, latest, regime, hedge, leadAvail, leadingChartData, leadingYDomain, latestWeiRow, latestGdpRow, latestSpxRow, coincSpxChartData, coincSpxWeiDomain, coincSpxDomain, leadingTabChartData, leadingTabLeftDomain, leadingTabG20Domain, leadingTabCbankDomain, latestUsmleiRow, latestRaWeekly, regimePanelData, latestWeiZ, latestAvgZ, quadrantTrajectory, currentQuadrant, latestLeadZQuadrant, latestCoincZQuadrant, raLeadingSeries, raWeeklyAvgSeries, compZ,
  };
}
