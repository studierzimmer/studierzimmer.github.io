import { Vector3, Vector4, type Object3D, type ShaderMaterial } from "three";

// Retained uniforms/mesh transforms only: no extra passes or underwater fog changes.
const waterBounds = new WeakMap<Object3D, { position: Vector3; scale: Vector3 }>();
/** Keep the PRIVATE sea's physical square outside every visible camera ray.
 * Do not fade water to transparent: that exposes the opaque seabed behind it,
 * and can turn the near sea into a hole when looking down close to the edge. */
export function updateArchiveWaterBounds(water: Object3D, active: boolean, player: { x: number; z: number } | undefined, camera: { position: { x: number; z: number }; far: number }, planeSize: number) {
  const saved = waterBounds.get(water);
  if (!active || !player || !Number.isFinite(player.x) || !Number.isFinite(player.z) || !Number.isFinite(camera.position.x) || !Number.isFinite(camera.position.z) || !Number.isFinite(camera.far) || camera.far <= 0 || !Number.isFinite(planeSize) || planeSize <= 0) {
    if (saved) { water.position.copy(saved.position); water.scale.copy(saved.scale); waterBounds.delete(water); }
    return;
  }
  const original = saved ?? { position: water.position.clone(), scale: water.scale.clone() };
  if (!saved) waterBounds.set(water, original);
  const offset = Math.hypot(camera.position.x - player.x, camera.position.z - player.z);
  const halfExtent = planeSize * .5 * Math.min(Math.abs(original.scale.x), Math.abs(original.scale.y));
  const factor = Math.max(2, (camera.far + offset + 1024) * 1.02 / Math.max(1, halfExtent));
  water.position.x = player.x; water.position.z = player.z;
  water.scale.set(original.scale.x * factor, original.scale.y * factor, original.scale.z);
}

export function attachArchiveMist(material: ShaderMaterial, surface: "water" | "sky") {
  if (material.uniforms.archiveMist) return;
  if (surface === "water") {
    // Same four scrolling normals as Water. Keep the high-frequency UVs
    // close to zero even with a long-running clock or distant world origin.
    // Otherwise adjacent fragments can sample the very same texel in blocks.
    material.uniforms.archiveChop = { value: new Vector4() };
    material.uniforms.archiveSwell = { value: new Vector4() };
    material.fragmentShader = `uniform vec4 archiveChop;
      uniform vec4 archiveSwell;
      ` + material.fragmentShader.replace("vec4 noise = getNoise( worldPosition.xz * size );", `
      vec4 noise;
      if (archiveMist.z > 0.) {
        highp vec2 localUV = (worldPosition.xz - archiveMist.xy) * size;
        noise = (texture2D(normalSampler, localUV / 103. + archiveChop.xy)
               + texture2D(normalSampler, localUV / 107. + archiveChop.zw)
               + texture2D(normalSampler, localUV / vec2(8907., 9803.) + archiveSwell.xy)
               + texture2D(normalSampler, localUV / vec2(1091., 1027.) + archiveSwell.zw)) * .5 - 1.;
      } else {
        noise = getNoise(worldPosition.xz * size);
      }
    `);
  }
  const output = "#include <tonemapping_fragment>";
  const haze = surface === "water" ? /* glsl */ `
    float radius = length(worldPosition.xz - archiveMist.xy);
    float veil = smoothstep(68., 260., radius);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mistColor, veil * archiveMist.z);
    gl_FragColor.a = mix(gl_FragColor.a, 1., veil * archiveMist.z);
  ` : /* glsl */ `
    float elevation = abs(normalize(vWorldPosition - cameraPosition).y);
    float clearSky = smoothstep(0., .64, elevation);
    vec3 skyTint = mix(mistColor, vec3(.38, .56, .82), clearSky);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, skyTint, (1. - .68 * clearSky) * archiveMist.z);
  `;
  material.uniforms.archiveMist = { value: new Vector3() };
  material.fragmentShader = "uniform vec3 archiveMist;\n" + material.fragmentShader.replace(output, `${output}
    if (archiveMist.z > 0.) {
      vec3 mistColor = vec3(.675, .764, .87);
      ${haze}
    }
  `);
  material.needsUpdate = true;
}

export function updateArchiveMist(material: ShaderMaterial, active: boolean, player: { x: number; z: number } | undefined, cameraY: number) {
  const center = material.uniforms.archiveMist?.value as Vector3 | undefined;
  if (!center) return;
  const strength = active && player ? Math.max(0, Math.min(1, cameraY / 5)) : 0;
  center.set(player?.x ?? 0, player?.z ?? 0, strength);
  if (strength && material.uniforms.archiveChop) {
    const time = material.uniforms.time.value, size = material.uniforms.size.value;
    const x = center.x * size, z = center.y * size;
    material.uniforms.archiveChop.value.set((x / 103 + time / 17) % 1, (z / 103 + time / 29) % 1,
      (x / 107 + time / 19) % 1, (z / 107 - time / 31) % 1);
    material.uniforms.archiveSwell.value.set((x / 8907 + time / 101) % 1, (z / 9803 + time / 97) % 1,
      (x / 1091 - time / 109) % 1, (z / 1027 + time / 113) % 1);
  }
}
