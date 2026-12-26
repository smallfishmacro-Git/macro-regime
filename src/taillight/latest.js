"use client";
// The data of a page, and when to fetch it again.
// Source: smallfish-macro-terminal/taillight. The other apps hold copies written by sync.mjs.
//
//   const { data, loading, error, refreshing, load } = useLatest(get, on);
//
// get(force)  fetches the data and throws if it cannot. It has to stay the same function from one render to the next: written outside
//             the component, or kept with useCallback. Another function is another question, such as other settings: it is asked at
//             once, and a late answer to the old one is dropped.
// on          false waits, for a view that is fetched only once it is opened.
// load(true)  is Refresh: the data stay on the screen until the new ones are there. load() starts over, for "Try again".
//
// A page left open (common on phones and in the terminal) keeps the data it first loaded. When it comes back into view, or online, or
// its channel in the terminal is opened again, and the data are over 10 minutes old or missing, it fetches again quietly: what is on
// the screen stays until the answer is there.
// A phone that has just woken up may have no connection yet, so a try that fails is made twice more, then again on the next return.
import { useCallback, useEffect, useRef, useState } from "react";
import { OPENED } from "./embed.js";

const MAX_AGE = 10 * 60_000, PATIENCE = 20_000, LATER = [4_000, 12_000], NOTHING = { get: null, at: 0 };

export function useLatest(get, on = true) {
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState(null), [refreshing, setRefreshing] = useState(false);
  const have = useRef(NOTHING), asked = useRef(NOTHING); // the answer on the screen, and the one on its way

  const load = useCallback(async (force = false, quiet = false) => {
    const underWay = asked.current.get === get && Date.now() - asked.current.at < PATIENCE;
    if (underWay && quiet) return;
    if (force) setRefreshing(true); else setLoading(true);
    if (!quiet) setError(null);
    if (underWay) { asked.current.quiet = false; return; } // pressed during a quiet try: its answer counts for both
    const mine = { get, at: Date.now(), quiet };
    asked.current = mine;
    try {
      const answer = await get(force);
      if (asked.current === mine) { setData(answer); setError(null); have.current = { get, at: Date.now() }; }
    } catch (e) {
      if (asked.current === mine && !mine.quiet) { setError(e?.message || "no answer"); have.current = NOTHING; }
    }
    if (asked.current === mine) { asked.current = NOTHING; setLoading(false); setRefreshing(false); }
  }, [get]);

  useEffect(() => {
    if (!on) return undefined;
    let turn = 0, gone = false;
    const tries = async (waits) => {
      const mine = ++turn;
      for (const wait of waits) {
        if (wait) await new Promise((go) => setTimeout(go, wait));
        const old = have.current.get !== get || Date.now() - have.current.at > MAX_AGE;
        if (gone || mine !== turn || !old || document.visibilityState !== "visible") return;
        await load(true, true);
      }
    };
    const look = (e) => { if (e?.type !== "message" || e.data === OPENED) tries([0, ...LATER]); };
    if (have.current.get === get) look(); else load().then(() => tries(LATER));
    const events = [[document, "visibilitychange"], [window, "pageshow"], [window, "online"], [window, "message"]];
    for (const [where, what] of events) where.addEventListener(what, look);
    return () => { gone = true; for (const [where, what] of events) where.removeEventListener(what, look); };
  }, [get, load, on]);

  return { data, loading, error, refreshing, load };
}
