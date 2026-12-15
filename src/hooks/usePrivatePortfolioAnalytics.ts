import { useCallback, useEffect, useRef } from "react";
import { trackPortfolioInteraction } from "@/services/portfolioAnalyticsTracker";
import { ANALYTICS_CONSENT_EVENT, ANALYTICS_TRAFFIC_EXCLUSION_EVENT, readAnalyticsConsent, readAnalyticsTrafficExclusion } from "@/services/analyticsTracker";

interface Options {
  unlocked: boolean;
  loaded: boolean;
  mode: "book" | "grid";
  bookReady: boolean;
  ownerOrAuthPending: boolean;
  /** Local view identity only; never included in a telemetry payload. */
  viewRevision?: number;
}
type ClickAction = "project_open" | "notebook_select";
interface Token { privacy: number; options: number; guard: number }
interface ModeEntry { mode: Options["mode"]; revision: number; sent: boolean; pending: Token | null }

/** Current, authorized generic traffic only. No content/identifier arguments. */
export default function usePrivatePortfolioAnalytics(options: Options): (action: ClickAction) => void {
  const latest = useRef(options); latest.current = options;
  const state = useRef({ alive: false, privacy: 0, signature: "", optionsKey: [options.unlocked, options.loaded, options.mode, options.bookReady, options.ownerOrAuthPending, options.viewRevision ?? 0].join(":"), optionsRevision: 0, guardKey: [options.unlocked, options.loaded, options.ownerOrAuthPending].join(":"), guardRevision: 0, visitSent: false, visitPending: null as Token | null, entry: { mode: options.mode, revision: options.viewRevision ?? 0, sent: false, pending: null } as ModeEntry });
  const runRef = useRef<() => void>(() => {});
  const permitted = useCallback(() => {
    const current = latest.current;
    return state.current.alive && current.unlocked && current.loaded && !current.ownerOrAuthPending && readAnalyticsConsent() === "analytics" && !readAnalyticsTrafficExclusion().excluded;
  }, []);
  const run = useCallback(() => {
    const current = state.current;
    const refreshOptions = () => {
      const next = [latest.current.unlocked, latest.current.loaded, latest.current.mode, latest.current.bookReady, latest.current.ownerOrAuthPending, latest.current.viewRevision ?? 0].join(":");
      if (next !== current.optionsKey) { current.optionsKey = next; current.optionsRevision++; }
      const guard = [latest.current.unlocked, latest.current.loaded, latest.current.ownerOrAuthPending].join(":");
      if (guard !== current.guardKey) { current.guardKey = guard; current.guardRevision++; }
    };
    refreshOptions();
    if (current.entry.mode !== latest.current.mode || current.entry.revision !== (latest.current.viewRevision ?? 0)) current.entry = { mode: latest.current.mode, revision: latest.current.viewRevision ?? 0, sent: false, pending: null };
    if (!permitted()) return;
    if (!current.visitSent) {
      if (current.visitPending) return;
      const token = { privacy: current.privacy, options: current.optionsRevision, guard: current.guardRevision }; current.visitPending = token;
      void trackPortfolioInteraction("visit").catch(() => false).then((sent) => {
        if (current.visitPending === token) current.visitPending = null;
        if (!current.alive) return;
        refreshOptions();
        const valid = token.privacy === current.privacy && token.guard === current.guardRevision && permitted();
        if (sent && valid) { current.visitSent = true; runRef.current(); }
        else if (token.privacy !== current.privacy || token.options !== current.optionsRevision) runRef.current();
      });
      return;
    }
    const entry = current.entry;
    if (entry.sent || entry.pending || (entry.mode === "book" && !latest.current.bookReady)) return;
    const token = { privacy: current.privacy, options: current.optionsRevision, guard: current.guardRevision }; entry.pending = token;
    void trackPortfolioInteraction(entry.mode === "book" ? "book_view" : "grid_view").catch(() => false).then((sent) => {
      if (entry.pending === token) entry.pending = null;
      if (!current.alive) return;
      refreshOptions();
      if (sent && token.privacy === current.privacy && token.guard === current.guardRevision && current.entry === entry && permitted()) entry.sent = true;
      if (token.privacy !== current.privacy || token.options !== current.optionsRevision || current.entry !== entry) runRef.current();
    });
  }, [permitted]);
  runRef.current = run;
  useEffect(() => {
    const current = state.current; current.alive = true;
    const signature = () => `${readAnalyticsConsent()}:${readAnalyticsTrafficExclusion().excluded}`;
    current.signature = signature();
    const privacyChanged = () => {
      const next = signature();
      if (next === current.signature) return;
      current.signature = next; current.privacy++; runRef.current();
    };
    window.addEventListener(ANALYTICS_CONSENT_EVENT, privacyChanged);
    window.addEventListener(ANALYTICS_TRAFFIC_EXCLUSION_EVENT, privacyChanged);
    window.addEventListener("storage", privacyChanged);
    runRef.current();
    return () => {
      current.alive = false;
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, privacyChanged);
      window.removeEventListener(ANALYTICS_TRAFFIC_EXCLUSION_EVENT, privacyChanged);
      window.removeEventListener("storage", privacyChanged);
    };
  }, []);
  useEffect(() => { run(); }, [options.unlocked, options.loaded, options.mode, options.bookReady, options.ownerOrAuthPending, options.viewRevision, run]);
  return useCallback((action: ClickAction) => {
    if ((action !== "project_open" && action !== "notebook_select") || !permitted()) return;
    void trackPortfolioInteraction(action).catch(() => false);
  }, [permitted]);
}
