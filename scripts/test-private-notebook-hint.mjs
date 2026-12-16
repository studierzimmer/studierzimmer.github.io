import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const source = fs.readFileSync(new URL("../src/components/portfolio/usePrivateNotebookHint.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
function fixture(initial = {}) {
  const slots = [], animations = [], listeners = new Map(), api = {};
  let cursor = 0, pending = [], dirty = true, result, options = { enabled: true, ready: true, reduced: false, sectionIndex: 0, ...initial };
  const position = { value: 0, get() { return this.value; }, set(value) { this.value = value; } };
  const equal = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const useRef = (value) => { const index = cursor++; if (!slots[index]) slots[index] = { current: value }; return slots[index]; };
  const useMemo = (run, deps) => { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) slots[index] = { deps, value: run() }; return slots[index].value; };
  const react = { useRef, useCallback: (fn, deps) => useMemo(() => fn, deps), useState(initial) { const index = cursor++; if (!slots[index]) slots[index] = { value: initial }; return [slots[index].value, (value) => { if (!Object.is(slots[index].value, value)) { slots[index].value = value; dirty = true; } }]; }, useEffect(run, deps) { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) pending.push({ index, run, deps }); } };
  const events = { addEventListener(name, run) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(run); }, removeEventListener(name, run) { listeners.get(name)?.delete(run); } }, document = { ...events, hidden: false };
  const animate = (value, target, settings) => { const animation = { target, settings, stopped: false, stop() { this.stopped = true; }, finish() { value.set(Array.isArray(target) ? target.at(-1) : target); settings.onComplete?.(); } }; animations.push(animation); return animation; };
  vm.runInNewContext(compiled, { exports: api, window: events, document, require(id) { if (id === "react") return react; if (id === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }) }; if (id === "framer-motion") return { animate, AnimatePresence: "AnimatePresence", motion: { div: "motion.div" } }; if (id === "./PortfolioAccess") return { portfolioSpring: {} }; throw Error(id); } });
  const render = () => { cursor = 0; pending = []; dirty = false; result = api.usePrivateNotebookHint({ ...options, position }); pending.forEach(({ index, run, deps }) => { slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: run() }; }); };
  const settle = () => { for (let i = 0; dirty && i < 20; i++) render(); assert.equal(dirty, false); };
  const fire = (name, data = {}) => { [...(listeners.get(name) ?? [])].forEach((run) => run(data)); settle(); };
  settle(); return { animations, position, document, fire, settle, current: () => result, update(patch) { options = { ...options, ...patch }; dirty = true; settle(); }, count: () => [...listeners.values()].reduce((sum, runs) => sum + runs.size, 0), cleanup() { slots.forEach((slot) => slot?.cleanup?.()); } };
}
{
  const f = fixture({ ready: false }); assert.equal(f.animations.length, 0); assert.equal(f.current().layer.props.children, false);
  f.update({ ready: true, enabled: false }); assert.equal(f.animations.length, 0); f.update({ enabled: true }); assert.equal(f.animations.length, 1);
  const hint = f.animations[0], frames = [...hint.target]; assert.equal(frames.filter((value) => value === .035).length, 2); assert.equal(frames.at(-1), 0);
  const arrow = f.current().layer.props.children; assert.equal(arrow.props.initial.opacity, 0); assert.equal(arrow.props.animate.opacity, 1); assert.equal(arrow.props.exit.opacity, 0);
  hint.finish(); f.settle(); assert.equal(f.position.get(), 0); assert.equal(f.current().layer.props.children, false); f.update({ ready: false }); f.update({ ready: true }); assert.equal(f.animations.length, 1); f.cleanup(); assert.equal(f.count(), 0);
}
{
  const f = fixture(); f.position.set(.022); f.current().cancel(7); f.settle(); assert.equal(f.position.get(), .022); assert.equal(f.animations[0].stopped, true); assert.equal(f.current().layer.props.children, false);
  f.fire("pointerup", { pointerId: 8 }); assert.equal(f.animations.length, 1); f.fire("pointerup", { pointerId: 7 }); assert.equal(f.animations.at(-1).target, 0);
  f.update({ enabled: false }); assert.equal(f.animations.at(-1).stopped, false, "disabling the hint cannot interrupt the smooth contact-release restoration"); f.animations.at(-1).finish(); assert.equal(f.position.get(), 0); f.cleanup();
}
{
  const f = fixture(); f.position.set(.025); f.current().cancel(3); assert.equal(f.current().takeover(), .025); f.fire("pointerup", { pointerId: 3 }); assert.equal(f.animations.length, 1, "vertical ownership takes the exact pose without a competing restore spring"); f.cleanup();
  const quiet = fixture({ reduced: true }); assert.equal(quiet.animations.length, 0); quiet.cleanup();
  const hidden = fixture(); hidden.position.set(.03); hidden.document.hidden = true; hidden.fire("visibilitychange"); assert.equal(hidden.position.get(), 0); assert.ok(hidden.animations.every((animation) => animation.stopped)); hidden.cleanup(); assert.equal(hidden.count(), 0);
}
assert.ok(!/pageFlip|flipNext|flipPrev|setSectionIndex|requestAnimationFrame/.test(source));
console.log("PASS: native-ready-only finite double book nudge, transient gray-arrow fade exception, no empty/reduced flash, exact-pose contact cancellation/restoration/takeover, hidden/unmount cleanup; no leaf or section changes.");
