// Actual telemetry/report/UI source with mocked auth/storage/RPC only.
// No real sessions, credentials, private content, browser or DB writes.
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import ts from "typescript";
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const compile = (source, require = (id) => { throw Error(id); }, globals = {}) => { const api = {}; vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText, { exports: api, require, console, URL, URLSearchParams, Intl, ...globals }); return api; };
const helpers = compile(read("src/lib/portfolioAnalytics.ts")), hourly = compile(read("src/lib/hourlyAnalytics.ts")), exclusion = compile(read("src/lib/analyticsTrafficExclusion.ts"));
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const defer = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const consentKey = "studierzimmer_analytics_consent_v1";
function tracking({ development = false, host = "www.studierzimmer.ch", consent = "analytics", excluded = false, pendingStart } = {}) {
  const calls = [], store = new Map(), session = new Map(); let identifiers = 0;
  if (consent) store.set(consentKey, JSON.stringify({ version: 1, choice: consent, expiresAt: "2100-01-01T00:00:00Z" }));
  if (excluded) store.set(exclusion.ANALYTICS_TRAFFIC_EXCLUSION_KEY, "1");
  const storage = (map) => ({ getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) });
  const window = { location: { pathname: "/private", hostname: host, search: "?password=PRIVATE-SECRET&token=PRIVATE-TOKEN" }, innerWidth: 390, localStorage: storage(store), sessionStorage: storage(session), dispatchEvent() {} };
  const tracker = compile(read("src/services/analyticsTracker.ts").replaceAll("import.meta.env.DEV", String(development)), (id) => {
    if (id === "@/lib/hourlyAnalytics") return hourly;
    if (id === "@/lib/analyticsTrafficExclusion") return exclusion;
    assert.equal(id, "@/lib/supabase"); return { supabase: { rpc(name, input) { assert.equal(name, "track_analytics_event"); calls.push(input); return input.p_event_name === "session_start" && pendingStart ? pendingStart : Promise.resolve({ data: true, error: null }); } } };
  }, { window, document: { referrer: "" }, crypto: { randomUUID: () => { identifiers++; return "00000000-0000-4000-8000-000000000001"; } }, CustomEvent: class {} });
  const api = compile(read("src/services/portfolioAnalyticsTracker.ts"), (id) => id === "@/lib/portfolioAnalytics" ? helpers : id === "@/services/analyticsTracker" ? tracker : (() => { throw Error(id); })());
  return { api, tracker, calls, store, session, get identifiers() { return identifiers; } };
}
for (const options of [{ development: true }, { host: "localhost" }, { host: "127.0.0.1" }, { host: "[::1]" }, { consent: "necessary" }, { consent: null }, { excluded: true }]) {
  const f = tracking(options); for (const action of Object.keys(helpers.PORTFOLIO_ANALYTICS_TARGETS)) assert.equal(await f.api.trackPortfolioInteraction(action), false);
  assert.equal(f.calls.length, 0); assert.equal(f.identifiers, 0, "excluded/no-consent traffic creates no event or session ID");
}
{
  const f = tracking(); for (const action of Object.keys(helpers.PORTFOLIO_ANALYTICS_TARGETS)) assert.equal(await f.api.trackPortfolioInteraction(action, true), false);
  assert.equal(f.calls.length, 0); assert.equal(f.identifiers, 0, "owner or pending auth cannot start a session");
  assert.equal(await f.api.trackPortfolioInteraction("PRIVATE-PROJECT-TITLE"), false); assert.equal(f.calls.length, 0);
  for (const action of Object.keys(helpers.PORTFOLIO_ANALYTICS_TARGETS)) assert.equal(await f.api.trackPortfolioInteraction(action), true);
  assert.equal(f.calls.length, 6); assert.ok(f.calls.every((event) => event.p_path === "/portfolio"));
  assert.ok(f.calls.filter((event) => event.p_event_name !== "session_start").every((event) => event.p_event_name === "navigation_click" && event.p_target_type === "interface" && Object.values(helpers.PORTFOLIO_ANALYTICS_TARGETS).includes(event.p_target_id)));
  assert.doesNotMatch(JSON.stringify(f.calls), /PRIVATE-|password|token|blob:|\.jpg/i);
}
{
  const pending = defer(), f = tracking({ pendingStart: pending.promise }); const operation = f.api.trackPortfolioInteraction("project_open");
  assert.equal(f.calls.length, 1); f.tracker.setAnalyticsTrafficExcluded(true); pending.resolve({ data: true, error: null }); assert.equal(await operation, false); assert.equal(f.calls.length, 1, "late session setup cannot bypass browser exclusion");
}
function repository({ allowed = true, plans = [] } = {}) {
  const queries = [], rpcs = [];
  const supabase = { rpc(name) { rpcs.push(name); return Promise.resolve({ data: allowed, error: null }); }, from(table) {
    assert.equal(table, "analytics_events"); const query = { filters: [], ranges: [], orders: [] }; queries.push(query);
    const chain = { select(columns, options) { query.columns = columns; query.options = options; return chain; }, eq(key, value) { query.filters.push(["eq", key, value]); return chain; }, in(key, value) { query.filters.push(["in", key, Array.from(value)]); return chain; }, gte(key, value) { query.filters.push(["gte", key, value]); return chain; }, lt(key, value) { query.filters.push(["lt", key, value]); return chain; }, order(key, options) { query.orders.push([key, options]); return chain; }, range(start, end) { query.ranges.push([start, end]); return chain; }, then(resolve, reject) { return Promise.resolve(plans.shift() ?? { data: [], count: 0, error: null }).then(resolve, reject); } };
    return chain;
  } };
  const api = compile(read("src/services/analyticsRepository.ts"), (id) => id === "@/lib/supabase" ? { supabase } : id === "@/lib/hourlyAnalytics" ? hourly : id === "@/lib/portfolioAnalytics" ? helpers : (() => { throw Error(id); })());
  return { api, queries, rpcs };
}
{
  const rows = Array.from({ length: 1002 }, (_, index) => ({ id: index, session_id: `session-${index % 2}`, target_id: index < 3 ? "portfolio_visit" : index === 3 ? "portfolio_project_open" : "portfolio_book_view" }));
  const f = repository({ plans: [{ data: rows.slice(0, 1000), count: 1002, error: null }, { data: rows.slice(1000), count: 1002, error: null }] });
  const report = await f.api.loadPortfolioAnalyticsReport(30); assert.equal(report.visits, 2); assert.equal(report.projectOpens, 1); assert.equal(report.bookViews, 998);
  assert.deepEqual(f.rpcs, ["is_admin"]); assert.equal(f.queries.length, 2); assert.deepEqual(f.queries[1].ranges, [[1000, 1999]]);
  for (const query of f.queries) {
    assert.equal(query.columns, "id,session_id,target_id,recorded_at"); assert.ok(query.filters.some(([op, key, values]) => op === "in" && key === "path" && values.join() === "/portfolio,/private"));
    assert.ok(query.filters.some(([op, key, values]) => op === "in" && key === "target_id" && values.join() === Object.values(helpers.PORTFOLIO_ANALYTICS_TARGETS).join()));
    assert.ok(query.filters.some(([op, key, value]) => op === "eq" && key === "target_type" && value === "interface")); assert.deepEqual(query.orders.map(([key]) => key), ["recorded_at", "id"]);
  }
}
{
  const f = repository({ allowed: false }); await assert.rejects(f.api.loadPortfolioAnalyticsReport(30), /amministratore/); assert.equal(f.queries.length, 0);
  await assert.rejects(f.api.loadPortfolioAnalyticsReport(999), /Intervallo/); assert.equal(f.rpcs.length, 1);
}
for (const plans of [
  [{ data: [], count: null, error: null }],
  [{ data: [], count: 1, error: null }],
  [{ data: null, count: null, error: { message: "RLS denied" } }],
  [{ data: [{ id: 1 }], count: 2, error: null }, { data: [{ id: 1 }], count: 2, error: null }],
  [{ data: [{ id: 1 }], count: 2, error: null }, { data: [{ id: 2 }], count: 3, error: null }],
]) await assert.rejects(repository({ plans }).api.loadPortfolioAnalyticsReport(7), /verificare|incomplete|RLS denied|cambiate/);
assert.equal(helpers.buildPortfolioAnalyticsReport([{ session_id: "x", target_id: "private-secret-book" }], "from", "to").bookViews, 0);
for (const path of ["/private", "/portfolio", "/private/", "/portfolio?secret=ignored"]) assert.equal(helpers.isPortfolioAnalyticsPath(path), true);
assert.equal(helpers.isPortfolioAnalyticsPath("/private-other"), false); assert.equal(helpers.portfolioAnalyticsLabel("/private"), "Portfolio (private)");
function consentFixture(path = "/portfolio", choice = "analytics") {
  const slots = [], effects = [], calls = [], windowListeners = new Map(), documentListeners = new Map(); let cursor = 0;
  const location = { pathname: path }, inline = { authLoading: true, isAdmin: false, editing: false };
  const same = (a, b) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const react = { useState(initial) { const i = cursor++; if (!slots[i]) slots[i] = { value: typeof initial === "function" ? initial() : initial }; return [slots[i].value, (value) => { slots[i].value = typeof value === "function" ? value(slots[i].value) : value; }]; }, useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; }, useCallback: (fn) => fn, useEffect(fn, deps) { const i = cursor++, old = slots[i]; if (!old || !same(old.deps, deps)) effects.push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); } };
  const browser = (map) => ({ addEventListener: (name, fn) => map.set(name, fn), removeEventListener: (name, fn) => { if (map.get(name) === fn) map.delete(name); } });
  class ElementStub { constructor(dataset) { this.dataset = dataset; } closest() { return this; } }
  const jsx = (type, props) => ({ type, props });
  const api = compile(read("src/components/privacy/AnalyticsConsent.tsx"), (id) => id === "react" ? { ...react, default: react } : id === "react/jsx-runtime" ? { jsx, jsxs: jsx } : id === "react-router-dom" ? { useLocation: () => location } : id === "@/contexts/InlineSiteEditingContext" ? { useInlineSiteEditing: () => inline } : id === "@/lib/portfolioAnalytics" ? helpers : id === "@/services/analyticsTracker" ? { readAnalyticsConsent: () => choice, saveAnalyticsConsent() {}, trackAnalyticsEvent: async (input) => { calls.push(input); }, ANALYTICS_CONSENT_EVENT: "consent" } : (() => { throw Error(id); })(), { window: browser(windowListeners), document: browser(documentListeners), Element: ElementStub });
  const render = () => { cursor = 0; const tree = api.default(); effects.splice(0).forEach((fn) => fn()); return tree; };
  return { render, location, inline, calls, click: (dataset) => documentListeners.get("click")?.({ target: new ElementStub(dataset) }), unmount: () => slots.forEach((slot) => slot?.cleanup?.()) };
}
for (const path of ["/portfolio", "/private"]) {
  const f = consentFixture(path); f.render(); assert.equal(f.calls.length, 0, "pending existing auth cannot prematurely count an owner visit");
  f.inline.authLoading = false; f.inline.isAdmin = true; f.render(); assert.equal(f.calls.length, 0);
  f.click({ analyticsEvent: "navigation_click", analyticsType: "interface", analyticsId: "portfolio_project_open" }); assert.equal(f.calls.length, 0);
  f.inline.isAdmin = false; f.inline.editing = true; f.render(); assert.equal(f.calls.length, 0);
  f.inline.editing = false; f.render(); assert.equal(f.calls.length, 1); assert.equal(f.calls[0].eventName, "page_view");
  f.inline.authLoading = true; f.render(); f.inline.authLoading = false; f.render(); assert.equal(f.calls.length, 1, "auth refresh does not double-count the same private pageview");
  f.click({ analyticsEvent: "book_open", analyticsType: "book", analyticsId: "SECRET-BOOK-TITLE-UUID" }); assert.equal(f.calls.length, 1, "accidental public attrs cannot leak private content metadata");
  f.click({ analyticsEvent: "navigation_click", analyticsType: "interface", analyticsId: "portfolio_project_open" }); assert.equal(f.calls.length, 2);
  f.unmount();
}
{
  const f = consentFixture("/artworks"); f.inline.isAdmin = true; f.render(); assert.equal(f.calls.length, 1, "existing non-Portfolio collection is deliberately unchanged"); f.unmount();
  const declined = consentFixture("/portfolio", "necessary"); declined.inline.authLoading = false; declined.render(); assert.equal(declined.calls.length, 0); declined.unmount();
}
const jsx = (type, props) => ({ type, props });
const nodes = (tree, predicate) => Array.isArray(tree) ? tree.flatMap((node) => nodes(node, predicate)) : tree?.props ? [...(predicate(tree) ? [tree] : []), ...nodes(tree.props.children, predicate)] : [];
const text = (tree) => Array.isArray(tree) ? tree.map(text).join(" ") : tree?.props ? text(tree.props.children) : typeof tree === "string" || typeof tree === "number" ? String(tree) : "";
{
  const panel = compile(read("src/components/admin/AdminPortfolioTraffic.tsx"), (id) => { if (id === "@/components/QuietLoadingIndicator") return { default: "QuietLoadingIndicator" }; assert.equal(id, "react/jsx-runtime", "presentational counters cannot fetch private data"); return { jsx, jsxs: jsx }; });
  const base = { rangeDays: 30, loading: false, error: null, report: null, onRefresh() {} };
  const error = panel.default({ ...base, error: "Offline" }); assert.match(text(error), /Offline/); assert.equal(nodes(error, (node) => node.type === "article").length, 5);
  assert.ok(nodes(error, (node) => node.type === "article").every((metric) => text(metric).includes("—")), "unavailable is never fabricated zero");
  const report = { from: "2026-11-15", to: "2026-12-15", visits: 4, bookViews: 7, gridViews: 3, projectOpens: 11, notebookSelections: 2 };
  const loaded = panel.default({ ...base, report }); assert.match(text(loaded), /\/portfolio.*\/private/); assert.match(text(loaded), /non persone uniche/); assert.match(text(loaded), /nessun recupero retroattivo/);
  assert.match(text(loaded), /mai titoli, nomi, ID o immagini/); assert.equal(nodes(loaded, (node) => node.type === "img").length, 0);
  assert.match(text(panel.default({ ...base, report, loading: true })), /ultimo report disponibile/);
}
{
  const source = read("src/components/admin/AdminAnalyticsInfo.tsx"), ast = ts.createSourceFile("AdminAnalyticsInfo.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let callback;
  const visit = (node) => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "loadPortfolio") callback = node.initializer.arguments[0].getText(ast); ts.forEachChild(node, visit); }; visit(ast); assert.ok(callback);
  const requests = [], writes = [], scope = { portfolioRequestId: { current: 0 }, rangeDays: 30,
    setPortfolioLoading: (value) => writes.push(["loading", value]), setPortfolioError: (value) => writes.push(["error", value]), setPortfolioReport: (value) => writes.push(["report", value]),
    loadPortfolioAnalyticsReport: (range) => { const request = defer(); requests.push({ ...request, range }); return request.promise; },
  };
  const api = compile(`exports.load=${callback};`, undefined, scope);
  const first = api.load(); scope.rangeDays = 7; const second = api.load();
  requests[1].resolve({ visits: 2 }); await second; requests[0].resolve({ visits: 999 }); await first;
  assert.equal(writes.filter(([key]) => key === "report").length, 1); assert.equal(writes.find(([key]) => key === "report")[1].visits, 2);
  const failed = api.load(); requests[2].reject(Error("Offline")); await failed; assert.equal(writes.filter(([key]) => key === "report").length, 1, "failure preserves the last successful counter report");
  const pending = api.load(); scope.portfolioRequestId.current++; const before = writes.length; requests[3].resolve({ visits: 888 }); await pending; assert.equal(writes.length, before, "unmount invalidates all late commits");
}
const context = read("src/contexts/InlineSiteEditingContext.tsx"); assert.match(context, /isAdmin, loading: authLoading/); assert.equal((context.match(/useAdminSession\(\)/g) ?? []).length, 1, "the already-running auth request is reused, not duplicated");
const sql = read("supabase/migrations/20260719000000_create_privacy_friendly_analytics.sql"); assert.ok(sql.includes("'navigation_click'") && sql.includes("'interface'"));
console.log("PASS: constant-only Portfolio events, consent/DEV/loopback/browser/owner/auth-pending exclusion, private-path pageview safety, complete admin-only counters, alias labels, independent stale/error-safe UI, no private metadata or external writes; existing SQL only.");
