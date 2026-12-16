// Same actual chooser for public/private data, entirely isolated and offline.
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import assert from "node:assert/strict";
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const source = read("src/components/books/BookLibraryPanel.tsx");
const nodes = (tree, predicate) => Array.isArray(tree) ? tree.flatMap((node) => nodes(node, predicate)) : tree?.props ? [...(predicate(tree) ? [tree] : []), ...nodes(tree.props.children, predicate)] : [];
const text = (tree) => Array.isArray(tree) ? tree.map(text).join("") : tree?.props ? text(tree.props.children) : typeof tree === "string" ? tree : "";
function fixture(analytics = false) {
  const selected = [], closed = [], layout = [], panel = { inert: false }, ref = { current: panel }, api = {};
  const jsx = (type, props, key) => ({ type, props, key });
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports: api, require: (id) => id === "react" ? { useRef: () => ref, useLayoutEffect: (callback) => layout.push(callback) } : id === "react/jsx-runtime" ? { Fragment: "Fragment", jsx, jsxs: jsx } : id === "@/components/QuietLoadingIndicator" ? { default: "QuietLoadingIndicator" } : (() => { throw Error(`Shared chooser cannot import ${id}`); })(),
  });
  const books = [{ id: "private-one", title: "Original private title", description: "Unchanged text", analyticsId: "DO-NOT-LEAK-PRIVATE-SLUG", preview: { cover: { src: "blob:authorized-full-original", fallback: "blob:authorized-full-original" }, lastPage: { src: "https://example.test/Original%20Page.png?token=a%2Fb", fallback: "/fallback-original.png" } } }, { id: "private-two", title: "Other notebook", description: "", preview: { cover: null, lastPage: null } }];
  let props = { id: "private-book-list", open: true, books, selectedId: books[0].id, analytics, onSelect: (id) => selected.push(id), onClose: () => closed.push(true) };
  const render = (patch = {}) => { props = { ...props, ...patch }; const tree = api.default(props); layout.splice(0).forEach((fn) => fn()); return tree; };
  return { render, books, panel, selected, closed };
}
{
  const f = fixture(), before = JSON.stringify(f.books), tree = f.render();
  const aside = nodes(tree, (node) => node.type === "aside")[0], rows = nodes(tree, (node) => node.props["data-preview-book-id"] !== undefined);
  assert.match(aside.props.className, /public-library-drawer.*is-notebook-list.*is-open/); assert.equal(aside.props.id, "private-book-list"); assert.equal(aside.props["aria-hidden"], false); assert.equal(f.panel.inert, false);
  assert.equal(rows.length, 2); assert.equal(rows[0].props["aria-current"], "true"); assert.match(rows[0].props.className, /is-selected/); assert.match(text(rows[0]), /Original private titleUnchanged text/);
  rows[1].props.onClick(); assert.deepEqual(f.selected, ["private-two"]);
  const images = nodes(tree, (node) => node.type === "img"); assert.deepEqual(images.map((node) => node.props.src), ["https://example.test/Original%20Page.png?token=a%2Fb", "blob:authorized-full-original"]);
  assert.ok(images.every((node) => node.props.loading === "lazy" && node.props.decoding === "async" && !node.props.srcSet));
  assert.equal(nodes(tree, (node) => Object.keys(node.props).some((key) => key.startsWith("data-analytics"))).length, 0, "private IDs/slugs/titles/previews never become public analytics metadata");
  nodes(tree, (node) => node.type === "button" && node.props["aria-label"] === "Close book list")[0].props.onClick(); assert.equal(f.closed.length, 1);
  const target = { dataset: {}, src: images[0].props.src }; images[0].props.onError({ currentTarget: target }); assert.equal(target.src, "/fallback-original.png"); target.src = "after-failure"; images[0].props.onError({ currentTarget: target }); assert.equal(target.src, "after-failure", "fallback can never loop");
  assert.equal(JSON.stringify(f.books), before, "chooser never changes rows, text, page order or original sources");
}
{
  const f = fixture(), tree = f.render({ open: false }); assert.equal(f.panel.inert, true);
  assert.equal(nodes(tree, (node) => node.type === "img").length, 0, "closed lists never start hidden preview downloads");
  assert.ok(nodes(tree, (node) => node.props["data-preview-book-id"] !== undefined).every((node) => node.props.tabIndex === -1));
  assert.equal(nodes(tree, (node) => node.props["aria-label"] === "Close book list").length, 0, "closed notebook lists have no active backdrop/close target");
  const empty = f.render({ open: true, books: [], emptyMessage: "Nessun notebook privato" }); assert.match(text(empty), /Nessun notebook privato/); assert.equal(nodes(empty, (node) => node.props["data-preview-book-id"] !== undefined).length, 0, "private emptiness never falls back to public seed books");
  const loading = f.render({ loading: true }); assert.equal(nodes(loading, (node) => node.type === "QuietLoadingIndicator").length, 1, "pending chooser shows the shared accessible grey bar"); assert.doesNotMatch(text(loading), /\.\.\.|Caricamento|Loading/); assert.equal(nodes(loading, (node) => node.type === "img").length, 0);
}
{
  const f = fixture(true), tree = f.render({ variant: "legacy" });
  const rows = nodes(tree, (node) => node.props["data-preview-book-id"] !== undefined);
  assert.equal(rows[0].props["data-analytics-event"], "navigation_click"); assert.equal(rows[0].props["data-analytics-type"], "book"); assert.equal(rows[0].props["data-analytics-id"], f.books[0].analyticsId, "public caller explicitly retains its existing slug metadata");
  assert.equal(nodes(tree, (node) => node.props["data-analytics-id"] === "library-close").length, 1);
  assert.doesNotMatch(nodes(tree, (node) => node.type === "aside")[0].props.className, /is-notebook-list/);
}
const library = read("src/components/books/PublicBookLibrary.tsx");
assert.match(library, /<BookLibraryPanel id="public-book-library"/); assert.match(library, /preview: bookBalloonOpen && visiblePreviewBooks.has\(book.id\) \? bookPreviews\[book.id\] : undefined/);
assert.match(library, /if \(book\) selectBook\(book\)/); assert.match(library, /scrollRef=\{previewScrollRef\}/);
assert.match(library, /\.public-library-drawer.is-notebook-list \{/); assert.match(library, /\.public-library-drawer.is-notebook-list \.public-library-book-row \{/);
assert.doesNotMatch(source, /from ["'][^"']*(?:services|supabase|analytics)|fetch\(|trackAnalytics|createObjectURL|localStorage|sessionStorage/);
assert.doesNotMatch(source, /opacity|fade|title=/);
console.log("PASS: one identical public/private chooser, original row/balloon/preview classes, unchanged sources/text/fallbacks, hidden/empty/loading states, selection/backdrop, public-only optional analytics; no private metadata leaks or data/network writes.");
