// Actual access hooks/dialog with fake DOM/timers/repository only. No browser,
// credentials, Supabase calls, uploads, private files or remote writes.
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/components/portfolio/PortfolioAccess.tsx", import.meta.url), "utf8");
const flush = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
class Events {
  listeners = new Map();
  addEventListener(name, callback) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(callback); }
  removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
  fire(name, event = {}) { [...(this.listeners.get(name) ?? [])].forEach((callback) => callback(event)); }
  count() { return [...this.listeners.values()].reduce((sum, entries) => sum + entries.size, 0); }
}
function fixture({ lab = false } = {}) {
  const window = new Events(), document = Object.assign(new Events(), { hidden: false, body: {}, activeElement: null });
  let time = 0, nextTimer = 0, cursor = 0, reduced = false, unlocked = false, commits = 0;
  const timers = new Map(), frames = new Map(), slots = [], pending = { layout: [], effect: [] }, requests = [], portals = [];
  const dependenciesChanged = (before, after) => !before || !after || before.length !== after.length || after.some((value, index) => !Object.is(value, before[index]));
  const memo = (callback, deps) => { const index = cursor++, previous = slots[index]; if (!previous || dependenciesChanged(previous.deps, deps)) slots[index] = { value: callback(), deps }; return slots[index].value; };
  const effect = (kind, callback, deps) => { const index = cursor++, previous = slots[index]; if (!previous || dependenciesChanged(previous.deps, deps)) pending[kind].push(() => { previous?.cleanup?.(); slots[index] = { deps, cleanup: callback() }; }); };
  const react = {
    useRef(initial) { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; },
    useState(initial) { const index = cursor++; if (!slots[index]) slots[index] = { value: typeof initial === "function" ? initial() : initial }; return [slots[index].value, (value) => { slots[index].value = typeof value === "function" ? value(slots[index].value) : value; }]; },
    useCallback: (callback, deps) => memo(() => callback, deps), useMemo: memo,
    useEffect: (callback, deps) => effect("effect", callback, deps), useLayoutEffect: (callback, deps) => effect("layout", callback, deps),
  };
  const timeout = (callback, delay, interval = 0) => { const id = ++nextTimer; timers.set(id, { callback, at: time + delay, interval }); return id; };
  Object.assign(window, {
    performance: { now: () => time }, innerWidth: 1200, innerHeight: 800,
    setTimeout: (callback, delay) => timeout(callback, delay), clearTimeout: (id) => timers.delete(id),
    setInterval: (callback, delay) => timeout(callback, delay, delay), clearInterval: (id) => timers.delete(id),
    requestAnimationFrame: (callback) => { const id = ++nextTimer; frames.set(id, callback); return id; }, cancelAnimationFrame: (id) => frames.delete(id),
  });
  const repository = { PORTFOLIO_ENABLED: true, PORTFOLIO_CHANGE: "portfolio-change", isPortfolioUnlocked: () => unlocked,
    unlockPortfolio(password, valid) { const result = deferred(); requests.push({ ...result, password, valid }); return result.promise.then((ok) => { if (!ok || !valid()) return false; commits++; unlocked = true; return true; }); },
  };
  const runtime = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  const api = {};
  vm.runInNewContext(ts.transpileModule(`${source}\nexport const __physics = { stepPortfolioScatter, stepPortfolioReturn, stepPortfolioInertia, samplePortfolioQuake, createPortfolioChaos, stepPortfolioChaos };`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports: api, window, document, Math: Object.assign(Object.create(Math), { random: (() => { let index=0; return () => ((index++ % 4) + .5) / 4; })() }),
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return runtime;
      if (name === "react-dom") return { createPortal: (tree, host) => { portals.push(host); return tree; } };
      if (name === "framer-motion") return { AnimatePresence: "Presence", motion: new Proxy({}, { get: (_, key) => `motion.${String(key)}` }), useReducedMotion: () => reduced };
      if (name === "@/contexts/InlineSiteEditingContext") return { useInlineSiteEditing: () => ({ settings: { menu_color: "#123456", menu_font_family: "Original font", menu_font_size: 16, menu_letter_spacing: 0 } }) };
      if (name === "@/services/privatePortfolioRepository") return repository;
      if (name === "@/lib/privatePortfolioLab") return { PRIVATE_PORTFOLIO_LAB: lab };
      throw new Error(`Unexpected access dependency: ${name}`);
    },
  });
  const render = (callback, beforeCommit = () => {}) => { cursor = 0; pending.layout = []; pending.effect = []; const tree = callback(); beforeCommit(tree); pending.layout.forEach((run) => run()); pending.effect.forEach((run) => run()); return tree; };
  const element = () => {
    const properties = new Map(), attributes = new Map();
    return { isConnected: true, disabled: false, focused: 0, inert: false,
      style: { setProperty: (name, value) => properties.set(name, value), removeProperty: (name) => properties.delete(name), getPropertyValue: (name) => properties.get(name) ?? "" },
      setAttribute: (name, value) => attributes.set(name, value), removeAttribute: (name) => attributes.delete(name), hasAttribute: (name) => attributes.has(name),
      closest() { return this.inert ? {} : null; }, focus() { this.focused++; document.activeElement = this; document.fire("focusin", { target: this }); } };
  };
  return { api, window, document, repository, requests, portals, timers, frames, element, render,
    advance(milliseconds) { const until = time + milliseconds; while (true) { const next = [...timers].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; const [id, timer] = next; time = timer.at; if (timer.interval) timer.at += timer.interval; else timers.delete(id); timer.callback(); } time = until; },
    frame() { const queued = [...frames.values()]; frames.clear(); queued.forEach((callback) => callback(time)); },
    unmount() { slots.forEach((slot) => slot?.cleanup?.()); },
    setUnlocked(value) { unlocked = value; }, setReduced(value) { reduced = value; }, get commits() { return commits; },
  };
}
const event = (extra = {}) => ({ prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...extra });
function holdFixture(options) {
  const f = fixture(options); let api, enabled = true, opened = 0, bio = 0;
  const surface = f.element(), openVisualFlags = [];
  const leaves = Array.from({ length: 8 }, (_, index) => {
    const anchor = Object.assign(f.element(), { getBoundingClientRect: () => ({ left: f.window.innerWidth / 2 - 60, top: 125 + index * 64, width: 120, height: 24 }) });
    return Object.assign(f.element(), { offsetLeft: 0, offsetTop: 0, offsetWidth: 120, offsetHeight: 24, closest: (selector) => selector === "[data-portfolio-hold-trigger]" ? index === 0 ? anchor : null : anchor });
  });
  surface.querySelectorAll = () => leaves;
  const target = Object.assign(f.element(), { capture: null, released: [], setPointerCapture(id) { this.capture = id; }, hasPointerCapture(id) { return this.capture === id; }, releasePointerCapture(id) { this.released.push(id); this.capture = null; }, click() { if (api.shouldOpen()) bio++; } });
  const render = () => { api = f.render(() => f.api.usePortfolioHold(() => { openVisualFlags.push(surface.hasAttribute("data-portfolio-holding")); opened++; }, enabled), (result) => { result.chargeSurface.current = surface; }); return api; }; render();
  const pointer = (extra) => event({ pointerId: 7, button: 0, isPrimary: true, pointerType: "touch", clientX: 20, clientY: 20, currentTarget: target, ...extra });
  const key = (name, extra) => event({ key: name, currentTarget: target, nativeEvent: {}, repeat: false, ...extra });
  return { ...f, target, surface, leaves, openVisualFlags, render, pointer, key, get api() { return api; }, setEnabled(value) { enabled = value; render(); }, get charge() { return Number(surface.style.getPropertyValue("--portfolio-hold-charge") || 0); }, get opened() { return opened; }, get bio() { return bio; } };
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); f.advance(3999); f.api.onPointerUp(f.pointer()); f.advance(1);
  assert.equal(f.opened, 0); assert.equal(f.api.shouldOpen(), false, "an intentional hold released before the modal must not navigate BIO"); assert.equal(f.timers.size, 0); assert.equal(f.target.capture, null);
  f.api.onPointerDown(f.pointer()); f.advance(4000); assert.equal(f.opened, 1); assert.equal(f.api.shouldOpen(), false, "the triggering long-press click must not navigate BIO");
  f.api.onPointerUp(f.pointer()); f.unmount(); assert.equal(f.window.count(), 0); assert.equal(f.document.count(), 0);
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); f.advance(4000);
  f.api.onLostPointerCapture(f.pointer()); // Inert Home swallows the click entirely.
  f.setEnabled(false); f.api.onPointerDown(f.pointer()); assert.equal(f.api.shouldOpen(), true, "first BIO click after unlocking is never swallowed by an old consumed flag");
  f.api.onKeyDown(f.key("Enter")); assert.equal(f.api.shouldOpen(), true, "ordinary keyboard BIO activation remains available after unlock"); f.unmount();
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); f.api.onPointerMove(f.pointer({ clientX: 31 })); f.advance(4000);
  assert.equal(f.opened, 0); assert.equal(f.api.shouldOpen(), false, "a cancelled drag cannot accidentally navigate BIO");
  f.api.onPointerDown(f.pointer()); f.api.onPointerMove(f.pointer({ pointerId: 9, clientX: 900 })); f.api.onPointerUp(f.pointer({ pointerId: 9 })); f.advance(4000);
  assert.equal(f.opened, 1, "another finger cannot cancel or complete the owned hold"); f.unmount();
}
for (const cancel of ["blur", "visibilitychange", "portfolio:before-exit", "pointercancel", "lost", "disabled", "unmount"]) {
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); f.advance(3000); f.frame(); assert.equal(f.charge, .5);
  if (cancel === "visibilitychange") { f.document.hidden = true; f.document.fire(cancel); }
  else if (cancel === "pointercancel") f.window.fire(cancel, f.pointer());
  else if (cancel === "lost") f.api.onLostPointerCapture(f.pointer());
  else if (cancel === "disabled") f.setEnabled(false);
  else if (cancel === "unmount") f.unmount();
  else f.window.fire(cancel);
  f.advance(4000); assert.equal(f.opened, 0, `${cancel} prevents a stale four-second activation`);
  assert.equal(f.target.capture, null); assert.equal(f.timers.size, 0); assert.equal(f.surface.hasAttribute("data-portfolio-holding"), false);
  f.frame(); assert.equal(f.frames.size, 0, `${cancel} leaves no charge loop running`); if (cancel !== "unmount") f.unmount();
}
for (const name of ["Enter", " "]) {
  const f = holdFixture(), down = f.key(name), up = f.key(name);
  f.api.onKeyDown(down); f.advance(100); f.api.onKeyUp(up);
  assert.equal(down.prevented, true); assert.equal(up.prevented, true); assert.equal(f.bio, 1, "a short key press activates ordinary BIO exactly once");
  f.api.onKeyDown(f.key(name)); f.advance(2000); f.api.onKeyDown(f.key(name, { repeat: true })); f.advance(2000);
  assert.equal(f.opened, 1, "key repeats do not restart the four-second keyboard alternative");
  f.window.fire("keyup", f.key(name)); assert.equal(f.bio, 1); f.unmount();
}
{
  const f=holdFixture();f.setEnabled(false);assert.equal(f.api.startAutomatically(),false);f.setEnabled(true);
  f.document.hidden=true;assert.equal(f.api.startAutomatically(),false);f.document.hidden=false;
  assert.equal(f.api.startAutomatically(),true);assert.equal(f.api.startAutomatically(),false,"an active automatic hold cannot stack another timer");
  assert.equal(f.target.capture,null,"automatic access uses no synthetic pointer/capture");
  f.advance(1999);f.frame();assert.equal(f.charge,0);f.advance(1);f.frame();assert.equal(f.surface.hasAttribute("data-portfolio-holding"),true);
  f.advance(1999);f.frame();assert.equal(f.opened,0);f.advance(1);f.frame();assert.equal(f.opened,1,"automatic access keeps the exact four-second visual/password timeline");
  assert.equal(f.bio,0);assert.deepEqual(f.target.released,[]);f.unmount();assert.equal(f.frames.size,0);assert.equal(f.timers.size,0);
}
for(const action of ["pointerdown","keydown","blur","portfolio:before-exit","hidden","unmount"]){
  const f=holdFixture();assert.equal(f.api.startAutomatically(),true);f.advance(2500);f.frame();
  if(action==="hidden"){f.document.hidden=true;f.document.fire("visibilitychange");}
  else if(action==="unmount")f.unmount();else f.window.fire(action,event({key:"Tab"}));
  f.advance(4000);f.frame();assert.equal(f.opened,0,`${action} cancels automatic access without a stale password dialog`);
  assert.equal(f.timers.size,0);if(action!=="unmount")f.unmount();assert.equal(f.frames.size,0);
}
{
  const f=holdFixture(),privacyTarget={closest(selector){assert.equal(selector,".privacy-consent-panel,.privacy-consent-control");return {};}};
  assert.equal(f.api.startAutomatically(),true);f.advance(2200);f.frame();
  f.window.fire("pointerdown",event({target:privacyTarget}));f.window.fire("keydown",event({target:privacyTarget,key:"Enter"}));
  f.advance(1800);f.frame();assert.equal(f.opened,1,"consent pointer/keyboard choices do not cancel an active functional automatic hold");f.unmount();
}

