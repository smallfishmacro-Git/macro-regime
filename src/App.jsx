import { useState } from "react";
import { Empty, Failure, Footer, Header, Loading } from "./taillight/ui.jsx";
import { useGrowthData } from "./growth.js";
import GrowthTab from "./tabs/GrowthTab.jsx";
import EmploymentTab from "./tabs/EmploymentTab.jsx";
import HousingTab from "./tabs/HousingTab.jsx";
import EquityTab from "./tabs/EquityTab.jsx";
import InflationTab from "./tabs/InflationTab.jsx";

const TABS = [
  ["GROWTH", "Growth"], ["INFLATION", "Inflation"], ["LIQUIDITY", "Liquidity"], ["EMPLOYMENT", "Employment"], ["HOUSING", "Housing"],
  ["EQUITY", "Equity"], ["POLICY", "Policy"], ["NEWS", "News"], ["BRIEFING", "Briefing"],
];
const PAGES = { EMPLOYMENT: EmploymentTab, HOUSING: HousingTab, EQUITY: EquityTab, INFLATION: InflationTab };

export default function App() {
  const [subTab, setSubTab] = useState("GROWTH");
  // Kept here, not in the tab, so the Growth views are as they were left when you come back to them.
  const [view, setView] = useState({ chartMode: "COINCIDENT", modelMode: "COMPOSITE", chartRange: "1Y", leadingRange: "MAX", leadingTabRange: "10Y", regimeRange: "10Y", quadrantRange: "FULL" });
  const [turn, setTurn] = useState(0); // counts the refreshes
  const [slot, setSlot] = useState(null); // the place in the header where the open tab writes what it says now
  const { loading, error, data, refreshing } = useGrowthData(turn);
  const Page = PAGES[subTab], name = TABS.find(([id]) => id === subTab)[1];

  return (
    <div className="tl-app">
      <Header
        title="Macro regime" state={<span className="state-slot" ref={setSlot} />}
        tabs={TABS} tab={subTab} onTab={setSubTab}
        updated={data?.meta.generated_at} onRefresh={() => setTurn((t) => t + 1)} refreshing={loading || refreshing}
      />
      <main className="tl-main">
        {subTab === "GROWTH" ? (
          loading ? <Loading>Fetching the growth file</Loading>
            : error || !data ? <Failure title="The growth file did not load" onRetry={() => setTurn((t) => t + 1)}>{error}. The file is written by <b>python scripts/ingest_growth.py</b>.</Failure>
            : <GrowthTab data={data} view={view} onView={(change) => setView((v) => ({ ...v, ...change }))} slot={slot} />
        ) : Page ? <Page slot={slot} turn={turn} />
          : <Empty title={`${name} has no content yet`}>Growth, Inflation, Employment, Housing and Equity hold the working views.</Empty>}
      </main>
      <Footer>Atlanta Fed (GDPNow and its parts), New York Fed (Staff Nowcast), FRED (WEI), UNCTAD (World Nowcast), RecessionAlert (WLA and Global LEI). All free and public.</Footer>
    </div>
  );
}
