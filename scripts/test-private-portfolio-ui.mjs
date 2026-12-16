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
const helperNames = ["pageCount", "pageProjects", "wheelSectionDelta", "bookInteractionOpen", "mediaFrame", "newPool", "GridPane", "sectionNotebooks", "sectionProjects", "updateSectionProject", "SectionPane", "BookLifetime"];
const helperCode = ast.statements.filter((node) => ts.isFunctionDeclaration(node) && helperNames.includes(node.name?.text)).map((node) => node.getText(ast)).join("\n");
const compile = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const serviceTree = ts.createSourceFile("repository.ts", fs.readFileSync(new URL("../src/services/privatePortfolioRepository.ts", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
const sectionService = {};
vm.runInNewContext(compile(serviceTree.statements.filter((node) => ts.isFunctionDeclaration(node) && ["getPortfolioSections", "withPortfolioSections", "getPortfolioNotebooks", "toViewerBook"].includes(node.name?.text)).map((node) => node.getText(serviceTree)).join("\n")), { exports: sectionService, EMPTY_PORTFOLIO: { book: { title: "Portfolio", format: "square", pages: [] } } });
const pureDeck = {};
vm.runInNewContext(compile(fs.readFileSync(new URL("../src/components/books/bookDeckState.ts", import.meta.url), "utf8")), { exports: pureDeck });
function callback(name, bindings) {
  const statement = component.body.statements.find((node) => ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) => declaration.name.getText(ast) === name));
  assert.ok(statement, `production callback ${name}`);
  const api = {};
  vm.runInNewContext(compile(`${statement.getText(ast)}\nexports.value=${name};`), { exports: api, useCallback: (fn) => fn, routeLeaving: { current: false }, selectedRef: { current: null }, cancelHint: () => {}, takeoverHint: () => bindings.position?.get?.() ?? bindings.position?.value ?? 0, PRIVATE_PORTFOLIO_LAB: false, warmGridStart: () => {}, ...bindings });
  return api.value;
}
const events = new Events(), document = Object.assign(new Events(), { blocked: false, querySelector() { return this.blocked ? {} : null; } });
const window = Object.assign(events, { innerWidth: 1200, innerHeight: 900 });
const helpers = {};
vm.runInNewContext(compile(`${helperCode}\nexports.value={${helperNames.join(",")}};`), { exports: helpers, window, document, PER_PAGE: 12, PRIVATE_PORTFOLIO_LAB: false, AbortController, getPortfolioSections: sectionService.getPortfolioSections, withPortfolioSections: sectionService.withPortfolioSections,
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

function navigationFixture(mode = "book", page = 0, index = mode === "book" ? 0 : 1) {
  const pool = { current: h.newPool() }, phase = { current: "idle" }, alive = { current: true }, selectedRef = { current: null };
  const requests = [], movements = [], updates = [], position = { value: index, set(value) { this.value = value; } }, pageProgress = { set(value) { this.value = value; } };
  const value = manifest(), sections = [...sectionService.getPortfolioSections(value), { id: "jewelry", title: "jewelry", kind: "grid", projects: value.projects.map((project) => ({ ...project, id: `j-${project.id}`, images: project.images.map((path) => `jewelry/${path}`), year: 2020 })) }];
  const memories = new Map(), memory = (epoch, id) => { if (!memories.has(id)) memories.set(id, { epoch, selectedId: "portfolio-default", pages: Object.create(null), gridPage: 0 }); return memories.get(id); };
  const bindings = { manifest: { ...value, sections }, sections, sectionIndex: index, sessionEpoch: 1, mode, page, projects: h.sectionProjects(sections[index]), count: 2, pool, phase, alive, selectedRef, position, pageProgress, suppressClick: { current: 0 }, trackPrivate: (action) => updates.push(["analytics", action]),
    AbortController, sequence: { current: 0 }, notebookAbort: { current: null }, activeSectionId: { current: sections[index].id }, notebookMemory: { current: memory(1, sections[index].id) }, pageMemory: { current: memory(1, sections[index].id).pages }, selectedNotebook: { current: "portfolio-default" }, previousPage: { current: page },
    sectionBooksRef: { current: new Map() }, readyBooks: { current: new Set() }, waitNotebookReadyRef: { current: () => Promise.resolve(true) }, flushSync: (run) => run(), getPrivateNotebookMemory: memory,
    sectionProjects: h.sectionProjects, pageCount: h.pageCount, bookDeckEntry: pureDeck.bookDeckEntry, toViewerBook: sectionService.toViewerBook, prepareBookDeckPages: () => Promise.resolve(),
    setSectionBooks(update) { bindings.sectionBooksRef.current = update(bindings.sectionBooksRef.current); }, setSelectedNotebookId: (id) => updates.push(["selected", id]), setViewer: (view) => updates.push(["viewer", view]), setReadyNotebookBookId() {}, setNotebookStage() {}, setAutoOpenBookId() {}, setNotebookListOpen: (open) => updates.push(["list", open]),
    bookInteractionOpen: () => false, errorMessage: (e) => e.message, pageProjects: h.pageProjects,
    ensureMedia(paths) { const result = defer(); requests.push({ paths, result }); return result.promise; },
    warmGridStart(id, projects, page) { h.pageProjects(projects, page).slice(0, 2).forEach((project) => { void bindings.ensureMedia(project.images).catch(() => updates.push(["card-error", project.id])); }); },
    move(value, target) { const result = defer(); movements.push({ value, target, result }); return result.promise; },
    setMoving: (value) => updates.push(["moving", value]), setTargetSectionIndex: (value) => updates.push(["target", value]), setSectionIndex: (value) => updates.push(["section", value]), setPage: (value) => updates.push(["page", value]), setError: (value) => updates.push(["error", value]),
  };
  return { ...bindings, requests, movements, updates, show: callback("show", bindings), nextPage: callback("nextPage", bindings) };
}
{
  const f = navigationFixture(), pending = f.show(1);
  assert.equal(f.phase.current, "mode"); assert.equal(f.requests.length, 2); assert.equal(f.requests[0].paths.length, 2);
  assert.equal(f.movements.length, 1, "grid section movement begins before any image bytes resolve"); assert.equal(f.movements[0].target, 1);
  f.movements[0].result.resolve(true); await pending; assert.ok(f.updates.some(([key, value]) => key === "section" && value === 1)); assert.equal(f.phase.current, "idle");
}
{
  const f = navigationFixture(), pending = f.show(1);
  f.pool.current = h.newPool(); f.movements[0].result.resolve(true); await pending;
  assert.ok(!f.updates.some(([key]) => key === "section"), "access/context replacement cannot promote a stale transition");
}
{
  const f = navigationFixture("grid"), pending = f.nextPage(1);
  assert.equal(f.requests.length, 2, "only two project warmups start before promotion"); assert.equal(f.requests[0].paths.length, 2);
  assert.equal(f.movements[0].target, -1, "grid pagination moves immediately even while all image requests remain pending");
  f.movements[0].result.resolve(true); await pending; assert.ok(f.updates.some(([key, value]) => key === "page" && value === 1));
}
{
  const position = { value: .25 }, api = {}, refs = [], effects = [];
  const declaration = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "SectionPane");
  vm.runInNewContext(compile(`${declaration.getText(ast)}\nexports.value=SectionPane;`), { exports: api, useRef: () => { const ref = { current: { inert: false } }; refs.push(ref); return ref; }, useLayoutEffect: (run) => effects.push(run), useTransform: (value, transform) => ({ get: () => transform(value.value) }), motion: { div: "motion.div" }, require: () => ({ jsx: (type, props) => ({ type, props }) }) });
  const panes = [0, 1, 2, 3].map((index) => api.value({ index, active: index === 0, locked: false, progress: position, children: index })); effects.forEach((run) => run());
  assert.deepEqual(panes.map((pane) => pane.props.style.y.get()), ["-25%", "75%", "175%", "275%"]); assert.equal(refs[0].current.inert, false); assert.equal(refs[1].current.inert, true);
  window.innerHeight = 390; window.innerWidth = 844; position.value = 1.75;
  assert.deepEqual(panes.map((pane) => pane.props.style.y.get()), ["-175%", "-75%", "25%", "125%"], "any ordered section count follows one normalized full-screen slide across orientation changes");
}
// Promotion must update real inert state even when Framer's ref callback is not
// re-fired. The incoming keyed pane is already at its endpoint before reset.
{
  const api = {}, element = { inert: false }, ref = { current: element }, layouts = [];
  const declaration = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "GridPane");
  vm.runInNewContext(compile(`${declaration.getText(ast)}\nexports.value=GridPane;`), { exports: api,
    useRef: () => ref, useLayoutEffect: (callback) => layouts.push(callback), useTransform: (value, transform) => ({ get: () => transform(value.get()) }),
    motion: { div: "motion.div", article: "motion.article" }, portfolioSpring: {},
    DecodedImage: "img", QuietLoadingIndicator: "QuietLoadingIndicator",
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
assert.match(source, /getPortfolioSections\(next\)/); assert.ok(source.includes("chosen ? await ensureMedia(chosen.pages) : owner.urls")); assert.doesNotMatch(source, /ensureMedia\([^\n]*flatMap/);
assert.match(source, /toViewerBook\(next, assets, chosen\)/); assert.doesNotMatch(source, /const\s+viewer\s*=\s*useMemo/, "the rendered original-page snapshot is never rebuilt from transient URL/gesture state");
assert.match(source, /onBookPageChange=\{handleBookPageChange\}/); assert.match(source, /bookDeckEntry\(memory.pages, selected, snapshot.pages.length\).page/);
assert.match(source, /bookPanel.current.inert = mode !== "book" \|\| moving \|\| !!selectedId/);
assert.match(source, /PRIVATE_PORTFOLIO_LAB && selectedId/); assert.match(source, /<ProjectModal onClose=/);
assert.match(source, /if \(savingRef.current \|\| !isPortfolioEditor\(isAdmin\)\) return/);
assert.doesNotMatch(source, /lockPortfolio|private-mode-toggle|Pagina precedente|Pagina successiva|>precedente<|>successiva</, "private navigation exposes no mode/lock/pager actions");
assert.match(source, /<SectionNavigation section="portfolio"[^\n]+\/>/); assert.ok(/private-pagination"[^\n]+role="status"/.test(source));
assert.match(source, /aria-describedby="private-portfolio-gestures"/);
function productionEffect(owner, tree, marker, bindings) {
  const statement = owner.body.statements.find((node) => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) && node.expression.expression.getText(tree) === "useEffect" && node.getText(tree).includes(marker));
  assert.ok(statement, `production effect ${marker}`);
  let cleanup;
  vm.runInNewContext(compile(statement.getText(tree)), { useEffect: (run) => { cleanup = run(); }, routeLeaving: { current: false }, cancelHint: () => {}, takeoverHint: () => bindings.position?.get?.() ?? bindings.position?.value ?? 0, PRIVATE_PORTFOLIO_LAB: false, ...bindings });
  return () => cleanup?.();
}
const pointerEvent = (extra = {}) => ({ type: "pointermove", pointerId: 3, pointerType: "mouse", isPrimary: true, button: 0, clientX: 100, clientY: 400, cancelable: true, target: { closest: () => null }, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.immediate = true; }, ...extra });
class ClaimEvent {
  constructor(type, options = {}) { this.type = type; Object.assign(this, options); this.defaultPrevented = false; }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
}
function gestureFixture(mode = "book", page = 0, index = mode === "book" ? 0 : 1) {
  const window = new Events(), document = Object.assign(new Events(), { hidden: false }), timers = new Map(), claims = [], actions = [];
  let timer = 0, blocked = false, veto = false;
  window.setTimeout = (run) => { timers.set(++timer, run); return timer; }; window.clearTimeout = (id) => timers.delete(id);
  window.dispatchEvent = (event) => { claims.push(event); if (veto) event.preventDefault(); return !event.defaultPrevented; };
  const motion = (value) => ({ value, set(next) { this.value = next; } });
  const bindings = { window, document, CustomEvent: ClaimEvent, mode, sectionIndex: index, sections: [{ kind: "notebook" }, { kind: "grid" }, { kind: "grid" }], page, count: 2, viewer: { book: { id: "private-book" } }, loading: false, notebookListOpen: false, excludedTarget: "excluded", editing: false,
    gesture: { current: null }, nativeBlock: { current: null }, nativeReleaseTimer: { current: null }, phase: { current: "idle" }, selectedRef: { current: null }, alive: { current: true }, animation: { current: null }, deckRef: { current: { reset: () => { actions.push(["deck-reset"]); return Promise.resolve(true); } } }, closeNotebookList: () => actions.push(["close-list"]),
    currentSize: { current: { w: 1200, h: 900 } }, position: motion(index), pageProgress: motion(0), suppressClick: { current: 0 },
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
  f.fire("pointerup", { clientY: 250 }); assert.equal(owner.held, null); assert.ok(f.actions.some(([key, value]) => key === "show" && value === 1), "upward notebook/background drag opens projects");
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
  f.fire("pointerup", { clientY: 550 }); assert.ok(f.actions.some(([key, value]) => key === "show" && value === 0), "downward projects/background drag returns to notebook"); f.cleanup();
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
  const down = f.fire("keydown", { key: "ArrowDown" }); assert.equal(down.prevented, true); assert.ok(f.actions.some(([key, value]) => key === "show" && value === 1));
  const horizontal = f.fire("keydown", { key: "ArrowRight" }); assert.equal(horizontal.prevented, undefined, "book keyboard page controls are left native"); cleanup(); f.cleanup();
  const grid = gestureFixture("grid"), gridCleanup = productionEffect(component, ast, "const key =", grid);
  grid.fire("keydown", { key: "ArrowUp" }); grid.fire("keydown", { key: "ArrowRight" }); grid.fire("keydown", { key: "ArrowLeft" });
  assert.ok(grid.actions.some(([key, value]) => key === "show" && value === 0)); assert.ok(grid.actions.some(([key, value]) => key === "page" && value === 1)); assert.ok(grid.actions.some(([key, value]) => key === "page" && value === -1)); gridCleanup(); grid.cleanup();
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
    loading: false, sectionIndex: 0, activeSectionId: { current: "portfolio-notebooks" }, getPortfolioSections: sectionService.getPortfolioSections, sectionNotebooks: h.sectionNotebooks, readyBooks: { current: new Set() },
    AbortController, pageMemory: { current: Object.create(null) }, notebookMemory: { current: sessionApi.getPrivateNotebookMemory(++fixtureEpoch) }, bookDeckEntry: deckApi.bookDeckEntry, activeViewer: { current: null }, deckRef: { current: null }, notebookAbort: { current: null }, notebookLoadingId: { current: null }, notebookReady: { current: null }, pendingNotebook: { current: null }, selectNotebookRef: { current: null },
    notebookChoices: manifestValue.notebooks.map((notebook) => ({ notebook, book: notebookApi.value.toViewerBook(manifestValue, {}, notebook).book })), flushSync: (run) => run(),
    window: { setTimeout(run) { timers.set(++nextTimer, run); return nextTimer; }, clearTimeout(id) { timers.delete(id); } },
    prepareBookDeckPages(pages, page, signal) { preparations.push({ pages, page, signal }); return Promise.resolve(); },
    setIncomingNotebook(value) { incoming = value; updates.push(["incoming", value]); }, setAutoOpenBookId: (value) => updates.push(["auto-open", value]),
    setReadyNotebookBookId: (value) => updates.push(["ready-book", value]), trackPrivate: (action) => updates.push(["analytics", action]),
    setNotebookStage: (value) => updates.push(["stage", value]),
    setSectionBooks(update) { updates.push(["section-books", update(new Map())]); },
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
assert.match(source, /listControls="private-notebook-list" listLabel="Choose a Portfolio notebook"/);
assert.ok(source.includes("private-portfolio-page public-book-shell is-sketches"));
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
  const cleanup = productionEffect(component, ast, "const queued:", { manifest: value, sectionIndex: 0, notebookListOpen: true, notebookScroll: { current: scroll }, getPortfolioSections: sectionService.getPortfolioSections, sectionNotebooks: h.sectionNotebooks, IntersectionObserver: Observer,
    ensureMedia(paths) { const result = defer(); requests.push({ paths: [...paths], result }); return result.promise; },
  });
  assert.equal(observer.options.root, scroll); observer.run(rows.map((target) => ({ target, isIntersecting: true })));
  assert.equal(requests.length, 2, "private drawer schedules at most two visible notebook cover pairs concurrently");
  assert.deepEqual(requests[0].paths, ["private/0-first", "private/0-last"]);
  requests[0].result.resolve({}); await flush(); assert.equal(requests.length, 3);
  cleanup(); requests[1].result.resolve({}); requests[2].result.resolve({}); await flush();
  assert.equal(requests.length, 3, "closing the list disconnects observation and discards queued preview downloads"); assert.equal(observer.disconnected, true);
}
assert.match(source, /<BookDeckViewport ref=\{active \? deckRef : undefined\}/); assert.match(source, /<BookDeckViewer\s+book=\{view.book\} pages=\{view.pages\}/);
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
  assert.deepEqual(Object.keys(locked).sort(), ["epoch", "gridPage", "pages", "selectedId"], "retained section memory contains no capabilities, original URLs or notebook content");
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
  const options = [], actions = [], bindings = { unlocked: true, manifest: manifest(), loading: false, mode: "book", sectionIndex: 0, viewer: { book: { id: "private-id-not-sent" }, pages: [{}] }, readyNotebookBookId: "private-id-not-sent", notebookStage: "is-visible", isAdmin: false, editor: false, authLoading: false,
    usePrivatePortfolioAnalytics(value) { options.push(value); return (action) => actions.push(action); },
  };
  const track = callback("trackPrivate", bindings); track("project_open");
  assert.deepEqual(actions, ["project_open"]); assert.deepEqual(Object.keys(options[0]).sort(), ["bookReady", "loaded", "mode", "ownerOrAuthPending", "unlocked", "viewRevision"], "the consent-aware hook receives booleans/mode/local position, never private content identifiers");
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
  const context = vm.createContext({ Element: PageElement, active: true, activeViewer: { current: bindings.viewer }, setNotebookStage: (value) => stages.push(value) });
  vm.runInContext(compile(`globalThis.completed=${completed};`), context);
  const before = stages.length; context.completed({ animationName: "public-book-blossom", target: new PageElement("incoming-other") }); assert.equal(stages.length, before);
  context.completed({ animationName: "public-book-blossom", target: new PageElement("active-private") }); assert.equal(stages.at(-1), "is-visible", "only active shared book animation completion promotes the initial stage");
}
{
  const f = navigationFixture("grid", 0, 1), pending = f.show(2);
  assert.ok(f.requests[0].paths.every((path) => path.startsWith("jewelry/")), "second→third navigation prepares only jewelry's private covers");
  assert.equal(f.movements[0].target, 2, "third-section swipe starts with every image request still pending");
  f.movements[0].result.resolve(true); await pending; assert.equal(f.activeSectionId.current, "jewelry"); assert.ok(f.updates.some(([key, value]) => key === "section" && value === 2));
  assert.equal(f.phase.current, "idle", "third section is interactive before its heavy card downloads finish");
  f.requests.forEach((request) => request.result.resolve({})); await flush();
  const up = gestureFixture("grid", 0, 1); up.start(pointerEvent()); up.fire("pointermove", { clientY: 280 }); up.fire("pointerup", { clientY: 240 });
  assert.ok(up.actions.some(([key, value]) => key === "show" && value === 2), "upward second-section/background drag reaches the third section"); up.cleanup();
  const down = gestureFixture("grid", 0, 2); down.start(pointerEvent()); down.fire("pointermove", { clientY: 520 }); down.fire("pointerup", { clientY: 560 });
  assert.ok(down.actions.some(([key, value]) => key === "show" && value === 1), "downward jewelry/background drag returns to the preceding grid"); down.cleanup();
}
{
  const f = navigationFixture("grid", 0, 2);
  f.sections.push({ id: "second-notebooks", title: "More notebooks", kind: "notebook", notebooks: [{ id: "private-fourth", title: "Fourth section", format: "square", pages: ["fourth/0", "fourth/1"] }] });
  const pending = f.show(3); assert.deepEqual([...f.requests[0].paths], ["fourth/0", "fourth/1"]);
  f.requests[0].result.resolve({ "fourth/0": "blob:fourth-0", "fourth/1": "blob:fourth-1" }); await flush();
  assert.equal(f.movements[0].target, 3); const prepared = f.sectionBooksRef.current.get("second-notebooks"); assert.equal(prepared.pages[0].public_url, "blob:fourth-0");
  f.movements[0].result.resolve(true); await pending;
  assert.equal(f.activeSectionId.current, "second-notebooks"); assert.equal(f.selectedNotebook.current, "private-fourth"); assert.equal(f.updates.find(([key]) => key === "viewer")[1], prepared, "arbitrary notebook sections promote the same decoded/private-ready snapshot");
  assert.ok(!f.updates.some(([key]) => key === "error"), "successful section promotion completes every state handoff without a swallowed error");
}
{
  const f = navigationFixture("grid", 0, 2), notebook = { id: "correct-book", title: "Same title", format: "square", pages: ["shared/0", "shared/1"] };
  f.sections.push({ id: "same-media-books", title: "Other notebooks", kind: "notebook", notebooks: [notebook] });
  const wrongBook = sectionService.toViewerBook(f.manifest, { "shared/0": "blob:old" }, { ...notebook, id: "previous-book" });
  f.sectionBooksRef.current.set("same-media-books", wrongBook); f.readyBooks.current.add(wrongBook.book.id);
  const pending = f.show(3); f.requests[0].result.resolve({ "shared/0": "blob:shared-0", "shared/1": "blob:shared-1" }); await flush();
  const prepared = f.sectionBooksRef.current.get("same-media-books"); assert.notEqual(prepared.book.id, wrongBook.book.id, "equal titles/media never reuse another notebook's native identity or page memory");
  f.movements[0].result.resolve(true); await pending; assert.equal(f.selectedNotebook.current, notebook.id); assert.ok(!f.updates.some(([key]) => key === "error"));
}
{
  const f = navigationFixture("grid", 0, 2);
  f.sections.push({ id: "unready-notebooks", title: "Unready", kind: "notebook", notebooks: [{ id: "unready-book", title: "Unready", format: "square", pages: ["unready/0"] }] });
  f.phase.current = "drag"; f.position.set(2.4); f.waitNotebookReadyRef.current = () => Promise.resolve(false);
  const pending = f.show(3); f.requests[0].result.resolve({ "unready/0": "blob:unready" }); await pending;
  assert.equal(f.movements.length, 0); assert.equal(f.position.value, 2, "native-ready timeout restores the current section after a partially completed drag");
  assert.equal(f.activeSectionId.current, "jewelry"); assert.equal(f.phase.current, "idle"); assert.ok(f.updates.some(([key, value]) => key === "error" && /preparando/.test(value)));
}
for (const [mode, index, request] of [["book", 0, -1], ["grid", 2, 99]]) {
  const f = navigationFixture(mode, 0, index), pending = f.show(request);
  assert.equal(f.requests.length, 0); assert.equal(f.movements[0].target, index, "first/last section overscroll springs to the same section without loading unrelated data"); f.movements[0].result.resolve(true); await pending; assert.equal(f.phase.current, "idle");
}
{
  const original = manifest(), sections = [...sectionService.getPortfolioSections(original), { id: "jewelry", title: "jewelry", kind: "grid", projects: [{ id: "private-jewel", title: "Jewel", description: "Original", year: 2017, images: ["private/jewel"] }] }];
  const value = sectionService.withPortfolioSections(original, sections), before = JSON.stringify(value);
  const changed = h.updateSectionProject(value, "jewelry", { ...sections[2].projects[0], description: "Edited" });
  assert.equal(changed.sections[2].projects[0].description, "Edited"); assert.equal(changed.sections[2].projects[0].year, 2017);
  assert.deepEqual(changed.sections.slice(0, 2), value.sections.slice(0, 2)); assert.deepEqual(changed.projects, value.projects); assert.deepEqual(changed.book, value.book); assert.deepEqual(changed.notebooks, value.notebooks);
  assert.equal(JSON.stringify(value), before, "editing a project changes only its owning grid section and preserves original/year/legacy aliases"); assert.throws(() => h.updateSectionProject(value, "portfolio-notebooks", sections[2].projects[0]), /non è più disponibile/);
  const a = sessionApi.getPrivateNotebookMemory(9900, "grid-a"), b = sessionApi.getPrivateNotebookMemory(9900, "jewelry"); a.gridPage = 2; b.gridPage = 1;
  assert.equal(sessionApi.getPrivateNotebookMemory(9900, "grid-a").gridPage, 2); assert.equal(sessionApi.getPrivateNotebookMemory(9900, "jewelry").gridPage, 1, "horizontal grid pages are isolated per section and restored independently");
}
// Render the actual component across state updates and effect cleanup, rather
// than calling its callbacks in isolation. This mirrors the real empty initial
// notebook -> empty projects -> populated jewelry document on localhost.
function renderedPortfolioFixture(lab = false, deferredMedia = false) {
  const value = sectionService.withPortfolioSections(manifest(), [
    { id: "portfolio-notebooks", title: "Notebooks", kind: "notebook", notebooks: [] },
    { id: "portfolio-projects", title: "Progetti", kind: "grid", projects: [] },
    { id: "jewelry", title: "jewelry", kind: "grid", projects: Array.from({ length: 19 }, (_, i) => ({ id: `jewel-${i}`, title: `Jewel ${i}`, description: "", images: deferredMedia ? Array.from({ length: 7 }, (_, index) => `jewelry/${i}/${index}`) : [`jewelry/${i}`] })) },
  ]);
  const window = Object.assign(new Events(), { innerWidth: 1200, innerHeight: 900 }), document = Object.assign(new Events(), { hidden: false, blocked: false, querySelector() { return this.blocked ? {} : null; } }), slots = [], timers = new Map(), requests = [], pendingMedia = [];
  let cursor = 0, pending = [], dirty = true, tree, mounted = true, timer = 0;
  const equal = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const useRef = (initial) => { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; };
  const useState = (initial) => {
    const index = cursor++;
    if (!slots[index]) { const slot = { value: typeof initial === "function" ? initial() : initial }; slot.set = (next) => { const value = typeof next === "function" ? next(slot.value) : next; if (!Object.is(value, slot.value)) { slot.value = value; dirty = true; } }; slots[index] = slot; }
    return [slots[index].value, slots[index].set];
  };
  const useMemo = (run, deps) => { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) slots[index] = { value: run(), deps }; return slots[index].value; };
  const useEffect = (run, deps) => { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) pending.push({ index, run, deps }); };
  const useMotionValue = (initial) => { const ref = useRef(null); if (!ref.current) ref.current = { value: initial, get() { return this.value; }, set(value) { this.value = value; } }; return ref.current; };
  const react = { useRef, useState, useMemo, useCallback: (fn, deps) => useMemo(() => fn, deps), useEffect, useLayoutEffect: useEffect };
  const jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: "Fragment" }, noop = () => {};
  window.setTimeout = (run, delay) => { timers.set(++timer, { run, delay }); return timer; }; window.clearTimeout = (id) => timers.delete(id); window.dispatchEvent = () => true;
  const memory = new Map(), getMemory = (epoch, id) => { if (!memory.has(id)) memory.set(id, { epoch, selectedId: "portfolio-default", pages: Object.create(null), gridPage: 0 }); return memory.get(id); };
  const api = {}, modules = {
    react, "react/jsx-runtime": jsx,
    "framer-motion": { useMotionValue, useReducedMotion: () => true, useTransform: noop, animate: noop, motion: { div: "motion.div", article: "motion.article" }, AnimatePresence: "AnimatePresence" },
    "react-dom": { flushSync: (run) => run() }, "react-router-dom": { useNavigate: () => noop, Navigate: "Navigate" },
    "@/components/SiteEditControl": { useInlineSiteEditing: () => ({ isAdmin: false, authLoading: false }) },
    "@/components/portfolio/PortfolioAccess": { usePortfolioAccess: () => true, portfolioSpring: {} },
    "@/components/portfolio/privateNotebookSession": { getPrivateNotebookMemory: getMemory },
    "@/hooks/usePrivatePortfolioAnalytics": { default: () => noop },
    "@/lib/privatePortfolioLab": { PRIVATE_PORTFOLIO_LAB: lab },
    "@/components/portfolio/usePrivateNotebookHint": { usePrivateNotebookHint: ({ position }) => useMemo(() => ({ cancel: noop, takeover: () => position.get(), restore: noop, layer: null }), [position]) },
    "@/components/portfolio/ocean/usePrivateOceanEntry": { usePrivateOceanEntry: () => ({ onPointerDownCapture: noop, layer: null, active: false }) },
    "@/components/books/bookDeckState": pureDeck,
    "@/components/books/prepareBookDeck": { prepareBookDeckPages: async () => {} },
    "@/components/books/PublicBookLibrary": { libraryStyles: "" },
    "@/components/admin/PrivatePortfolioManager": { PortfolioProjectEditor: "PortfolioProjectEditor", ProjectModal: "ProjectModal" },
    "@/services/privatePortfolioRepository": { ...sectionService, getPortfolioSessionEpoch: () => 1, isPortfolioEditor: () => false, PORTFOLIO_ENABLED: true, PORTFOLIO_CHANGE: "portfolio-change", readPortfolio: async () => value,
      resolvePortfolioMedia: (paths) => { requests.push([...paths]); const assets = { urls: Object.fromEntries(paths.map((path) => [path, `blob:${path}`])), release: noop }; if (!deferredMedia) return Promise.resolve(assets); const pending = defer(); pendingMedia.push({ ...pending, assets }); return pending.promise; }, savePortfolio: async () => { throw Error("No writes permitted in this fixture"); } },
  };
  vm.runInNewContext(compile(source), { exports: api, require: (id) => modules[id] ?? { default: id }, window, document, AbortController, DOMException, CustomEvent: ClaimEvent });
  const owner = { contains: () => true, querySelector: () => null, setPointerCapture: noop, hasPointerCapture: () => false, releasePointerCapture: noop };
  const contentNodes = [];
  const render = () => {
    cursor = 0; pending = []; dirty = false; tree = api.default();
    const content = nodes(tree, "div").find((node) => node.props.className === "private-route-content"); assert.ok(content?.props["data-blossom"]); assert.ok(Object.hasOwn(content.props, "data-private-route-content")); contentNodes.push(content.type);
    if (tree.props.ref) tree.props.ref.current = owner;
    pending.forEach(({ index, run, deps }) => { slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: run() }; });
  };
  const settle = async () => { for (let i = 0; i < 50; i++) { if (dirty && mounted) render(); await Promise.resolve(); } assert.equal(dirty, false, "actual component settles without an effect/update loop"); };
  const activeSection = () => {
    let active;
    const walk = (node) => { if (Array.isArray(node)) node.forEach(walk); else if (node?.props) { if (node.type?.name === "SectionPane" && node.props.active) active = node.props.index; walk(node.props.children); } };
    walk(tree); return active;
  };
  const beginDrag = async (direction) => {
    tree.props.onPointerDownCapture(pointerEvent({ type: "pointerdown", currentTarget: owner }));
    window.fire("pointermove", pointerEvent({ clientY: direction === "up" ? 280 : 520 }));
    await settle(); // React commits setMoving(true) while the pointer is held.
  };
  const finishDrag = async (direction) => {
    window.fire("pointerup", pointerEvent({ type: "pointerup", clientY: direction === "up" ? 240 : 560 }));
    await settle();
  };
  const drag = async (direction) => { await beginDrag(direction); await finishDrag(direction); };
  const prepareExit = () => { const preparation = []; window.fire("portfolio:before-exit", new ClaimEvent("portfolio:before-exit", { detail: { pathname: "/portfolio", waitUntil: (promise) => preparation.push(promise) } })); return Promise.all(preparation); };
  const wheel = async (extra = {}) => { const event = { deltaY: 80, deltaX: 0, deltaMode: 0, ctrlKey: false, target: { closest: () => null }, preventDefault() { this.prevented = true; }, ...extra }; window.fire("wheel", event); await settle(); return event; };
  const quietWheel = () => { [...timers].forEach(([id, entry]) => { if (entry.delay === 180) { timers.delete(id); entry.run(); } }); };
  const key = async (value) => { window.fire("keydown", { key: value, target: { closest: () => null }, preventDefault: noop }); await settle(); };
  const labGrid = () => nodes(tree, "@/components/portfolio/PrivateGridLab").find((node) => node.props.active);
  const openFirstProject = async () => { const pane = labGrid(); assert.ok(pane); pane.props.onOpen(pane.props.projects[0], { closest: () => ({ querySelector: () => ({ naturalWidth: 400, naturalHeight: 300 }) }), focus: noop }); await settle(); };
  return { settle, drag, beginDrag, finishDrag, prepareExit, wheel, quietWheel, key, labGrid, openFirstProject, pendingMedia, getTree: () => tree, setZoomBlocked: (value) => { document.blocked = value; }, cancelExit: () => window.fire("portfolio:before-exit-cancel"), activeSection, requests, contentNodes, cleanup() { mounted = false; slots.forEach((slot) => slot?.cleanup?.()); } };
}
{
  const f = renderedPortfolioFixture(true, true); await f.settle(); await f.drag("up"); assert.equal(f.activeSection(), 1); assert.ok(f.pendingMedia.length > 0);
  assert.equal(Object.keys(f.pendingMedia[0].assets.urls).length, 7);
  await f.drag("up"); assert.equal(f.activeSection(), 2, "real three-section swipe commits Jewelry while every image promise is still pending");
  assert.equal(Object.keys(f.labGrid().props.urls).length, 0); await f.key("ArrowRight"); assert.equal(f.labGrid().props.projects[0].id, "jewel-12", "horizontal page promotion also ignores network latency");
  await f.drag("down"); assert.equal(f.activeSection(), 1, "leaving a loading grid never leaves the mode FSM hung");
  f.pendingMedia.forEach((entry) => entry.resolve(entry.assets)); await f.settle(); assert.equal(f.activeSection(), 1); assert.ok(!nodes(f.getTree(), "div").some((node) => node.props.className === "private-load-error")); f.cleanup();
}
{
  const f = renderedPortfolioFixture(); await f.settle(); assert.equal(f.activeSection(), 0);
  for (const [direction, expected] of [["up", 1], ["up", 2], ["down", 1], ["down", 0], ["up", 1]]) {
    await f.drag(direction); assert.equal(f.activeSection(), expected, `actual rendered background drag ${direction} promotes section ${expected}, including state/effect cleanup while held`);
  }
  assert.ok(f.requests.flat().every((path) => path.startsWith("jewelry/")), "empty earlier sections do not request public or invented notebook media"); assert.ok(f.contentNodes.length > 3, "the same persistent route-content wrapper covers loading, empty and populated section renders"); f.cleanup();
}
{
  const f = renderedPortfolioFixture(); await f.settle(); await f.beginDrag("up");
  await f.prepareExit(); await f.settle(); await f.finishDrag("up"); assert.equal(f.activeSection(), 0, "route preparation cancels a held drag instead of leaving the active pane inert/offscreen");
  await f.drag("up"); assert.equal(f.activeSection(), 0, "a leaving Portfolio cannot accept window/pointer navigation while the outro runs");
  f.cancelExit(); await f.settle(); await f.drag("up"); assert.equal(f.activeSection(), 1, "canceled route navigation restores normal Portfolio gestures"); f.cleanup();
}
const routeSource = fs.readFileSync(new URL("../src/components/navigation/RouteChoreography.tsx", import.meta.url), "utf8");
{
  assert.equal(h.wheelSectionDelta({ deltaX: 0, deltaY: 4, deltaMode: 1, ctrlKey: false }, 900), 64);
  assert.equal(h.wheelSectionDelta({ deltaX: 0, deltaY: -1, deltaMode: 2, ctrlKey: false }, 900), -900);
  for (const event of [{ deltaX: 20, deltaY: 10, ctrlKey: false }, { deltaX: 0, deltaY: 10, ctrlKey: true }]) assert.equal(h.wheelSectionDelta({ deltaMode: 0, ...event }, 900), 0);
  const f = renderedPortfolioFixture(true); await f.settle(); assert.ok(!nodes(f.getTree(), "div").some((node) => node.props.className === "private-scroll-hint"), "an empty notebook never flashes an unloaded/static hint");
  await f.wheel({ deltaY: 20 }); assert.equal(f.activeSection(), 0); await f.wheel({ deltaY: 45 }); assert.equal(f.activeSection(), 1);
  await f.wheel({ deltaY: 120 }); assert.equal(f.activeSection(), 1, "one inertial burst cannot skip an empty middle section after a React render");
  assert.ok(!nodes(f.getTree(), "div").some((node) => node.props.className === "private-scroll-hint"));
  f.quietWheel(); await f.wheel({ deltaY: 4, deltaMode: 1 }); assert.equal(f.activeSection(), 2);
  await f.key("ArrowRight"); assert.equal(f.labGrid().props.projects[0].id, "jewel-12");
  assert.equal(f.labGrid().props.promoting, true, "page2 rests on its exact endpoint rather than reattaching a stale offset-1 MotionValue after key rotation");
  const previewButton = { closest: (selector) => selector === ".private-project-tile" ? {} : null, matches: () => true }, previewTarget = { closest: (selector) => selector === "button" ? previewButton : null };
  f.quietWheel(); await f.wheel({ deltaY: -1, deltaMode: 2, target: previewTarget }); assert.equal(f.activeSection(), 1, "wheel over a preview/title button navigates sections without touching horizontal pages");
  f.quietWheel(); await f.wheel(); assert.equal(f.activeSection(), 2); assert.equal(f.labGrid().props.projects[0].id, "jewel-12", "wheel reentry restores the correct section's saved grid page");
  await f.openFirstProject(); const hiddenHeader = nodes(f.getTree(), "motion.div").find((node) => node.props.className === "private-navigation-frame");
  assert.equal(hiddenHeader.props["aria-hidden"], true); assert.ok(hiddenHeader.props.animate.x > 1200); assert.ok(f.labGrid().props.selectedId);
  f.quietWheel(); await f.wheel({ deltaY: -200 }); assert.equal(f.activeSection(), 2, "detail ownership excludes wheel navigation");
  f.labGrid().props.onClose(); await f.settle(); assert.equal(f.labGrid().props.selectedId, null); assert.equal(nodes(f.getTree(), "motion.div").find((node) => node.props.className === "private-navigation-frame").props["aria-hidden"], false);
  f.quietWheel(); f.setZoomBlocked(true); await f.wheel({ deltaY: -200 }); assert.equal(f.activeSection(), 2); f.setZoomBlocked(false);
  await f.wheel({ deltaY: -200, target: { closest: () => ({}) } }); assert.equal(f.activeSection(), 2); f.cleanup();
}
{
  const f = renderedPortfolioFixture(true); await f.settle(); await f.drag("up"); await f.drag("up");
  const retainedPoses = () => nodes(f.getTree(), "@/components/portfolio/PrivateGridLab").every((node) => node.props.blossoming === true);
  assert.equal(retainedPoses(), true); await f.beginDrag("down"); assert.equal(retainedPoses(), true, "offscreen neighbouring cards retain dimensions instead of replaying a scale-zero entry");
  await f.finishDrag("down"); assert.equal(f.activeSection(), 1); assert.equal(retainedPoses(), true); await f.settle(); assert.equal(f.activeSection(), 1, "return from Jewelry commits one section spring, without a second tile blossom/hint"); f.cleanup();
}
const gridSource = fs.readFileSync(new URL("../src/components/portfolio/PrivateGridLab.tsx", import.meta.url), "utf8"), gridAst = ts.createSourceFile("PrivateGridLab.tsx", gridSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), gridHelpers = {};
vm.runInNewContext(compile(`${gridAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "projectMediaFrame").getText(gridAst)}\nexports.projectMediaFrame=projectMediaFrame;`), { exports: gridHelpers });
{
  const slot = { left: 103, top: 127, width: 110, height: 140 };
  for (const ratio of [.4, 1, 2.8]) for (const viewport of [{ w: 320, h: 850 }, { w: 1440, h: 900 }]) {
    const sourceFrame = gridHelpers.projectMediaFrame(ratio, slot, viewport, false), centered = gridHelpers.projectMediaFrame(ratio, slot, viewport, true);
    assert.ok(Math.abs(sourceFrame.width / sourceFrame.height - ratio) < 1e-10); assert.ok(Math.abs(centered.width / centered.height - ratio) < 1e-10);
    assert.equal(slot.left + centered.left, (viewport.w - centered.width) / 2); assert.ok(sourceFrame.width <= slot.width && sourceFrame.height <= slot.height);
  }
  const api = {}, refs = [{ current: { inert: false } }, { current: { getBoundingClientRect: () => slot } }, { current: { getBoundingClientRect: () => ({ left: 103, top: 274, width: 110 }) } }, { current: () => {} }], effects = [];
  let stateIndex = 0, refIndex = 0, returned = 0;
  const bounds = { ...slot, titleLeft: 103, titleTop: 274, titleWidth: 110 }, jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  vm.runInNewContext(compile(gridAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "PrivateProjectTile").getText(gridAst)), { exports: api, projectMediaFrame: gridHelpers.projectMediaFrame, portfolioSpring: {}, PrivateLabProjectMedia: "PrivateLabProjectMedia", QuietLoadingIndicator: "QuietLoadingIndicator", motion: { article: "article", div: "motion.div", button: "motion.button" },
    useRef: () => refs[refIndex++], useState: () => [[2, "blob:a", bounds][stateIndex++], () => {}], useLayoutEffect: (run) => effects.push(run), require: () => jsx,
  });
  const render = (patch = {}) => { stateIndex = 0; refIndex = 0; effects.length = 0; return api.PrivateProjectTile({ project: { id: "j", title: "A very long jewelry title", images: ["a", "b"] }, sectionId: "jewelry", index: 1, urls: { a: "blob:a", b: "blob:b" }, selected: false, detailOpen: false, hasDetail: false, active: true, blossoming: true, reduced: false, viewport: { w: 1200, h: 900 }, onOpen() {}, onReturned() { returned++; }, ...patch }); };
  const closed = render(), expanded = render({ selected: true, detailOpen: true, hasDetail: true }), folding = render({ selected: true, detailOpen: false, hasDetail: true });
  const media = (tree) => nodes(tree, "PrivateLabProjectMedia")[0], frame = (tree) => nodes(tree, "motion.div").find((node) => node.props.className === "private-project-media");
  assert.equal(media(closed).props.open, false); assert.equal(media(expanded).props.open, true); assert.equal(media(folding).props.open, false); assert.equal(media(expanded).props.sectionId, "jewelry");
  assert.equal(nodes(expanded, "PrivateLabProjectMedia").length, 1, "one persistent media/carousel node owns folded previews, enlarged detail and the folding return");
  assert.equal(frame(closed).props.layout, true); assert.equal(frame(folding).props.style.left, frame(closed).props.style.left); frame(folding).props.onLayoutAnimationComplete(); assert.equal(returned, 1);
  const copyGroup = (tree) => nodes(tree, "motion.div").find((node) => node.props.className === "private-project-grid-copy");
  assert.equal(copyGroup(expanded).props.style.width, copyGroup(closed).props.style.width, "source title retains its measured wrapping width while moving");
  const away = render({ hasDetail: true }); assert.ok(Math.abs(away.props.animate.x) > 1200); effects[1](); assert.equal(refs[0].current.inert, true);
  assert.ok(Math.abs(copyGroup(expanded).props.animate.x) > 1200);
  const pending = render({ urls: { a: "blob:a" } }); assert.equal(nodes(pending, "PrivateLabProjectMedia").length, 0); assert.equal(nodes(pending, "QuietLoadingIndicator").length, 1);
  let retries = 0; const failed = render({ urls: {}, loadError: "Offline", onRetry: () => retries++ }); nodes(failed, "button").find((node) => text(node) === "Retry").props.onClick(); assert.equal(retries, 1);
  const parentApi = {}, projectItems = Array.from({ length: 4 }, (_, index) => ({ id: `p${index}`, title: `Title ${index}`, images: ["a", "b"] }));
  vm.runInNewContext(compile(gridAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "PrivateGridLab").getText(gridAst)), { exports: parentApi, useState: () => [166.55, () => {}], useRef: () => ({ current: {} }), useTransform: () => ({ get: () => "0%" }), useLayoutEffect: (run) => run(), motion: { div: "motion.div" }, PrivateProjectTile: "PrivateProjectTile", portfolioSpring: {}, require: () => jsx });
  const parentProps = { projects: projectItems, sectionId: "jewelry", urls: { a: "blob:a", b: "blob:b" }, active: true, offset: 0, progress: {}, promoting: false, blossoming: true, reduced: false, selectedId: "p1", detailOpen: true, viewport: { w: 600, h: 948 }, dialogRef: { current: null }, onOpen() {}, onClose() {}, onReturned() {}, feedback: null };
  const currentPage = parentApi.default(parentProps);
  for (const child of nodes(currentPage, "PrivateProjectTile")) {
    const tile = render(child.props), title = copyGroup(tile), home = child.props.index % 3 * 190;
    const translatedLeft = home + tile.props.animate.x + title.props.animate.x;
    assert.ok(translatedLeft + 110 < 0 || translatedLeft > 600, "real parent+child title transforms cannot cancel and reappear during detail");
    if (!child.props.selected) assert.ok(home + tile.props.animate.x + 110 < 0 || home + tile.props.animate.x > 600, "nonselected media and bars inherit exactly one outside-viewport transform");
  }
  const neighbor = parentApi.default({ ...parentProps, active: false, offset: 1 }); assert.equal(neighbor.props.style.visibility, "hidden", "an offset next page cannot leak translated titles/bars back into the viewport");
  const promoted = parentApi.default({ ...parentProps, promoting: true, offset: 0, progress: { value: -1 } }); assert.equal(promoted.props.style.x, "0%", "promoted horizontal page holds its exact endpoint independently of a stale -1 drag projection");
  assert.ok(nodes(currentPage, "PrivateProjectTile").every((node) => node.props.copyVisible === true), "detail copy is delegated to the media only after real centering completes");
  assert.equal(nodes(currentPage, "motion.div").filter((node) => node.props.className === "private-lab-central-title").length, 0, "no duplicate external title can overlap carousel controls");
}
assert.ok(/\.is-portfolio-lab \.private-grid \{[^}]*repeat\(3/.test(css)); assert.ok(css.includes("gap: 3px")); assert.ok(css.includes("--private-preview-font-size: 11px")); assert.ok(css.includes("--private-preview-font-size: 12px")); assert.ok(css.includes("-webkit-line-clamp: 2")); assert.ok(css.includes("color: #808080"));
assert.ok(!/private-detail-close|>progetti<|>×</.test(gridSource));
{
  const api = {}, dialogRef = { current: null }, element = { inert: false }, project = { id: "j", title: "J", description: "text", images: ["a"] }, jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  let closed = 0;
  vm.runInNewContext(compile(gridAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "PrivateGridLab").getText(gridAst)), { exports: api, useState: () => [null, () => {}], useRef: () => ({ current: element }), useTransform: () => ({ get: () => "0%" }), useLayoutEffect: (run) => run(), motion: { div: "motion.div" }, PrivateProjectTile: "PrivateProjectTile", portfolioSpring: {}, require: () => jsx });
  const tree = api.default({ projects: [project], sectionId: "jewelry", urls: {}, active: true, offset: 0, progress: {}, promoting: false, blossoming: true, reduced: false, selectedId: "j", detailOpen: true, viewport: { w: 1200, h: 900 }, dialogRef, onClose: () => closed++, feedback: null });
  const backdrop = nodes(tree, "div").find((node) => node.props.className === "private-lab-detail-backdrop"), target = {};
  backdrop.props.onClick({ target: {}, currentTarget: target }); assert.equal(closed, 0, "media/text/control clicks cannot dismiss a project through bubbling");
  backdrop.props.onClick({ target, currentTarget: target }); assert.equal(closed, 1, "only the explicit empty backdrop closes the local detail");
  assert.equal(nodes(tree, "button").length, 0); assert.equal(dialogRef.current, element); assert.equal(tree.props.role, "dialog");
}
function privateRouteExitFixture(reduced = false) {
  const effects = [], animations = [], updates = [], preparation = defer(), displayed = { key: "old", pathname: "/portfolio" }, next = { key: "new", pathname: "/" };
  const element = (id, parent = null, hidden = false) => ({ id, parentElement: { closest: () => parent }, closest: () => hidden ? {} : null,
    getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 600, width: 400, height: 600 }),
    animate(frames, options) { const result = defer(), animation = { id, frames, options, finished: result.promise, finish: result.resolve, canceled: false, cancel() { this.canceled = true; result.resolve(); } }; animations.push(animation); return animation; } });
  const active = element("active-private-pane"), nestedBook = element("nested-native-book", active), inactive = element("inactive-private-pane", null, true), header = element("header");
  const stage = { querySelector: () => null, querySelectorAll: (selector) => selector === "[data-section-navigation-exit]" ? [header] : [active, nestedBook, inactive] }, api = {};
  vm.runInNewContext(compile(routeSource), { exports: api, CustomEvent: ClaimEvent, getComputedStyle: () => ({ transform: "none" }),
    window: { innerWidth: 1200, innerHeight: 900, matchMedia: () => ({ matches: reduced }), dispatchEvent(event) { if (event.type === "portfolio:before-exit") event.detail.waitUntil(preparation.promise); } },
    require(id) {
      if (id === "react") return { useEffect: (run) => effects.push(run), useState: (initial) => [initial === next ? displayed : initial, (value) => updates.push(value)], useRef: (initial) => ({ current: initial === null ? stage : initial }) };
      if (id === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }) };
      if (id === "react-router-dom") return { useLocation: () => next, useNavigate: () => () => {} };
      if (id === "@/components/SiteEditControl") return { useInlineSiteEditing: () => ({ editing: false, settings: { menu_color: "#171717" } }) };
      throw Error(id);
    },
  });
  api.default({ children: () => null }); const cleanup = effects[1]();
  return { animations, updates, preparation, cleanup };
}
{
  const f = privateRouteExitFixture(); assert.equal(f.animations.length, 0); assert.ok(!f.updates.some((value) => value?.pathname === "/"));
  f.preparation.resolve(); await flush(); assert.deepEqual(f.animations.map((animation) => animation.id).sort(), ["active-private-pane", "header"], "only the active group and header animate; nested native pages are never double-scaled");
  const content = f.animations.find((animation) => animation.id === "active-private-pane"), header = f.animations.find((animation) => animation.id === "header");
  assert.equal(content.options.delay, header.options.duration, "the content's elastic outro starts only after the header's outward translation");
  assert.equal(content.frames.at(-1).scale, "0"); assert.ok(!JSON.stringify(f.animations.map((animation) => animation.frames)).includes("opacity"));
  header.finish(); await flush(); assert.ok(!f.updates.some((value) => value?.pathname === "/"), "Home stays unmounted while private content is still folding away");
  content.finish(); await flush(); assert.equal(f.updates.filter((value) => value?.pathname === "/").length, 1, "Home enters only after every actual animation finishes"); f.cleanup();
}
{
  const f = privateRouteExitFixture(); f.preparation.resolve(); await flush(); f.cleanup(); f.animations.forEach((animation) => animation.finish()); await flush();
  assert.ok(f.animations.every((animation) => animation.canceled)); assert.ok(!f.updates.some((value) => value?.pathname === "/"), "retargeting/unmount cancels the private outro without a late Home promotion");
  const quiet = privateRouteExitFixture(true); quiet.preparation.resolve(); await flush(); assert.equal(quiet.animations.length, 0); assert.ok(quiet.updates.some((value) => value?.pathname === "/"), "reduced motion performs the same safe handoff immediately"); quiet.cleanup();
}
assert.match(source, /title=\{section\?\.title \|\| "Portfolio"\}/); assert.match(source, /viewRevision: sectionIndex/); assert.doesNotMatch(source, /listPublicArtworks|listPublishedArtworks|artworkRepository/, "jewelry is read only from private canonical sections, never public galleries");
console.log("Private portfolio UI PASS: arbitrary ordered notebook/grid sections, third jewelry up/down, shared native/deck UX, scoped grid/book memory, year-safe section edits/legacy aliases, private-ready snapshot promotion, bounds/cancel/privacy/telemetry contracts.");
