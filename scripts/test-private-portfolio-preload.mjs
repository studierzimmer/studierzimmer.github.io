// Actual RAM cache and preload planning under offline deterministic fixtures.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read = file => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const compile = (source, require = id => { throw Error(id); }, globals = {}) => {
  const exports = {}; vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { exports, require, Blob, AbortController, ...globals }); return exports;
};
const flush = async () => { for (let index = 0; index < 60; index++) await Promise.resolve(); };
const defer = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const { createPrivateMediaCache: cache, privateMediaLimits } = compile(read("src/lib/privatePortfolioMediaCache.ts"));
assert.equal(privateMediaLimits(true, true).concurrency, 1); assert.equal(privateMediaLimits(true, false).maxBytes, 32 * 1024 * 1024); assert.equal(privateMediaLimits(false, false).maxBytes, 48 * 1024 * 1024); assert.equal(privateMediaLimits(false, false).maxPaths, 64);
{
  const work = defer(), calls = [], c = cache({ maxBytes: 32, maxPaths: 64, concurrency: 2, load: (path, signal) => { calls.push({ path, signal }); return work.promise; } });
  const abort = new AbortController(), background = c.acquire("a", { foreground: false, signal: abort.signal }).catch(error => error), foreground = c.acquire("a");
  await flush(); assert.equal(calls.length, 1); abort.abort(); assert.equal(calls[0].signal.aborted, false, "foreground join protects a healthy transfer when background intent is cancelled");
  work.resolve(new Blob(["original bytes"])); assert.match((await background).message, /cancelled/); const lease = await foreground; assert.equal(await lease.blob.text(), "original bytes");
  const warm = await c.acquire("a"); assert.equal(calls.length, 1, "warm path reuses exact original bytes without another POST"); warm.release(); lease.release(); c.clear(); assert.equal(c.usage().bytes, 0);
}
{
  const calls = [], work = new Map(), c = cache({ maxBytes: 64, maxPaths: 64, concurrency: 1, load: path => { calls.push(path); const pending = defer(); work.set(path, pending); return pending.promise; } });
  const a = c.acquire("background-a", { foreground: false }), b = c.acquire("background-b", { foreground: false }), foreground = c.acquire("foreground");
  await flush(); assert.deepEqual(calls, ["background-a"]); work.get("background-a").resolve(new Blob(["a"])); (await a).release(); await flush(); assert.deepEqual(calls, ["background-a", "foreground"]);
  work.get("foreground").resolve(new Blob(["f"])); (await foreground).release(); await flush(); work.get("background-b").resolve(new Blob(["b"])); (await b).release(); c.clear();
}
{
  let requests = 0; const c = cache({ maxBytes: 10, maxPaths: 2, concurrency: 3, load: async () => { requests++; return new Blob(["123456"]); } });
  const active = await c.acquire("active", { pin: true }), overflow = await c.acquire("overflow");
  assert.equal(overflow.retained, false); assert.equal(c.usage().bytes, 6, "protected active/pinned originals never break the strict retention budget"); overflow.release();
  const same = await c.acquire("active"); assert.equal(requests, 2, "budget pressure cannot evict an active viewer's bytes"); same.release(); active.release();
  const next = await c.acquire("next"); next.release(); assert.equal(c.usage().bytes, 6); assert.equal(c.usage().paths, 1); c.clear();
}
{
  const c = cache({ maxBytes: 1000, maxPaths: 64, concurrency: 2, load: async () => new Blob(["x"]) });
  for (let index = 0; index < 90; index++) (await c.acquire(String(index))).release();
  assert.equal(c.usage().paths, 64); assert.equal(c.usage().bytes, 64); c.clear();
}
{
  const work = defer(), c = cache({ maxBytes: 100, maxPaths: 64, concurrency: 2, load: () => work.promise });
  const pending = c.acquire("stale"); c.clear(); await assert.rejects(pending, /cancelled/); work.resolve(new Blob(["late"])); await flush(); assert.equal(c.usage().bytes, 0);
}
{
  let concurrency=3;const calls=[],waiting=new Map(),c=cache({maxBytes:100,maxPaths:64,concurrency:()=>concurrency,load:path=>{calls.push(path);const pending=defer();waiting.set(path,pending);return pending.promise;}});
  const leases=Array.from({length:8},(_,index)=>c.acquire(String(index)));await flush();assert.equal(calls.length,3,"all independent cold foreground consumers share one global3-request limit");
  concurrency=1;for(const name of ['0','1']){waiting.get(name).resolve(new Blob([name]));await flush();assert.equal(calls.length,3,'slow-connection transition does not start more work while old requests drain');}
  waiting.get('2').resolve(new Blob(['2']));await flush();assert.equal(calls.length,4);
  for(let index=3;index<8;index++){waiting.get(String(index)).resolve(new Blob([String(index)]));await flush();assert.equal(c.usage().running<=1,true);}
  (await Promise.all(leases)).forEach(lease=>lease.release());c.clear();
}
{
  const calls=[],c=cache({maxBytes:12,maxPaths:2,concurrency:1,load:async path=>{calls.push(path);return new Blob(['123456']);}});
  for(const name of ['a','b','a','c','a','b'])(await c.acquire(name)).release();assert.deepEqual(calls,['a','b','c','b'],'least-recently-used idle entry is evicted, not the recently reused original');c.clear();
}
{
  let count=0;const c=cache({maxBytes:10,maxPaths:64,concurrency:1,load:async()=>{if(++count===1)throw Error('offline');return new Blob(['retry']);}});
  await assert.rejects(c.acquire('retry'),/offline|unavailable/);(await c.acquire('retry')).release();assert.equal(count,2,'a failed request never poisons later explicit retry');c.clear();
}
const path = index => `media/00000000-0000-4000-8000-${String(index).padStart(12, "0")}.jpg`;
const sections = [{ id: "books", kind: "notebook", notebooks: [{ id: "long", pages: Array.from({ length: 300 }, (_, index) => path(index)) }, { id: "other", pages: [path(400)] }] }, { id: "grid", kind: "grid", projects: Array.from({ length: 20 }, (_, index) => ({ id: String(index), images: [path(500 + index * 4), path(501 + index * 4), path(502 + index * 4), path(503 + index * 4)] })) }];
const manifest = { sections };
const planning = compile(read("src/lib/privatePortfolioPreloadPlan.ts"), id => {
  assert.equal(id, "@/services/privatePortfolioRepository"); return { getPortfolioSections: value => value.sections };
});
const plan = planning.privatePortfolioPreloadPlan(manifest);
assert.deepEqual(Array.from(plan.slice(0, 3), item => item.path), [path(0), path(1), path(2)]);
assert.ok(plan.every((item, index) => index === 0 || item.stage >= plan[index - 1].stage));
assert.equal(plan.filter(item => Number(item.path.slice(-16, -4)) < 300).length, 7, "300-page notebook warms only cover/spread and four nearby pages");
assert.equal(plan.filter(item => item.stage === 1).length, 12, "grid warming is limited to likely first-visible covers");
assert.equal(new Set(plan.map(item => item.path)).size, plan.length); assert.ok(plan.length <= 64);
assert.equal(planning.privatePortfolioPreloadPlan(manifest, true).length, 6, "saveData/2g uses a small queue, not the whole catalogue");
{
  const controller = new AbortController(), order = [], released = [];
  const finish = await planning.runPrivatePortfolioPreload(plan, { concurrency: 2, signal: controller.signal, valid: () => !controller.signal.aborted, full: () => false, yield: async () => {}, load: async item => { order.push(item.stage); return { retained: true, release: () => released.push(item.path) }; } });
  assert.deepEqual(order, Array.from(plan, item => item.stage), "phase barriers keep pages → grid covers → notebook covers → next pages/peeks priority");
  assert.equal(released.length, plan.length - 3, "only the first visible spread remains pinned"); controller.abort(); assert.equal(released.length, plan.length); finish(); assert.equal(released.length, plan.length);
}
{
  const controller = new AbortController(), calls = [];
  controller.abort(); await planning.runPrivatePortfolioPreload(plan, { concurrency: 1, signal: controller.signal, valid: () => false, full: () => false, yield: async () => {}, load: async item => { calls.push(item.path); return { retained: true, release() {} }; } }); assert.deepEqual(calls, []);
}
class Events {
  listeners = new Map();
  addEventListener(name, callback) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(callback); }
  removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
  fire(name) { [...(this.listeners.get(name) ?? [])].forEach(callback => callback()); }
  count() { return [...this.listeners.values()].reduce((sum, entries) => sum + entries.size, 0); }
}
function componentFixture({ lab = true, slow = true, waiting } = {}) {
  const browser = new Events(), document = Object.assign(new Events(), { hidden: false }), idle = new Map(), media = [], releases = [], reads = [], ocean = [];
  let unlocked = false, epoch = 0, id = 0, cleanup;
  const schedule = callback => { const key = ++id; idle.set(key, callback); queueMicrotask(() => { if (idle.has(key)) { idle.delete(key); callback(); } }); return key; };
  Object.assign(browser, { innerWidth: 390, requestIdleCallback: schedule, cancelIdleCallback: key => idle.delete(key), setTimeout: schedule, clearTimeout: key => idle.delete(key) });
  const api = compile(read("src/components/portfolio/PrivatePortfolioPreload.tsx"), name => {
    if (name === "react") return { useEffect: callback => { cleanup = callback(); } };
    if (name === "@/lib/privatePortfolioLab") return { PRIVATE_PORTFOLIO_LAB: lab };
    if (name === "@/lib/privatePortfolioPreloadPlan") return planning;
    if (name === "@/lib/oceanPreload") return { preloadOceanExperience: async options => { assert.equal(options.intent, false); ocean.push(options); } };
    if (name === "@/services/privatePortfolioRepository") return {
      PORTFOLIO_DEMO: false, PORTFOLIO_CHANGE: "private-change", isPortfolioUnlocked: () => unlocked, getPortfolioSessionEpoch: () => epoch,
      readPortfolio: () => { reads.push(1); return waiting ?? Promise.resolve(manifest); },
      privatePortfolioMediaCacheUsage: () => ({ bytes: 0, maxBytes: 32 * 1024 * 1024 }),
      prefetchPortfolioMedia: async (path, signal, pin) => { media.push({ path, signal, pin }); return { retained: true, release: () => releases.push(path) }; },
    };
    throw Error(`Unexpected preload dependency: ${name}`);
  }, { window: browser, document, navigator: { connection: { saveData: slow } }, Image: class { constructor() { throw Error("No eager bitmap decoding"); } } });
  api.default();
  return { browser, document, media, releases, reads, ocean, unlock() { unlocked = true; epoch++; browser.fire("private-change"); }, lock() { unlocked = false; epoch++; browser.fire("private-change"); }, unmount() { cleanup?.(); } };
}
{
  const f = componentFixture(); await flush(); assert.equal(f.reads.length, 0); assert.equal(f.media.length, 0); assert.equal(f.ocean.length, 0, "nothing private/Ocean is requested before authorization");
  f.unlock(); assert.equal(f.reads.length, 1, "successful password event starts the authenticated plan immediately"); await flush(); await flush();
  assert.deepEqual(f.media.slice(0, 3).map(item => item.path), [path(0), path(1), path(2)]); assert.equal(f.media.length, 6); assert.equal(f.ocean.length, 0, "saveData does not download the Ocean behind the visitor");
  f.document.hidden = true; f.document.fire("visibilitychange"); assert.equal(f.releases.length, 6); assert.ok(f.media.every(item => item.signal.aborted)); f.unmount(); assert.equal(f.browser.count() + f.document.count(), 0);
}
{
  const waiting = defer(), f = componentFixture({ waiting: waiting.promise }); f.unlock(); f.lock(); waiting.resolve(manifest); await flush(); assert.equal(f.media.length, 0, "late authorized read cannot start requests after lock/cancellation"); f.unmount();
}
{
  const f = componentFixture({ lab: false }); f.unlock(); await flush(); assert.equal(f.reads.length, 0); assert.equal(f.browser.count() + f.document.count(), 0); f.unmount();
}
{
  const f = componentFixture({ slow: false }); f.unlock(); for (let index = 0; index < 8; index++) await flush(); assert.equal(f.ocean.length, 1, "fast authorized idle path primes assets only, without an intent/Canvas/audio entry"); f.browser.fire("pagehide"); assert.ok(f.media.every(item => item.signal.aborted)); f.unmount();
}
assert.match(read("src/App.tsx"), /InlineSiteEditingProvider><AppViewport\s*\/>\{PRIVATE_PORTFOLIO_LAB && <Suspense fallback=\{null\}><PrivatePortfolioPreload/);
console.log("PASS: auth-only immediate preload, bounded priority phases, no hidden/late/production work, asset-only Ocean; epoch RAM cache single-flight, foreground priority/joins, refcounts/pins/strict bytes+64-path LRU and cancellation. Offline only.");
