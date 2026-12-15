// Actual component with deterministic DOM/decode/timers only. No fetching,
// credentials, files, cache rewriting, image conversion or remote writes.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const source = fs.readFileSync(new URL("../src/components/artworks/DecodedImage.tsx", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../src/components/artworks/decoded-image.css", import.meta.url), "utf8");
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const find = (tree, predicate) => Array.isArray(tree) ? tree.flatMap((child) => find(child, predicate)) : tree?.props ? [...(predicate(tree) ? [tree] : []), ...find(tree.props.children, predicate)] : [];
function fixture({ cached = false, reduced = false, forwarded = { current: null } } = {}) {
  const slots = [], pending = { layout: [], effect: [] }, timers = new Map(), listeners = new Map(), observers = [], plans = [], loads = [], errors = [];
  let cursor = 0, dirty = false, time = 0, nextTimer = 0, tree;
  const image = { complete: cached, naturalWidth: cached ? 2400 : 0, naturalHeight: cached ? 1800 : 0, decodeCalls: 0, decode() { this.decodeCalls++; return plans.shift()?.promise ?? Promise.resolve(); } };
  const changed = (a, b) => !a || !b || a.length !== b.length || b.some((value, i) => !Object.is(value, a[i]));
  const effect = (kind, callback, deps) => { const i = cursor++, old = slots[i]; if (!old || changed(old.deps, deps)) pending[kind].push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: callback() }; }); };
  const react = {
    createElement: (type, props) => ({ type, props, key: props.key }),
    forwardRef: (component) => component,
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
    useState(initial) { const i = cursor++; if (!slots[i]) slots[i] = { value: typeof initial === "function" ? initial() : initial }; return [slots[i].value, (value) => { const next = typeof value === "function" ? value(slots[i].value) : value; if (!Object.is(next, slots[i].value)) { slots[i].value = next; dirty = true; } }]; },
    useCallback(callback, deps) { const i = cursor++, old = slots[i]; if (!old || changed(old.deps, deps)) slots[i] = { deps, value: callback }; return slots[i].value; },
    useEffect: (callback, deps) => effect("effect", callback, deps), useLayoutEffect: (callback, deps) => effect("layout", callback, deps),
  };
  const window = { setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, at: time + delay }); return id; }, clearTimeout: (id) => timers.delete(id), matchMedia: () => ({ matches: reduced }) };
  const document = { hidden: false, addEventListener: (name, callback) => listeners.set(name, callback), removeEventListener: (name, callback) => { if (listeners.get(name) === callback) listeners.delete(name); } };
  class Observer { constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); } observe(node) { this.node = node; } disconnect() { this.disconnected = true; } }
  const jsx = (type, props, key) => ({ type, props, key }), api = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports: api, window, document, IntersectionObserver: Observer,
    require: (id) => id === "react" ? react : id === "react/jsx-runtime" ? { jsx, jsxs: jsx } : id.endsWith(".css") ? {} : (() => { throw Error(id); })(),
  });
  let props = { src: "https://example.test/Original%20Photo.JPG?signature=a%2Fb", alt: "Original photograph", loading: "lazy", decoding: "async", fetchpriority: "high", onLoad: (event) => loads.push([event.currentTarget.naturalWidth, event.currentTarget.naturalHeight]), onError: (event) => errors.push(event) };
  const render = (patch = {}) => {
    props = { ...props, ...patch }; cursor = 0; dirty = false; tree = api.default(props, forwarded);
    tree.props.ref.current = { kind: "wrapper" }; find(tree, (node) => node.type === "img")[0].props.ref(image);
    for (const kind of ["layout", "effect"]) pending[kind].splice(0).forEach((run) => run());
    return tree;
  };
  const settle = async () => { for (let i = 0; i < 12; i++) { render(); await flush(); if (!dirty) break; } return tree; };
  const advance = (milliseconds) => { time += milliseconds; for (const [id, timer] of [...timers]) if (timer.at <= time) { timers.delete(id); timer.callback(); } render(); };
  const load = () => { image.complete = true; image.naturalWidth = 2400; image.naturalHeight = 1800; find(tree, (node) => node.type === "img")[0].props.onLoad({ currentTarget: image }); };
  const error = () => find(tree, (node) => node.type === "img")[0].props.onError({ currentTarget: image });
  return { render, settle, advance, load, error, image, plans, loads, errors, timers, listeners, observers, forwarded, document,
    get tree() { return tree; }, get phase() { return tree.props["data-image-state"]; }, get img() { return find(tree, (node) => node.type === "img")[0]; },
    get bar() { return find(tree, (node) => node.props.className?.startsWith("decoded-image-loader"))[0]; },
    retry() { find(tree, (node) => node.type === "button")[0].props.onClick({ stopPropagation() {}, preventDefault() {} }); image.complete = false; image.naturalWidth = 0; render(); },
    unmount() { slots.forEach((slot) => slot?.cleanup?.()); find(tree, (node) => node.type === "img")[0].props.ref(null); },
  };
}
{
  const f = fixture(), decode = deferred(); f.plans.push(decode); f.render();
  assert.equal(f.phase, "pending"); assert.equal(f.img.props.style.visibility, "hidden"); assert.equal(f.forwarded.current, f.image);
  const original = f.img.props.src; assert.equal(f.img.props.loading, "lazy"); assert.equal(f.img.props.fetchpriority, "high"); assert.equal(f.img.props.decoding, "async");
  f.advance(139); assert.equal(f.bar, undefined, "short native/cache loads never flash the bar");
  f.advance(1); assert.ok(f.bar); assert.equal(f.phase, "pending");
  f.load(); assert.deepEqual(f.loads, [[2400, 1800]], "natural onLoad dimensions reach layout immediately while pixels stay hidden"); await f.settle();
  assert.equal(f.image.decodeCalls, 1); assert.equal(f.phase, "pending"); assert.equal(f.img.props.style.visibility, "hidden", "native load alone cannot expose progressive JPEG bands");
  decode.resolve(); await f.settle(); assert.equal(f.phase, "closing"); assert.equal(f.img.props.style.visibility, "hidden"); assert.match(f.bar.props.className, /is-closing/);
  f.advance(239); assert.equal(f.phase, "closing"); f.advance(1); assert.equal(f.phase, "ready"); assert.equal(f.bar, undefined); assert.notEqual(f.img.props.style.visibility, "hidden"); assert.equal(f.img.props.src, original);
  assert.equal(find(f.tree, (node) => node.type === "img").length, 1); f.unmount(); assert.equal(f.timers.size, 0); assert.equal(f.listeners.size, 0); assert.ok(f.observers.every((observer) => observer.disconnected)); assert.equal(f.forwarded.current, null);
}
{
  const f = fixture({ cached: true }); f.render(); await f.settle(); assert.equal(f.phase, "ready"); assert.equal(f.bar, undefined); f.advance(500); assert.equal(f.bar, undefined); assert.equal(f.image.decodeCalls, 1); f.unmount();
}
{
  const f = fixture({ reduced: true }); f.render(); f.advance(500); assert.ok(f.bar); f.load(); await f.settle(); assert.equal(f.phase, "ready", "reduced motion skips the close/grow wait"); assert.equal(f.timers.size, 0); f.unmount();
}
{
  const f = fixture(), decode = deferred(); f.plans.push(decode); f.render(); f.load(); await f.settle();
  f.error(); f.render(); assert.equal(f.phase, "error"); assert.equal(f.errors.length, 1); assert.equal(f.img.props.style.visibility, "hidden");
  decode.resolve(); await f.settle(); assert.equal(f.phase, "error", "a late decoder cannot overwrite an actual native error");
  const original = f.img.props.src; f.retry(); assert.equal(f.phase, "pending"); assert.equal(f.img.props.src, original, "retry uses the unchanged source, with no cachebuster/proxy/blob");
  assert.equal(f.img.key, 1); f.load(); await f.settle(); assert.equal(f.phase, "ready"); f.unmount();
}
{
  const f = fixture(), decode = deferred(); f.plans.push(decode); f.render(); f.load(); await f.settle(); decode.reject(Error("Invalid bitmap")); await f.settle(); assert.equal(f.phase, "error"); assert.ok(find(f.tree, (node) => node.type === "button")[0].props["aria-label"].includes("Riprova")); f.unmount();
}
{
  const f = fixture(), old = deferred(); f.plans.push(old); f.render(); f.load(); await f.settle();
  f.image.complete = false; f.image.naturalWidth = 0; f.render({ src: "https://example.test/Another-original.png" });
  old.resolve(); await f.settle(); assert.equal(f.phase, "pending", "source changes ignore stale native decode completion"); assert.equal(f.img.props.style.visibility, "hidden");
  f.load(); await f.settle(); assert.equal(f.phase, "ready"); f.unmount();
}
{
  const f = fixture(), decode = deferred(); f.plans.push(decode); f.render(); f.load(); await f.settle(); f.unmount(); decode.resolve(); await flush(); assert.equal(f.timers.size, 0); assert.equal(f.listeners.size, 0);
}
{
  const f = fixture(); f.render(); f.advance(200); assert.equal(f.tree.props["data-image-animate"], "false");
  f.observers[0].callback([{ isIntersecting: true }]); f.render(); assert.equal(f.tree.props["data-image-animate"], "true");
  f.document.hidden = true; f.listeners.get("visibilitychange")(); f.render(); assert.equal(f.tree.props["data-image-animate"], "false"); f.unmount();
}
assert.doesNotMatch(source, /fetch\(|createObjectURL|crossOrigin=|srcSet=\{[^s]|requestAnimationFrame/);
assert.doesNotMatch(css, /opacity|fade/); assert.match(css, /prefers-reduced-motion/); assert.match(css, /animation-play-state: paused/);
console.log("PASS: original native URLs/hints/ref/dimensions; hidden until decode; honest indeterminate bar; cached/reduced-motion fast paths; error/retry; source/unmount cancellation; offscreen/hidden pause (fully offline).");
