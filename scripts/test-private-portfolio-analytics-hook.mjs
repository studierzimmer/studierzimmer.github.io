// Actual hook, mocked privacy/requests only. No external events or data writes.
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import assert from "node:assert/strict";
const source = fs.readFileSync(new URL("../src/hooks/usePrivatePortfolioAnalytics.ts", import.meta.url), "utf8");
const flush = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };
function fixture({ consent: initialConsent = "analytics", excluded: initialExcluded = false, auto = true, ...initial } = {}) {
  const slots = [], effects = new Map(), pending = [], listeners = new Map(), requests = [];
  let cursor = 0, consent = initialConsent, excluded = initialExcluded;
  const same = (a, b) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const react = {
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
    useCallback(value, deps) { const i = cursor++, old = slots[i]; if (!old || !same(old.deps, deps)) slots[i] = { deps, value }; return slots[i].value; },
    useEffect(callback, deps) { const i = cursor++, old = effects.get(i); if (!old || !same(old.deps, deps)) pending.push(() => { old?.cleanup?.(); effects.set(i, { deps, callback, cleanup: callback() }); }); },
  };
  const window = { addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); }, removeEventListener(name, fn) { listeners.get(name)?.delete(fn); } };
  const fire = (name) => [...(listeners.get(name) ?? [])].forEach((fn) => fn({ type: name }));
  const track = (...args) => { assert.equal(args.length, 1, "no private metadata arguments"); const action = args[0]; assert.ok(["visit", "book_view", "grid_view", "project_open", "notebook_select"].includes(action)); let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); requests.push({ action, resolve, reject, settled: false }); if (auto) resolve(true); return promise; };
  const api = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports: api, window,
    require: (id) => id === "react" ? react : id === "@/services/portfolioAnalyticsTracker" ? { trackPortfolioInteraction: track } : id === "@/services/analyticsTracker" ? { ANALYTICS_CONSENT_EVENT: "consent", ANALYTICS_TRAFFIC_EXCLUSION_EVENT: "exclusion", readAnalyticsConsent: () => consent, readAnalyticsTrafficExclusion: () => ({ excluded }) } : (() => { throw Error(id); })(),
  });
  let options = { unlocked: true, loaded: true, mode: "book", bookReady: true, ownerOrAuthPending: false, ...initial }, action;
  const render = (patch = {}) => { options = { ...options, ...patch }; cursor = 0; action = api.default(options); pending.splice(0).forEach((run) => run()); return action; };
  return { render, requests, fire, get action() { return action; }, get actions() { return requests.map((r) => r.action); },
    consent(value) { consent = value; fire("consent"); }, exclude(value) { excluded = value; fire("exclusion"); },
    settle(name, success = true) { const r = requests.find((r) => r.action === name && !r.settled); assert.ok(r, name); r.settled = true; r.resolve(success); },
    reject(name) { const r = requests.find((r) => r.action === name && !r.settled); assert.ok(r, name); r.settled = true; r.reject(Error("Offline")); },
    strictReplay() { const all = [...effects.values()]; all.forEach((effect) => effect.cleanup?.()); all.forEach((effect) => { effect.cleanup = effect.callback(); }); },
    unmount() { effects.forEach((effect) => effect.cleanup?.()); }, get listeners() { return [...listeners.values()].reduce((sum, entries) => sum + entries.size, 0); },
  };
}
{
  const f = fixture({ consent: "necessary" }); const stable = f.render(); f.action("project_open"); f.render({ mode: "grid" }); assert.deepEqual(f.actions, []);
  f.consent("analytics"); await flush(); assert.deepEqual(f.actions, ["visit", "grid_view"], "opt-in counts only current visit/mode, never past clicks");
  f.fire("storage"); f.fire("consent"); await flush(); assert.deepEqual(f.actions, ["visit", "grid_view"]);
  assert.equal(f.render(), stable); f.action("project_open"); await flush(); assert.equal(f.actions.at(-1), "project_open");
  f.render({ mode: "book", bookReady: false }); await flush(); assert.equal(f.actions.filter((a) => a === "book_view").length, 0);
  f.render({ bookReady: true }); await flush(); assert.equal(f.actions.filter((a) => a === "book_view").length, 1); f.unmount(); assert.equal(f.listeners, 0);
}
for (const options of [{ unlocked: false }, { loaded: false }, { ownerOrAuthPending: true }, { excluded: true }, { consent: "necessary" }, { consent: null }]) {
  const f = fixture(options); f.render(); f.action("project_open"); f.action("notebook_select"); await flush(); assert.deepEqual(f.actions, [], "locked/read-failed/owner/pending/DEV/local/excluded/no-consent is silent"); f.unmount(); assert.equal(f.listeners, 0);
}
{
  const f = fixture({ auto: false }); const stable = f.render(); assert.deepEqual(f.actions, ["visit"]); f.strictReplay(); f.render(); assert.deepEqual(f.actions, ["visit"], "StrictMode preserves the pending request");
  f.settle("visit"); await flush(); assert.deepEqual(f.actions, ["visit", "book_view"]); f.strictReplay(); f.render(); assert.deepEqual(f.actions, ["visit", "book_view"]);
  f.settle("book_view"); await flush(); assert.equal(f.render(), stable); assert.deepEqual(f.actions, ["visit", "book_view"]); f.unmount();
}
{
  const f = fixture({ auto: false }); f.render(); f.render({ mode: "grid" }); f.settle("visit"); await flush();
  assert.deepEqual(f.actions, ["visit", "grid_view"], "pending entry records only the current mode");
  f.render({ mode: "book", bookReady: true }); assert.deepEqual(f.actions, ["visit", "grid_view", "book_view"]);
  f.settle("grid_view"); await flush(); f.settle("book_view"); await flush(); f.render(); assert.equal(f.actions.length, 3); f.unmount();
}
for (const field of ["ownerOrAuthPending", "loaded", "unlocked"]) {
  const f = fixture({ auto: false }); f.render(); f.render({ [field]: field === "ownerOrAuthPending" }); f.render({ [field]: field !== "ownerOrAuthPending" });
  f.settle("visit", false); await flush(); assert.deepEqual(f.actions, ["visit", "visit"], `${field} pending false-result retries exactly once`);
  f.settle("visit", true); await flush(); assert.deepEqual(f.actions, ["visit", "visit", "book_view"]); f.settle("book_view", true); await flush(); f.unmount();
}
{
  const f = fixture({ auto: false }); f.render(); f.render({ ownerOrAuthPending: true }); f.settle("visit", true); await flush(); assert.deepEqual(f.actions, ["visit"], "stale owner result cannot consume the guest-only visit");
  f.render({ ownerOrAuthPending: false }); assert.deepEqual(f.actions, ["visit", "visit"]); f.settle("visit", true); await flush(); assert.equal(f.actions.at(-1), "book_view"); f.unmount();
}
{
  const f = fixture({ auto: false }); f.render(); f.consent("necessary"); f.render({ mode: "grid" }); f.consent("analytics"); f.settle("visit", false); await flush(); assert.deepEqual(f.actions, ["visit", "visit"]);
  f.settle("visit", true); await flush(); assert.deepEqual(f.actions, ["visit", "visit", "grid_view"]); f.settle("grid_view", true); await flush(); f.unmount();
}
{
  const f = fixture({ auto: false }); f.render(); f.reject("visit"); await flush(); assert.deepEqual(f.actions, ["visit"], "network failure never creates a retry loop");
  f.exclude(true); f.action("project_open"); f.exclude(false); assert.deepEqual(f.actions, ["visit", "visit"]); f.settle("visit", true); await flush(); f.settle("book_view", true); await flush(); assert.equal(f.actions.includes("project_open"), false); f.unmount();
}
{
  const f = fixture({ auto: false }); f.render(); f.unmount(); f.settle("visit", true); await flush(); assert.deepEqual(f.actions, ["visit"]); f.action("project_open"); assert.deepEqual(f.actions, ["visit"]); assert.equal(f.listeners, 0);
}
{
  const f = fixture({ mode: "grid" }); f.render(); await flush();
  f.render({ viewRevision: 0 }); await flush(); assert.deepEqual(f.actions, ["visit", "grid_view"], "omitted revision and explicit zero identify the same view");
  f.render({ viewRevision: 1 }); await flush(); f.render({ viewRevision: 1 }); await flush();
  f.render({ viewRevision: 2 }); await flush();
  assert.deepEqual(f.actions, ["visit", "grid_view", "grid_view", "grid_view"], "consecutive private grid sections each count one generic view without recounting the visit");
  f.render({ mode: "book", viewRevision: 3, bookReady: false }); await flush(); assert.equal(f.actions.length, 4);
  f.render({ bookReady: true }); await flush(); f.render({ viewRevision: 4 }); await flush();
  assert.deepEqual(f.actions.slice(-2), ["book_view", "book_view"]);assert.equal(f.actions.filter((action) => action === "visit").length, 1);
  f.unmount();
}
{
  const f = fixture({ consent: "necessary", mode: "grid" }); f.render(); f.render({ viewRevision: 1 }); f.render({ viewRevision: 2 });
  f.consent("analytics"); await flush(); assert.deepEqual(f.actions, ["visit", "grid_view"], "consent counts only the current section, not prior same-kind views");f.unmount();
}
assert.doesNotMatch(source, /fetch\(|supabase|localStorage|sessionStorage|setTimeout|project\.id|book\.id|password/);
console.log("PASS: success-only authorized visit/current-mode telemetry; opt-in after entry, read/owner/pending/exclusion gates, stable callbacks, StrictMode pending dedupe, option/privacy/mode races, no retry loops or past-click backfill, stale-unmount cleanup (mocked only).");
