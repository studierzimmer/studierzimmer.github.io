import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import { Sky, Water } from "three-stdlib";
import { PlaneGeometry, PerspectiveCamera, Plane, Vector2, Vector3, Raycaster } from "three";

const read = file => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const helper = ts.transpileModule(read("src/components/portfolio/ocean/privateOceanMist.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});
const api = {};
vm.runInNewContext(helper.outputText, { exports: api, require: createRequire(import.meta.url) });
for (const [type, mesh] of [["sky", new Sky()], ["water", new Water(new PlaneGeometry(1, 1))]]) {
  const { material } = mesh;
  api.attachArchiveMist(material, type);
  const version = material.version;
  api.attachArchiveMist(material, type);
  assert.equal(material.version, version);
  assert.equal(material.fragmentShader.match(/uniform vec3 archiveMist;/g)?.length, 1);
  assert.match(material.fragmentShader, /if \(archiveMist.z > 0\.\)/);
  assert.match(material.fragmentShader, type === "water" ? /length\(worldPosition.xz - archiveMist.xy\)/ : /vWorldPosition - cameraPosition/);
  const center = material.uniforms.archiveMist.value;
  const actor = { x: 625, z: -361 };
  api.updateArchiveMist(material, true, actor, 20);
  assert.deepEqual(center.toArray(), [625, -361, 1]);
  api.updateArchiveMist(material, true, actor, -8);
  assert.equal(center.z, 0, "don't replace the underwater environment");
  api.updateArchiveMist(material, false, actor, 20);
  assert.equal(center.z, 0, "public ocean is unaffected on reuse");
  assert.equal(material.version, version, "no program change per frame");
  if (type === "water") {
    assert.match(material.fragmentShader,/highp vec2 localUV/);
    material.uniforms.time.value = 9876543.21;
    const player = { x: 401118.3, z: -901392.7 };
    api.updateArchiveMist(material, true, player, 35);
    const phases = [...material.uniforms.archiveChop.value.toArray(),...material.uniforms.archiveSwell.value.toArray()];
    assert.ok(phases.every(value=>Math.abs(value)<1),"bounded ripple offsets after long travel");
    const t=material.uniforms.time.value, x=player.x, z=player.z;
    const original=[x/103+t/17,z/103+t/29,x/107+t/19,z/107-t/31,x/8907+t/101,z/9803+t/97,x/1091-t/109,z/1027+t/113];
    assert.ok(phases.every((p,i)=>Math.abs(p-original[i]-Math.round(p-original[i]))<1e-8),"wave phase matches original texture wrapping");
    assert.doesNotMatch(material.fragmentShader, /gl_FragColor\.a\s*\*=/, "never fade the sea away and expose the seabed");
    assert.match(material.fragmentShader, /gl_FragColor.a = mix\(gl_FragColor.a, 1\./, "the near water keeps original alpha and the distant mist stays opaque");
  }
  mesh.geometry.dispose(); material.dispose();
}
{
  const water = new Water(new PlaneGeometry(120000, 120000)), camera = new PerspectiveCamera(55, .6, .1, 90000), raycaster = new Raycaster(), plane = new Plane(new Vector3(0, 1, 0), 0), point = new Vector3();
  water.rotation.x = -Math.PI / 2; water.position.set(123, 0, -81); water.scale.set(1.1, .9, 1);
  const position = water.position.clone(), scale = water.scale.clone(), version = water.material.version;
  api.updateArchiveWaterBounds(water, false, { x: 90000, z: 90000 }, camera, 120000); assert.deepEqual(water.position.toArray(), position.toArray()); assert.deepEqual(water.scale.toArray(), scale.toArray(), "inactive public water is untouched");
  for (const actor of [{ x: 59990, z: 59990 }, { x: 60010, z: -60010 }, { x: -250000, z: 410000 }]) for (const height of [.05, 2, 20, 960]) {
    camera.position.set(actor.x + 65, height, actor.z + 75); camera.lookAt(actor.x, 0, actor.z); camera.updateMatrixWorld();
    api.updateArchiveWaterBounds(water, true, actor, camera, 120000); water.updateMatrixWorld(true);
    assert.equal(water.position.x, actor.x); assert.equal(water.position.z, actor.z); assert.equal(water.position.y, position.y, "keep the waterline exactly unchanged");
    const minHalf = Math.min(120000 * .5 * water.scale.x, 120000 * .5 * water.scale.y), offset = Math.hypot(camera.position.x - actor.x, camera.position.z - actor.z);
    assert.ok(minHalf > camera.far + offset, "no square edge lies inside any visible camera ray");
    let checked = 0;
    for (let x = -1; x <= 1.001; x += .2) for (let y = -1; y <= 1.001; y += .2) {
      raycaster.setFromCamera(new Vector2(x, y), camera); const hit = raycaster.ray.intersectPlane(plane, point); if (!hit || point.distanceTo(camera.position) > camera.far) continue;
      const hits = raycaster.intersectObject(water, false); assert.ok(hits.length > 0, `water must still cover every downward screen ray at height${height}`); checked++;
    }
    assert.ok(checked > 0); assert.equal(water.material.version, version, "moving the retained water requires no shader recompile");
  }
  api.updateArchiveWaterBounds(water, false, undefined, camera, 120000); assert.deepEqual(water.position.toArray(), position.toArray(), "public reuse restores the exact original center"); assert.deepEqual(water.scale.toArray(), scale.toArray(), "public reuse restores the exact original scale");
  assert.equal(water.material.uniforms.alpha.value, 1, "bounds helper never changes original Water opacity"); // Water defaults to1 in this isolated fixture.
  water.geometry.dispose(); water.material.dispose();
}
const world = read("src/components/SkyOceanBackground.tsx");
assert.match(world, /stableIsland.visible = !isArchiveSea\(\)/);
assert.match(world, /!isArchiveSea\(\) && islandSurfaceCollider.resolve/);
assert.match(world, /if \(!player \|\| isArchiveSea\(\)\) return;/);
assert.match(world, /if \(PRIVATE_PORTFOLIO_LAB\) \{\s*const archive = isArchiveSea\(\), actor = playerRef.current\?\.position;\s*updateArchiveWaterBounds\(ref.current, archive, actor, camera, OCEAN_SIZE\)/);
console.log("PASS: real sky/water mist hooks and public/underwater isolation; private water follows player with its square beyond the full camera far radius; downward screen rays remain covered at sea level, original edges and distant world coordinates; no alpha holes, shader recompilation or public-transform changes.");
