// Isolated document-memory tests. No browser storage, media, tokens or network.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/components/portfolio/privateNotebookSession.ts", import.meta.url), "utf8");
function freshDocument() {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports, Map });
  return exports.getPrivateNotebookMemory;
}
const get = freshDocument();
const legacy = get(1);
assert.equal(legacy, get(1, "portfolio-notebooks"));
assert.equal(legacy.selectedId, "portfolio-default");
assert.equal(legacy.gridPage, 0);
assert.equal(Object.getPrototypeOf(legacy.pages), null);
legacy.selectedId = "second-notebook";
legacy.pages["second-notebook"] = 8;
legacy.gridPage = 2;
const jewelry = get(1, "jewelry");
assert.notEqual(jewelry, legacy);
assert.equal(jewelry.selectedId, "portfolio-default");
assert.equal(jewelry.gridPage, 0);
jewelry.gridPage = 3;
assert.equal(get(1).gridPage, 2);
assert.equal(get(1, "jewelry").gridPage, 3);
for (const key of ["constructor", "__proto__", "toString", ""]) {
  const section = get(1, key);
  assert.equal(section.selectedId, "portfolio-default");
  assert.equal(Object.getPrototypeOf(section.pages), null);
  section.pages.__proto__ = 4;
  assert.equal(section.pages.__proto__, 4);
  assert.equal(section, get(1, key));
}
const renewed = get(2);
assert.notEqual(renewed, legacy);
assert.equal(renewed.selectedId, "portfolio-default");
assert.equal(renewed.gridPage, 0);
assert.equal(Object.keys(renewed.pages).length, 0);
assert.notEqual(get(2, "jewelry"), jewelry);
assert.equal(get(2, "jewelry").gridPage, 0);
assert.equal(freshDocument()(2).gridPage, 0, "document refresh never restores private state");
assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|fetch\(|token|https?:\/\//i);
console.log("PASS: per-section private document memory, exact page/grid restoration, hostile IDs, epoch invalidation and refresh isolation; no storage or network.");