const transformOf = (leaf) => leaf.style.getPropertyValue("transform");
const pointOf = (leaf) => transformOf(leaf).match(/translate3d\(([-.\d]+)px, ([-.\d]+)px/)?.slice(1).map(Number) ?? [0, 0];
const runFrames = (f, milliseconds) => { for (let elapsed = 0; elapsed < milliseconds; elapsed += 16) { f.advance(Math.min(16, milliseconds - elapsed)); f.frame(); } };
for (const duration of [80, 249, 250, 500, 2500]) {
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, duration); f.api.onPointerUp(f.pointer());
  assert.equal(f.api.shouldOpen(), duration < 250, `${duration} ms release is ${duration < 250 ? "an ordinary BIO tap" : "an intentional hold, never a BIO navigation"}`);
  assert.equal(f.opened, 0); runFrames(f, 1800); assert.equal(f.frames.size, 0); f.unmount();
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer());
  assert.equal(f.surface.hasAttribute("data-portfolio-holding"), false); assert.equal(f.frames.size, 1); assert.equal(f.charge, 0);
  runFrames(f, 1999); assert.equal(f.charge, 0); assert.ok(f.leaves.every((leaf) => transformOf(leaf) === ""), "all visual feedback remains idle through 1999 ms");
  runFrames(f, 1); assert.equal(f.charge, 0); assert.equal(f.surface.hasAttribute("data-portfolio-holding"), true, "visual charging starts at two seconds, not before");
  runFrames(f, 210);
  assert.ok(f.leaves.every((leaf) => transformOf(leaf) !== ""), "all titles, including the BIO leaf, vibrate in place before scattering");
  assert.ok(f.leaves.every((leaf) => Math.hypot(...pointOf(leaf)) < 4), "initial earthquake has no scatter displacement");
  assert.equal(f.target.capture, 7, "BIO button/anchor never moves away from its owned touch contact");
  runFrames(f, 290); assert.equal(f.charge, .25, "visual energy uses the real remaining two seconds of the hold");
  const firstInk = f.surface.style.getPropertyValue("--portfolio-hold-ink");
  const firstDistance = Math.hypot(...pointOf(f.leaves[1]));
  runFrames(f, 500); assert.equal(f.charge, .5); assert.equal(f.surface.style.getPropertyValue("--portfolio-hold-ink"), firstInk);assert.equal(firstInk,"rgb(150 150 150)","scattered text uses neutral gray against the darkening gradient");
  assert.ok(Math.hypot(...pointOf(f.leaves[1])) > firstDistance, "scatter energy increases as the hold charges");
  assert.notEqual(transformOf(f.leaves[0]), "", "BIO's inner leaf keeps microquaking throughout the hold");
  assert.ok(Math.hypot(...pointOf(f.leaves[0]))<6,"BIO never joins the scatter: only its inner leaf microquakes around the stationary touch anchor");
  assert.equal(new Set(f.leaves.map(transformOf)).size, f.leaves.length, "each title follows its own deterministic path/jitter");
  assert.equal(f.target.capture, 7, "moving leaves never changes the captured BIO contact");
  const beforeRelease = f.leaves.map(pointOf);
  f.api.onPointerUp(f.pointer()); assert.equal(f.surface.hasAttribute("data-portfolio-holding"), false, "release stops scatter and vibration synchronously");
  assert.equal(f.charge, .5, "pigment/ink does not disappear abruptly at release");
  assert.equal(f.surface.hasAttribute("data-portfolio-returning"), true);
  assert.deepEqual(f.leaves.map(pointOf), beforeRelease, "return starts from the actual painted jittered pose without a jump");
  runFrames(f, 260); assert.ok(f.charge > 0 && f.charge < .5);
  runFrames(f, 1540); assert.equal(f.charge, 0); assert.equal(f.frames.size, 0); assert.equal(f.timers.size, 0);
  assert.ok(f.leaves.every((leaf) => transformOf(leaf) === ""), "all leaves restore their exact untransformed home state");
  assert.equal(f.surface.hasAttribute("data-portfolio-returning"), false); f.unmount();
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, 3999); assert.equal(f.opened, 0, "3999 ms is not enough to open the password");
  const frozen = f.leaves.map(transformOf), charge = f.charge, ink = f.surface.style.getPropertyValue("--portfolio-hold-ink");
  runFrames(f, 1);
  assert.deepEqual(f.openVisualFlags, [false], "the hold loop hands ownership to the decaying modal coast when password blur opens");
  assert.equal(f.surface.hasAttribute("data-portfolio-frozen"), true);
  assert.deepEqual(f.leaves.map(transformOf), frozen, "password opens at the exact last-painted leaf positions");
  assert.equal(f.charge, charge); f.setEnabled(false);
  runFrames(f,16);assert.ok(Math.hypot(...pointOf(f.leaves[0]))>.1,"modal opening does not instantly kill the BIO microquake");
  assert.notEqual(transformOf(f.leaves[0]),frozen[0],"angular/position oscillation continues while its envelope decays");
  runFrames(f, 784); assert.equal(f.frames.size, 0); assert.equal(f.charge, charge, "modal does not drain pigments or automatically return the menu");
  assert.notDeepEqual(f.leaves.map(transformOf), frozen, "objects keep bounded momentum, then decelerate at their scattered positions");
  const resting = f.leaves.map(transformOf); runFrames(f, 1000);
  assert.equal(f.surface.style.getPropertyValue("--portfolio-hold-ink"), ink);
  assert.deepEqual(f.leaves.map(transformOf), resting, "after finite coasting there is no perpetual jitter or motion under the password");
  let returned = false; const returning = f.api.returnHome().then((completed) => { returned = completed; });
  await flush(); assert.equal(returned, false, "restoration stays pending until both positions and base colours settle");
  runFrames(f, 260); assert.equal(returned, false); assert.ok(f.charge > 0 && f.charge < charge);
  runFrames(f, 1540); await returning; assert.equal(returned, true); assert.equal(f.charge, 0);
  assert.equal(f.frames.size, 0); assert.ok(f.leaves.every((leaf) => transformOf(leaf) === ""));
  assert.equal(f.surface.hasAttribute("data-portfolio-frozen"), false); f.unmount();
}
{
  const f = holdFixture(); f.setReduced(true); f.render(); f.api.onPointerDown(f.pointer());
  runFrames(f, 3000); assert.equal(f.charge, .5, "reduced motion retains delayed time-based colour feedback");
  assert.equal(f.surface.hasAttribute("data-portfolio-holding"), false);
  assert.ok(f.leaves.every((leaf) => transformOf(leaf) === ""), "reduced motion never scatters or vibrates titles");
  f.api.onPointerUp(f.pointer()); runFrames(f, 520); assert.equal(f.frames.size, 0); f.unmount();
}
for (const action of ["blur", "visibilitychange"]) {
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, 4000);
  const frozen = f.leaves.map(transformOf), charge = f.charge;
  if (action === "visibilitychange") { f.document.hidden = true; f.document.fire(action); }
  else if (action === "lost") f.api.onLostPointerCapture(f.pointer());
  else f.window.fire(action);
  runFrames(f, 1000);
  assert.deepEqual(f.leaves.map(transformOf), frozen, `${action} cannot move frozen modal leaves`);
  assert.equal(f.charge, charge); assert.equal(f.frames.size, 0); f.unmount();
  assert.equal(f.charge, 0); assert.ok(f.leaves.every((leaf) => transformOf(leaf) === ""));
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, 4000);
  const returning = f.api.returnHome(); runFrames(f, 100); f.window.fire("blur");
  assert.equal(await returning, true, "blur can complete an active return without stranding Home's blocking gate");
  assert.equal(f.charge, 0); assert.equal(f.frames.size, 0); f.unmount();
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, 4000);runFrames(f,100);
  const pose=f.leaves.map(pointOf),returning=f.api.returnHome();
  assert.deepEqual(f.leaves.map(pointOf),pose,"closing during coasting starts the home spring at the latest actual pose");
  runFrames(f,1800);assert.equal(await returning,true);assert.equal(f.frames.size,0);assert.equal(f.charge,0);f.unmount();
}
{
  const f=holdFixture();f.setReduced(true);f.render();f.api.onPointerDown(f.pointer());runFrames(f,4000);
  assert.equal(f.frames.size,0,"reduced motion never starts a modal coasting loop");assert.ok(f.leaves.every(leaf=>transformOf(leaf)===""));
  const returning=f.api.returnHome();runFrames(f,520);assert.equal(await returning,true);assert.equal(f.charge,0);f.unmount();
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, 4000);
  const returning = f.api.returnHome(); f.unmount();
  assert.equal(await returning, false, "unmount invalidates a pending return rather than promoting stale Home state");
  assert.equal(f.frames.size, 0); assert.equal(f.timers.size, 0);
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, 3000); f.api.onPointerUp(f.pointer());
  f.api.onPointerDown(f.pointer()); assert.equal(f.charge, 0); assert.equal(f.frames.size, 1, "a new contact replaces rather than stacks the old return animation");
  assert.ok(f.leaves.every((leaf) => transformOf(leaf) === ""), "a fresh hold begins idle, not with stale scattered titles frozen during the two-second delay");
  runFrames(f, 3000); assert.equal(f.charge, .5); f.unmount(); assert.equal(f.frames.size, 0); assert.equal(f.timers.size, 0);
  assert.equal(f.surface.hasAttribute("data-portfolio-holding"), false); assert.ok(f.leaves.every((leaf) => transformOf(leaf) === ""));
}
{
  const f = holdFixture(); f.api.onPointerDown(f.pointer()); runFrames(f, 3000);
  f.window.innerWidth = 390; f.window.innerHeight = 700; f.frame();
  for (const leaf of f.leaves.slice(1)) {
    const [x, y] = pointOf(leaf), rect = leaf.closest().getBoundingClientRect();
    assert.ok(rect.left + x >= 15 && rect.left + leaf.offsetWidth + x <= 375, "resize re-bounds scatter within the viewport, including jitter safety margin");
    assert.ok(rect.top + y >= 15 && rect.top + leaf.offsetHeight + y <= 685);
  }
  f.window.visualViewport = { width: 340, height: 600, offsetLeft: 12, offsetTop: 20 }; f.frame();
  for (const leaf of f.leaves.slice(1)) {
    const [x, y] = pointOf(leaf), rect = leaf.closest().getBoundingClientRect();
    assert.ok(rect.left + x >= 27 && rect.left + leaf.offsetWidth + x <= 337, "visual viewport offsets/browser chrome are respected");
    assert.ok(rect.top + y >= 35 && rect.top + leaf.offsetHeight + y <= 605);
  }
  f.unmount();
}
{
  const f=holdFixture();f.api.onPointerDown(f.pointer());runFrames(f,3500);
  const directions=new Set();
  for(const leaf of f.leaves.slice(1)){
    const [x,y]=pointOf(leaf);assert.ok(x===0||y===0,"scatter and microquake keep each letter on a single orthogonal axis, never a diagonal");
    if(x!==0)directions.add(x>0?"right":"left");if(y!==0)directions.add(y>0?"down":"up");
  }
  assert.deepEqual([...directions].sort(),["down","left","right","up"],"per-hold randomized cardinal paths can send letters independently in all four directions");f.unmount();
}
{
  const f = fixture(), { stepPortfolioScatter: scatter, stepPortfolioReturn: spring } = f.api.__physics;
  const body = { index: 0, x: 99, y: -59, vx: 1, vy: -1, angle: 1.4, spin: 0 };
  const bounds = { left: -100, right: 100, top: -60, bottom: 60 };
  scatter(body, .04, 1, bounds); assert.equal(body.x, 100); assert.equal(body.y, -60); assert.ok(body.vx < 0 && body.vy > 0, "edge contact reflects velocity inward");
  for (let index = 0; index < 600; index++) { scatter(body, 1 / 60, 1, bounds); assert.ok(body.x >= -100 && body.x <= 100 && body.y >= -60 && body.y <= 60); }
  body.vx = 0; body.vy = 0; let settled = false;
  for (let index = 0; index < 108; index++) settled = spring(body, 1 / 60);
  assert.equal(settled, true, "the spring naturally converges before its finite safety cutoff");
  scatter(body, .04, 1, { left: 30, right: -30, top: 20, bottom: -20 });
  assert.equal(body.x, 0); assert.equal(body.y, 0, "an oversized title stays centred rather than bouncing into NaN/unstable bounds"); f.unmount();
}
{
  const f=fixture(),step=f.api.__physics.stepPortfolioInertia;
  const body={x:0,y:0,vx:1100,vy:-600},bounds={left:-1000,right:1000,top:-1000,bottom:1000};let previous=Math.hypot(body.vx,body.vy),resting=false;
  for(let i=0;i<50;i++){resting=step(body,.016,bounds);const speed=Math.hypot(body.vx,body.vy);assert.ok(speed<previous);previous=speed;}
  assert.equal(resting,true,"friction naturally settles full scatter momentum within 800ms");assert.ok(Math.hypot(body.x,body.y)>100,"coasting stops at a scattered pose, not at home");
  Object.assign(body,{x:99,y:0,vx:1100,vy:0});step(body,.04,{left:-100,right:100,top:-60,bottom:60});assert.equal(body.x,100);assert.ok(body.vx<0,"coasting edge collision reflects inward without leaving bounds");f.unmount();
}
{
  const f=fixture(),sample=f.api.__physics.samplePortfolioQuake;let before=sample(0,0,0);
  for(let elapsed=20;elapsed<=2000;elapsed+=20){
    const progress=elapsed/2000,next=sample(progress,elapsed/1000*24,0);
    assert.ok(next.amplitude>before.amplitude,"quake displacement envelope continuously grows from2s through4s, including scatter");
    assert.ok(next.angularAmplitude>before.angularAmplitude,"angular envelope continuously grows too");before=next;
  }
  const full=sample(1,1.7,2);let amplitude=full.amplitude,angular=full.angularAmplitude;
  for(let elapsed=0;elapsed<=800;elapsed+=16){
    const envelope=(1-Math.min(1,elapsed/800))**2,next=sample(1,1.7+elapsed/1000*59,2,envelope);
    assert.ok(next.amplitude<=amplitude);assert.ok(next.angularAmplitude<=angular);amplitude=next.amplitude;angular=next.angularAmplitude;
    if(elapsed===0){assert.equal(next.x,full.x);assert.equal(next.y,full.y);assert.equal(next.angle,full.angle,"modal decay begins at the same oscillation sample, not a jump");}
  }
  assert.equal(amplitude,0);assert.equal(angular,0,"both oscillations reach zero within finite modal coasting time");f.unmount();
}

