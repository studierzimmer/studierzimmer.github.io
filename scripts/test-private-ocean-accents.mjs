// Real Three scene/math/materials, no Canvas, browser, network or private media.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url), THREE = require("three");
const source = fs.readFileSync(new URL("../src/components/portfolio/ocean/privateOceanPaperAccents.ts", import.meta.url), "utf8");
const api = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
  exports: api, require: id => { assert.equal(id, "three"); return THREE; },
});
const root = new THREE.Group(), container = new THREE.Group(), camera = new THREE.PerspectiveCamera(55, .49, .1, 2000);
root.add(container); camera.position.set(0, 40, -80); camera.lookAt(0, 20, 0); camera.updateMatrixWorld();
const geometry = new THREE.BoxGeometry(1, 1, .02), material = new THREE.MeshBasicMaterial({ transparent: true, opacity: .8 });
const sheet = new THREE.Mesh(geometry, material); sheet.position.set(10, 20, 0); sheet.scale.set(12, 16, 1); sheet.quaternion.copy(camera.quaternion); sheet.userData.privateFlight = .5; root.add(sheet);
const helper = api.createPaperAccents(container, camera), accents = container.children[0];
assert.deepEqual(Object.keys(helper).sort(), ["dispose", "update"]);
assert.equal(accents.parent, container); assert.equal(accents.name, "Private paper accents");
assert.equal(sheet.children.length, 0, "decorations never attach to or mutate sheet content");
const arrow = () => accents.children.find(child => child.name === "Selected paper arrow");
const shadows = () => accents.children.find(child => child.name === "Paper sea contact shadows");
helper.update(sheet, [sheet], 1 / 60, 0); root.updateMatrixWorld(true);
assert.equal(arrow().visible, true); assert.equal(arrow().children.length, 2);
assert.ok(arrow().children.every(mesh => mesh.geometry.isBufferGeometry && mesh.material.isShaderMaterial), "arrow is two low-poly 3D meshes, no DOM/texture");
assert.ok(arrow().children.every(mesh => mesh.material.transparent && mesh.renderOrder > 8), "arrow sorts after the transparent sea without an opacity fade");
const batch = shadows(); assert.equal(batch.isInstancedMesh, true); assert.equal(batch.count, 1); assert.equal(batch.material.transparent, true); assert.equal(batch.material.depthWrite, false);
assert.equal(batch.frustumCulled, false, "one bounded batch cannot get culled using a stale instance bound");
const alpha = batch.geometry.getAttribute("paperShadowAlpha").getX(0);
assert.ok(Math.abs(alpha - .22 * .8 * .5 * Math.exp(-19.9 / 65)) < 1e-7, "per-sheet flight and material fade multiply the soft contact opacity");
const instance = new THREE.Matrix4(), world = new THREE.Matrix4(), position = new THREE.Vector3();
batch.getMatrixAt(0, instance); world.multiplyMatrices(batch.matrixWorld, instance); position.setFromMatrixPosition(world);
assert.ok(Math.abs(position.y - .12) < 1e-6); assert.equal(position.x, 10); assert.equal(position.z, 0);
const initialArrow = arrow().getWorldPosition(new THREE.Vector3());
assert.ok(initialArrow.x > 9, "first selection appears at the sheet, not at the world origin");
const other = new THREE.Mesh(geometry, material); other.position.set(90, 20, 0); other.scale.copy(sheet.scale); root.add(other);
helper.update(other, [sheet, other], 1 / 60, .02); root.updateMatrixWorld(true);
const moved = arrow().getWorldPosition(new THREE.Vector3());
assert.ok(moved.x > initialArrow.x && moved.x < 90, "selection changes smoothly translate the existing arrow");
for (let frame = 0; frame < 180; frame++) helper.update(sheet, [sheet], 1 / 60, frame / 60);
root.updateMatrixWorld(true); const nearScale = arrow().getWorldScale(new THREE.Vector3()).x;
camera.position.z = -160; camera.updateMatrixWorld();
for (let frame = 0; frame < 180; frame++) helper.update(sheet, [sheet], 1 / 60, frame / 60);
root.updateMatrixWorld(true); assert.ok(arrow().getWorldScale(new THREE.Vector3()).x > nearScale * 1.4, "perspective scale stays readable when camera distance increases");
const bob1 = arrow().getWorldPosition(new THREE.Vector3()).y;
for (let frame = 0; frame < 60; frame++) helper.update(sheet, [sheet], 1 / 60, 4 + frame / 60);
root.updateMatrixWorld(true); assert.ok(Math.abs(arrow().getWorldPosition(new THREE.Vector3()).y - bob1) > .005, "small float is time-driven rather than a timer/RAF");
// Render-target and camera identity, including main -> reflection -> main.
for (const mesh of [shadows(), ...arrow().children]) {
  const renderer = { target: null, getRenderTarget() { return this.target; } }, shader = mesh.material;
  assert.match(shader.fragmentShader, /privateScreenOnly < 0\.5\) discard/);
  mesh.onBeforeRender(renderer, root, camera); assert.equal(shader.uniforms.privateScreenOnly.value, 1); assert.equal(shader.uniformsNeedUpdate, true);
  shader.uniformsNeedUpdate = false; renderer.target = {};
  mesh.onBeforeRender(renderer, root, camera); assert.equal(shader.uniforms.privateScreenOnly.value, 0); assert.equal(shader.uniformsNeedUpdate, true);
  renderer.target = null; mesh.onBeforeRender(renderer, root, new THREE.PerspectiveCamera()); assert.equal(shader.uniforms.privateScreenOnly.value, 0);
  mesh.onBeforeRender(renderer, root, camera); assert.equal(shader.uniforms.privateScreenOnly.value, 1);
  assert.equal(mesh.castShadow, false, "private accents cannot enter automatic shadow-map passes");
}
sheet.userData.privateFlight = 0; helper.update(null, [sheet], .016, 8); assert.equal(shadows().count, 0); assert.equal(shadows().visible, false);
sheet.userData.privateFlight = 1; sheet.visible = false; helper.update(null, [sheet], .016, 8); assert.equal(shadows().count, 0); sheet.visible = true;
for (let frame = 0; frame < 90; frame++) helper.update(null, [sheet], 1 / 60, 8 + frame / 60);
assert.equal(arrow().visible, false, "clearing selection smoothly shrinks then fully hides the arrow");
sheet.position.y = 100; helper.update(null, [sheet], .016, 10); const high = shadows().geometry.getAttribute("paperShadowAlpha").getX(0);
sheet.position.y = 20; helper.update(null, [sheet], .016, 10); assert.ok(shadows().geometry.getAttribute("paperShadowAlpha").getX(0) > high, "high sheets have softer, dimmer contact");
// Supplied container transforms never tilt/raise sea contacts.
container.position.set(20, 13, -9); container.rotation.set(.2, .5, .1); container.scale.set(2, 1.2, .6); root.updateMatrixWorld(true);
helper.update(sheet, [sheet], .016, 10); root.updateMatrixWorld(true); shadows().getMatrixAt(0, instance); world.multiplyMatrices(shadows().matrixWorld, instance); position.setFromMatrixPosition(world);
assert.ok(Math.abs(position.y - .12) < 2e-6); assert.ok(Math.abs(position.x - 10) < 2e-6);
const normal = new THREE.Vector3(0, 0, 1).transformDirection(world); assert.ok(Math.abs(normal.y - 1) < 1e-7, "ellipse remains world-horizontal under rotated/scaled parents");
// More than the initial capacity still uses exactly one batch, no lost sheets.
const many = Array.from({ length: 65 }, (_, i) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(i * 5, 12, 3); mesh.scale.set(4, 6, 1); root.add(mesh); return mesh; });
helper.update(null, many, 1 / 60, 11); assert.equal(shadows().count, 65); assert.equal(accents.children.filter(node => node.isInstancedMesh).length, 1);
let ownsDisposed = 0, sourceDisposed = 0;
const owned = new Set([shadows().geometry, shadows().material, ...arrow().children.flatMap(mesh => [mesh.geometry, mesh.material])]);
for (const resource of owned) resource.addEventListener("dispose", () => ownsDisposed++);
geometry.addEventListener("dispose", () => sourceDisposed++); material.addEventListener("dispose", () => sourceDisposed++);
helper.dispose(); helper.dispose(); helper.update(sheet, [sheet], .1, 12);
assert.equal(container.children.includes(accents), false); assert.equal(ownsDisposed, owned.size, "all owned GPU resources dispose once, including shared arrow material");
assert.equal(sourceDisposed, 0); assert.equal(sheet.parent, root); assert.equal(sheet.material, material);
assert.doesNotMatch(source, /fetch\(|requestAnimationFrame|setTimeout|document\.|window\.|\.render\(/, "helper never creates requests, animation loops, DOM or renderer passes");
geometry.dispose(); material.dispose();
console.log("PASS: selected 3D arrow smoothing/bob/perspective/clear, single batched soft sea shadows, fade/height/world transforms, capacity growth, main-screen-only uniforms and idempotent owned-resource cleanup; fully offline.");
