import * as THREE from "three";

type Paper = THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;

/** Local, screen-only decoration. No media, DOM, timers or renderer ownership. */
export function createPaperAccents(group: THREE.Group, camera: THREE.Camera) {
  const accents = new THREE.Group();
  accents.name = "Private paper accents";
  accents.renderOrder = Math.max(8, group.renderOrder);
  group.add(accents);
  let disposed = false, capacity = 32, presence = 0, arrowSize = 1, positioned = false;
  const arrowPosition = new THREE.Vector3(), target = new THREE.Vector3(), cameraPosition = new THREE.Vector3();
  const point = new THREE.Vector3(), scale = new THREE.Vector3(), worldScale = new THREE.Vector3();
  const inverse = new THREE.Matrix4(), matrix = new THREE.Matrix4(), worldMatrix = new THREE.Matrix4();
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), upright = new THREE.Quaternion();

  // ShaderMaterial's explicit uniformsNeedUpdate also covers consecutive draws
  // of a shared material across nested Water reflection/refraction cameras.
  const arrowMaterial = new THREE.ShaderMaterial({
    uniforms: { privateScreenOnly: { value: 0 } }, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    vertexShader: "varying vec3 paperNormal; void main() { paperNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float privateScreenOnly; varying vec3 paperNormal; void main() { if (privateScreenOnly < 0.5) discard; float light = 0.32 + 0.60 * max(0.0, dot(normalize(paperNormal), normalize(vec3(0.4, 0.8, 1.0)))); gl_FragColor = vec4(vec3(light), 1.0);\n#include <colorspace_fragment>\n}",
  });
  const shadowMaterial = new THREE.ShaderMaterial({
    uniforms: { privateScreenOnly: { value: 0 } }, transparent: true, depthWrite: false, depthTest: true, toneMapped: false, fog: false, side: THREE.DoubleSide,
    vertexShader: "attribute float paperShadowAlpha; varying vec2 paperUv; varying float paperAlpha; void main() { paperUv = uv; paperAlpha = paperShadowAlpha; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float privateScreenOnly; varying vec2 paperUv; varying float paperAlpha; void main() { if (privateScreenOnly < 0.5) discard; float radius = length((paperUv - 0.5) * 2.0); float soft = exp(-radius * radius * 4.0) * (1.0 - smoothstep(0.55, 1.0, radius)); float alpha = paperAlpha * soft; if (alpha < 0.001) discard; gl_FragColor = vec4(0.015, 0.025, 0.035, alpha);\n#include <colorspace_fragment>\n}",
  });
  const screenOnly = (material: THREE.ShaderMaterial): THREE.Mesh["onBeforeRender"] => (renderer, _scene, renderCamera) => {
    material.uniforms.privateScreenOnly.value = renderer.getRenderTarget() === null && renderCamera === camera ? 1 : 0;
    material.uniformsNeedUpdate = true;
  };
  const arrow = new THREE.Group(); arrow.name = "Selected paper arrow"; arrow.visible = false; arrow.matrixAutoUpdate = false;
  const headGeometry = new THREE.ConeGeometry(.38, .72, 12); headGeometry.rotateZ(Math.PI); headGeometry.translate(0, .36, 0);
  const shaftGeometry = new THREE.CylinderGeometry(.105, .105, 1.08, 12); shaftGeometry.translate(0, 1.26, 0);
  for (const geometry of [headGeometry, shaftGeometry]) {
    const part = new THREE.Mesh(geometry, arrowMaterial); part.onBeforeRender = screenOnly(arrowMaterial); part.renderOrder = 10;
    part.raycast = () => {}; arrow.add(part);
  }
  accents.add(arrow);
  const createShadows = (count: number) => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.setAttribute("paperShadowAlpha", new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.InstancedMesh(geometry, shadowMaterial, count);
    mesh.name = "Paper sea contact shadows"; mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 8;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.onBeforeRender = screenOnly(shadowMaterial); mesh.raycast = () => {};
    return mesh;
  };
  let shadows = createShadows(capacity); accents.add(shadows);
  const ensureCapacity = (count: number) => {
    if (count <= capacity) return;
    while (capacity < count) capacity *= 2;
    const previous = shadows; shadows = createShadows(capacity);
    shadows.instanceMatrix.array.set(previous.instanceMatrix.array);
    (shadows.geometry.getAttribute("paperShadowAlpha").array as Float32Array).set(previous.geometry.getAttribute("paperShadowAlpha").array);
    accents.remove(previous); previous.geometry.dispose(); previous.dispose(); accents.add(shadows);
  };
  const bounded = (value: unknown, fallback = 1) => typeof value === "number" && Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : fallback;

  return {
    update(selected: THREE.Mesh | null, sheets: Iterable<Paper>, delta: number, time: number) {
      if (disposed) return;
      const step = Number.isFinite(delta) ? THREE.MathUtils.clamp(delta, 0, .1) : 0, elapsed = Number.isFinite(time) ? time : 0;
      accents.updateWorldMatrix(true, false); inverse.copy(accents.matrixWorld).invert();
      let count = 0;
      for (const sheet of sheets) {
        const opacity = bounded(sheet.material.opacity) * bounded(sheet.userData.privateFlight);
        if (!sheet.visible || opacity <= .001) continue;
        sheet.updateWorldMatrix(true, false); sheet.getWorldPosition(point); sheet.getWorldScale(worldScale);
        if (point.y < .1) continue;
        if (!sheet.geometry.boundingBox) sheet.geometry.computeBoundingBox();
        const bounds = sheet.geometry.boundingBox;
        if (!bounds) continue;
        const width = Math.abs((bounds.max.x - bounds.min.x) * worldScale.x), height = Math.abs((bounds.max.y - bounds.min.y) * worldScale.y);
        if (width < .01 || height < .01) continue;
        ensureCapacity(count + 1);
        const altitude = Math.max(0, point.y - .1);
        scale.set(Math.max(1, width * .92 + altitude * .055), Math.max(1, height * .32 + altitude * .035), 1);
        point.y = .12; worldMatrix.compose(point, flat, scale); matrix.multiplyMatrices(inverse, worldMatrix); shadows.setMatrixAt(count, matrix);
        (shadows.geometry.getAttribute("paperShadowAlpha") as THREE.InstancedBufferAttribute).setX(count, .22 * opacity * Math.exp(-altitude / 65));
        count++;
      }
      shadows.count = count; shadows.visible = count > 0;
      if (count) { shadows.instanceMatrix.needsUpdate = true; shadows.geometry.getAttribute("paperShadowAlpha").needsUpdate = true; }

      const shown = Boolean(selected?.visible);
      presence = THREE.MathUtils.damp(presence, shown ? 1 : 0, 10, step);
      if (shown && selected) {
        selected.updateWorldMatrix(true, false); selected.getWorldPosition(point); camera.getWorldPosition(cameraPosition);
        const perspective = camera as THREE.PerspectiveCamera, orthographic = camera as THREE.OrthographicCamera;
        const size = perspective.isPerspectiveCamera
          ? point.distanceTo(cameraPosition) * Math.tan(THREE.MathUtils.degToRad(perspective.getEffectiveFOV()) / 2) * .028
          : orthographic.isOrthographicCamera ? (orthographic.top - orthographic.bottom) / orthographic.zoom * .014 : 1;
        arrowSize = THREE.MathUtils.damp(arrowSize, THREE.MathUtils.clamp(size, .35, 4), 9, step);
        if (!selected.geometry.boundingBox) selected.geometry.computeBoundingBox();
        target.set(0, selected.geometry.boundingBox?.max.y ?? .5, 0).applyMatrix4(selected.matrixWorld);
        target.y += arrowSize * (.4 + Math.sin(elapsed * 1.7) * .12);
        if (!positioned || presence < .005) { arrowPosition.copy(target); positioned = true; }
        else arrowPosition.lerp(target, 1 - Math.exp(-9 * step));
      }
      arrow.visible = positioned && presence > .005;
      if (arrow.visible) {
        scale.setScalar(arrowSize * presence); worldMatrix.compose(arrowPosition, upright, scale); arrow.matrix.multiplyMatrices(inverse, worldMatrix); arrow.matrixWorldNeedsUpdate = true;
      } else if (!shown) positioned = false;
    },
    dispose() {
      if (disposed) return; disposed = true;
      group.remove(accents); accents.clear(); arrow.clear();
      headGeometry.dispose(); shaftGeometry.dispose(); shadows.geometry.dispose(); shadows.dispose(); arrowMaterial.dispose(); shadowMaterial.dispose();
    },
  };
}
