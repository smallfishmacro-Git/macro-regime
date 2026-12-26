// The file behind a tab: read when the tab opens, with every Refresh, and when you come back to the page after a while.
import { useEffect } from "react";
import { useLatest } from "../taillight/latest.js";

/** get: see useLatest. turn: goes up by one with every press of Refresh in the header. */
export function useTabFile(get, turn) {
  const file = useLatest(get), { load } = file;
  useEffect(() => { if (turn) load(true); }, [turn, load]);
  return file;
}

/** For the three index tabs: the file the daily ingest writes. Anything else than a file with a series counts as none. */
export const indexFile = (url) => async (force) => {
  const r = await fetch(url, force ? { cache: "no-cache" } : undefined), j = r.ok ? await r.json() : null;
  if (!j?.series?.length) throw new Error(`HTTP ${r.status} fetching ${url}`);
  return j;
};
