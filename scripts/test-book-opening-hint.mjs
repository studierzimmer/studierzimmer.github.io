// Finite hint timing/ownership using the actual helper; no browser/assets/data.
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import assert from "node:assert/strict";
const source = fs.readFileSync(new URL("../src/components/books/bookOpeningHint.ts", import.meta.url), "utf8");
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
function fixture() {
  const timers = new Map(), listeners = new Map(), docListeners = new Map(), calls = [], consumed = { current: false };
  let time = 0, serial = 0, intent = 0, page = 0, state = "read", allowed = true, subscriber, resolvePrepare, rejectPrepare, prepares = 0;
  const listen = (map, name, fn) => { if (!map.has(name)) map.set(name, new Set()); map.get(name).add(fn); };
  const remove = (map, name, fn) => map.get(name)?.delete(fn);
  const window = { setTimeout(fn, delay) { const id = ++serial; timers.set(id, { fn, at: time + delay }); return id; }, clearTimeout: (id) => timers.delete(id), addEventListener: (name, fn) => listen(listeners, name, fn), removeEventListener: (name, fn) => remove(listeners, name, fn) };
  const document = { hidden: false, addEventListener: (name, fn) => listen(docListeners, name, fn), removeEventListener: (name, fn) => remove(docListeners, name, fn) };
  const engine = { getState: () => state, getCurrentPageIndex: () => page, flipNext() { calls.push(["open", time]); state = "flipping"; }, flipPrev() { calls.push(["close", time]); state = "flipping"; } };
  const api = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports: api, window, document });
  const options = { engine: () => engine, canRun: () => allowed, atCover: () => page === 0, intent: () => intent, consumed,
    prepare: () => { prepares++; return new Promise((resolve, reject) => { resolvePrepare = resolve; rejectPrepare = reject; }); },
    subscribe: (fn) => { subscriber = fn; return () => { subscriber = undefined; }; },
  };
  const start = () => api.scheduleBookOpeningHint(options);
  const advance = async (delta) => { const end = time + delta; for (let i = 0; i < 500; i++) { const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; time = next[1].at; timers.delete(next[0]); next[1].fn(); await flush(); } time = end; await flush(); };
  const count = () => [...listeners.values(), ...docListeners.values()].reduce((sum, entries) => sum + entries.size, 0);
  const fire = (name) => [...(listeners.get(name) ?? [])].forEach((fn) => fn({ type: name }));
  return { start, advance, consumed, calls, timers, count, fire, document, options,
    prepare: (ok = true) => resolvePrepare(ok), reject: () => rejectPrepare(Error("Offline")), notify: () => subscriber?.(),
    setPage(value) { page = value; }, setState(value) { state = value; }, setAllowed(value) { allowed = value; }, newIntent() { intent++; },
    hide() { document.hidden = true; [...(docListeners.get("visibilitychange") ?? [])].forEach((fn) => fn()); }, get prepares() { return prepares; },
  };
}
{
  const f = fixture(), stop = f.start(); assert.equal(f.prepares, 1); await f.advance(2000); assert.equal(f.calls.length, 0, "download/decode is not replaced by a timing assumption");
  f.prepare(); await flush(); await f.advance(999); assert.equal(f.calls.length, 0); await f.advance(1); assert.deepEqual(f.calls, [["open", 3000]]);
  assert.equal(f.consumed.current, true); await f.advance(849); assert.equal(f.calls.length, 1, "never reverse while the native opening fold is busy");
  f.setPage(1); f.setState("read"); await f.advance(1); await f.advance(899); assert.equal(f.calls.length, 1); await f.advance(1);
  assert.deepEqual(f.calls[1], ["close", 4750]); assert.equal(f.timers.size, 0); assert.equal(f.count(), 0); stop(); assert.equal(f.count(), 0);
}
for (const event of ["pointerdown", "keydown", "wheel", "blur", "hidden"]) {
  const f = fixture(); f.start(); f.prepare(); await flush(); await f.advance(500);
  if (event === "hidden") f.hide(); else f.fire(event);
  await f.advance(5000); assert.equal(f.calls.length, 0, `${event} cancels the invitation before opening`); assert.equal(f.timers.size, 0); assert.equal(f.count(), 0); assert.equal(f.consumed.current, true);
}
{
  const f = fixture(); f.start(); f.prepare(); await flush(); await f.advance(1000); assert.equal(f.calls.length, 1);
  f.fire("pointerdown"); f.setPage(1); f.setState("read"); await f.advance(10000); assert.equal(f.calls.length, 1, "user owns the opened page; canceled hint never closes it afterwards"); assert.equal(f.count(), 0);
}
{
  const f = fixture(), stop = f.start(); stop(); f.prepare(); await flush(); await f.advance(10000); assert.equal(f.calls.length, 0); assert.equal(f.consumed.current, false, "StrictMode cleanup before activation does not consume the one-shot invitation");
  const again = f.start(); assert.equal(f.prepares, 2); f.prepare(); await flush(); await f.advance(1000); assert.equal(f.calls.length, 1); again(); assert.equal(f.timers.size, 0); assert.equal(f.count(), 0);
}
{
  const f = fixture(); f.start(); f.prepare(false); await flush(); await f.advance(20000); assert.equal(f.calls.length, 0); assert.equal(f.timers.size, 0); assert.equal(f.count(), 0);
}
{
  const f = fixture(); f.start(); f.prepare(); await flush(); f.newIntent(); await f.advance(1000); assert.equal(f.calls.length, 0, "an already superseded intent cannot start an automatic fold"); assert.equal(f.count(), 0);
}
{
  const f = fixture(); f.start(); f.prepare(); await flush(); await f.advance(1000); await f.advance(7000); assert.equal(f.calls.length, 1); assert.equal(f.timers.size, 0); assert.equal(f.count(), 0, "abnormal native busy state is bounded and leaves no polling loop");
}
{
  const f = fixture(); f.consumed.current = true; const stop = f.start(); f.notify(); assert.equal(f.prepares, 0, "visited/consumed books never start the invitation"); stop(); assert.equal(f.count(), 0);
}
{
  const f = fixture(); f.start(); await f.advance(20000); assert.equal(f.count(), 0); assert.equal(f.timers.size, 0); f.prepare(); await flush(); assert.equal(f.calls.length, 0, "an indefinitely stalled preparation cannot retain or later replay a hint");
}
const viewer = fs.readFileSync(new URL("../src/components/books/FoldingBookViewer.tsx", import.meta.url), "utf8");
assert.match(viewer, /scheduleBookOpeningHint\(\{/); assert.match(viewer, /prefers-reduced-motion: reduce/);
assert.match(viewer, /\[autoOpenOnActivate, bookMotionClassName, imageScheduler, layoutMeasured, pages.length\]/, "automatic opening page changes do not tear down the pending re-close");
console.log("PASS: asset-ready +1s unseen-book hint, native read before900ms glimpse/reclose; visited/reduced-motion guards; input/hidden/unmount/StrictMode cancellation; bounded timers and no stale automatic closure.");
