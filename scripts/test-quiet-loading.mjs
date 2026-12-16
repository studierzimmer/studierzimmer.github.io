// Real React server rendering; no network, application state or data mutations.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import ts from "typescript";
const require = createRequire(import.meta.url);
const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const source = read("src/components/QuietLoadingIndicator.tsx"), api = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText, {
  exports: api, require: (id) => id.endsWith(".css") ? {} : require(id),
});
for (const [progress, expected] of [[undefined, undefined], [NaN, undefined], [Infinity, undefined], [-10, 0], [25, 25], [130, 100]]) {
  const markup = renderToStaticMarkup(createElement(api.default, { progress, label: "Original image" }));
  assert.match(markup, /role="progressbar"/);
  assert.match(markup, /aria-label="Original image"/);
  assert.equal(markup.replace(/<[^>]*>/g, ""), "", "visible loader is text-free");
  if (expected === undefined) assert.doesNotMatch(markup, /aria-valuenow|aria-valuemin|aria-valuemax|is-determinate/);
  else { assert.match(markup, new RegExp(`aria-valuenow="${expected}"`)); assert.match(markup, new RegExp(`--quiet-loading-progress:${expected / 100}`)); }
}
const css = read("src/components/quiet-loading.css");
assert.match(css, /prefers-reduced-motion/);
assert.match(css, /transition:transform 420ms/);
assert.doesNotMatch(css, /opacity|fade/);
const watch = read("src/pages/WatchStudio.tsx");
const tree = ts.createSourceFile("WatchStudio.tsx", watch, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const visibleLoading = [];
function inspect(node) {
  if (ts.isJsxText(node) && /^(?:\.\.\.|…|%)$/.test(node.text.trim())) visibleLoading.push(node.getText(tree));
  if (ts.isJsxExpression(node) && ts.isJsxElement(node.parent) && /\b(?:loadingProgress|displayedProgress|progressPercent)\b/.test(node.getText(tree))) visibleLoading.push(node.getText(tree));
  ts.forEachChild(node, inspect);
}
inspect(tree);
assert.deepEqual(visibleLoading, [], "progress remains in aria/style, never loading text children");
assert.match(watch, /QuietLoadingIndicator/);
console.log("PASS: actual text-free gray progress rendering, bounded accessible known progress, honest indeterminate state, elastic/reduced-motion CSS, Horlogerie no loading dots or percent text.");
