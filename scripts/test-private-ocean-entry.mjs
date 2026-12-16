// Actual DEV-only hook/controller with isolated React, DOM, world and media
// mocks. No browser, real Canvas, network, credentials or database mutations.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read = file => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
class Events {
  listeners = new Map();
  addEventListener(name, callback) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(callback); }
  removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
  dispatchEvent(event) { for (const fn of [...(this.listeners.get(event.type) ?? [])]) { fn(event); if (event.immediate) break; } return !event.defaultPrevented; }
  fire(type, extra = {}) { const event = { type, cancelable: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { this.immediate = true; }, stopPropagation() { this.stopped = true; }, ...extra }; this.dispatchEvent(event); return event; }
  count() { return [...this.listeners.values()].reduce((sum, values) => sum + values.size, 0); }
}
class CustomEvent { constructor(type, options = {}) { Object.assign(this, { type, defaultPrevented: false }, options); } preventDefault() { if (this.cancelable) this.defaultPrevented = true; } }
function runtime() {
  const slots = [], pending = { layout: [], effect: [] }; let cursor = 0;
  const changed = (a, b) => !a || !b || a.length !== b.length || b.some((value, i) => !Object.is(value, a[i]));
  const memo = (fn, deps) => { const i = cursor++, old = slots[i]; if (!old || changed(old.deps, deps)) slots[i] = { value: fn(), deps }; return slots[i].value; };
  const effect = (kind, fn, deps) => { const i = cursor++, old = slots[i]; if (!old || changed(old.deps, deps)) pending[kind].push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); };
  return { hooks: {
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
    useState(initial) { const i = cursor++; if (!slots[i]) slots[i] = { value: typeof initial === "function" ? initial() : initial }; return [slots[i].value, value => { slots[i].value = typeof value === "function" ? value(slots[i].value) : value; }]; },
    useCallback: (fn, deps) => memo(() => fn, deps), useMemo: memo, useId: () => "test-id",
    useEffect: (fn, deps) => effect("effect", fn, deps), useLayoutEffect: (fn, deps) => effect("layout", fn, deps),
  }, render(fn, commit = () => {}) { cursor = 0; pending.layout = []; pending.effect = []; const tree = fn(); commit(tree); pending.layout.forEach(run => run()); pending.effect.forEach(run => run()); return tree; }, unmount() { slots.forEach(slot => slot?.cleanup?.()); } };
}
const jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
function clock(window) {
  const timers = new Map(); let now = 0, id = 0;
  window.setTimeout = (fn, delay) => { timers.set(++id, { fn, at: now + delay }); return id; }; window.clearTimeout = id => timers.delete(id);
  return { timers, advance(ms) { const until = now + ms; for (;;) { const next = [...timers].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; const [id, timer] = next; timers.delete(id); now = timer.at; timer.fn(); } now = until; } };
}
const manifest = { book: { title: "", pages: [], format: "square" }, projects: [], sections: [] };
class HookEvents extends Events {
  captures = new WeakMap();
  addEventListener(name, callback, options) { super.addEventListener(name, callback); this.captures.set(callback, options === true || Boolean(options?.capture)); }
  dispatchEvent(event) { for (const fn of [...(this.listeners.get(event.type) ?? [])].sort((a, b) => Number(this.captures.get(b)) - Number(this.captures.get(a)))) { fn(event); if (event.immediate) break; } return !event.defaultPrevented; }
}
function nativeBookClaim(window, mode) {
  const source = read("src/components/books/FoldingBookViewer.tsx"), tree = ts.createSourceFile("viewer.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const owner = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "FoldingBookViewer"), effect = owner.body.statements.find(node => ts.isExpressionStatement(node) && node.getText(tree).includes("const claimBookDrag ="));
  let state = "user_fold", held = false, calc = true, leaf = 3, scheduled = 0, cleanup;
  const ui = { touchPoint: {} }, activeGestureRef = { current: { pointerId: 7, mode } }, lastTapRef = { current: { time: 123 } }, suppressPageFlipRef = { current: false }, intent = { current: 1 };
  const controller = { reset() { calc = false; }, setState(next) { state = next; } }, render = { finishAnimation() { if (calc) leaf++; }, setBottomPage() {}, setFlippingPage() {}, clearShadow() {} };
  const native = { getState: () => state, getUI: () => ui, userStop() { held = false; }, getFlipController: () => controller, getRender: () => render };
  vm.runInNewContext(compile(effect.getText(tree)), { window, useEffect: run => { cleanup = run(); }, book: { id: "private-book" }, bookRef: { current: { pageFlip: () => native } }, activeGestureRef, magnifierOpenRef: { current: false }, zoomClosingRef: { current: false }, focusedCommentRef: { current: null }, commentDraftRef: { current: null }, commentMode: false,
    viewerOwnsNativeTapRef: { current: false }, viewGestureNativeBlockedRef: { current: false }, lastTapRef, pageTurnIntentRef: intent, suppressPageFlipRef, clearTapTimer: () => { intent.current++; } });
  const pointerEnd = () => { suppressPageFlipRef.current = false; if (activeGestureRef.current) scheduled++; }, touchEnd = () => { if (held || ui.touchPoint) leaf++; };
  window.addEventListener("pointerup", pointerEnd, true); window.addEventListener("touchend", touchEnd);
  return { start() { window.setTimeout(() => { if (ui.touchPoint) held = true; }, 250); }, setState(value) { state = value; }, get held() { return held; }, get state() { return state; }, get leaf() { return leaf; }, get scheduled() { return scheduled; }, ui, activeGestureRef, lastTapRef, intent,
    cleanup() { cleanup(); window.removeEventListener("pointerup", pointerEnd, true); window.removeEventListener("touchend", touchEnd); } };
}
function entryFixture({ enabled = true, bookId = "private-book", page = true, lab = true, nativeMode } = {}) {
  const window = new HookEvents(), document = Object.assign(new HookEvents(), { body: {}, hidden: false, querySelector: () => null }), react = runtime(), timer = clock(window), captures = new Set();
  document.documentElement = { setPointerCapture: id => captures.add(id), hasPointerCapture: id => captures.has(id), releasePointerCapture: id => captures.delete(id) };
  const book = nativeMode ? nativeBookClaim(window, nativeMode) : null;
  let claims = 0, releases = 0, unlocked = true, epoch = 5, blocked = false, importCount = 0, claimAllowed = true;
  const root = { current: { isConnected: true, contains: () => true } }, target = { closest: selector => selector === "[data-book-page-id]" && page ? {} : null };
  const props = { root, manifest, enabled, bookId, onClaim: () => { claims++; return claimAllowed; }, onRelease: () => releases++ };
  const api = {}, module = { default: () => null, preloadPrivateOceanLab: async () => {} };
  vm.runInNewContext(compile(read("src/components/portfolio/ocean/usePrivateOceanEntry.tsx")), { exports: api, window, document, CustomEvent, require: id => {
    if (id === "react") return react.hooks; if (id === "react/jsx-runtime") return jsx; if (id === "react-dom") return { createPortal: tree => tree };
    if (id === "@/lib/privatePortfolioLab") return { PRIVATE_PORTFOLIO_LAB: lab };
    if (id === "@/services/privatePortfolioRepository") return { getPortfolioSessionEpoch: () => epoch, isPortfolioUnlocked: () => unlocked };
    if (id === "@/components/QuietLoadingIndicator") return { default: "quiet-loader" }; if (id === "./PrivateOceanLab") { importCount++; return module; } throw Error(id);
  } });
  document.querySelector = () => blocked ? {} : null;
  const render = () => react.render(() => api.usePrivateOceanEntry(props)); let hook = render();
  const pointer = extra => ({ pointerId: 7, isPrimary: true, button: 0, clientX: 20, clientY: 40, pointerType: "touch", target, ...extra });
  return { window, document, props, timer, pointer, captures, book, render() { hook = render(); return hook; }, get hook() { return hook; }, get claims() { return claims; }, get releases() { return releases; }, get imports() { return importCount; }, setBlocked(value) { blocked = value; }, setUnlocked(value) { unlocked = value; }, setEpoch(value) { epoch = value; }, vetoOnClaim() { claimAllowed = false; }, unmount() { react.unmount(); book?.cleanup(); } };
}
{
  const f = entryFixture(); const down = f.pointer(); f.hook.onPointerDownCapture(down); f.timer.advance(1999); assert.equal(f.claims, 0); assert.equal(down.defaultPrevented, undefined, "native flip/tap untouched before 2s");
  f.window.fire("pointerup", f.pointer()); f.timer.advance(1); assert.equal(f.claims, 0); assert.equal(f.hook.active, false); f.unmount(); assert.equal(f.window.count(), 0); assert.equal(f.document.count(), 0); assert.equal(f.timer.timers.size, 0);
}
for (const reason of ["move", "multitouch", "blur", "zoom", "changed-book", "locked", "epoch"]) {
  const f = entryFixture(); f.hook.onPointerDownCapture(f.pointer());
  if (reason === "move") f.window.fire("pointermove", f.pointer({ clientX: 29 }));
  if (reason === "multitouch") f.window.fire("pointerdown", f.pointer({ pointerId: 8 }));
  if (reason === "blur") f.window.fire("blur"); if (reason === "zoom") f.setBlocked(true);
  if (reason === "changed-book") f.props.bookId = "other"; if (reason === "locked") f.setUnlocked(false); if (reason === "epoch") f.setEpoch(6);
  f.timer.advance(2000); assert.equal(f.claims, 0, reason + " cancels before claim"); f.unmount();
}
{
  const f = entryFixture(); f.window.addEventListener("book-deck-drag-claim", event => event.preventDefault()); f.hook.onPointerDownCapture(f.pointer()); f.timer.advance(2000); f.render(); assert.equal(f.claims, 0); assert.equal(f.hook.active, false); f.unmount();
}
{
  const f = entryFixture(); f.hook.onPointerDownCapture(f.pointer()); f.timer.advance(2000); await flush(); f.render(); assert.equal(f.claims, 1); assert.equal(f.hook.active, true); assert.equal(f.hook.layer.props.holding, true);
  f.window.fire("touchstart", { changedTouches: [{ identifier: 42 }], touches: [{}] });
  const up = f.window.fire("pointerup", f.pointer()); f.render(); assert.equal(up.defaultPrevented, true); assert.equal(f.hook.layer.props.holding, false); assert.equal(f.hook.layer.props.canCommit(), false);
  const compat = f.window.fire("touchend", { changedTouches: [{ identifier: 42 }] }); assert.equal(compat.defaultPrevented, true, "owned compatibility release cannot flip the native book");
  f.hook.layer.props.onClosed(); f.render(); assert.equal(f.releases, 1); assert.equal(f.hook.active, false); f.unmount();
}
{
  const f = entryFixture({ bookId: undefined, page: false }); delete f.props.bookId; f.hook.onPointerDownCapture(f.pointer()); f.timer.advance(2000); await flush(); f.render(); assert.equal(f.claims, 1, "empty private notebook background is eligible");
  assert.equal(f.hook.layer.props.canCommit(), true); f.hook.layer.props.onCommitted(); f.window.fire("pointerup", f.pointer()); f.render(); assert.equal(f.hook.active, true, "full commit survives release without routing"); f.hook.layer.props.onClosed(); f.unmount();
}
{
  const f = entryFixture(); f.hook.onPointerDownCapture(f.pointer()); f.timer.advance(2000); await flush(); f.render();
  const within = f.window.fire("pointermove", f.pointer({ clientX: 28 })); f.render(); assert.equal(f.hook.layer.props.holding, true, "8px boundary remains eligible"); assert.equal(within.defaultPrevented, true);
  const outside = f.window.fire("pointermove", f.pointer({ clientX: 29 })); f.render(); assert.equal(f.hook.layer.props.holding, false, "movement after claim reverses the unfinished aperture"); assert.equal(f.hook.layer.props.canCommit(), false); assert.equal(outside.defaultPrevented, true); assert.equal(outside.immediate, true);
  const compat = f.window.fire("touchend", { changedTouches: [{ identifier: 42 }] }); assert.equal(compat.defaultPrevented, true, "cancelled hold still owns the native release"); f.hook.layer.props.onClosed(); f.unmount();
}
{
  const f = entryFixture(); f.hook.onPointerDownCapture(f.pointer()); f.timer.advance(2000); await flush(); f.render(); f.hook.layer.props.onCommitted(); f.window.fire("pointermove", f.pointer({ clientX: 200 })); f.render(); assert.equal(f.hook.layer.props.holding, true, "drift after full commit does not cancel the world"); f.hook.layer.props.onClosed(); f.unmount();
}
{
  const f = entryFixture({ lab: false }); f.hook.onPointerDownCapture(f.pointer()); f.timer.advance(10000); await flush(); assert.equal(f.imports, 0); assert.equal(f.claims, 0); f.unmount();
}
{
  const f = entryFixture({ nativeMode: "page" }); f.hook.onPointerDownCapture(f.pointer()); f.book.start(); f.timer.advance(1999); assert.equal(f.book.held, true); assert.equal(f.captures.size, 0);
  f.timer.advance(1); await flush(); f.render(); assert.equal(f.claims, 1); assert.equal(f.book.state, "read"); assert.equal(f.book.leaf, 3); assert.equal(f.book.held, false); assert.equal(f.book.ui.touchPoint, null); assert.equal(f.book.activeGestureRef.current, null); assert.equal(f.book.lastTapRef.current.time, 0); assert.ok(f.book.intent.current > 1); assert.equal(f.captures.has(7), true);
  // The actual viewer capture handler runs first, but has no surviving tap to
  // schedule. Its PageFlip bubble listener must never receive this touchend.
  f.window.fire("pointerup", f.pointer()); f.window.fire("touchend", { changedTouches: [{ identifier: 42 }] }); assert.equal(f.book.scheduled, 0); assert.equal(f.book.leaf, 3); assert.equal(f.captures.size, 0);
  f.hook.layer.props.onClosed(); f.render(); assert.equal(f.releases, 1); f.unmount();
}
for (const mode of ["zoom-slider", "flipping"]) {
  const f = entryFixture({ nativeMode: mode === "flipping" ? "page" : mode }); f.hook.onPointerDownCapture(f.pointer()); f.book.start(); if (mode === "flipping") f.book.setState("flipping"); f.timer.advance(2000); f.render();
  assert.equal(f.claims, 0); assert.equal(f.hook.active, false); assert.ok(f.book.activeGestureRef.current, "a real native zoom/committed fold veto cannot lose its original gesture"); assert.equal(f.book.leaf, 3); f.unmount();
}
{
  const f = entryFixture(); let joystickEnds = 0;
  f.window.addEventListener("pointerup", () => joystickEnds++);
  f.hook.onPointerDownCapture(f.pointer({ pointerId: 1, pointerType: "mouse" })); f.timer.advance(2000); await flush(); f.render(); f.hook.layer.props.onCommitted();
  f.window.fire("pointerup", f.pointer({ pointerId: 1, pointerType: "mouse" })); f.window.fire("mouseup"); f.render(); assert.equal(f.hook.active, true); assert.equal(joystickEnds, 0);
  assert.equal(f.window.fire("click", { detail: 0 }).defaultPrevented, false, "keyboard activation remains usable before the next physical contact");
  f.window.fire("pointerdown", f.pointer({ pointerId: 1, pointerType: "mouse" })); const nextUp = f.window.fire("pointerup", f.pointer({ pointerId: 1, pointerType: "mouse" }));
  assert.equal(nextUp.defaultPrevented, false); assert.equal(joystickEnds, 1, "committed hold release cannot swallow the next mouse-id=1 joystick/camera release"); assert.equal(f.window.fire("click", { pointerId: 1 }).defaultPrevented, false); f.unmount();
}
{
  const f = entryFixture({ nativeMode: "page" }); f.hook.onPointerDownCapture(f.pointer()); f.book.start(); f.timer.advance(2000); await flush(); f.render();
  f.window.fire("pointermove", f.pointer({ clientX: 29 })); f.render(); f.hook.layer.props.onClosed(); f.render(); assert.equal(f.hook.active, false);
  assert.equal(f.window.fire("pointerup", f.pointer()).defaultPrevented, true, "fast reversal keeps the still-held original contact consumed after the UI returns");
  assert.equal(f.window.fire("touchend", { changedTouches: [{ identifier: 42 }] }).defaultPrevented, true); assert.equal(f.window.fire("mousedown").defaultPrevented, true); assert.equal(f.window.fire("mouseup").defaultPrevented, true); assert.equal(f.window.fire("click", { pointerId: 7 }).defaultPrevented, true); assert.equal(f.book.leaf, 3); assert.equal(f.book.scheduled, 0); f.unmount();
}
{
  const f = entryFixture(); f.hook.onPointerDownCapture(f.pointer()); assert.equal(f.window.fire("contextmenu", { target: f.pointer().target }).defaultPrevented, true);
  f.render(); f.timer.advance(2000); await flush(); f.render(); f.props.enabled = false; f.render(); assert.equal(f.hook.layer.props.holding, true, "parent moving=true after a successful claim must not cancel the owned aperture"); f.unmount();
}
{
  const f = entryFixture(); f.hook.onPointerDownCapture(f.pointer()); f.timer.advance(2000); await flush(); f.render(); f.hook.layer.props.onCommitted();
  f.window.fire("pointerdown", f.pointer({ pointerId: 1, pointerType: "mouse" })); assert.equal(f.window.fire("mousedown").defaultPrevented, false, "a genuine independent mouse may control the committed world while the opening touch is still held");
  assert.equal(f.window.fire("pointerup", f.pointer({ pointerId: 1, pointerType: "mouse" })).defaultPrevented, false); f.window.fire("pointerup", f.pointer()); f.render(); assert.equal(f.hook.active, true); f.unmount();
}
if (process.argv.includes("--hook-only")) { console.log("PASS: real native PageFlip claim/veto, passive 2s eligibility, stable captured hold, exact original release/click ownership, committed mouse reuse and cleanup (hook-only)."); process.exit(0); }
function walk(tree, fn) { if (!tree || typeof tree !== "object") return; fn(tree); const children = tree.props?.children; (Array.isArray(children) ? children : [children]).flat(Infinity).forEach(child => walk(child, fn)); }
function labFixture({ reduced = false, pendingReverse = false } = {}) {
  const window = new Events(), document = Object.assign(new Events(), { hidden: false }), timer = clock(window), react = runtime(), calls = [], animations = [], ready = deferred();
  let unlocked = true, epoch = 5, committed = 0, closed = 0, config = null;
  function element() { const attrs = new Map(), classes = new Set(), children = []; return { style: {}, inert: false, isConnected: true, children, classList: { contains: name => classes.has(name), add: name => classes.add(name), remove: name => classes.delete(name) }, setAttribute(name, value) { attrs.set(name, value); }, getAttribute: name => attrs.get(name) ?? null, hasAttribute: name => attrs.has(name), removeAttribute: name => attrs.delete(name), querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 30, top: 50, right: 330, bottom: 450, width: 300, height: 400 }), appendChild(child) { children.push(child); child.isConnected = true; child.parent = this; }, remove() { this.isConnected = false; }, cloneNode() { return element(); }, closest: () => null, animate(frames, timing) { const done = deferred(); done.promise.catch(() => {}); const animation = { frames, timing, currentTime: 3000, playbackRate: 1, effect: { getTiming: () => timing, updateTiming(value) { Object.assign(timing, value); } }, pause() {}, play() { if (this.playbackRate < 0 && !pendingReverse) done.resolve(); }, cancel() { done.reject(Error("cancelled")); }, finished: done.promise, finish: done.resolve }; animations.push(animation); if (timing.duration === 180) queueMicrotask(done.resolve); return animation; } }; }
  const root = element(), stage = element(), app = element(), host = element(), circle = element(), page = element(); root.querySelectorAll = () => [page]; root.closest = () => stage; root.style = { visibility: "visible", pointerEvents: "auto", backgroundColor: "white" };
  document.body = element(); document.createElement = element; document.querySelector = () => null; document.getElementById = id => id === "root" ? app : id === "global-sky-ocean-bg" ? host : null;
  const props = { root: { current: root }, manifest, holding: true, canCommit: () => props.holding, onCommitted: () => committed++, onClosed: () => closed++ }, api = {};
  const computed = node => ({ visibility: "visible", display: "block", font: "16px SuisseIntl", color: "gray", transform: node.style.transform ?? "none" });
  vm.runInNewContext(compile(read("src/components/portfolio/ocean/PrivateOceanLab.tsx")), { exports: api, window, document, innerWidth: 1200, innerHeight: 800, getComputedStyle: computed, crypto: { getRandomValues: array => (array[0] = 123, array) }, CustomEvent, AbortController, require: id => {
    if (id === "react") return react.hooks; if (id === "react/jsx-runtime") return jsx; if (id === "framer-motion") return { useReducedMotion: () => reduced };
    if (id === "@/lib/privatePortfolioLab") return { PRIVATE_PORTFOLIO_LAB: true };
    if (id === "@/components/SkyOceanBackground") return { preloadOceanAssets: async () => calls.push("assets") };
    if (id === "@/components/ocean/useOceanControlsTransition") return { useOceanControlsTransition: () => ({ busy: () => false, phase: "visible" }) };
    if (id === "@/components/ocean/oceanWorldHost") return { prepareOceanWorld: () => (calls.push("prepare"), ready.promise), activateOceanWorld: () => (calls.push("activate"), host), cancelOceanWorldPreparation: () => calls.push("cancel") };
    if (id === "@/components/SiteEditControl") return { useInlineSiteEditing: () => ({ settings: {} }) };
    if (id === "@/services/privatePortfolioRepository") return { getPortfolioSessionEpoch: () => epoch, isPortfolioUnlocked: () => unlocked, PORTFOLIO_CHANGE: "portfolio-change" };
    if (id === "./privateCatalog") return { flattenPrivateCatalog: () => [{ key: "private-entry", title: "Private image", kind: "project" }] };
    if (id === "./privateOceanCatalogStore") return { setPrivateOceanCatalog: value => { calls.push(value ? "catalog" : "purge"); config = value; } };
    if (id === "@/services/characterRepository") return { listPublishedCharacters: async () => [] };
    if (id.endsWith(".css")) return {}; if (id === "@/components/books/PublicBookLibrary") return { libraryStyles: "" };
    return { default: id, PrivateLabProjectMedia: "project-media" };
  } });
  let tree; const render = () => { tree = react.render(() => api.default(props), tree => walk(tree, node => { if (node.type === "circle") node.props.ref.current = circle; })); return tree; }; render();
  return { calls, animations, window, document, root, host, props, timer, render, ready, get tree() { return tree; }, get config() { return config; }, get committed() { return committed; }, get closed() { return closed; }, lock() { unlocked = false; epoch++; window.fire("portfolio-change"); }, unmount: react.unmount };
}
{
  const f = labFixture(); assert.equal(f.root.style.visibility, "hidden"); assert.equal(f.root.inert, true); assert.deepEqual(f.calls, ["prepare"]); f.props.holding = false; f.render(); await flush(); assert.equal(f.closed, 1); assert.equal(f.root.style.visibility, "visible"); assert.equal(f.root.inert, false); f.ready.resolve(true); await flush(); assert.equal(f.calls.includes("activate"), false); f.unmount();
}
{
  const f = labFixture(); f.ready.resolve(true); await flush(); f.props.holding = false; f.render(); await flush(); assert.equal(f.committed, 0); assert.equal(f.closed, 1, "release during aperture reverses rather than commits"); assert.equal(f.root.style.visibility, "visible"); assert.ok(f.animations.some(animation => animation.playbackRate < 0)); f.unmount();
}
{
  const f = labFixture({ pendingReverse: true }); f.ready.resolve(true); await flush(); f.props.holding = false; f.render(); assert.equal(f.closed, 0); const clones = f.document.body.children.find(node => node.className === "private-ocean-clones"); assert.equal(clones.isConnected, true);
  const reversing = f.animations.length;
  assert.equal(f.host.getAttribute("data-private-archive"), "1", "keep public island hidden through the reverse");
  f.lock(); assert.equal(f.closed, 1, "lock overrides a pending reverse synchronously"); assert.equal(f.config, null); assert.equal(clones.isConnected, false, "already-scattered private DOM is removed in the lock event itself"); assert.equal(f.host.getAttribute("data-render-active"), "0");
  assert.equal(f.host.hasAttribute("data-private-archive"), false, "retained host returns to the public look");
  f.animations.forEach(animation => animation.finish()); await flush(); assert.equal(f.closed, 1, "cancelled reverse cannot call onClosed twice"); assert.equal(f.animations.length, reversing, "late reverse cannot start a new private settle animation"); f.unmount();
}
{
  const f = labFixture(); f.ready.resolve(true); await flush(); assert.equal(f.host.getAttribute("data-audio-active"), "0"); const aperture = f.animations.find(animation => animation.frames.some(frame => frame.transform === "scale(9)")); assert.ok(aperture); assert.equal(aperture.timing.delay, 1500); assert.equal(aperture.timing.duration, 3000); assert.deepEqual(Array.from(aperture.frames, frame => frame.transform), ["scale(0)", "scale(1.7)", "scale(.92)", "scale(9)", "scale(9)"]);
  assert.equal(f.config.paused, true);
  aperture.effect.getComputedTiming = () => ({ progress: .35 });
  assert.equal(f.config.entrance(), 0, "previews stay together while the balloon is opening");
  aperture.finish(); await flush(); f.render(); assert.equal(f.committed, 1); assert.equal(f.config.entrance(), 1); assert.equal(f.host.getAttribute("data-explore"), "1"); assert.equal(f.host.hasAttribute("data-private-input-locked"), false, "presence-based Sky input gate must be removed, not set to zero"); f.props.holding = false; f.render(); await flush(); assert.equal(f.closed, 0, "finger release after full aperture never exits");
  const events = [], listen = event => events.push(event.detail); f.window.addEventListener("explore-mode", listen); assert.equal(f.document.body.hasAttribute("data-private-ocean-detail-layer"), false); f.config.onOpen({ key: "p", title: "Project", kind: "project" }); f.render(); assert.equal(f.config.paused, true); assert.equal(f.host.getAttribute("data-private-input-locked"), "1"); assert.equal(f.document.body.hasAttribute("data-private-ocean-detail-layer"), true, "body portals are raised only while a private detail exists"); assert.deepEqual(events, [], "opening an item does not reset public Ocean camera/explore state");
  let detail; walk(f.tree, node => { if (typeof node.type === "function" && node.type.name === "PrivateOceanDetail") detail = node; }); assert.ok(detail); detail.props.onClose(); f.render(); assert.equal(f.config.paused, false); assert.equal(f.host.hasAttribute("data-private-input-locked"), false); assert.equal(f.document.body.hasAttribute("data-private-ocean-detail-layer"), false, "normal close removes only the owned local body scope"); assert.deepEqual(events, [], "closing an item leaves the world pose/explore state untouched"); f.window.removeEventListener("explore-mode", listen);
  f.lock(); await flush(); assert.equal(f.config, null); assert.equal(f.host.getAttribute("data-render-active"), "0"); assert.ok(f.calls.lastIndexOf("purge") < f.calls.lastIndexOf("cancel"), "private geometry purges before world pause"); assert.equal(f.root.style.visibility, "hidden", "expired content cannot flash while the owning route unmounts"); f.unmount(); assert.equal(f.window.count(), 0);
}
{
  const f = labFixture(); f.document.body.setAttribute("data-private-ocean-detail-layer", "previous-scope"); f.ready.resolve(true); await flush(); f.animations.find(animation => animation.frames.some(frame => frame.transform === "scale(9)")).finish(); await flush(); f.render(); f.config.onOpen({ key: "p", title: "Project", kind: "project" }); f.render(); assert.notEqual(f.document.body.getAttribute("data-private-ocean-detail-layer"), "previous-scope"); f.unmount(); assert.equal(f.document.body.getAttribute("data-private-ocean-detail-layer"), "previous-scope", "unmount restores an exact pre-existing body attribute");
}
{
  const f = labFixture({ reduced: true }); f.ready.resolve(true); await flush(); f.timer.advance(4499); assert.equal(f.committed, 0); f.timer.advance(1); assert.equal(f.committed, 1); f.unmount(); assert.equal(f.timer.timers.size, 0);
}
{
  // Render the actual detail independently: no visible close/X and no second
  // description. The media component alone owns per-asset caption fallback.
  const react = runtime(), window = new Events(), document = { body: { hasAttribute: () => false }, querySelector: () => null }, api = {};
  let closed = 0, releases = 0; const paths = [], root = { focus() {}, querySelectorAll: () => [] };
  const project = { id: "jewelry", title: "Private title", description: "Description fallback", images: ["media/00000000-0000-4000-8000-000000000001.jpg"], year: 2026 };
  const props = { entry: { key: "private-project", sectionId: "jewelry", title: project.title, kind: "project", project }, entries: [], manifest, reduced: false, onClose: () => closed++, onSelect() {} };
  vm.runInNewContext(compile(read("src/components/portfolio/ocean/PrivateOceanLab.tsx") + "\nexport const __detail = PrivateOceanDetail;"), { exports: api, window, document, innerWidth: 1200, innerHeight: 800, AbortController, require: id => {
    if (id === "react") return react.hooks; if (id === "react/jsx-runtime") return jsx;
    if (id === "@/services/privatePortfolioRepository") return { isPortfolioUnlocked: () => true, resolvePortfolioMedia: async (requested, admin) => { paths.push(...requested); assert.equal(admin, false); return { urls: { [requested[0]]: "blob:private" }, release: () => releases++ }; } };
    if (id === "@/components/portfolio/PrivateLabProjectMedia") return { PrivateLabProjectMedia: "private-project-media" };
    if (id === "@/components/books/PublicBookLibrary") return { libraryStyles: "" };
    return { default: id };
  } });
  const render = () => react.render(() => api.__detail(props), tree => { tree.props.ref.current = root; }); render(); await flush(); const detail = render(), nodes = []; walk(detail, node => nodes.push(node));
  assert.deepEqual(paths, project.images); assert.equal(nodes.some(node => node.type === "button" && (node.props["aria-label"] === "Close item" || node.props.children === "×")), false);
  const media = nodes.find(node => node.type === "private-project-media");
  assert.equal(media.props.project.title, project.title); assert.deepEqual(nodes.filter(node => node.type === "p"), [], "no date or duplicate description outside media");
  assert.equal(media.props.onTogglePreview, props.onClose, "a tap on the expanded image closes the detail");
  assert.equal(nodes.find(node => node.type === "private-project-media")?.props.project.description, project.description, "media retains its caption fallback");
  const surface = {}; detail.props.onClick({ target: {}, currentTarget: surface }); assert.equal(closed, 0); detail.props.onClick({ target: surface, currentTarget: surface }); assert.equal(closed, 1, "only the background click closes");
  const escape = { key: "Escape", preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } }; detail.props.onKeyDownCapture(escape); assert.equal(closed, 2); assert.equal(escape.prevented, true); assert.equal(escape.stopped, true); react.unmount(); assert.equal(releases, 1);
}
const source = read("src/components/portfolio/ocean/PrivateOceanLab.tsx");
assert.doesNotMatch(source, /createRoot|<Canvas|navigate\(|location\.(?:href|assign)|getPublicUrl|createSignedUrl|ocean-audio-unlock/);
assert.doesNotMatch(source, /Caricamento|scorri|opacity\s*:/);
assert.match(source, /snapshot\.container\.style\.display = "none"/, "keep finished flight timelines attached for the reverse trip");
const css = read("src/components/portfolio/ocean/private-ocean-lab.css"), rootZ = Number(css.match(/\.ocean-page\.private-ocean-lab\s*\{[^}]*z-index:(\d+)/)[1]);
for (const selector of [".book-view-controls", ".public-book-stage.is-magnified"]) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), rule = css.match(new RegExp("body\\[data-private-ocean-detail-layer\\] > " + escaped + "[^{}]*\\{[^}]*z-index:(\\d+)"));
  assert.ok(rule, "portal override must remain local body-scope only: " + selector); assert.ok(Number(rule[1]) > rootZ, "body portal must sit above the lab stacking context");
}
assert.match(source, /detailRef\.current && magnifiedBook\(\)\)\) return/);
assert.doesNotMatch(css, /\.private-ocean-project > \.private-lab-project-media\s*\{[^}]*height:auto/, "absolute carousel tracks must retain the measured frame height");
assert.doesNotMatch(css, /\.private-ocean-project\s*\{[^}]*overflow:(auto|hidden)/, "do not crop the other carousel sheets");
console.log("PASS: native-safe local hold/cancel/commit and reversible aperture clock; lock supersedes reverse; scoped viewer portals restore; date-free detail and one caption; privacy/reduced-motion cleanup (fully offline).");
