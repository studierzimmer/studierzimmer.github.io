import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const source = fs.readFileSync(new URL("../src/components/navigation/RouteChoreography.tsx", import.meta.url), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
function deferred() { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; }
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function fixture({ displayedPath = "/horlogerie", nextPath = "/artworks" } = {}) {
  const effects = [], events = [], animations = [], updates = [];
  const preparation = deferred();
  const displayed = { key: "old", pathname: displayedPath }, next = { key: "new", pathname: nextPath };
  const refs = [];
  const stage = { querySelector: () => null, querySelectorAll: (selector) => selector === "[data-section-navigation-exit]" ? [] : [{ getBoundingClientRect: () => ({ width: 400, height: 600, top: 0, bottom: 600 }), closest: () => null, animate: () => { const pending = deferred(); const animation = { finished: pending.promise, cancel() {}, finish: pending.resolve }; animations.push(animation); return animation; } }] };
  const exports = {};
  vm.runInNewContext(output, {
    exports, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    window: { innerHeight: 844, matchMedia: () => ({ matches: false }), dispatchEvent(event) { events.push(event.type); if (event.type === "portfolio:before-exit") event.detail.waitUntil(preparation.promise); } },
    require(id) {
      if (id === "react") return { useEffect: (fn) => effects.push(fn), useState: (value) => [value === next ? displayed : value, (v) => updates.push(v)], useRef: (value) => { const ref = { current: value === null ? stage : value }; refs.push(ref); return ref; } };
      if (id === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }) };
      if (id === "react-router-dom") return { useLocation: () => next, useNavigate: () => () => {} };
      if (id === "@/components/SiteEditControl") return { useInlineSiteEditing: () => ({ editing: false, settings: { menu_color: "#000000", menu_background_color: "#f4f4f4" } }) };
      throw new Error(id);
    },
  });
  const tree = exports.default({ children: () => null });
  const cleanup = effects[1]();
  return { preparation, animations, events, updates, cleanup, refs, displayed, tree };
}
for (const [displayedPath, nextPath] of [["/", "/private"], ["/private", "/"]]) {
  const f = fixture({ displayedPath, nextPath });
  assert.deepEqual(f.events, [], "the private entry is the ordinary Home, not a second route-exit animation");
  assert.equal(f.animations.length, 0);
  assert.equal(f.updates.filter(value => value?.pathname === nextPath).length, 1);
  assert.equal(f.tree.props.style.backgroundColor, "#f4f4f4", "the private entry keeps the configured Home palette");
  assert.equal(f.tree.props.style.color, "#000000");
}
const app = fs.readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
assert.match(app, /path="\/private" element=\{<PortfolioHome autoAccess \/>\}/);
assert.match(source, /const selectedMenu = homeRoute\(displayLocation.pathname\)/, "private entry retains the ordinary selected-menu exit choreography");
assert.match(fs.readFileSync(new URL("../public/404.html", import.meta.url), "utf8"), /window\.location\.pathname \+ window\.location\.search \+ window\.location\.hash/);
assert.match(fs.readFileSync(new URL("../src/main.tsx", import.meta.url), "utf8"), /history\.replaceState/, "GitHub Pages deep links restore the requested private route before React boots");
{
  const f = fixture();
  assert.deepEqual(f.events, ["portfolio:before-exit"]);
  assert.equal(f.animations.length, 0, "No canvas/viewport shrinking while camera is returning");
  f.preparation.resolve(); await flush();
  assert.equal(f.animations.length, 1, "Only after camera preparation may route exit start");
  assert.equal(f.updates.filter((v) => v?.pathname === "/artworks").length, 0);
  f.animations[0].finish(); await flush();
  assert.equal(f.updates.filter((v) => v?.pathname === "/artworks").length, 1);
  f.cleanup();
}
{
  const f = fixture();
  f.refs.find((ref) => ref.current?.key === "new").current = f.displayed;
  f.cleanup(); f.preparation.resolve(); await flush();
  assert.equal(f.animations.length, 0, "Canceled camera preparation never launches a stale route exit");
  assert.ok(f.events.includes("portfolio:before-exit-cancel"));
}
console.log("PASS: route exit waits for camera preparation before any shrink, commits after exit completion, and canceled navigation cannot replay stale animations (isolated React/DOM fixtures).");
