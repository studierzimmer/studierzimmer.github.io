// Actual viewer defaults + anchor callback/effects, with React-style rerenders.
// No native apps, network, images, credentials or database are used.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const source = fs.readFileSync(new URL("../src/components/books/FoldingBookViewer.tsx", import.meta.url), "utf8"), ast = ts.createSourceFile("viewer.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const viewer = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "FoldingBookViewer");
const fallback = ast.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => declaration.name.getText(ast) === "EMPTY_BOOK_COMMENTS"));
const refresh = viewer.body.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => declaration.name.getText(ast) === "refreshCommentAnchors"));
const effects = viewer.body.statements.filter(node => ts.isExpressionStatement(node) && (node.getText(ast).includes("Updating/deleting one record") || node.getText(ast).includes("A newly mounted caption")));
assert.ok(fallback && refresh); assert.equal(effects.length, 2);
const probe = `${fallback.getText(ast)}\nfunction Probe(${viewer.parameters[0].getText(ast)}) {
const commentsRef=useRef(comments);commentsRef.current=comments;
const commentsIdleRef=useRef(true),sizeObserverTargetRef=useRef(viewport),movedCommentAnchorsRef=useRef(new Map());
const [commentAnchors,setCommentAnchors]=useState([]),[currentPage,setCurrentPage]=useState(initialPage);
${refresh.getText(ast)}
${effects.map(node => node.getText(ast)).join("\n")}
useEffect(()=>{refreshCommentAnchors();},[currentPage]);
return {comments,anchors:commentAnchors,currentPage,changePage:setCurrentPage};
}\nexports.Probe=Probe;`;
const compiled = ts.transpileModule(probe, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
function fixture() {
  const slots = [], api = {}, props = { book: { id: "private-notebook" }, pages: [{ id: "page-0" }, { id: "page-1" }] };
  let cursor = 0, pending = [], dirty = true, renders = 0, output;
  const page = { dataset: { bookPageId: "page-0" }, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }) };
  const viewport = { clientWidth: 640, clientHeight: 480, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }), querySelectorAll: selector => selector === "[data-book-page-id]" ? [page] : [] };
  const equal = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const useRef = initial => { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; };
  const useState = initial => { const index = cursor++; if (!slots[index]) slots[index] = { value: initial }; return [slots[index].value, value => { const next = typeof value === "function" ? value(slots[index].value) : value; if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; } }]; };
  const useCallback = (fn, deps) => { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) slots[index] = { value: fn, deps }; return slots[index].value; };
  const effect = (run, deps) => { const index = cursor++; if (!slots[index] || !equal(slots[index].deps, deps)) pending.push({ index, run, deps }); };
  vm.runInNewContext(compiled, { exports: api, viewport, window: { innerWidth: 640, innerHeight: 480 }, useRef, useState, useCallback, useEffect: effect, useLayoutEffect: effect, clamp: (value, min, max) => Math.min(max, Math.max(min, value)) });
  const settle = () => { let cycle = 0; while (dirty) { assert.ok(++cycle < 40, "Maximum viewer update depth: omitted comments must not restart their own anchor effect"); dirty = false; cursor = 0; pending = []; renders++; output = api.Probe(props); pending.forEach(({ index, run, deps }) => { slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: run() }; }); } return output; };
  settle(); return { current: () => output, get renders() { return renders; }, turn(index) { page.dataset.bookPageId = `page-${index}`; output.changePage(index); return settle(); }, comments(value) { if (value === undefined) delete props.comments; else props.comments = value; dirty = true; return settle(); }, rerender() { dirty = true; return settle(); }, pages: props.pages };
}
{
  const f = fixture(), empty = f.current().comments, pages = f.pages; assert.equal(f.current().anchors.length, 0); assert.ok(f.renders <= 2);
  for (let index = 0; index < 30; index++) { const before = f.renders; f.turn(index % 2); f.rerender(); assert.ok(f.renders - before <= 3); assert.equal(f.current().comments, empty); assert.equal(f.pages, pages); }
  assert.equal(f.current().anchors.length, 0);
}
{
  const f = fixture(), comment = { id: "note", is_visible: true, book_page_id: "page-0", anchor_x: .5, anchor_y: .5 };
  f.comments([comment]); assert.equal(f.current().anchors.length, 1); const x = f.current().anchors[0].x;
  f.comments([{ ...comment, anchor_x: .8 }]); assert.ok(f.current().anchors[0].x > x, "real comment updates still refresh their measured anchors");
  f.comments([]); assert.equal(f.current().anchors.length, 0); f.comments(undefined); const empty = f.current().comments; f.turn(1); assert.equal(f.current().comments, empty);
}
console.log("PASS: actual omitted-comment defaults and anchor effects settle across 30 page changes/parent rerenders; explicit comment edits/removal still update; no maximum-depth loop or page-array replacement.");
