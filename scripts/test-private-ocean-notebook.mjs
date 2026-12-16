import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read = file => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const compile = code => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
const source = read("src/components/portfolio/ocean/PrivateOceanLab.tsx"), ast = ts.createSourceFile("detail.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const detail = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "PrivateOceanDetail");
const repository = ts.createSourceFile("repo.ts", read("src/services/privatePortfolioRepository.ts"), ts.ScriptTarget.Latest, true), factory = {};
vm.runInNewContext(compile(repository.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "toViewerBook").getText(repository)), { exports: factory });
const nodes = (tree, type) => Array.isArray(tree) ? tree.flatMap(node => nodes(node, type)) : tree?.props ? [...(tree.type === type ? [tree] : []), ...nodes(tree.props.children, type)] : [];
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function fixture(initial = {}) {
  const a = { key: "section:a", kind: "notebook", title: "A", sectionId: "section", notebook: { id: "a", title: "A", format: "square", pages: ["private/a0", "private/a1", "private/a2"] } }, b = { ...a, key: "section:b", title: "B", notebook: { id: "b", title: "B", format: "a4_long_edge", pages: ["private/b0", "private/b1"] } };
  const props = { entry: a, entries: [a, b], manifest: {}, reduced: false, ...initial, onClose: () => closed++, onSelect: entry => { props.entry = entry; dirty = true; } }, slots = [], requests = [], releases = [], listeners = new Map(), api = {};
  let cursor = 0, pending = [], dirty = true, output, mounted = true, renders = 0, closed = 0, builds = 0;
  const document = { body: { hasAttribute: () => false }, activeElement: null, querySelectorAll: () => [] }, host = { inert: false }, panel = { focus() { document.activeElement = panel; }, querySelectorAll: () => [] };
  const equal = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const useRef = initial => { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; };
  const useState = initial => { const index = cursor++; if (!slots[index]) slots[index] = { value: initial }; return [slots[index].value, value => { const next = typeof value === "function" ? value(slots[index].value) : value; if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; } }]; };
  const useMemo = (run, deps) => { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) slots[index] = { value: run(), deps }; return slots[index].value; };
  const effect = (run, deps) => { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) pending.push({ index, run, deps }); };
  const window = { addEventListener(name, run) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(run); }, removeEventListener(name, run) { listeners.get(name)?.delete(run); } };
  const context = { exports: api, window, document, innerWidth: 800, innerHeight: 900, AbortController, useRef, useState, useMemo, useCallback: (fn, deps) => useMemo(() => fn, deps), useEffect: effect, useLayoutEffect: effect,
    isPortfolioUnlocked: () => true, magnifiedBook: () => false, PORTAL_LAYER: "private-layer", libraryStyles: "", QuietLoadingIndicator: "QuietLoadingIndicator", BookDeckViewer: "BookDeckViewer", BookLibraryPanel: "BookLibraryPanel", PrivateLabProjectMedia: "PrivateLabProjectMedia",
    resolvePortfolioMedia(paths, admin, signal) { assert.equal(admin, false); const pending = deferred(), request = { ...pending, paths: [...paths], signal }; requests.push(request); return pending.promise; },
    toViewerBook(...args) { builds++; return factory.toViewerBook(...args); }, require: () => ({ jsx: (type, props, key) => ({ type, props, key }), jsxs: (type, props, key) => ({ type, props, key }) }) };
  vm.runInNewContext(compile(`${detail.getText(ast)}\nexports.Detail=PrivateOceanDetail;`), context);
  const render = () => { cursor = 0; pending = []; dirty = false; renders++; output = api.Detail(props); output.props.ref.current = panel; nodes(output, "div").forEach(node => { if (node.props.className === "private-ocean-notebook-viewer") node.props.ref.current = host; }); pending.forEach(({ index, run, deps }) => { slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: run() }; }); };
  const settle = async () => { for (let i = 0; i < 40; i++) { if (dirty && mounted) render(); await Promise.resolve(); } assert.equal(dirty, false); return output; };
  const finish = async index => { const request = requests[index]; request.resolve({ urls: Object.fromEntries(request.paths.map(path => [path, `blob:${path}`])), release: () => releases.push(index) }); await settle(); };
  return { a, b, props, requests, releases, host, document, panel, context, settle, finish, current: () => output, viewer: () => nodes(output, "BookDeckViewer")[0], list: () => nodes(output, "BookLibraryPanel")[0], get builds() { return builds; }, get renders() { return renders; }, get closed() { return closed; }, async rerender() { dirty = true; return settle(); }, async select(entry) { props.entry = entry; dirty = true; return settle(); }, async resize() { context.innerWidth = 390; context.innerHeight = 844; listeners.get("resize").forEach(run => run()); return settle(); }, cleanup() { mounted = false; slots.forEach(slot => slot?.cleanup?.()); } };
}
{
  const f = fixture(); await f.settle(); assert.equal(f.requests.length, 1); assert.equal(f.viewer(), undefined); assert.equal(nodes(f.current(), "QuietLoadingIndicator").length, 1);
  await f.finish(0); const first = f.viewer(), originalPages = first.props.pages, originalBook = first.props.book;
  assert.ok(originalPages.every(page => page.public_url.startsWith("blob:private/a"))); assert.equal(first.props.controlsActive, false); assert.equal(f.host.inert, true);
  const ready = first.props.onReady, pageChange = first.props.onBookPageChange, toggle = first.props.onList;
  ready(originalBook.id); await f.settle(); assert.equal(f.viewer().props.controlsActive, true); assert.equal(f.host.inert, false); assert.equal(f.viewer().props.autoOpenOnActivate, true, "first opening is armed only by native readiness");
  const wrapper = nodes(f.current(), "div").find(node => typeof node.props.className === "string" && node.props.className.includes("private-ocean-notebook public-book-shell is-sketches")); assert.ok(wrapper); assert.equal(wrapper.props["aria-busy"], false);
  pageChange(originalBook.id, 2); toggle(); await f.settle(); assert.equal(f.list().props.open, true); assert.equal(f.host.inert, true);
  assert.equal(f.viewer().props.pages, originalPages); assert.equal(f.viewer().props.book, originalBook); assert.equal(f.viewer().props.onReady, ready); assert.equal(f.viewer().props.onBookPageChange, pageChange); assert.equal(f.viewer().props.onList, toggle); assert.equal(f.viewer().props.initialPage, 2);
  const escape = { key: "Escape", preventDefault() {}, stopPropagation() {} }; f.current().props.onKeyDownCapture(escape); await f.settle(); assert.equal(f.list().props.open, false); assert.equal(f.closed, 0, "Escape closes the notebook chooser before the notebook itself");
  await f.resize(); assert.equal(f.builds, 1, "ready/list/page-memory/responsive renders never replace page arrays or restart native loading"); assert.equal(f.viewer().props.pages, originalPages);
  const pageTarget = { closest: () => ({}) }, background = { closest: () => null }, pointer = { pointerId: 7, clientX: 100, clientY: 100, target: pageTarget };
  f.current().props.onPointerDownCapture(pointer); f.current().props.onPointerMoveCapture({ ...pointer, clientX: 180 }); f.current().props.onPointerUpCapture({ ...pointer, clientX: 180 });
  const click = { target: background, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
  nodes(f.current(), "div").find(node => typeof node.props.className === "string" && node.props.className.startsWith("private-ocean-notebook public")).props.onClick(click); assert.equal(click.defaultPrevented, true); assert.equal(f.closed, 0, "a flip/swipe release retargeted to blank viewport cannot close the preview");
  f.cleanup(); assert.deepEqual(f.releases, [0]);
}
{
  const f = fixture(); await f.settle(); await f.finish(0); const oldA = f.viewer(); oldA.props.onReady(oldA.props.book.id); oldA.props.onBookPageChange(oldA.props.book.id, 2); await f.settle();
  f.list().props.onSelect(f.b.key); await f.settle(); assert.equal(f.viewer(), undefined); assert.equal(f.requests[0].signal.aborted, true); assert.deepEqual(f.releases, [0]);
  oldA.props.onReady(oldA.props.book.id); await f.settle(); await f.finish(1); assert.equal(f.viewer().props.book.id, "private-portfolio-v1:b"); assert.equal(f.viewer().props.controlsActive, false);
  f.viewer().props.onReady(f.viewer().props.book.id); await f.settle(); f.list().props.onSelect(f.a.key); await f.settle(); await f.finish(2); assert.equal(f.viewer().props.initialPage, 2);
  oldA.props.onReady(oldA.props.book.id); await f.settle(); assert.equal(f.viewer().props.controlsActive, false, "a late old callback cannot ready a replacement snapshot with the same book ID");
  f.viewer().props.onReady(f.viewer().props.book.id); await f.settle(); assert.equal(f.viewer().props.autoOpenOnActivate, false, "visited notebook restores its exact leaf without replaying first-open"); f.cleanup();
}
{
  const f = fixture(); await f.settle(); f.requests[0].reject(Error("Offline")); await f.settle(); assert.equal(f.viewer(), undefined);
  nodes(f.current(), "button").find(node => node.props.className === "private-ocean-detail-error").props.onClick(); await f.settle(); assert.equal(f.requests.length, 2); await f.finish(1);
  const callback = f.viewer().props.onReady; f.cleanup(); callback(f.viewer().props.book.id); await f.settle();
}
{
  const f = fixture(); await f.settle(); await f.select(f.b); assert.equal(f.requests[0].signal.aborted, true); await f.finish(0); assert.equal(f.viewer(), undefined); assert.deepEqual(f.releases, [0]); await f.finish(1); assert.equal(f.viewer().props.book.id, "private-portfolio-v1:b"); f.cleanup();
}
const css = read("src/components/portfolio/ocean/private-ocean-lab.css");
{
  const f = fixture(); await f.settle(); await f.finish(0);
  const key = (overrides = {}) => ({ key: "Enter", target: f.panel, nativeEvent: {}, repeat: false, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...overrides });
  for (const overrides of [{ defaultPrevented: true }, { repeat: true }, { nativeEvent: { isComposing: true } }, ...["altKey", "ctrlKey", "metaKey", "shiftKey"].map(name => ({ [name]: true }))]) f.current().props.onKeyDownCapture(key(overrides));
  for (const selector of ["button", "form", "input", "textarea", "select", "video", "audio", "canvas", "[contenteditable]", "[role=button]", "[tabindex]"]) {
    const event = key({ target: { closest: expression => { assert.ok(expression.includes(selector.split("[")[0] || "[")); return {}; } } });
    f.current().props.onKeyDownCapture(event); assert.equal(event.defaultPrevented, false, `Enter remains owned by ${selector}`);
  }
  assert.equal(f.closed, 0, "opening Enter, held repeat, IME and interactive targets cannot instantly dismiss a preview");
  f.viewer().props.onList(); await f.settle(); f.current().props.onKeyDownCapture(key()); assert.equal(f.closed, 0, "Enter does not dismiss an open chooser");
  f.list().props.onClose(); await f.settle(); f.context.magnifiedBook = () => true; f.current().props.onKeyDownCapture(key()); assert.equal(f.closed, 0, "zoom retains its own keyboard interaction");
  f.context.magnifiedBook = () => false; const event = key(); f.current().props.onKeyDownCapture(event); assert.equal(f.closed, 1); assert.equal(event.defaultPrevented, true); assert.equal(event.stopped, true, "fresh Enter returns to the sea without reopening the catalog in the same event"); f.cleanup();
}
{
  const notebook = { id: "private-pages", title: "Private pages", format: "square", pages: ["p0", "p1", "p2"] };
  const cover = { key: "private:0", kind: "notebook", title: notebook.title, sectionId: "private", notebook, pageIndex: 0 }, leaf = { ...cover, key: "private:2", pageIndex: 2 };
  const f = fixture({ entry: leaf, entries: [cover, leaf] }); await f.settle(); await f.finish(0);
  assert.equal(f.viewer().props.initialPage, 2); f.viewer().props.onReady(f.viewer().props.book.id); await f.settle(); assert.equal(f.viewer().props.autoOpenOnActivate, false, "explicit private leaves never auto-flip away from their requested page");
  assert.equal(f.list().props.books.length, 1); assert.equal(f.list().props.selectedId, cover.key, "page entries select their notebook's single cover row");
  f.list().props.onSelect(cover.key); await f.settle(); await f.finish(1); assert.equal(f.viewer().props.initialPage, 0); f.viewer().props.onReady(f.viewer().props.book.id); await f.settle(); assert.equal(f.viewer().props.autoOpenOnActivate, true, "cover index zero retains the normal first-open animation"); f.cleanup();
}
{
  const publicBook = factory.toViewerBook({}, { a: "https://public.test/original-a.jpg", b: "https://public.test/original-b.jpg", c: "https://public.test/original-c.jpg" }, { id: "public", title: "Public original", format: "square", pages: ["a", "b", "c"] });
  publicBook.book.id = "public-original-id";
  const cover = { key: "public:0", kind: "notebook", title: "Public original", sectionId: "public", publicBook, pageIndex: 0 }, one = { ...cover, key: "public:1", pageIndex: 1 }, two = { ...cover, key: "public:2", pageIndex: 2 };
  const f = fixture({ entry: one, entries: [cover, one, two] }); await f.settle();
  assert.equal(f.requests.length, 0, "public read-only originals never enter private RPC/blob resolution"); assert.equal(f.builds, 0); assert.equal(f.viewer().props.book, publicBook.book); assert.equal(f.viewer().props.pages, publicBook.pages); assert.equal(f.viewer().props.initialPage, 1);
  const old = f.viewer(); old.props.onReady(publicBook.book.id); await f.settle(); assert.equal(f.viewer().props.autoOpenOnActivate, false);
  await f.select(two); const replacement = f.viewer(); assert.notEqual(replacement.key, old.key, "different leaves of one shared public snapshot initialize separate native viewers"); assert.equal(replacement.props.initialPage, 2); assert.equal(replacement.props.controlsActive, false);
  old.props.onReady(publicBook.book.id); await f.settle(); assert.equal(f.viewer().props.controlsActive, false, "a same-snapshot callback from the previous page entry cannot ready its replacement");
  replacement.props.onReady(publicBook.book.id); await f.settle(); f.viewer().props.onBookPageChange(publicBook.book.id, 0); await f.resize(); assert.equal(f.viewer().props.initialPage, 2, "requested page wins over previous native page memory and responsive renders"); assert.equal(f.viewer().props.pages, publicBook.pages); assert.equal(f.list().props.books.length, 1); assert.equal(f.list().props.selectedId, cover.key);
  f.list().props.onSelect(cover.key); await f.settle(); assert.equal(f.viewer().props.initialPage, 0); f.viewer().props.onReady(publicBook.book.id); await f.settle(); assert.equal(f.viewer().props.autoOpenOnActivate, true); assert.equal(f.requests.length, 0); f.cleanup(); assert.deepEqual(f.releases, [], "public originals are not revoked as private media on return");
}
assert.ok(/\.private-ocean-notebook\.public-book-shell\s*\{[^}]*height:max\(80px,calc\(100dvh/.test(css), "standalone shell has explicit responsive height, not an auto percentage cycle");
assert.ok(/\.private-ocean-notebook \.private-ocean-notebook-viewer\s*\{[^}]*position:absolute;[^}]*inset:0/.test(css));
assert.ok(/\.private-ocean-notebook \.public-book-stage:not\(\.is-magnified\)\s*\{[^}]*height:100%/.test(css), "stage bridges the full-height native measurement chain");
assert.ok(/\.private-ocean-notebook \.public-book-viewport:not\(\.is-magnified\)\s*\{[^}]*height:100%;[^}]*min-height:80px/.test(css));
console.log("PASS: Ocean notebook shared-shell readiness, stable snapshots/callbacks, private/public exact-page opening and cover-only chooser, zero public private-RPC writes/leases, Enter/Escape/list/drag guards, responsive rerenders, retry and stale/unmount cleanup (offline).");
