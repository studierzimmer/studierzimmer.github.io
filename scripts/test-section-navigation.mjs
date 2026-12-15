// Actual shared navigation with isolated DOM/timers; no network/data writes.
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import ts from "typescript";
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const source = read("src/components/navigation/SectionNavigation.tsx"), css = read("src/styles/section-navigation.css");
const nodes = (tree, predicate) => Array.isArray(tree) ? tree.flatMap((node) => nodes(node, predicate)) : tree?.props ? [...(predicate(tree) ? [tree] : []), ...nodes(tree.props.children, predicate)] : [];
const text = (tree) => Array.isArray(tree) ? tree.map(text).join("") : tree?.props ? text(tree.props.children) : typeof tree === "string" ? tree : "";
class Events {
  listeners = new Map();
  addEventListener(name, fn) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(fn); }
  removeEventListener(name, fn) { this.listeners.get(name)?.delete(fn); }
  fire(name, event) { [...(this.listeners.get(name) ?? [])].forEach((fn) => fn(event)); }
  count() { return [...this.listeners.values()].reduce((sum, entries) => sum + entries.size, 0); }
}
function fixture(initial = {}, editing = false) {
  const slots = [], pending = { effect: [], layout: [] }, timers = new Map(), frames = new Map(), window = new Events(), document = new Events(), announcements = [], patches = [], navigations = [];
  let cursor = 0, serial = 0, time = 0, tree, lists = 0;
  const settings = { menu_items: [{ id: "sketches", label: "Notebooks", image_url: "/original-title.png" }, { id: "horlogerie", label: "Horlogerie" }] };
  const inline = { editing, settings, draft: structuredClone(settings), update: (patch) => patches.push(patch) };
  const changed = (a, b) => !a || !b || b.some((value, i) => !Object.is(value, a[i]));
  const effect = (kind, callback, deps) => { const i = cursor++, old = slots[i]; if (!old || changed(old.deps, deps)) pending[kind].push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: callback() }; }); };
  const react = {
    useState(initial) { const i = cursor++; if (!slots[i]) slots[i] = { value: typeof initial === "function" ? initial() : initial }; return [slots[i].value, (value) => { slots[i].value = typeof value === "function" ? value(slots[i].value) : value; }]; },
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
    useCallback(value, deps) { const i = cursor++, old = slots[i]; if (!old || changed(old.deps, deps)) slots[i] = { deps, value }; return slots[i].value; },
    useEffect: (fn, deps) => effect("effect", fn, deps), useLayoutEffect: (fn, deps) => effect("layout", fn, deps),
  };
  const timeout = (callback, delay) => { const id = ++serial; timers.set(id, { callback, at: time + delay }); return id; };
  Object.assign(window, { requestAnimationFrame: (fn) => { const id = ++serial; frames.set(id, fn); return id; }, cancelAnimationFrame: (id) => frames.delete(id), dispatchEvent(event) { announcements.push(event); this.fire(event.type, event); } });
  const jsx = (type, props) => ({ type, props }), api = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports: api, window, document, setTimeout: timeout, clearTimeout: (id) => timers.delete(id), CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    require: (id) => id === "react" ? react : id === "react/jsx-runtime" ? { jsx, jsxs: jsx } : id === "react-router-dom" ? { useNavigate: () => (path) => navigations.push(path) } : id === "@/components/SiteEditControl" ? { useInlineSiteEditing: () => inline } : id === "./SheetListIcon" ? { default: "SheetListIcon" } : id.endsWith(".css") ? {} : (() => { throw Error(id); })(),
  });
  let props = { section: "sketches", onList: () => lists++, listControls: "book-list", listLabel: "Il mio catalogo", ...initial };
  const nav = { inert: false, closest: () => null }, list = { inert: false }, header = { contains: (target) => target === nav || target === list };
  const render = (patch = {}) => {
    props = { ...props, ...patch }; cursor = 0; tree = api.default(props);
    nodes(tree, (n) => n.type === "nav")[0].props.ref.current = nav;
    const listButton = nodes(tree, (n) => n.props.className === "section-navigation-list")[0]; if (listButton) listButton.props.ref.current = list;
    for (const kind of ["layout", "effect"]) pending[kind].splice(0).forEach((fn) => fn()); return tree;
  };
  const frame = () => { const current = [...frames]; frames.clear(); current.forEach(([, fn]) => fn()); render(); };
  const advance = (amount) => { time += amount; [...timers].forEach(([id, timer]) => { if (timer.at <= time) { timers.delete(id); timer.callback(); } }); render(); };
  return { render, frame, advance, inline, patches, announcements, navigations, nav, list, header, window, document, frames, timers,
    get tree() { return tree; }, get lists() { return lists; },
    control: (name) => nodes(tree, (n) => n.props.className === name)[0], unmount: () => slots.forEach((slot) => slot?.cleanup?.()),
  };
}
{
  const f = fixture(); f.render(); assert.equal(f.nav.inert, true); assert.equal(f.list.inert, true);
  assert.equal(nodes(f.tree, (n) => n.props["data-blossom"] !== undefined).length, 0);
  assert.equal(nodes(f.tree, (n) => n.type === "img").length, 0); assert.equal(f.control("section-navigation-title").type, "span");
  assert.equal(text(f.control("section-index-link")), "Studier Zimmer"); assert.doesNotMatch(text(f.tree), /•|Book List|Il mio catalogo/);
  f.frame(); assert.equal(f.nav.inert, true); f.frame(); assert.equal(f.nav.inert, false); assert.equal(f.list.inert, false);
  const list = f.control("section-navigation-list"); assert.equal(list.props["aria-controls"], "book-list"); assert.equal(list.props["aria-label"], "Il mio catalogo");
  assert.equal(nodes(list, (n) => n.type === "SheetListIcon").length, 1);
  list.props.onClick(); f.render({ listExpanded: true }); assert.equal(f.lists, 1); assert.equal(f.control("section-navigation-list").props["aria-expanded"], true);
  f.advance(2400); assert.equal(f.nav.inert, true); assert.equal(f.list.inert, true); assert.equal(f.control("section-navigation-list").props.tabIndex, -1);
  f.control("section-navigation-reveal").props.onClick(); f.render(); assert.equal(f.nav.inert, false);
  f.tree.props.onFocusCapture({ target: { closest: () => null } }); f.advance(2400); assert.equal(f.nav.inert, true, "stationary focus never pins the toolbar");
  f.control("section-navigation-reveal").props.onClick(); f.render(); f.tree.props.onPointerEnter(); f.advance(2400); assert.equal(f.nav.inert, true, "stationary hover never pins the toolbar");
  f.unmount(); assert.equal(f.window.count(), 0); assert.equal(f.document.count(), 0); assert.equal(f.frames.size, 0); assert.equal(f.timers.size, 0);
}
{
  const f = fixture(); f.render(); f.frame(); f.frame(); f.advance(2400);
  const arrow = { closest: (selector) => selector === ".section-navigation-reveal" ? arrow : null };
  f.tree.props.onFocusCapture({ target: arrow }); f.render();
  assert.equal(f.nav.inert, true, "native focus before a collapsed arrow click must not pre-toggle its state");
  f.control("section-navigation-reveal").props.onClick(); f.render();
  assert.equal(f.nav.inert, false, "one pointer click opens the collapsed toolbar, not two");
  f.tree.props.onFocusCapture({ target: arrow }); f.render();
  f.control("section-navigation-reveal").props.onClick(); f.render();
  assert.equal(f.nav.inert, true, "one pointer click also closes the revealed toolbar");
  f.unmount();
}
{
  const f = fixture({}, true); f.render(); f.frame(); f.frame(); f.advance(9000); assert.equal(f.nav.inert, false);
  nodes(f.tree, (n) => n.type === "input")[0].props.onChange({ target: { value: "Edited notebooks" } });
  assert.equal(f.patches[0].menu_items[0].label, "Edited notebooks"); assert.equal(f.patches[0].menu_items[0].image_url, "/original-title.png"); f.unmount();
}
{
  let infos = 0; const f = fixture({ section: "horlogerie", onInfo: () => infos++, infoExpanded: true, infoControls: "model-info" }); f.render();
  const info = nodes(f.tree, (n) => n.props["data-watch-info-toggle"] !== undefined)[0]; assert.equal(info.props["aria-controls"], "model-info"); info.props.onClick(); assert.equal(infos, 1);
  f.frame(); f.frame(); f.window.fire("portfolio:before-exit"); f.render(); assert.equal(f.nav.inert, true); assert.equal(f.announcements.at(-1).detail.visible, false);
  f.window.fire("portfolio:before-exit-cancel"); f.render(); assert.equal(f.nav.inert, false);
  f.control("section-index-link").props.onClick(); assert.deepEqual(f.navigations, ["/"]);
  f.render({ section: "bio" }); assert.equal(nodes(f.tree, (n) => n.props["data-watch-info-toggle"] !== undefined).length, 0); f.unmount();
}
assert.doesNotMatch(css, /opacity|scale:/); assert.match(css, /translateX\(calc\(100vw \+ 32px\)\)/); assert.match(css, /translateY\(calc\(100%/); assert.match(css, /prefers-reduced-motion/);
const icon = read("src/components/navigation/SheetListIcon.tsx"); assert.match(icon, /rotate\(-9/); assert.doesNotMatch(icon, /M4 6h16M4 12h16M4 18h16/);
const modes = read("src/components/books/bookViewMode.css"); assert.match(modes, /is-concealed[^}]*translateY/); assert.doesNotMatch(modes.match(/\.book-view-mode-controls[\s\S]*?\.book-view-controls button/)[0], /scale\(/);
const book = read("src/components/books/PublicBookLibrary.tsx"); assert.match(book, /padding-top: var\(--book-top-clearance, 104px\)/); assert.match(book, /max\(12px, env\(safe-area-inset-bottom\)\) \+ 60px/);
assert.match(book, /onList=\{\(\) => setBookBalloonOpen/); assert.match(book, /listControls="public-book-library"/);
assert.match(book, /onList=\{!selectedBook \|\| pages\.length === 0 \? \(\) => setBookBalloonOpen/, "an empty public notebook retains the same bottom list fallback without duplicating a loaded viewer's controls");
// Execute the exact narrow route-exit block with a partially entered nav.
{
  const route = read("src/components/navigation/RouteChoreography.tsx");
  const start = route.indexOf("const navigation = root ?");
  const end = route.indexOf('if (displayLocation.pathname === "/navigate")', start);
  assert.ok(start > 0 && end > start);
  const block = route.slice(start, end);
  const run = ({ reduced = false, hidden = false, width = 180, supported = true } = {}) => {
    const api = {}, pending = [], animations = [], calls = [];
    const node = { closest: () => hidden ? {} : null, getBoundingClientRect: () => ({ left: 300, top: 24, bottom: 88, width, height: 64 }) };
    if (supported) node.animate = (frames, options) => { let resolve, reject; const finished = new Promise((yes, no) => { resolve = yes; reject = no; }); const animation = { finished, finish: resolve, cancel: () => reject(Error("Canceled")) }; calls.push({ frames, options }); return animation; };
    const compiled = ts.transpileModule(`exports.run=()=>{${block}};`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
    vm.runInNewContext(compiled, { exports: api, root: { querySelectorAll: () => [node] }, reduced, pending, animations, window: { innerWidth: 728, innerHeight: 948 }, getComputedStyle: () => ({ transform: "matrix(1, 0, 0, 1, 40, 0)" }) });
    api.run(); return { pending, animations, calls };
  };
  const f = run(); assert.equal(f.pending.length, 1); assert.equal(f.calls[0].frames[0].transform, "matrix(1, 0, 0, 1, 40, 0)"); assert.equal(f.calls[0].frames[1].transform, "translateX(760px)");
  assert.equal(f.calls[0].options.duration, 760); assert.equal(f.calls[0].options.easing, "cubic-bezier(.64,0,.78,-.18)");
  assert.ok(f.calls[0].frames.every((frame) => !("scale" in frame) && !("opacity" in frame)));
  f.animations[0].cancel(); await Promise.all(f.pending);
  for (const options of [{ reduced: true }, { hidden: true }, { width: 0 }, { supported: false }]) { const skipped = run(options); assert.equal(skipped.pending.length, 0); await Promise.all(skipped.pending); }
}
{
  const viewer = read("src/components/books/FoldingBookViewer.tsx");
  const ast = ts.createSourceFile("FoldingBookViewer.tsx", viewer, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect;
  const visit = (node) => { if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0]?.getText(ast).includes("setControlsEntered(false)")) effect = node.arguments[0].getText(ast); ts.forEachChild(node, visit); };
  visit(ast); assert.ok(effect);
  const frames = new Map(), api = {}; let serial = 0, entered = true;
  const scope = { exports: api, controlsActive: true, setControlsEntered: (value) => { entered = value; }, window: { requestAnimationFrame: (fn) => { const id = ++serial; frames.set(id, fn); return id; }, cancelAnimationFrame: (id) => frames.delete(id) } };
  vm.runInNewContext(ts.transpileModule(`exports.mount=${effect};`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, scope);
  const frame = () => { const pending = [...frames]; frames.clear(); pending.forEach(([, fn]) => fn()); };
  const cleanup = api.mount(); assert.equal(entered, false); frame(); assert.equal(entered, false); frame(); assert.equal(entered, true, "new/promoted control rows get a real offscreen pose before bottom entry"); cleanup();
  scope.controlsActive = false; api.mount(); assert.equal(entered, false); assert.equal(frames.size, 0, "inactive incoming controls never schedule an entrance");
  scope.controlsActive = true; const cancel = api.mount(); frame(); cancel(); frame(); assert.equal(entered, false, "deactivation/unmount cancels a queued second-frame reveal");
  assert.doesNotMatch(viewer, /controlsActive && createPortal/); assert.match(viewer, /modeControlsVisible = controlsActive && toolbarVisible && controlsEntered/);
  assert.match(viewer, /className="book-view-controls" aria-hidden=\{!controlsActive\}/);
}
console.log("PASS: right-only text and awaited mirrored route exit; exact labels; rotated-sheet bottom list; idle/focus/hover/cancel/edit/Info lifecycle; persistent bottom control promotion and centered non-overlapping book bands.");