const walk = (tree) => { const nodes = []; const visit = (node) => { if (!node || typeof node !== "object") return; if (Array.isArray(node)) { node.forEach(visit); return; } nodes.push(node); visit(node.props?.children); }; visit(tree); return nodes; };
// The published experience may use only remote content. Browser drafts
// remain confined to a local dev server, even when remote mode is enabled.
{
  const flag=fs.readFileSync(new URL("../src/lib/privatePortfolioLab.ts",import.meta.url),"utf8");
  for(const [dev,hostname,expected]of[[true,"localhost",true],[true,"127.0.0.1",true],[true,"127.1.2.3",true],[true,"[::1]",true],[true,"::1",true],[false,"localhost",false],[false,"127.0.0.1",false],[true,"www.studierzimmer.ch",false],[true,"127.0.0.1.example.org",false]]){
    for (const remote of [false,true]) {
      const source=flag.replaceAll("import.meta.env.DEV",String(dev)).replaceAll("import.meta.env.VITE_PRIVATE_PORTFOLIO_REMOTE",JSON.stringify(String(remote)));
      const exports={};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText,{exports,location:{hostname}});
      assert.equal(exports.PRIVATE_LOCAL_DRAFTS,expected,"drafts require a loopback dev server");
      assert.equal(exports.PRIVATE_PORTFOLIO_LAB,remote || expected,"enable the portfolio experience for remote builds");
    }
  }
}
{
  const f=fixture({lab:true}),{createPortfolioChaos:create,stepPortfolioChaos:step}=f.api.__physics;
  const plain=value=>JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(create(2,1234567)),plain(create(2,1234567)),"same body/seed produces a repeatable trajectory plan");
  assert.notDeepEqual(plain(create(2,1234567)),plain(create(3,1234567)));
  assert.notDeepEqual(plain(create(2,1234567)),plain(create(2,7654321)));
  const bodies=Array.from({length:12},(_,index)=>({index,x:0,y:0,vx:0,vy:0,chaos:create(index,1234567)}));
  assert.equal(new Set(bodies.map(body=>body.chaos.delay)).size,12,"every glyph has an individual departure delay");
  assert.equal(new Set(bodies.map(body=>body.chaos.speed)).size,12,"every glyph has an individual cruising speed");
  const bounds={left:-100000,right:100000,top:-100000,bottom:100000},departures=new Map();let turns=0;
  for(let frame=0;frame<400;frame++)for(const body of bodies){
    const before={x:body.x,y:body.y,dx:body.chaos.dx,dy:body.chaos.dy};step(body,.016,1,bounds);
    assert.ok(body.x===before.x||body.y===before.y,"one step travels on one cardinal axis, including random corners");
    assert.ok(body.vx===0||body.vy===0,"velocity never becomes diagonal");
    if((body.x!==0||body.y!==0)&&!departures.has(body.index))departures.set(body.index,frame);
    if(body.chaos.dx!==before.dx||body.chaos.dy!==before.dy){assert.equal(before.dx*body.chaos.dx+before.dy*body.chaos.dy,0,"scheduled turns are exactly90°, not reversals/arbitrary lookAt rotations");turns++;}
  }
  assert.ok(new Set(departures.values()).size>=8);assert.ok(turns>=24,"glyphs continue to change direction independently throughout modal-length travel");f.unmount();
}
{
  const f=holdFixture({lab:true}),anchor=f.leaves[0].closest();const stableRect=anchor.getBoundingClientRect();
  f.api.onPointerDown(f.pointer());runFrames(f,1999);
  assert.equal(f.charge,0);assert.ok(f.leaves.every(leaf=>transformOf(leaf)===""));
  runFrames(f,2000);assert.equal(f.opened,0);const opening=f.leaves.map(transformOf);
  runFrames(f,1);assert.equal(f.opened,1,"local chaos preserves the exact4s unlock threshold");assert.deepEqual(f.leaves.map(transformOf),opening,"modal handoff starts from the actual painted positions");
  assert.equal(f.surface.hasAttribute("data-portfolio-frozen"),false);assert.equal(f.surface.hasAttribute("data-portfolio-chaos"),true);
  assert.deepEqual(anchor.getBoundingClientRect(),stableRect);assert.equal(f.target.capture,null,"visual BIO letters never translate its stable touch/focus button");
  f.setEnabled(false);runFrames(f,1000);const afterError=f.leaves.map(transformOf);
  assert.notDeepEqual(afterError,opening);assert.equal(f.frames.size,1,"password state cannot start the old finite inertia/freeze");
  f.window.fire("keydown",event({key:"Enter",target:{closest:()=>({})}}));runFrames(f,1600);
  assert.notDeepEqual(f.leaves.map(transformOf),afterError,"password input/submission/error time never freezes the background");
  assert.ok(f.leaves.some(leaf=>leaf.style.getPropertyValue("--portfolio-hold-trail").includes(".13")),"moving glyphs paint bounded subtle trails without DOM clones");
  const paused=f.leaves.map(transformOf);f.document.hidden=true;f.document.fire("visibilitychange");assert.equal(f.frames.size,0);runFrames(f,12000);assert.deepEqual(f.leaves.map(transformOf),paused);
  f.document.hidden=false;f.document.fire("visibilitychange");f.frame();assert.deepEqual(f.leaves.map(transformOf),paused,"resume resets time, not poses: no12s simulation jump");runFrames(f,32);assert.notDeepEqual(f.leaves.map(transformOf),paused);
  f.window.fire("blur");const blurred=f.leaves.map(transformOf);runFrames(f,1000);assert.deepEqual(f.leaves.map(transformOf),blurred);f.window.fire("focus");runFrames(f,32);assert.notDeepEqual(f.leaves.map(transformOf),blurred);
  const beforeReturn=f.leaves.map(pointOf),returning=f.api.returnHome();assert.deepEqual(f.leaves.map(pointOf),beforeReturn);runFrames(f,1800);assert.equal(await returning,true);
  assert.equal(f.frames.size,0);assert.equal(f.charge,0);assert.ok(f.leaves.every(leaf=>transformOf(leaf)===""&&leaf.style.getPropertyValue("--portfolio-hold-trail")===""));assert.equal(f.surface.hasAttribute("data-portfolio-chaos"),false);
  f.unmount();assert.equal(f.window.count(),0);assert.equal(f.document.count(),0);
}
for(const action of ["cancel","exit","unmount","reduced"]){
  const f=holdFixture({lab:true});if(action==="reduced"){f.setReduced(true);f.render();}f.api.onPointerDown(f.pointer());runFrames(f,action==="cancel"?3000:4000);
  if(action==="cancel")f.api.onPointerUp(f.pointer());
  else if(action==="exit")f.window.fire("portfolio:before-exit");
  else if(action==="unmount")f.unmount();
  else {assert.equal(f.frames.size,0);assert.ok(f.leaves.every(leaf=>transformOf(leaf)===""));}
  if(action!=="reduced")runFrames(f,1800);
  assert.equal(f.frames.size,0);assert.ok(f.leaves.every(leaf=>leaf.style.getPropertyValue("--portfolio-hold-trail")===""));
  if(action!=="unmount")f.unmount();assert.equal(f.window.count(),0);assert.equal(f.document.count(),0);
}
{
  const f=fixture(),tree=f.api.PortfolioHoldText({text:"BIO EIN ERKER"}),elements=walk(tree),words=elements.filter(node=>node.props?.className==="private-hold-word"),letters=elements.filter(node=>node.props?.className==="private-hold-leaf private-hold-text");
  assert.equal(words.length,3);assert.equal(letters.length,11);assert.equal(letters.map(node=>node.props.children).join(""),"BIOEINERKER");
  assert.ok(words.every(word=>!word.props.className.includes("private-hold-leaf")),"stable word groups do not nest animated parent transforms around the independent letter leaves");f.unmount();
}
function dialogFixture(exitWork = null) {
  const f = fixture(); let open = true, closes = 0, exits = 0, tree;
  const previous = f.element(), form = f.element(), input = f.element();
  previous.inert = true; f.document.activeElement = previous;
  form.contains = (target) => [form, input].includes(target);
  form.querySelectorAll = () => [input].filter((field) => !field.disabled);
  const render = () => {
    tree = f.render(() => f.api.PortfolioPassword({ open, onClose: () => closes++, onExitComplete: () => { exits++; if (exitWork) return exitWork.promise.then(() => { previous.inert = false; }); previous.inert = false; } }), (value) => {
      for (const node of walk(value)) {
        const element = node.props?.role === "dialog" ? form : node.type === "input" ? input : null;
        if (element && node.props.ref) node.props.ref.current = element;
        if (element) element.disabled = Boolean(node.props.disabled);
      }
    }); return tree;
  }; render();
  const get = (predicate) => walk(tree).find(predicate);
  return { ...f, previous, form, input, render, get,
    setOpen(value) { open = value; render(); },
    password(value) { get((node) => node.type === "input").props.onChange({ target: { value } }); render(); },
    submitPassword() { return get((node) => node.props?.role === "dialog").props.onSubmit(event()); },
    backdrop() { const overlay = get((node) => node.props?.role === "presentation"); overlay.props.onClick(event({ target: overlay, currentTarget: overlay })); },
    exitComplete() { tree.props.onExitComplete(); },
    get closes() { return closes; }, get exits() { return exits; }, get commits() { return f.commits; },
  };
}
{
  const f = dialogFixture(); assert.equal(f.portals[0], f.document.body); assert.equal(f.document.activeElement, f.input);
  assert.equal(f.get((node) => node.type === "button"), undefined, "password dialog has no visible Enter/arrow button; the one password input retains native implicit Enter submission");
  assert.equal(f.get((node) => node.type === "input").props.type, "password");
  assert.equal(f.get((node) => node.type === "input").props.required, true);
  assert.equal(f.get((node) => node.props?.role === "presentation").props.style.color, "#969696", "password text is gray, independently of saved menu ink");
  f.password("wrong"); const pending = f.submitPassword(); f.render();
  await f.submitPassword(); assert.equal(f.requests.length, 1, "pending ref rejects duplicate submissions before another React commit");
  const tab = event({ key: "Tab" }); f.window.fire("keydown", tab); assert.equal(tab.prevented, true); assert.equal(f.document.activeElement, f.form, "busy dialog with all fields disabled still traps Tab");
  f.requests[0].resolve(false); await pending; f.render();
  assert.equal(f.get((node) => node.props?.role === "alert").props.children, "Password non corretta");
  f.document.activeElement = f.form; f.window.fire("keydown", event({ key: "Tab", shiftKey: true })); assert.equal(f.document.activeElement, f.input, "single-field dialog wraps Shift+Tab to its editable password");
  const outside = f.element(); outside.focus(); assert.equal(f.document.activeElement, f.input, "programmatic outside focus is contained too");
  f.unmount(); assert.equal(f.window.count(), 0); assert.equal(f.document.count(), 0);
}
for (const action of ["escape", "backdrop", "unmount"]) {
  const f = dialogFixture(); f.password("secret"); const pending = f.submitPassword();
  if (action === "escape") f.window.fire("keydown", event({ key: "Escape" }));
  else if (action === "backdrop") f.backdrop();
  else f.unmount();
  assert.equal(f.requests[0].valid(), false, `${action} invalidates the unlock guard synchronously, before any render/effect`);
  f.requests[0].resolve(true); await pending; assert.equal(f.commits, 0, "stale unlocks cannot commit a private session");
  assert.equal(f.closes, action === "unmount" ? 0 : 1); if (action !== "unmount") f.unmount();
}
{
  const f = dialogFixture(); f.password("old-secret"); const old = f.submitPassword(); f.backdrop(); f.setOpen(false); f.setOpen(true);
  f.password("new-secret"); const current = f.submitPassword();
  f.requests[0].resolve(true); await old; assert.equal(f.commits, 0); assert.equal(f.closes, 1);
  await f.submitPassword(); assert.equal(f.requests.length, 2, "old finally must not clear a reopened dialog's pending request");
  f.requests[1].resolve(true); await current; assert.equal(f.commits, 1); assert.equal(f.closes, 2); f.unmount();
}
{
  const f = dialogFixture(); f.password("valid-secret"); const pending = f.submitPassword(); f.requests[0].resolve(true); await pending;
  assert.equal(f.closes, 1); f.setOpen(false);
  assert.equal(f.previous.focused, 0, "closing does not try to focus an inert Home before the exit completes");
  const tab = event({ key: "Tab" }); f.window.fire("keydown", tab); assert.equal(tab.prevented, true, "modal still traps focus during its exit");
  f.exitComplete(); assert.equal(f.exits, 1); assert.equal(f.previous.focused, 0); await flush(); f.frame(); assert.equal(f.document.activeElement, f.previous);
  f.unmount(); assert.equal(f.frames.size, 0);
}
for (const action of ["settle", "reopen", "unmount"]) {
  const homeReturn = deferred(), f = dialogFixture(homeReturn);
  f.setOpen(false); f.exitComplete(); await flush(); f.frame();
  assert.equal(f.previous.focused, 0, "background exit alone cannot restore focus while frozen Home is still returning");
  if (action === "reopen") f.setOpen(true);
  else if (action === "unmount") f.unmount();
  homeReturn.resolve(); await flush(); f.frame();
  assert.equal(f.previous.focused, action === "settle" ? 1 : 0, `${action}: delayed focus belongs only to the same mounted, closed dialog generation`);
  if (action !== "unmount") f.unmount();
  assert.equal(f.frames.size, 0);
}
{
  for (const reduced of [false, true]) {
    const f = dialogFixture(); f.setReduced(reduced); f.render(); const form = f.get((node) => node.props?.role === "dialog");
    assert.equal(form.props.initial.y, reduced ? 0 : "100vh", "password enters from below the viewport, or remains still for reduced motion");
    assert.equal(form.props.animate.y, 0); assert.equal(form.props.exit.y, reduced ? 0 : "100vh", "password also exits downwards");
    if (reduced) assert.equal(form.props.transition.duration, 0);
    for (const node of walk(f.render())) for (const key of ["initial", "animate", "exit"]) {
      assert.equal(Object.hasOwn(node.props?.[key] ?? {}, "x"), false, "password no longer slides in horizontally");
      assert.equal(Object.hasOwn(node.props?.[key] ?? {}, "opacity"), false, "dialog choreography never adds an opacity fade");
    }
    f.unmount();
  }
}
{
  const f = fixture(); const access = () => f.api.usePortfolioAccess();
  assert.equal(f.render(access), false); assert.equal(f.timers.size, 0, "locked Home does not poll forever");
  f.setUnlocked(true); f.window.fire("portfolio-change"); assert.equal(f.render(access), true); assert.equal(f.timers.size, 1);
  f.setUnlocked(false); f.advance(1000); assert.equal(f.render(access), false); assert.equal(f.timers.size, 0);
  f.unmount(); assert.equal(f.window.count(), 0); assert.equal(f.document.count(), 0);
}
{
  // Evaluate the actual Home button expressions, not a copied integration:
  // ARTWORKS must always navigate normally while BIO owns the private hold.
  const homeSource = fs.readFileSync(new URL("../src/pages/PortfolioHome.tsx", import.meta.url), "utf8");
  const ast = ts.createSourceFile("PortfolioHome.tsx", homeSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const homeComponent = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "PortfolioHome");
  const homeCallbacks = ["showPassword", "closePassword", "finishPasswordExit"].map((name) => homeComponent.body.statements.find((node) => ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) => declaration.name.getText(ast) === name)).getText(ast)).join("\n");
  const flow = { passwordCycle: { current: { id: 0, open: false, alive: true } }, blocked: false, opened: false, unlocked: false, editing: false, returns: [],
    useCallback: (callback) => callback, setPasswordBlocking(value) { this.blocked = value; }, setPasswordOpen(value) { this.opened = value; },
    returnHome() { const result = deferred(); flow.returns.push(result); return result.promise; },
  };
  const flowContext = vm.createContext({ ...flow, setPasswordBlocking: (value) => { flow.blocked = value; }, setPasswordOpen: (value) => { flow.opened = value; } });
  vm.runInContext(ts.transpileModule(`${homeCallbacks}\nglobalThis.flowApi={showPassword,closePassword,finishPasswordExit};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, flowContext);
  const visibilityExpression = homeSource.match(/\{(unlocked && !editing && !passwordBlocking) && <motion\.div layout="position" key="private-portfolio"/)?.[1];
  assert.ok(visibilityExpression, "actual Home Portfolio entry is gated by completion, not raw repository unlock");
  const visible = () => vm.runInNewContext(visibilityExpression, { unlocked: flow.unlocked, editing: flow.editing, passwordBlocking: flow.blocked });
  flowContext.flowApi.showPassword(); assert.equal(flow.opened, true); assert.equal(flow.blocked, true);
  flow.unlocked = true; assert.equal(visible(), false, "synchronous session-unlock event cannot append Portfolio behind the still-open password");
  flowContext.flowApi.closePassword(); assert.equal(flow.opened, false); assert.equal(flow.blocked, true);
  assert.equal(flow.returns.length, 0, "closing starts no return until the password background has actually exited");
  const firstReturn = flowContext.flowApi.finishPasswordExit(); assert.equal(flow.returns.length, 1); assert.equal(visible(), false);
  flow.returns[0].resolve(true); await firstReturn; assert.equal(flow.blocked, false); assert.equal(visible(), true, "Portfolio appears only after titles, background and base colours finish returning");
  flow.unlocked = false; flowContext.flowApi.showPassword(); flowContext.flowApi.closePassword();
  const cancelReturn = flowContext.flowApi.finishPasswordExit(); flow.returns[1].resolve(true); await cancelReturn;
  assert.equal(visible(), false, "cancelled access returns the menu but never reveals a private entry");
  flow.unlocked = true; flowContext.flowApi.showPassword(); flowContext.flowApi.closePassword();
  const staleReturn = flowContext.flowApi.finishPasswordExit(); flowContext.flowApi.showPassword();
  flow.returns[2].resolve(true); await staleReturn; assert.equal(flow.blocked, true, "old return completion cannot unblock a newer password cycle");
  let button;
  function visit(node) {
    if (ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === "button" && node.attributes.properties.some(ts.isJsxSpreadAttribute) && node.attributes.properties.some((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(ast) === "className" && attribute.getText(ast).includes("portfolio-menu-item"))) button = node;
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.ok(button);
  let privateRow,privateLetter;
  const findPrivate=node=>{
    if(ts.isJsxOpeningElement(node)&&node.attributes.properties.some(attribute=>ts.isJsxAttribute(attribute)&&attribute.name.getText(ast)==="key"&&attribute.initializer?.getText(ast)==='"private-portfolio"'))privateRow=node;
    if(ts.isJsxOpeningElement(node)&&node.attributes.properties.some(attribute=>ts.isJsxAttribute(attribute)&&attribute.name.getText(ast)==="className"&&attribute.initializer?.getText(ast)==='"private-menu-letter"'))privateLetter=node;
    ts.forEachChild(node,findPrivate);
  };findPrivate(ast);assert.ok(privateRow);assert.ok(privateLetter);
  const attribute=(node,name)=>node.attributes.properties.find(value=>ts.isJsxAttribute(value)&&value.name.getText(ast)===name).initializer;
  assert.equal(attribute(privateRow,"exit").text,"hidden");assert.match(homeSource,/<AnimatePresence mode="popLayout">/);
  const rowVariants=vm.runInNewContext(`(${attribute(privateRow,"variants").expression.getText(ast)})`,{reduced:false});
  const letterVariants=vm.runInNewContext(`(${attribute(privateLetter,"variants").expression.getText(ast)})`);
  assert.equal(rowVariants.hidden.transition.staggerDirection,-1);assert.equal(rowVariants.hidden.transition.when,"afterChildren");
  assert.equal(letterVariants.hidden.scale,0);assert.equal(letterVariants.visible.scale,1);assert.equal(Object.hasOwn(letterVariants.hidden,"opacity"),false,"removed Portfolio letters reverse elastically rather than fading/blinking");
  const spread = button.attributes.properties.find(ts.isJsxSpreadAttribute);
  let expression = spread.expression;
  while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
  assert.ok(ts.isConditionalExpression(expression));
  assert.equal(expression.condition.right.text, "bio", "only BIO receives the four-second hold handlers");
  const handlers = { onPointerDown() {}, onKeyDown() {} }, scope = { item: { id: "artworks" }, opened: [], shouldOpen: () => false, openSection(id) { scope.opened.push(id); }, [expression.whenTrue.getText(ast)]: handlers };
  const context = vm.createContext(scope);
  assert.equal(Object.keys(vm.runInContext(spread.expression.getText(ast), context)).length, 0, "ARTWORKS receives no long-press or keyboard interceptors");
  scope.item.id = "bio"; assert.equal(vm.runInContext(spread.expression.getText(ast), context), handlers);
  const click = button.attributes.properties.find((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(ast) === "onClick").initializer.expression;
  vm.runInContext(ts.transpileModule(`globalThis.click = ${click.getText(ast)}`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, context);
  scope.item.id = "artworks"; scope.click(); assert.deepEqual(scope.opened, ["artworks"], "ARTWORKS stays direct even when the hold hook would suppress a BIO click");
  scope.item.id = "bio"; scope.click(); assert.deepEqual(scope.opened, ["artworks"], "BIO long-press release does not navigate its text page");
  scope.shouldOpen = () => true; scope.click(); assert.deepEqual(scope.opened, ["artworks", "bio"], "a short BIO tap still opens its page normally");
  assert.match(homeSource, /\{\s*shouldOpen,\s*chargeSurface,\s*returnHome,\s*startAutomatically,\s*\.\.\.portfolioHoldHandlers\s*\}/, "visual/ref/restoration/automatic API is excluded from DOM handler spreading");
  assert.match(homeSource, /<main ref=\{chargeSurface\}/);
  assert.match(homeSource, /className="private-hold-pigments" aria-hidden="true"/);
  assert.match(homeSource, /<span className="private-hold-anchor" aria-hidden="true" data-portfolio-hold-trigger=\{item.id === "bio" \? "" : undefined\}>\{item.image_url \? <img[^>]+className="portfolio-title-image private-hold-leaf"[^>]*\/> : item.id === "navigate" \? <em><PortfolioHoldText/, "BIO hit anchor stays stationary; text gets letter leaves while alpha PNG drawings stay intact");
  assert.match(homeSource,/type="button" aria-label=\{item.label\} className=\{\x60portfolio-menu-item/,"each menu button exposes its intact title rather than individual spoken letters");
  const css = fs.readFileSync(new URL("../src/styles/private-portfolio.css", import.meta.url), "utf8");
  assert.match(css, /\.private-hold-pigments\s*\{[^}]*pointer-events:\s*none;[^}]*background:\s*linear-gradient\(145deg,[^}]*rgb\(0 0 0 \/ calc\(var\(--portfolio-hold-charge, 0\) \* var\(--portfolio-hold-charge, 0\) \* 1\.04\)\)/s,"neutral gradient continuously darkens to opaque black by the end, with no hit testing");
  assert.match(css,/\.private-hold-word\s*\{[^}]*white-space:\s*pre;/,"word wrapping remains stable while individual letters scatter");
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.private-hold-leaf\s*\{\s*transform:\s*none !important;/);
  assert.match(css, /\.portfolio-home \.portfolio-menu-item:focus, \.portfolio-home \.portfolio-menu-item:focus-visible\s*\{\s*outline:\s*none;\s*box-shadow:\s*none;\s*text-decoration:\s*none;/, "BIO activation leaves no grey focus line/shadow/underline");
  assert.match(css, /\.private-password-form input[^}]+user-select:\s*text;/);
  assert.match(css, /\.private-password-overlay ::selection\s*\{\s*background:\s*transparent;/);
  assert.match(css, /\.private-password-overlay\s*\{[^}]*user-select:\s*none;[^}]*-webkit-tap-highlight-color:\s*transparent;/);
  const formRule = css.match(/\.private-password-form\s*\{([^}]+)\}/)?.[1];
  const inputRule = css.match(/\.private-password-form input\s*\{([^}]+)\}/)?.[1];
  assert.ok(formRule); assert.ok(inputRule);
  assert.match(formRule, /\bborder:\s*0;/, "password panel has no outer frame");
  assert.match(inputRule, /\bborder:\s*0;/, "password input has no visible border");
  for (const rule of [formRule, inputRule]) assert.doesNotMatch(rule, /border-(?:top|right|bottom|left)\s*:/, "no edge-specific rule restores the removed password frame/line");
}
// Run the actual Home effect against the real hook above: route readiness is
// independent of auth/settings mocks, and StrictMode replay gets one real start.
function automaticHomeFixture(overrides={}){
  const f=holdFixture(),home=fs.readFileSync(new URL("../src/pages/PortfolioHome.tsx",import.meta.url),"utf8");
  const ast=ts.createSourceFile("PortfolioHome.tsx",home,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),component=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==="PortfolioHome");
  const hook=component.body.statements.filter(ts.isExpressionStatement).map(node=>node.expression).find(node=>ts.isCallExpression(node)&&node.expression.getText(ast)==="useEffect"&&node.arguments[0].getText(ast).includes("automaticStarted.current"));assert.ok(hook);
  let cleanup,starts=0;
  const scope={window:f.window,document:f.document,automaticStarted:{current:false},menu:{current:f.element()},autoAccess:true,splash:false,loading:false,editing:false,unlocked:false,passwordBlocking:false,checkFeatured:false,featuredAvailable:true,startAutomatically:()=>{starts++;return f.api.startAutomatically();},...overrides};
  const context=vm.createContext(scope);
  vm.runInContext(ts.transpileModule(`globalThis.runAutomaticEffect=${hook.arguments[0].getText(ast)};`,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,context);
  return{...f,scope,run(next={}){cleanup?.();Object.assign(scope,next);cleanup=context.runAutomaticEffect();},cleanup(){cleanup?.();cleanup=undefined;},unmount(){cleanup?.();f.unmount();},get starts(){return starts;},get opened(){return f.opened;},get charge(){return f.charge;},get api(){return f.api;}};
}
{
  const f=automaticHomeFixture({splash:true});f.run();f.frame();assert.equal(f.starts,0,"splash cannot start automatic BIO early");
  f.run({splash:false,loading:true});f.frame();assert.equal(f.starts,0,"settings load cannot start automatic BIO early");
  f.run({loading:false,checkFeatured:true,featuredAvailable:null});f.frame();assert.equal(f.starts,0,"pending Featured/menu presence cannot start automatic BIO early");
  f.run({featuredAvailable:true});assert.equal(f.frames.size,1);f.cleanup();assert.equal(f.frames.size,0,"StrictMode cleanup cancels the tentative first frame");
  assert.equal(f.scope.automaticStarted.current,false,"an unexecuted StrictMode setup cannot consume the automatic attempt");
  f.run();f.frame();assert.equal(f.starts,1);assert.equal(f.scope.automaticStarted.current,true);
  f.run();f.frame();assert.equal(f.starts,1,"setup replay or harmless re-render never stacks another auto hold");
  runFrames(f,4000);assert.equal(f.opened,1);f.run({passwordBlocking:true});f.frame();f.run({passwordBlocking:false});f.frame();
  assert.equal(f.starts,1,"closing/canceling the password never loops automatic access on the same visit");f.unmount();assert.equal(f.frames.size,0);assert.equal(f.timers.size,0);
}
for(const blocked of [{autoAccess:false},{unlocked:true},{editing:true},{menu:{current:null}}]){
  const f=automaticHomeFixture(blocked);f.run();f.frame();assert.equal(f.starts,0,"ordinary Home/unlocked/editing/missing DOM skips automatic access");f.unmount();
}
{
  const f=automaticHomeFixture();f.run();f.window.fire("pointerdown",event());f.frame();assert.equal(f.starts,0,"user input can cancel a pending automatic frame before any hold begins");f.run();f.frame();assert.equal(f.starts,0,"user cancellation is one-shot, not an automatic retry");f.unmount();
}
{
  const f=automaticHomeFixture(),privacyTarget={closest(selector){assert.equal(selector,".privacy-consent-panel,.privacy-consent-control");return {};}};
  f.run();f.window.fire("pointerdown",event({target:privacyTarget}));assert.equal(f.scope.automaticStarted.current,false,"a consent click cannot consume the pending Home attempt");
  f.frame();assert.equal(f.starts,1);f.window.fire("keydown",event({target:privacyTarget,key:"Enter"}));runFrames(f,4000);
  assert.equal(f.opened,1,"actual Home effect and hook both allow choosing privacy without silencing automatic password access");f.unmount();
}
{
  const f=automaticHomeFixture();f.document.hidden=true;f.run();assert.equal(f.frames.size,0);f.document.hidden=false;f.document.fire("visibilitychange");f.frame();assert.equal(f.starts,1,"a hidden route waits until the real menu is visible");f.unmount();
}
{
  const f=automaticHomeFixture();f.setReduced(true);f.render();f.run();f.frame();runFrames(f,4000);assert.equal(f.opened,1,"automatic path retains4s access with reduced motion");assert.ok(f.leaves.every(leaf=>transformOf(leaf)===""));f.unmount();
}
console.log("PASS: published4s/2s BIO/manual/auto/decay preserved; DEV-loopback seeded per-letter stagger/speeds/90° turns/trails continue through password, pause hidden, spring home; focus/consent/StrictMode/reduced-motion cleanup, no network/DB.");
