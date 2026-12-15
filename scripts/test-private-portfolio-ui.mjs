// Offline actual-component tests: no auth, files, storage or remote writes.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const source = fs.readFileSync(new URL("../src/pages/PrivatePortfolio.tsx", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../src/styles/private-portfolio.css", import.meta.url), "utf8");
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const defer = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const nodes = (tree, type) => Array.isArray(tree) ? tree.flatMap((node) => nodes(node, type)) : tree?.props ? [...(tree.type === type ? [tree] : []), ...nodes(tree.props.children, type)] : [];
const text = (tree) => Array.isArray(tree) ? tree.map(text).join("") : tree?.props ? text(tree.props.children) : typeof tree === "string" || typeof tree === "number" ? String(tree) : "";
class Events {
  listeners = new Map();
  addEventListener(name, callback) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(callback); }
  removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
  fire(name, event = {}) { [...(this.listeners.get(name) ?? [])].forEach((callback) => callback(event)); }
  count() { return [...this.listeners.values()].reduce((sum, entries) => sum + entries.size, 0); }
}
const manifest = () => ({ book: { title: "Private notebook", format: "square", pages: ["book/0", "book/1"] }, projects: Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, title: `Project ${i}`, description: `Description ${i}`, images: [`cover/${i}`, `original/${i}`] })) });
const ast = ts.createSourceFile("PrivatePortfolio.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const component = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "PrivatePortfolio");
const helperNames = ["pageCount", "pageProjects", "bookInteractionOpen", "mediaFrame", "newPool", "GridPane"];
const helperCode = ast.statements.filter((node) => ts.isFunctionDeclaration(node) && helperNames.includes(node.name?.text)).map((node) => node.getText(ast)).join("\n");
const compile = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
function callback(name, bindings) {
  const statement = component.body.statements.find((node) => ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) => declaration.name.getText(ast) === name));
  assert.ok(statement, `production callback ${name}`);
  const api = {};
  vm.runInNewContext(compile(`${statement.getText(ast)}\nexports.value=${name};`), { exports: api, useCallback: (fn) => fn, ...bindings });
  return api.value;
}
const events = new Events(), document = Object.assign(new Events(), { blocked: false, querySelector() { return this.blocked ? {} : null; } });
const window = Object.assign(events, { innerWidth: 1200, innerHeight: 900 });
const helpers = {};
vm.runInNewContext(compile(`${helperCode}\nexports.value={${helperNames.join(",")}};`), { exports: helpers, window, document, PER_PAGE: 12, AbortController,
  require: () => ({ jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) }),
  clipBookPageRect: (page, clips) => { const r = clips.reduce((r, c) => ({ left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }), page); return r.right > r.left && r.bottom > r.top ? r : null; },
  bookDeckHit: (point, pages) => pages.some((r) => point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom) ? "page" : "outside",
});
const h = helpers.value;
assert.equal(h.pageCount([]), 1); assert.equal(h.pageCount(manifest().projects), 2);
assert.equal(h.pageProjects(manifest().projects, 0).length, 12); assert.equal(h.pageProjects(manifest().projects, 1).length, 3);
for (const [ratio, w, height] of [[.5, 390, 844], [3, 1440, 900], [1, 320, 460]]) { const frame = h.mediaFrame(ratio, w, height); assert.ok(Math.abs(frame.width / frame.height - ratio) < 1e-10); assert.ok(frame.width <= w - 40); }
assert.match(css, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); grid-template-rows: repeat\(3, minmax\(0, 1fr\)\)/);
assert.match(css, /max-width: 899px[\s\S]*repeat\(3,[\s\S]*repeat\(4,/); assert.match(css, /max-width: 599px[\s\S]*repeat\(2,[\s\S]*repeat\(6,/);
assert.doesNotMatch(source, /opacity|fade/); assert.doesNotMatch(css, /opacity|fade/);
assert.match(css, /min-height: 44px/); assert.match(css, /font-size: 16px/); assert.match(css, /private-demo-admin[^}]*overflow-y: auto/);

function mediaFixture() {
  const current = h.newPool(), pool = { current }, alive = { current: true }, requests = [], releases = [], snapshots = [];
  const ensure = callback("ensureMedia", { pool, alive, editor: false, DOMException,
    setUrls: (urls) => snapshots.push(urls),
    resolvePortfolioMedia(paths, editor, signal) { const pending = defer(), request = { paths: [...paths], editor, signal, pending }; requests.push(request); return pending.promise; },
  });
  const finish = (index) => { const request = requests[index]; request.pending.resolve({ urls: Object.fromEntries(request.paths.map((path) => [path, `blob:${path}`])), release: () => releases.push(index) }); };
  return { ensure, pool, alive, requests, releases, snapshots, finish };
}
{
  const f = mediaFixture();
  const first = f.ensure(["book/0", "book/0"]), joined = f.ensure(["book/0"]);
  assert.equal(f.requests.length, 1); assert.deepEqual(f.requests[0].paths, ["book/0"]); f.finish(0); await Promise.all([first, joined]);
  await f.ensure(["book/0"]); assert.equal(f.requests.length, 1, "resolved originals are reused without duplicate downloads");
  const second = f.ensure(["cover/0"]); f.requests[1].pending.reject(Error("Offline")); await assert.rejects(second, /Offline/);
  const retry = f.ensure(["cover/0"]); assert.equal(f.requests.length, 3); f.finish(2); await retry;
  f.pool.current.controller.abort(); f.pool.current.releases.forEach((release) => release()); assert.deepEqual(f.releases, [0, 2]);
}
{
  const f = mediaFixture(), pending = f.ensure(["original/0"]);
  f.pool.current.controller.abort(); f.pool.current = h.newPool(); f.finish(0);
  await assert.rejects(pending, /Accesso annullato/); assert.deepEqual(f.releases, [0]); assert.equal(f.snapshots.length, 0, "late downloads cannot expose revoked images");
}

function navigationFixture(mode = "book", page = 0) {
  const pool = { current: h.newPool() }, phase = { current: "idle" }, alive = { current: true }, selectedRef = { current: null };
  const requests = [], movements = [], updates = [], position = { value: mode === "book" ? 0 : 1, set(value) { this.value = value; } }, pageProgress = { set(value) { this.value = value; } };
  const bindings = { manifest: manifest(), mode, page, count: 2, pool, phase, alive, selectedRef, position, pageProgress, suppressClick: { current: 0 }, analyticsOwner: { current: false }, initialBookTracked: { current: false }, trackPrivate: (action) => updates.push(["analytics", action]),
    bookInteractionOpen: () => false, errorMessage: (e) => e.message, pageProjects: h.pageProjects,
    ensureMedia(paths) { const result = defer(); requests.push({ paths, result }); return result.promise; },
    move(value, target) { const result = defer(); movements.push({ value, target, result }); return result.promise; },
    setMoving: (value) => updates.push(["moving", value]), setTargetMode: (value) => updates.push(["target", value]), setMode: (value) => updates.push(["mode", value]), setPage: (value) => updates.push(["page", value]), setError: (value) => updates.push(["error", value]),
  };
  return { ...bindings, requests, movements, updates, show: callback("show", bindings), nextPage: callback("nextPage", bindings) };
}
{
  const f = navigationFixture(), pending = f.show("grid");
  assert.equal(f.phase.current, "mode"); assert.equal(f.requests.length, 1); assert.equal(f.requests[0].paths.length, 12);
  assert.equal(f.movements.length, 0, "outgoing notebook remains until visible covers are ready");
  f.requests[0].result.resolve({}); await flush(); assert.equal(f.movements[0].target, 1);
  f.movements[0].result.resolve(true); await pending; assert.ok(f.updates.some(([key, value]) => key === "mode" && value === "grid")); assert.equal(f.phase.current, "idle");
}
{
  const f = navigationFixture(), pending = f.show("grid");
  f.pool.current = h.newPool(); f.requests[0].result.resolve({}); await pending;
  assert.equal(f.movements.length, 0, "access/context replacement cannot resume a stale transition");
}
{
  const f = navigationFixture("grid"), pending = f.nextPage(1);
  assert.equal(f.requests[0].paths.length, 3, "only the next page's three covers are resolved");
  assert.ok(f.requests[0].paths.every((path) => path.startsWith("cover/")));
  f.requests[0].result.resolve({}); await flush(); assert.equal(f.movements[0].target, -1, "horizontal travel is viewport-normalized, not stale pixels");
  f.movements[0].result.resolve(true); await pending; assert.ok(f.updates.some(([key, value]) => key === "page" && value === 1));
}
{
  const position = { value: .25 }, useTransform = (value, transform) => ({ get: () => transform(value.value) });
  const book = callback("bookY", { position, useTransform }), grid = callback("gridY", { position, useTransform });
  assert.equal(book.get(), "-25%"); assert.equal(grid.get(), "75%", "projects enter from below, following an upward finger");
  window.innerHeight = 390; window.innerWidth = 844; assert.equal(book.get(), "-25%"); assert.equal(grid.get(), "75%", "orientation cannot alter normalized pose");
  position.value = .75; assert.equal(book.get(), "-75%"); assert.equal(grid.get(), "25%", "downward return to the book is exactly mirrored");
}
// Promotion must update real inert state even when Framer's ref callback is not
// re-fired. The incoming keyed pane is already at its endpoint before reset.
{
  const api = {}, element = { inert: false }, ref = { current: element }, layouts = [];
  const declaration = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "GridPane");
  vm.runInNewContext(compile(`${declaration.getText(ast)}\nexports.value=GridPane;`), { exports: api,
    useRef: () => ref, useLayoutEffect: (callback) => layouts.push(callback), useTransform: (value, transform) => ({ get: () => transform(value.get()) }),
    motion: { div: "motion.div", article: "motion.article" }, portfolioSpring: {},
    DecodedImage: "img",
    require: () => ({ jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) }),
  });
  const props = { projects: manifest().projects.slice(0, 12), urls: {}, active: false, offset: 1, progress: { get: () => -1 }, promoting: false, blossoming: true, reduced: false, onOpen() {} };
  const incoming = api.value(props); layouts.splice(0).forEach((fn) => fn()); assert.equal(element.inert, true); assert.equal(incoming.props.style.x.get(), "0%");
  const promoted = api.value({ ...props, active: true, offset: 0, promoting: true }); layouts.splice(0).forEach((fn) => fn());
  assert.equal(element.inert, false); assert.equal(promoted.props.ref, incoming.props.ref); assert.equal(promoted.props.style.x, "0%", "promotion never flashes the old -100% transform");
}
{
  const gesture = { current: null }, phase = { current: "idle" }, selectedRef = { current: null }, root = { current: {} };
  let page = true, blocked = false;
  const start = callback("start", { phase, selectedRef, notebookListOpen: false, loading: false, bookInteractionOpen: () => blocked, excludedTarget: "editor", mode: "book", root, pageOwnsGesture: () => page, gesture });
  const pointer = () => ({ pointerId: 3, isPrimary: true, button: 0, clientX: 100, clientY: 400, target: { closest: () => null }, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } });
  const inside = pointer(); start(inside); assert.equal(gesture.current.id, 3); assert.equal(inside.prevented, undefined, "native page events are only observed until vertical intent is proven");
  page = false; const outside = pointer(); start(outside); assert.equal(gesture.current.id, 3); assert.equal(outside.prevented, undefined, "background also waits for intent without blocking a native gesture");
  gesture.current = null; blocked = true; start(pointer()); assert.equal(gesture.current, null, "magnifier / reader excludes portfolio gestures");
  blocked = false; const editor = pointer(); editor.target.closest = () => ({}); start(editor); assert.equal(gesture.current, null);
}
{
  const animations = [], animation = { current: null }, value = { position: 0, set(target) { this.position = target; } };
  const move = callback("move", { reduced: false, animation, portfolioSpring: {}, animate(input, target, settings) { const result = { stopped: false, stop() { this.stopped = true; }, finish() { input.set(target); settings.onComplete(); } }; animations.push(result); return result; } });
  const old = move(value, 1), latest = move(value, 0); assert.equal(await old, false, "stopped transitions settle rather than leave pending callers forever"); assert.equal(animations[0].stopped, true); animations[1].finish(); assert.equal(await latest, true);
  const instant = callback("move", { reduced: true, animation, portfolioSpring: {} }); assert.equal(await instant(value, 1), true); assert.equal(value.position, 1);
}
{
  const f = mediaFixture(), pending = f.ensure(["original/0"]); f.alive.current = false; f.finish(0); await assert.rejects(pending, /Accesso annullato/); assert.deepEqual(f.releases, [0]); assert.equal(f.snapshots.length, 0);
}
assert.match(source, /if \(!PORTFOLIO_ENABLED \|\| !unlocked\) return;/, "locked access does not begin a manifest read");
assert.match(source, /getPortfolioNotebooks\(next\)/); assert.match(source, /ensureMedia\(chosen\?\.pages \?\? \[\]\)/); assert.doesNotMatch(source, /ensureMedia\([^\n]*flatMap/);
assert.match(source, /toViewerBook\(next, assets, chosen\)/); assert.doesNotMatch(source, /const\s+viewer\s*=\s*useMemo/, "the rendered original-page snapshot is never rebuilt from transient URL/gesture state");
assert.match(source, /onBookPageChange=\{handleBookPageChange\}/); assert.match(source, /bookDeckEntry\(pageMemory.current, selectedNotebookId, viewer.pages.length\).page/);
assert.match(source, /bookPanel.current.inert = mode !== "book" \|\| moving \|\| !!selectedId/);
assert.match(source, /if \(!detailOpen \|\| !dialog.current \|\| editing\) return/); assert.match(source, /<ProjectModal onClose=/);
assert.match(source, /if \(savingRef.current \|\| !isPortfolioEditor\(isAdmin\)\) return/);
assert.doesNotMatch(source, /lockPortfolio|private-mode-toggle|Pagina precedente|Pagina successiva|>precedente<|>successiva</, "private navigation exposes no mode/lock/pager actions");
assert.match(source, /<SectionNavigation section="portfolio"[^\n]+\/>/); assert.match(source, /private-pagination" role="status"/);
assert.match(source, /aria-describedby="private-portfolio-gestures"/);
function productionEffect(owner, tree, marker, bindings) {
  const statement = owner.body.statements.find((node) => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) && node.expression.expression.getText(tree) === "useEffect" && node.getText(tree).includes(marker));
  assert.ok(statement, `production effect ${marker}`);
  let cleanup;
  vm.runInNewContext(compile(statement.getText(tree)), { useEffect: (run) => { cleanup = run(); }, ...bindings });
  return () => cleanup?.();
}
const pointerEvent = (extra = {}) => ({ type: "pointermove", pointerId: 3, pointerType: "mouse", isPrimary: true, button: 0, clientX: 100, clientY: 400, cancelable: true, target: { closest: () => null }, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.immediate = true; }, ...extra });
class ClaimEvent {
  constructor(type, options = {}) { this.type = type; Object.assign(this, options); this.defaultPrevented = false; }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
}
function gestureFixture(mode = "book", page = 0) {
  const window = new Events(), document = Object.assign(new Events(), { hidden: false }), timers = new Map(), claims = [], actions = [];
  let timer = 0, blocked = false, veto = false;
  window.setTimeout = (run) => { timers.set(++timer, run); return timer; }; window.clearTimeout = (id) => timers.delete(id);
  window.dispatchEvent = (event) => { claims.push(event); if (veto) event.preventDefault(); return !event.defaultPrevented; };
  const motion = (value) => ({ value, set(next) { this.value = next; } });
  const bindings = { window, document, CustomEvent: ClaimEvent, mode, page, count: 2, viewer: { book: { id: "private-book" } }, loading: false, notebookListOpen: false, excludedTarget: "excluded", editing: false,
    gesture: { current: null }, nativeBlock: { current: null }, nativeReleaseTimer: { current: null }, phase: { current: "idle" }, selectedRef: { current: null }, alive: { current: true }, animation: { current: null }, deckRef: { current: { reset: () => { actions.push(["deck-reset"]); return Promise.resolve(true); } } }, closeNotebookList: () => actions.push(["close-list"]),
    currentSize: { current: { w: 1200, h: 900 } }, position: motion(mode === "book" ? 0 : 1), pageProgress: motion(0), suppressClick: { current: 0 },
    bookInteractionOpen: () => blocked, setMoving: (value) => actions.push(["moving", value]), setDetailOpen: (value) => actions.push(["detail", value]),
    show: (value) => actions.push(["show", value]), nextPage: (value) => actions.push(["page", value]), move: (value, target) => { actions.push(["settle", target]); value.set(target); return Promise.resolve(true); },
  };
  const start = callback("start", bindings), touch = callback("rememberTouch", bindings);
  const cleanup = productionEffect(component, ast, "const pointerMove =", bindings);
  return { ...bindings, claims, actions, timers, start, touch, cleanup, setBlocked(value) { blocked = value; }, setVeto(value) { veto = value; }, fire(type, extra = {}) { const event = pointerEvent({ type, ...extra }); window.fire(type, event); return event; } };
}
{
  const f = gestureFixture(), down = pointerEvent(); f.start(down);
  assert.equal(down.prevented, undefined); assert.equal(down.stopped, undefined);
  const move = f.fire("pointermove", { clientX: 180, clientY: 404 });
  assert.equal(move.prevented, undefined); assert.equal(f.gesture.current, null); assert.equal(f.claims.length, 0, "horizontal notebook folding is never claimed, including on an adjacent visible leaf");
  f.start(pointerEvent()); f.fire("pointermove", { clientX: 110, clientY: 401 }); assert.equal(f.gesture.current, null, "parent yields at the same8px threshold as the outside-page deck");
  f.fire("pointermove", { clientX: 110, clientY: 350 }); assert.equal(f.claims.length, 0, "later vertical movement cannot steal an already-owned horizontal deck/fold stream");
  f.start(pointerEvent()); f.fire("pointerup"); assert.equal(f.claims.length, 0, "ordinary tap/double-tap ownership stays native"); f.cleanup(); assert.equal(f.window.count(), 0);
}
{
  const f = gestureFixture(), owner = { held: null, setPointerCapture(id) { this.held = id; }, hasPointerCapture(id) { return this.held === id; }, releasePointerCapture() { this.held = null; } };
  f.start(pointerEvent({ currentTarget: owner })); f.fire("pointermove", { clientY: 394 }); assert.equal(f.claims.length, 0); assert.equal(owner.held, null, "pointer ownership is untouched before intent");
  const move = f.fire("pointermove", { clientY: 370 }); assert.equal(move.immediate, true); assert.equal(f.phase.current, "drag"); assert.ok(f.position.value > 0);
  assert.equal(owner.held, 3, "only the confirmed portfolio drag captures the contact");
  assert.equal(f.claims[0].detail.bookId, "private-book"); assert.equal(f.claims[0].detail.pointerId, 3);
  f.fire("pointerup", { clientY: 250 }); assert.equal(owner.held, null); assert.ok(f.actions.some(([key, value]) => key === "show" && value === "grid"), "upward notebook/background drag opens projects");
  assert.ok(f.nativeBlock.current, "pointerup does not expose its later compatibility mouseup");
  assert.equal(f.fire("mousemove").immediate, true); f.fire("mouseup"); assert.equal(f.nativeBlock.current, null); assert.equal(f.timers.size, 0); f.cleanup();
}
{
  const f = gestureFixture(); f.start(pointerEvent({ pointerType: "touch" })); f.touch({ changedTouches: [{ identifier: 41, clientX: 100, clientY: 400 }] });
  f.fire("pointermove", { clientY: 360 });
  assert.equal(f.fire("touchmove", { changedTouches: [{ identifier: 99 }] }).prevented, undefined, "a second touch never belongs to the blocked native stream");
  assert.equal(f.fire("touchmove", { changedTouches: [{ identifier: 41 }] }).immediate, true);
  f.fire("pointerup", { clientY: 250 }); f.fire("touchend", { changedTouches: [{ identifier: 99 }] }); assert.ok(f.nativeBlock.current);
  f.fire("touchend", { changedTouches: [{ identifier: 41 }] }); assert.equal(f.nativeBlock.current, null); assert.equal(f.timers.size, 0); f.cleanup();
}
{
  const f = gestureFixture(); f.setVeto(true); f.start(pointerEvent()); const move = f.fire("pointermove", { clientY: 350 });
  assert.equal(move.prevented, undefined); assert.equal(f.gesture.current, null); assert.equal(f.phase.current, "idle"); assert.equal(f.nativeBlock.current, null, "zoom/comment/native flipping veto is honoured before takeover"); f.cleanup();
}
{
  const f = gestureFixture("grid"); f.start(pointerEvent()); f.fire("pointermove", { clientY: 500 }); assert.ok(f.position.value < 1);
  f.fire("pointerup", { clientY: 550 }); assert.ok(f.actions.some(([key, value]) => key === "show" && value === "book"), "downward projects/background drag returns to notebook"); f.cleanup();
}
for (const [page, dx, expected] of [[0, -200, 1], [1, 200, -1]]) {
  const f = gestureFixture("grid", page); f.start(pointerEvent()); f.fire("pointermove", { clientX: 100 + dx });
  assert.ok(Math.sign(f.pageProgress.value) === Math.sign(dx)); f.fire("pointerup", { clientX: 100 + dx });
  assert.ok(f.actions.some(([key, value]) => key === "page" && value === expected), "horizontal frame/tile drag changes grid page in the expected direction"); f.cleanup();
}
{
  const f = gestureFixture("grid"); f.start(pointerEvent()); f.fire("pointermove", { clientX: 170 }); f.fire("pointercancel", { clientX: 170 }); await flush();
  assert.equal(f.actions.some(([key]) => key === "page" || key === "show"), false); assert.equal(f.phase.current, "idle"); assert.equal(f.pageProgress.value, 0, "cancelled drag springs to the same grid page"); f.cleanup();
}
for (const reason of ["blur", "hidden", "unmount"]) {
  const f = gestureFixture(); f.start(pointerEvent()); f.fire("pointermove", { clientY: 350 });
  if (reason === "blur") f.window.fire("blur"); else if (reason === "hidden") { f.document.hidden = true; f.document.fire("visibilitychange"); } else f.cleanup();
  assert.equal(f.gesture.current, null); assert.equal(f.nativeBlock.current, null); assert.equal(f.timers.size, 0); assert.equal(f.position.value, 0); if (reason !== "unmount") f.cleanup();
  assert.equal(f.window.count(), 0); assert.equal(f.document.count(), 0);
}
{
  const f = gestureFixture(), cleanup = productionEffect(component, ast, "const key =", f);
  const down = f.fire("keydown", { key: "ArrowDown" }); assert.equal(down.prevented, true); assert.ok(f.actions.some(([key, value]) => key === "show" && value === "grid"));
  const horizontal = f.fire("keydown", { key: "ArrowRight" }); assert.equal(horizontal.prevented, undefined, "book keyboard page controls are left native"); cleanup(); f.cleanup();
  const grid = gestureFixture("grid"), gridCleanup = productionEffect(component, ast, "const key =", grid);
  grid.fire("keydown", { key: "ArrowUp" }); grid.fire("keydown", { key: "ArrowRight" }); grid.fire("keydown", { key: "ArrowLeft" });
  assert.ok(grid.actions.some(([key, value]) => key === "show" && value === "book")); assert.ok(grid.actions.some(([key, value]) => key === "page" && value === 1)); assert.ok(grid.actions.some(([key, value]) => key === "page" && value === -1)); gridCleanup(); grid.cleanup();
}
for (const [page, delta] of [[0, -1], [1, 1]]) {
  const f = navigationFixture("grid", page), pending = f.nextPage(delta);
  assert.equal(f.requests.length, 0, "first/last-page overscroll does not download any media"); assert.equal(f.movements[0].target, 0);
  f.movements[0].result.resolve(true); await pending; assert.ok(f.updates.some(([key, value]) => key === "page" && value === page));
}
{
  const f = navigationFixture("grid"); f.phase.current = "drag"; const pending = f.nextPage(1);
  f.requests[0].result.resolve({}); await flush(); f.movements[0].result.resolve(true); await pending;
  assert.ok(f.suppressClick.current > Date.now(), "an asynchronous drag establishes a fresh click guard after loading");
  const open = callback("openProject", { phase: f.phase, suppressClick: f.suppressClick });
  assert.doesNotThrow(() => open({}, {}), "drag-generated click is rejected before touching project/image state");
}
const viewerSource = fs.readFileSync(new URL("../src/components/books/FoldingBookViewer.tsx", import.meta.url), "utf8");
const viewerAst = ts.createSourceFile("FoldingBookViewer.tsx", viewerSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const viewerOwner = viewerAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "FoldingBookViewer");
function nativeFixture(initialState = "user_fold") {
  const window = new Events(), calls = [], ui = { touchPoint: { x: 5, y: 6 } };
  let state = initialState, held = true, calc = {}, leaf = 6;
  const controller = { reset() { calls.push("reset"); calc = null; }, setState(next) { calls.push(next); state = next; } };
  const render = { finishAnimation() { calls.push("finish"); if (calc) leaf++; }, setBottomPage: () => calls.push("bottom"), setFlippingPage: () => calls.push("fold"), clearShadow: () => calls.push("shadow") };
  const native = { getState: () => state, getUI: () => ui, userStop(point, swipe) { assert.equal(swipe, true); calls.push("stop"); held = false; }, getFlipController: () => controller, getRender: () => render };
  const bindings = { window, book: { id: "private-book" }, bookRef: { current: { pageFlip: () => native } }, activeGestureRef: { current: { pointerId: 3, mode: "page" } },
    magnifierOpenRef: { current: false }, zoomClosingRef: { current: false }, focusedCommentRef: { current: null }, commentDraftRef: { current: null }, commentMode: false,
    viewerOwnsNativeTapRef: { current: true }, viewGestureNativeBlockedRef: { current: true }, lastTapRef: { current: { time: 123 } }, pageTurnIntentRef: { current: 4 }, suppressPageFlipRef: { current: false }, clearTapTimer: () => calls.push("tap"),
  };
  const cleanup = productionEffect(viewerOwner, viewerAst, "const claimBookDrag =", bindings);
  return { ...bindings, calls, ui, cleanup, claim(detail = { bookId: "private-book", pointerId: 3 }) { const event = new ClaimEvent("book-deck-drag-claim", { cancelable: true, detail }); window.fire(event.type, event); return event; }, delayedTouchStart() { if (ui.touchPoint !== null) held = true; }, get state() { return state; }, get held() { return held; }, get leaf() { return leaf; } };
}
{
  const f = nativeFixture(); assert.equal(f.claim().defaultPrevented, false); assert.equal(f.held, false); assert.equal(f.ui.touchPoint, null);
  f.delayedTouchStart(); assert.equal(f.held, false, "the already-scheduled native touch-start timeout cannot re-arm a claimed contact");
  assert.equal(f.state, "read"); assert.equal(f.leaf, 6, "canceling an in-progress native fold preserves the exact selected leaf");
  assert.ok(f.calls.indexOf("reset") < f.calls.indexOf("finish"), "calculation resets before a corner-animation completion could commit a page");
  assert.equal(f.activeGestureRef.current, null); assert.equal(f.lastTapRef.current.time, 0); assert.ok(f.calls.includes("tap")); f.cleanup(); assert.equal(f.window.count(), 0);
}
for (const detail of [{ bookId: "other-book", pointerId: 3 }, { bookId: "private-book", pointerId: 99 }]) {
  const f = nativeFixture(); f.claim(detail); assert.equal(f.calls.length, 0); assert.equal(f.held, true); assert.equal(f.leaf, 6); f.cleanup();
}
for (const blocker of ["magnifierOpenRef", "zoomClosingRef", "focusedCommentRef", "commentDraftRef", "zoom-slider", "flipping"]) {
  const f = nativeFixture(blocker === "flipping" ? "flipping" : "user_fold");
  if (blocker === "zoom-slider") f.activeGestureRef.current.mode = blocker; else if (blocker !== "flipping") f[blocker].current = true;
  assert.equal(f.claim().defaultPrevented, true); assert.equal(f.calls.length, 0); assert.equal(f.held, true); assert.equal(f.leaf, 6, `${blocker} cannot be interrupted by portfolio takeover`); f.cleanup();
}
const repositorySource = fs.readFileSync(new URL("../src/services/privatePortfolioRepository.ts", import.meta.url), "utf8");
const repositoryAst = ts.createSourceFile("privatePortfolioRepository.ts", repositorySource, ts.ScriptTarget.Latest, true);
const notebookFunctions = repositoryAst.statements.filter((node) => ts.isFunctionDeclaration(node) && ["getPortfolioNotebooks", "toViewerBook"].includes(node.name?.text)).map((node) => node.getText(repositoryAst)).join("\n");
const notebookApi = {};
vm.runInNewContext(compile(`${notebookFunctions}\nexports.value={getPortfolioNotebooks,toViewerBook};`), { exports: notebookApi, EMPTY_PORTFOLIO: { book: { title: "Portfolio", format: "square", pages: [] } } });
const deckApi = {};
vm.runInNewContext(compile(fs.readFileSync(new URL("../src/components/books/bookDeckState.ts", import.meta.url), "utf8")), { exports: deckApi });
const sessionApi = {};
vm.runInNewContext(compile(fs.readFileSync(new URL("../src/components/portfolio/privateNotebookSession.ts", import.meta.url), "utf8")), { exports: sessionApi });
let fixtureEpoch = 0;
function notebookFixture() {
  const updates = [], requests = [], manifestValue = { ...manifest(), notebooks: [{ id: "one", title: "First private", format: "square", pages: ["private/one"] }, { id: "two", title: "Second private", format: "a4_long_edge", pages: ["private/two-0", "private/two-1"] }] };
  const timers = new Map(), preparations = []; let nextTimer = 0, incoming = null;
  const bindings = { manifest: manifestValue, ...notebookApi.value, phase: { current: "idle" }, selectedNotebook: { current: "one" }, notebookRequest: { current: 0 }, pool: { current: h.newPool() }, alive: { current: true }, errorMessage: (error) => error.message,
    AbortController, pageMemory: { current: Object.create(null) }, notebookMemory: { current: sessionApi.getPrivateNotebookMemory(++fixtureEpoch) }, bookDeckEntry: deckApi.bookDeckEntry, activeViewer: { current: null }, deckRef: { current: null }, notebookAbort: { current: null }, notebookLoadingId: { current: null }, notebookReady: { current: null }, pendingNotebook: { current: null }, selectNotebookRef: { current: null },
    notebookChoices: manifestValue.notebooks.map((notebook) => ({ notebook, book: notebookApi.value.toViewerBook(manifestValue, {}, notebook).book })), flushSync: (run) => run(),
    window: { setTimeout(run) { timers.set(++nextTimer, run); return nextTimer; }, clearTimeout(id) { timers.delete(id); } },
    prepareBookDeckPages(pages, page, signal) { preparations.push({ pages, page, signal }); return Promise.resolve(); },
    setIncomingNotebook(value) { incoming = value; updates.push(["incoming", value]); }, setAutoOpenBookId: (value) => updates.push(["auto-open", value]),
    setReadyNotebookBookId: (value) => updates.push(["ready-book", value]), trackPrivate: (action) => updates.push(["analytics", action]),
    setNotebookStage: (value) => updates.push(["stage", value]),
    setNotebookListOpen: (value) => updates.push(["list", value]), setNotebookBusy: (value) => updates.push(["busy", value]), setNotebookError: (value) => updates.push(["error", value]), setMoving: (value) => updates.push(["moving", value]),
    setSelectedNotebookId: (value) => updates.push(["selected", value]), setViewer(value) { bindings.activeViewer.current = value; updates.push(["viewer", value]); }, ensureMedia(paths) { const result = defer(); requests.push({ paths: [...paths], result }); return result.promise; },
  };
  const closeNotebookList = callback("closeNotebookList", bindings);
  const waitNotebookReady = callback("waitNotebookReady", bindings), handleNotebookReady = callback("handleNotebookReady", bindings);
  const selectNotebook = callback("selectNotebook", { ...bindings, waitNotebookReady }); bindings.selectNotebookRef.current = selectNotebook;
  return { ...bindings, updates, requests, timers, preparations, closeNotebookList, selectNotebook, handleNotebookReady, get incoming() { return incoming; } };
}
{
  assert.equal(notebookApi.value.getPortfolioNotebooks(manifest())[0].id, "portfolio-default");
  assert.equal(notebookApi.value.getPortfolioNotebooks({ ...manifest(), notebooks: [] }).length, 0, "explicit empty notebook list cannot resurrect legacy content");
  const f = notebookFixture(), originalProjects = JSON.stringify(f.manifest.projects), pending = f.selectNotebook("two");
  assert.deepEqual(f.requests[0].paths, ["private/two-0", "private/two-1"], "only the selected private notebook pages load");
  await f.selectNotebook("two"); assert.equal(f.requests.length, 1); assert.equal(f.notebookAbort.current.signal.aborted, false, "selecting the already-preparing book reuses its work exactly like the public deck");
  assert.equal(f.selectedNotebook.current, "one"); assert.equal(f.updates.some(([key]) => key === "viewer"), false, "old book stays rendered until the selected originals are available");
  f.requests[0].result.resolve({ "private/two-0": "blob:two-0", "private/two-1": "blob:two-1" }); await pending;
  assert.equal(f.selectedNotebook.current, "two"); const viewed = f.updates.find(([key]) => key === "viewer")[1];
  assert.equal(viewed.book.id, "private-portfolio-v1:two"); assert.equal(viewed.pages[0].public_url, "blob:two-0"); assert.equal(viewed.pages[1].page_number, 2);
  assert.equal(JSON.stringify(f.manifest.projects), originalProjects, "book choice never mutates projects"); assert.equal(f.phase.current, "idle");
}
for (const cancel of ["access", "unmount"]) {
  const f = notebookFixture(), pending = f.selectNotebook("two");
  if (cancel === "access") f.pool.current = h.newPool(); else f.alive.current = false;
  const before = f.updates.length; f.requests[0].result.resolve({ "private/two-0": "blob:late" }); await pending;
  assert.equal(f.updates.length, before, `${cancel} prevents stale selection/download completion from changing the book`); assert.equal(f.selectedNotebook.current, "one");
}
{
  const f = notebookFixture(), pending = f.selectNotebook("two"); f.requests[0].result.reject(Error("Offline")); await pending;
  assert.ok(f.updates.some(([key, value]) => key === "error" && value === "Offline")); assert.equal(f.selectedNotebook.current, "one");
  const retry = f.selectNotebook("two"); f.requests[1].result.resolve({ "private/two-0": "blob:retry" }); await retry; assert.equal(f.selectedNotebook.current, "two");
}
assert.match(source, /<BookLibraryPanel id="private-notebook-list" open=\{notebookListOpen\}/);
assert.doesNotMatch(source, /ProjectModal label="Notebook|private-notebook-picker|private-empty-notebook-list|☷/, "no private-only picker/fallback design remains");
{
  const memory = callback("pageMemory", { useRef: (value) => ({ current: value }), selectedId: null, size: {}, sessionMemory: sessionApi.getPrivateNotebookMemory(++fixtureEpoch) });
  assert.equal(Object.getPrototypeOf(memory.current), null, "per-notebook page memory uses an actual null-prototype production record");
  const choices = ["one", "two", "constructor", "__proto__"].map((id) => ({ notebook: { id }, book: { id: `private-portfolio-v1:${id}` } }));
  const activeViewer = { current: null }, remember = callback("handleBookPageChange", { activeViewer, notebookChoicesRef: { current: choices }, pageMemory: memory });
  assert.equal(deckApi.bookDeckEntry(memory.current, "constructor", 30).page, 0); assert.equal(deckApi.bookDeckEntry(memory.current, "__proto__", 30).page, 0);
  for (const [index, page] of [6, 2, 4, 11].entries()) { activeViewer.current = { book: choices[index].book }; remember(choices[index].book.id, page); }
  remember(choices[0].book.id, 9);
  assert.deepEqual({ ...memory.current }, { one: 6, two: 2, constructor: 4, ["__proto__"]: 11 }, "incoming/late old-book events cannot overwrite active notebook memory");
  assert.equal(deckApi.bookDeckEntry(memory.current, "constructor", 30).page, 4); assert.equal(deckApi.bookDeckEntry(memory.current, "__proto__", 30).page, 11); assert.equal(Object.getPrototypeOf(memory.current), null);
}
assert.match(source, /listControls="private-notebook-list" listLabel="Scegli un notebook del Portfolio"/);
assert.match(source, /className="private-portfolio-page public-book-shell is-sketches"/);
assert.match(source, /touchAction: notebookListOpen \? "pan-y" : "none"/);
assert.doesNotMatch(css, /private-book-top-clearance|private-notebook-picker|private-book-panel \.public-book-viewport/, "header/bottom geometry and drawer design come exclusively from public shared styles");
{
  const f = notebookFixture(), commit = defer(), commits = [];
  f.activeViewer.current = f.toViewerBook(f.manifest, { "private/one": "blob:one" }, f.manifest.notebooks[0]);
  f.deckRef.current = { commit(direction) { commits.push(direction); return commit.promise; }, reset: () => Promise.resolve(true) };
  const pending = f.selectNotebook("two", 1); f.requests[0].result.resolve({ "private/two-0": "blob:two-0", "private/two-1": "blob:two-1" }); await flush();
  assert.equal(f.preparations.length, 1); assert.equal(f.preparations[0].signal.aborted, false);
  assert.equal(f.incoming.id, "two"); const snapshot = f.incoming.view;
  assert.equal(commits.length, 0, "decoded incoming pages still wait for the real shared viewer's onReady");
  f.handleNotebookReady("wrong-book"); assert.equal(f.timers.size, 1);
  f.handleNotebookReady(snapshot.book.id); await flush(); assert.deepEqual(commits, [1]); assert.equal(f.selectedNotebook.current, "one", "outgoing remains authoritative throughout the deck spring");
  commit.resolve(true); await pending;
  assert.equal(f.selectedNotebook.current, "two"); assert.equal(f.activeViewer.current, snapshot, "promotion reuses the exact incoming original-page snapshot, never a reconstructed book");
  assert.equal(f.incoming, null); assert.equal(f.timers.size, 0); assert.equal(f.pageMemory.current.two, 0); assert.ok(f.updates.some(([key, value]) => key === "auto-open" && value === snapshot.book.id));
}
{
  const f = notebookFixture(); let reset = 0;
  f.activeViewer.current = f.toViewerBook(f.manifest, {}, f.manifest.notebooks[0]);
  f.deckRef.current = { commit() { throw Error("unready notebook must not commit"); }, reset() { reset++; return Promise.resolve(true); } };
  const pending = f.selectNotebook("two"); f.requests[0].result.resolve({ "private/two-0": "blob:two" }); await flush();
  [...f.timers.values()].forEach((run) => run()); await pending;
  assert.equal(f.selectedNotebook.current, "one"); assert.equal(f.incoming, null); assert.equal(reset, 1); assert.equal(f.phase.current, "idle");
  assert.ok(f.updates.some(([key, value]) => key === "error" && /preparando/.test(value)), "ready timeout keeps the outgoing book and exposes retry feedback");
}
{
  const f = notebookFixture(); f.activeViewer.current = f.toViewerBook(f.manifest, {}, f.manifest.notebooks[0]);
  f.deckRef.current = { commit: () => Promise.resolve(true), reset: () => Promise.resolve(true) };
  const pending = f.selectNotebook("two"); f.requests[0].result.resolve({ "private/two-0": "blob:two" }); await flush();
  await f.selectNotebook("one"); await pending; await flush();
  assert.equal(f.selectedNotebook.current, "one"); assert.equal(f.incoming, null); assert.equal(f.requests.length, 1); assert.equal(f.timers.size, 0, "queued re-selection cancels and cleans the stale incoming viewer/ready wait");
}
{
  const f = gestureFixture(), opened = { ...f, notebookListOpen: true };
  callback("start", opened)(pointerEvent()); assert.equal(f.gesture.current, null, "open shared drawer can scroll vertically without portfolio gesture capture");
  const cleanup = productionEffect(component, ast, "const key =", opened);
  const escape = f.fire("keydown", { key: "Escape", target: { closest: () => ({}) } });
  assert.equal(escape.prevented, true); assert.ok(f.actions.some(([key]) => key === "close-list"), "Escape closes the private list before edit/input/navigation exclusion guards");
  f.fire("keydown", { key: "ArrowDown" }); assert.equal(f.actions.some(([key]) => key === "show"), false); cleanup(); f.cleanup();
}
{
  const value = { ...manifest(), notebooks: Array.from({ length: 4 }, (_, index) => ({ id: `private-${index}`, title: "Private", format: "square", pages: [`private/${index}-first`, `private/${index}-last`] })) };
  const rows = value.notebooks.map((notebook) => ({ dataset: { previewBookId: notebook.id } })), requests = []; let observer;
  class Observer {
    constructor(run, options) { this.run = run; this.options = options; this.nodes = []; observer = this; }
    observe(node) { this.nodes.push(node); } unobserve() {} disconnect() { this.disconnected = true; }
  }
  const scroll = { querySelectorAll: () => rows };
  const cleanup = productionEffect(component, ast, "const queued:", { manifest: value, notebookListOpen: true, notebookScroll: { current: scroll }, getPortfolioNotebooks: notebookApi.value.getPortfolioNotebooks, IntersectionObserver: Observer,
    ensureMedia(paths) { const result = defer(); requests.push({ paths: [...paths], result }); return result.promise; },
  });
  assert.equal(observer.options.root, scroll); observer.run(rows.map((target) => ({ target, isIntersecting: true })));
  assert.equal(requests.length, 2, "private drawer schedules at most two visible notebook cover pairs concurrently");
  assert.deepEqual(requests[0].paths, ["private/0-first", "private/0-last"]);
  requests[0].result.resolve({}); await flush(); assert.equal(requests.length, 3);
  cleanup(); requests[1].result.resolve({}); requests[2].result.resolve({}); await flush();
  assert.equal(requests.length, 3, "closing the list disconnects observation and discards queued preview downloads"); assert.equal(observer.disconnected, true);
}
assert.match(source, /<BookDeckViewport ref=\{deckRef\}/); assert.match(source, /<BookDeckViewer\s+book=\{view.book\} pages=\{view.pages\}/);
assert.doesNotMatch(source, /listPublishedBooks|listBookPages|data-analytics-|<FoldingBookViewer/, "private notebook UI does not fetch public books, emit public analytics or fork the viewer");
assert.match(source, /className="private-detail-close"[^\n]*>progetti<\/button>/, "the existing project-detail back action stays unchanged");
{
  const first = sessionApi.getPrivateNotebookMemory(8000); first.selectedId = "private-two"; first.pages["private-two"] = 6;
  const returned = sessionApi.getPrivateNotebookMemory(8000);
  assert.equal(returned, first); assert.equal(returned.selectedId, "private-two"); assert.equal(deckApi.bookDeckEntry(returned.pages, "private-two", 20).page, 6, "Home return retains the exact private book/page in the same session epoch");
  const locked = sessionApi.getPrivateNotebookMemory(8001); assert.notEqual(locked, first); assert.equal(locked.selectedId, "portfolio-default"); assert.equal(Object.keys(locked.pages).length, 0); assert.equal(Object.getPrototypeOf(locked.pages), null);
  const reloaded = {};
  vm.runInNewContext(compile(fs.readFileSync(new URL("../src/components/portfolio/privateNotebookSession.ts", import.meta.url), "utf8")), { exports: reloaded });
  assert.equal(reloaded.getPrivateNotebookMemory(8000).selectedId, "portfolio-default", "a refreshed module restores no private navigation metadata");
  assert.deepEqual(Object.keys(locked).sort(), ["epoch", "pages", "selectedId"], "retained memory contains no capabilities, original URLs or notebook content");
}
{
  const f = notebookFixture(); f.activeViewer.current = f.toViewerBook(f.manifest, {}, f.manifest.notebooks[0]);
  f.handleNotebookReady(f.activeViewer.current.book.id); assert.ok(f.updates.some(([key, value]) => key === "ready-book" && value === f.activeViewer.current.book.id));
  let gate;
  const visit = (node) => { if (ts.isJsxAttribute(node) && node.name.text === "autoOpenOnActivate") gate = node.initializer.expression.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  const context = vm.createContext({ autoOpen: true, readyNotebookBookId: null, view: f.activeViewer.current });
  assert.equal(vm.runInContext(gate, context), false, "initial hint cannot arm from an unready ref-only state");
  context.readyNotebookBookId = f.activeViewer.current.book.id; assert.equal(vm.runInContext(gate, context), true, "onReady changes a real prop dependency and arms the finite shared opening hint");
}
{
  const options = [], actions = [], bindings = { unlocked: true, manifest: manifest(), loading: false, mode: "book", viewer: { book: { id: "private-id-not-sent" }, pages: [{}] }, readyNotebookBookId: "private-id-not-sent", notebookStage: "is-visible", isAdmin: false, editor: false, authLoading: false,
    usePrivatePortfolioAnalytics(value) { options.push(value); return (action) => actions.push(action); },
  };
  const track = callback("trackPrivate", bindings); track("project_open");
  assert.deepEqual(actions, ["project_open"]); assert.deepEqual(Object.keys(options[0]).sort(), ["bookReady", "loaded", "mode", "ownerOrAuthPending", "unlocked"], "the consent-aware hook receives booleans/mode, never private content identifiers");
  assert.equal(options[0].loaded, true); assert.equal(options[0].bookReady, true); assert.equal(options[0].ownerOrAuthPending, false);
  callback("trackPrivate", { ...bindings, loading: true }); assert.equal(options.at(-1).loaded, false);
  callback("trackPrivate", { ...bindings, manifest: null }); assert.equal(options.at(-1).loaded, false);
  callback("trackPrivate", { ...bindings, notebookStage: "is-entering" }); assert.equal(options.at(-1).bookReady, false);
  callback("trackPrivate", { ...bindings, readyNotebookBookId: null }); assert.equal(options.at(-1).bookReady, false);
  for (const owner of [{ isAdmin: true }, { editor: true }, { authLoading: true }, { authLoading: undefined }]) { callback("trackPrivate", { ...bindings, ...owner }); assert.equal(options.at(-1).ownerOrAuthPending, true); }
}
{
  const actions = [], open = callback("openProject", { phase: { current: "idle" }, suppressClick: { current: 0 }, restoreFocus: { current: null }, setDetailRatio() {}, setSelectedId() {}, setDetailOpen() {}, trackPrivate: (action) => actions.push(action) });
  open({ id: "private-project-never-tracked" }, { closest: () => ({ querySelector: () => ({ naturalWidth: 400, naturalHeight: 200 }) }) });
  assert.deepEqual(actions, ["project_open"], "accepted project opening emits only its generic action");
}
assert.match(source, /ownerOrAuthPending: isAdmin \|\| editor \|\| authLoading !== false/);
assert.match(source, /useState\(\(\) => sessionMemory.selectedId\)/);
{
  const stages = [], timers = new Map(); let timer = 0;
  const bindings = { mode: "book", viewer: { book: { id: "active-private" } }, readyNotebookBookId: null, notebookStage: "is-outside", reduced: false,
    setNotebookStage: (value) => stages.push(value), window: { setTimeout(run, delay) { timers.set(++timer, { run, delay }); return timer; }, clearTimeout(id) { timers.delete(id); } },
  };
  productionEffect(component, ast, 'setNotebookStage("is-entering")', bindings); assert.equal(timers.size, 0, "initial book never enters before real onReady");
  bindings.readyNotebookBookId = "active-private";
  const cancel = productionEffect(component, ast, 'setNotebookStage("is-entering")', bindings); assert.equal(timers.size, 1); assert.equal([...timers.values()][0].delay, 180, "the initial ready hold matches the public notebook"); cancel(); assert.equal(timers.size, 0);
  const finish = productionEffect(component, ast, 'setNotebookStage("is-entering")', bindings); [...timers.values()][0].run(); assert.equal(stages.at(-1), "is-entering"); finish();
  productionEffect(component, ast, 'setNotebookStage("is-entering")', { ...bindings, reduced: true }); assert.equal(stages.at(-1), "is-visible"); assert.equal(timers.size, 0, "reduced motion skips the hold and elastic entry");
  let completed;
  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) && node.attributes.properties.some((entry) => ts.isJsxAttribute(entry) && entry.name.text === "className" && entry.initializer?.getText(ast) === '"private-book-panel"')) completed = node.attributes.properties.find((entry) => ts.isJsxAttribute(entry) && entry.name.text === "onAnimationEnd").initializer.expression.getText(ast);
    ts.forEachChild(node, visit);
  }; visit(ast); assert.ok(completed);
  class PageElement { constructor(id) { this.id = id; this.classList = { contains: (name) => name === "public-book-stage" }; } closest() { return { dataset: { bookDeckId: this.id } }; } }
  const context = vm.createContext({ Element: PageElement, activeViewer: { current: bindings.viewer }, setNotebookStage: (value) => stages.push(value) });
  vm.runInContext(compile(`globalThis.completed=${completed};`), context);
  const before = stages.length; context.completed({ animationName: "public-book-blossom", target: new PageElement("incoming-other") }); assert.equal(stages.length, before);
  context.completed({ animationName: "public-book-blossom", target: new PageElement("active-private") }); assert.equal(stages.at(-1), "is-visible", "only active shared book animation completion promotes the initial stage");
}
console.log("Private portfolio UI PASS: identical shared notebook UI with private-only data, readiness/promotion/session memory, private-safe generic telemetry, native/vertical/grid gestures, bounded previews/mobile scroll/Escape, media and modal contracts.");
