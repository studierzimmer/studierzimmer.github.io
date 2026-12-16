import { useEffect } from "react";
import { PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";
import { privatePortfolioPreloadPlan, runPrivatePortfolioPreload } from "@/lib/privatePortfolioPreloadPlan";
import { getPortfolioSessionEpoch, isPortfolioUnlocked, PORTFOLIO_CHANGE, PORTFOLIO_DEMO, prefetchPortfolioMedia, privatePortfolioMediaCacheUsage, readPortfolio } from "@/services/privatePortfolioRepository";
type IdleWindow = Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
type Connection = { saveData?: boolean; effectiveType?: string; addEventListener?: EventTarget["addEventListener"]; removeEventListener?: EventTarget["removeEventListener"] };
function yieldToBrowser(signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const browser = window as IdleWindow; let idle: number | undefined, timer: number | undefined, done = false;
    const finish = () => { if (done) return; done = true; if (idle !== undefined) browser.cancelIdleCallback?.(idle); if (timer !== undefined) window.clearTimeout(timer); signal.removeEventListener("abort", finish); resolve(); };
    if (signal.aborted) { finish(); return; }
    signal.addEventListener("abort", finish, { once: true });
    if (browser.requestIdleCallback) idle = browser.requestIdleCallback(finish, { timeout: 500 }); else timer = window.setTimeout(finish, 0);
  });
}
/** Starts on the successful unlock event, without mounting any visual world. */
export default function PrivatePortfolioPreload() {
  useEffect(() => {
    if (!PRIVATE_PORTFOLIO_LAB || PORTFOLIO_DEMO) return;
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    let task: AbortController | null = null, epoch = -1, release: (() => void) | null = null;
    const stop = () => { task?.abort(); task = null; release?.(); release = null; epoch = -1; };
    const sync = () => {
      if (document.hidden || !isPortfolioUnlocked()) { stop(); return; }
      const next = getPortfolioSessionEpoch(); if (task && epoch === next) return;
      stop(); epoch = next; const controller = new AbortController(); task = controller;
      const valid = () => task === controller && !controller.signal.aborted && !document.hidden && isPortfolioUnlocked() && getPortfolioSessionEpoch() === next;
      const slow = Boolean(connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? ""));
      const concurrency = slow ? 1 : window.innerWidth < 768 ? 2 : 3;
      void readPortfolio().then(async manifest => {
        if (!valid()) return;
        const finish = await runPrivatePortfolioPreload(privatePortfolioPreloadPlan(manifest, slow), {
          concurrency, signal: controller.signal, valid, load: item => prefetchPortfolioMedia(item.path, controller.signal, item.pin), yield: () => yieldToBrowser(controller.signal),
          full: () => { const usage = privatePortfolioMediaCacheUsage(); return usage.maxBytes > 0 && usage.bytes >= usage.maxBytes * .8; },
        });
        if (!valid()) { finish(); return; } release = finish;
        if (!slow) {
          await yieldToBrowser(controller.signal);
          if (valid()) void import("@/lib/oceanPreload").then(module => { if (valid()) return module.preloadOceanExperience({ intent: false }); }).catch(() => undefined);
        }
      }).catch(() => undefined);
    };
    const changedNetwork = () => { stop(); sync(); };
    window.addEventListener(PORTFOLIO_CHANGE, sync); document.addEventListener("visibilitychange", sync); window.addEventListener("pagehide", stop); connection?.addEventListener?.("change", changedNetwork); sync();
    return () => { stop(); window.removeEventListener(PORTFOLIO_CHANGE, sync); document.removeEventListener("visibilitychange", sync); window.removeEventListener("pagehide", stop); connection?.removeEventListener?.("change", changedNetwork); };
  }, []);
  return null;
}
