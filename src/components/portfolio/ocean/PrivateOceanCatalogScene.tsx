import { useCallback, useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";
import { getPortfolioSessionEpoch, isPortfolioUnlocked, PORTFOLIO_CHANGE, resolvePortfolioMedia } from "@/services/privatePortfolioRepository";
import { createArchiveDeck, createPrivateCatalogRegion, createPrivateCatalogResourcePool, privateCatalogEntrance, privateCatalogOpacity, privateCatalogPreviewSize, PRIVATE_CATALOG_MIST_FAR, type PrivateCatalogPlacement, type PrivateCatalogResource } from "./privateCatalog";
import { getPrivateOceanCatalog, subscribePrivateOceanCatalog, usePrivateOceanCatalog, type PrivateOceanCatalogConfig } from "./privateOceanCatalogStore";
import { createPaperAccents } from "./privateOceanPaperAccents";

type TextureAsset = { texture: THREE.Texture; aspect: number };
type CardMesh = THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
const PAPER_THICKNESS_RATIO = .15 / 297; // .15 mm paper at A4 long-edge scale
const MAX_SHEETS = 24;
type CatalogRuntime = {
  identity: string; epoch: number; group: THREE.Group; geometry: THREE.BoxGeometry;
  accents: ReturnType<typeof createPaperAccents>; decoration: THREE.Group;
  at: ReturnType<typeof createArchiveDeck>; regionCenter: THREE.Vector3; previousPlayer: THREE.Vector3;
  candidates: { card: PrivateCatalogPlacement; distance: number }[]; boundary: number;
  anchor: { x: number; y: number; z: number; heading: number };
  byKey: Map<string, PrivateCatalogPlacement>; wanted: PrivateCatalogPlacement[]; meshes: Map<string, CardMesh>;
  pool: ReturnType<typeof createPrivateCatalogResourcePool<TextureAsset>>;
  nearKey: string | null; nearChange: PrivateOceanCatalogConfig["onNearChange"]; warmPaths: string[];
};
const identityOf = (config: PrivateOceanCatalogConfig | null) => config ? JSON.stringify([config.epoch, config.seed, config.entries.map(entry => [entry.key, entry.coverPath])]) : "";
const authorized = (config: PrivateOceanCatalogConfig | null) => Boolean(PRIVATE_PORTFOLIO_LAB && config && isPortfolioUnlocked() && getPortfolioSessionEpoch() === config.epoch);
const entranceOf = (config: PrivateOceanCatalogConfig, camera: THREE.Camera) => {
  if (!config.entrance) return 1;
  try { const progress = config.entrance(); return Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) * (camera.userData.archiveZoom ?? 1) : 0; }
  catch { return 0; }
};
const visibleWorld = () => {
  const host = document.getElementById("global-sky-ocean-bg");
  return !document.hidden && host?.getAttribute("data-render-active") === "1" && host.style.display !== "none" && host.style.visibility !== "hidden" && !host.hasAttribute("data-ocean-preparing");
};

/** Private images are NEVER drawn into Ocean's reflection/refraction targets.
 * This avoids a retained water texture displaying private pixels after lock. */
function createPrivateCardMaterial(texture: THREE.Texture, mainCamera: THREE.Camera) {
  const material = new THREE.MeshBasicMaterial({ map: texture, color: "#ffffff", toneMapped: false, fog: false, side: THREE.FrontSide, transparent: true, opacity: 1, depthWrite: false });
  const permitted = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.privateScreenOnly = permitted;
    // The box has independent UVs per face. Only +Z carries the print;
    // edges, back and transparent pixels of a PNG remain white paper.
    shader.fragmentShader = "uniform float privateScreenOnly;\n" + shader.fragmentShader
      .replace("void main() {", "void main() { if (privateScreenOnly < 0.5) discard;")
      .replace("#include <map_fragment>", `
        if (vMapUv.x >= 0.0) {
          vec4 ink = texture2D(map, vMapUv);
          diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);
        }
      `);
  };
  material.customProgramCacheKey = () => "private-portfolio-local-paper-v2";
  const beforeRender = (renderer: THREE.WebGLRenderer, _scene: THREE.Scene, renderCamera: THREE.Camera) => {
    permitted.value = renderer.getRenderTarget() === null && renderCamera === mainCamera ? 1 : 0;
  };
  return { material, beforeRender };
}
function erasePrivateFrame(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  if (gl.getContext().isContextLost()) return;
  const previous = gl.getRenderTarget();
  try { gl.setRenderTarget(null); gl.clear(true, true, true); gl.render(scene, camera); }
  finally { gl.setRenderTarget(previous); }
}
async function loadPrivateTexture(path: string, signal: AbortSignal, stillAllowed: () => boolean, publishedUrl?: string): Promise<PrivateCatalogResource<TextureAsset>> {
  if (signal.aborted || !stillAllowed()) throw new Error("Accesso annullato");
  const assets = publishedUrl ? null : await resolvePortfolioMedia([path], false, signal);
  let texture: THREE.Texture | null = null, image: HTMLImageElement | null = null, canvas: HTMLCanvasElement | null = null, released = false, sourceReleased = false;
  const releaseSource = () => {
    if (image) { image.onload = null; image.onerror = null; image.src = ""; image = null; }
    if (!sourceReleased) { sourceReleased = true; assets?.release(); }
  };
  const release = () => {
    if (released) return; released = true;
    if (texture) { texture.dispose(); texture.image = null; }
    if (canvas) { canvas.width = 0; canvas.height = 0; canvas = null; }
    releaseSource(); signal.removeEventListener("abort", release);
  };
  signal.addEventListener("abort", release, { once: true });
  try {
    const url = publishedUrl || assets?.urls[path];
    if (signal.aborted || !stillAllowed() || !url || (!publishedUrl && !url.startsWith("blob:"))) throw new Error("Anteprima privata non disponibile");
    image = new Image(); image.decoding = "async";
    if (publishedUrl) image.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      const cancel = () => reject(new Error("Accesso annullato"));
      signal.addEventListener("abort", cancel, { once: true });
      image!.onload = () => { signal.removeEventListener("abort", cancel); resolve(); };
      image!.onerror = () => { signal.removeEventListener("abort", cancel); reject(new Error("Immagine non disponibile")); };
      image!.src = url;
    });
    if (released || signal.aborted || !stillAllowed() || !image.naturalWidth || !image.naturalHeight) throw new Error("Accesso annullato");
    const aspect = image.naturalWidth / image.naturalHeight, size = privateCatalogPreviewSize(image.naturalWidth, image.naturalHeight);
    canvas = document.createElement("canvas"); canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Private preview unavailable");
    context.imageSmoothingEnabled = true; context.imageSmoothingQuality = "high"; context.drawImage(image, 0, 0, size.width, size.height);
    if (signal.aborted || !stillAllowed()) throw new Error("Accesso annullato");
    // At most 24 × 416px RGBA (~16 MiB), without retaining full-size originals.
    texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
    releaseSource();
    return { value: { texture, aspect }, release };
  } catch (error) { release(); throw error; }
}

/** Shares the existing ocean canvas; no sheets before an authorized entry. */
export default function PrivateOceanCatalogScene({ playerRef }: { playerRef: { current: THREE.Group | null } }) {
  const { scene, camera, gl, invalidate } = useThree();
  const config = usePrivateOceanCatalog(), identity = identityOf(config);
  const runtime = useRef<CatalogRuntime | null>(null), cleanupFrame = useRef<number | null>(null);
  const scratch = useRef({ player: new THREE.Vector3(), point: new THREE.Vector3(), start: new THREE.Vector3(), target: new THREE.Vector3(), cameraPosition: new THREE.Vector3(), forward: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(), matrix: new THREE.Matrix4(), frustum: new THREE.Frustum(), sphere: new THREE.Sphere(), ray: new THREE.Raycaster(), center: new THREE.Vector2(0, 0) });
  const conceal = useCallback(() => {
    const current = runtime.current;
    if (!current) return;
    runtime.current = null;
    current.group.visible = false; scene.remove(current.group);
    current.accents.dispose(); scene.remove(current.decoration);
    current.meshes.forEach(mesh => { mesh.material.map = null; mesh.material.dispose(); });
    current.meshes.clear(); current.group.clear(); current.pool.dispose(); current.geometry.dispose();
    if (current.nearKey !== null) current.nearChange(null);
    // Hide/remove private geometry synchronously, not after React's commit or
    // the next R3F frame. A second clean frame refreshes ordinary water passes.
    try { erasePrivateFrame(gl, scene, camera); } catch { /* Context loss is handled by the world host. */ }
    if (cleanupFrame.current !== null) window.cancelAnimationFrame(cleanupFrame.current);
    cleanupFrame.current = window.requestAnimationFrame(() => {
      cleanupFrame.current = null;
      if (!runtime.current) { try { erasePrivateFrame(gl, scene, camera); } catch { /* Context loss. */ } }
    });
    invalidate();
  }, [scene, camera, gl, invalidate]);
  const createRuntime = useCallback((next: PrivateOceanCatalogConfig) => {
    const player = playerRef.current;
    if (!player || !authorized(next) || !visibleWorld()) return;
    if (cleanupFrame.current !== null) { window.cancelAnimationFrame(cleanupFrame.current); cleanupFrame.current = null; }
    const position = player.getWorldPosition(new THREE.Vector3());
    const group = new THREE.Group(); group.name = "Private Portfolio — local catalog"; group.visible = false;
    // The sea is transparent with depthWrite off. It must not be composited
    // over the sheets when the camera is angled down towards the surface.
    group.renderOrder = 8;
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(player.getWorldQuaternion(new THREE.Quaternion()));
    const anchor = { ...position, heading: Math.atan2(forward.x, forward.z) };
    const at = createArchiveDeck(next.entries, next.seed);
    const ownerIdentity = identityOf(next), geometry = new THREE.BoxGeometry(1, 1, 1);
    const uv = geometry.getAttribute("uv"), normals = geometry.getAttribute("normal");
    for (let i = 0; i < uv.count; i++) if (normals.getZ(i) < .99) uv.setXY(i, -1, -1);
    geometry.clearGroups(); // One draw per paper, not six.
    const published = new Map<string, string>();
    for (const entry of next.entries) {
      const page = entry.publicBook?.pages[entry.pageIndex ?? 0];
      if (page && entry.publicBook?.book.is_published && entry.coverPath === "published:" + page.storage_path) published.set(entry.coverPath, page.public_url);
    }
    const pool = createPrivateCatalogResourcePool<TextureAsset>({ limit: MAX_SHEETS, concurrency: 2, published,
      load: (path, signal) => loadPrivateTexture(path, signal, () => authorized(getPrivateOceanCatalog()) && runtime.current?.identity === ownerIdentity && visibleWorld(), published.get(path)),
      onChange: () => invalidate(),
    });
    const decoration = new THREE.Group(), accents = createPaperAccents(decoration, camera);
    runtime.current = { identity: ownerIdentity, epoch: next.epoch, group, geometry, anchor, at, decoration, accents, regionCenter: position.clone(), previousPlayer: position.clone(), candidates: [], boundary: PRIVATE_CATALOG_MIST_FAR, byKey: new Map(), wanted: [], pool, meshes: new Map(), nearKey: null, nearChange: next.onNearChange, warmPaths: [] };
    scene.add(group, decoration);
  }, [scene, camera, playerRef, invalidate]);
  useLayoutEffect(() => {
    const privacy = () => {
      const next = getPrivateOceanCatalog(), owner = runtime.current;
      if (owner && (!authorized(next) || identityOf(next) !== owner.identity || document.hidden)) conceal();
    };
    const unsubscribe = subscribePrivateOceanCatalog(privacy);
    window.addEventListener(PORTFOLIO_CHANGE, privacy); document.addEventListener("visibilitychange", privacy);
    return () => {
      unsubscribe(); window.removeEventListener(PORTFOLIO_CHANGE, privacy); document.removeEventListener("visibilitychange", privacy);
      conceal(); if (cleanupFrame.current !== null) window.cancelAnimationFrame(cleanupFrame.current); cleanupFrame.current = null;
    };
  }, [conceal]);
  useLayoutEffect(() => {
    if (runtime.current && runtime.current.identity !== identity) conceal();
    const next = getPrivateOceanCatalog();
    if (!runtime.current && authorized(next)) createRuntime(next!);
  }, [identity, createRuntime, conceal]);
  const choose = useCallback(() => {
    const next = getPrivateOceanCatalog(), owner = runtime.current, player = playerRef.current;
    if (!owner || !player || !authorized(next) || next!.paused || entranceOf(next!, camera) < 1 || !visibleWorld() || document.getElementById("global-sky-ocean-bg")?.getAttribute("data-explore") !== "1") return null;
    const vectors = scratch.current; player.getWorldPosition(vectors.player);
    camera.updateMatrixWorld(); owner.group.updateMatrixWorld(true);
    camera.getWorldPosition(vectors.cameraPosition); camera.getWorldDirection(vectors.forward);
    vectors.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); vectors.frustum.setFromProjectionMatrix(vectors.matrix);
    const eligible = [...owner.meshes.values()].filter(mesh => {
      if (!owner.group.visible || mesh.parent !== owner.group || !mesh.visible || !mesh.material.map || mesh.material.opacity < .025) return false;
      mesh.getWorldPosition(vectors.sphere.center); vectors.sphere.radius = Math.hypot(mesh.scale.x, mesh.scale.y) * .5;
      return vectors.point.subVectors(vectors.sphere.center, vectors.cameraPosition).dot(vectors.forward) > 0 && vectors.sphere.center.distanceTo(vectors.player) <= 80 && vectors.frustum.intersectsSphere(vectors.sphere);
    });
    vectors.ray.setFromCamera(vectors.center, camera);
    const centered = vectors.ray.intersectObjects(eligible, false)[0];
    let selected = centered?.object as CardMesh | undefined, best = Infinity;
    if (!selected) for (const mesh of eligible) {
      // Use the stable slot rather than the oscillating sheet: idle waves
      // must not keep switching the Enter button between equally near items.
      const card = owner.byKey.get(mesh.userData.privateCatalogInstanceKey);
      if (!card) continue;
      vectors.point.copy(card.position);
      const distance = vectors.point.distanceTo(vectors.player);
      const depth = vectors.point.sub(vectors.cameraPosition).dot(vectors.forward);
      const inFront = depth >= vectors.cameraPosition.distanceTo(vectors.player);
      const score = distance + (inFront ? 0 : 40) - (card.entry.kind === "notebook" ? 4 : 0) - (card.entry.key === owner.nearKey ? 3 : 0);
      if (score < best) { best = score; selected = mesh; }
    }
    const entry = selected && owner.byKey.get(selected.userData.privateCatalogInstanceKey)?.entry;
    return entry && selected ? { mesh: selected, entry } : null;
  }, [playerRef, camera]);
  useLayoutEffect(() => {
    const enter = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target as Element | null)?.closest?.("input,textarea,select,button,a,[contenteditable=true],[role=textbox],[role=button],[data-ocean-control]")) return;
      const entry = choose()?.entry, next = getPrivateOceanCatalog();
      if (entry && next) { event.preventDefault(); next.onOpen(entry); }
    };
    window.addEventListener("keydown", enter);
    return () => window.removeEventListener("keydown", enter);
  }, [choose]);
  useFrame(({ clock }, delta) => {
    const next = getPrivateOceanCatalog();
    if (!authorized(next) || !visibleWorld()) { conceal(); return; }
    if (!runtime.current) createRuntime(next!);
    const owner = runtime.current, player = playerRef.current;
    if (!owner || !player) return;
    owner.group.visible = true; player.getWorldPosition(scratch.current.player);
    const time = clock.elapsedTime, entrance = entranceOf(next!, camera), vectors = scratch.current;
    camera.getWorldPosition(vectors.cameraPosition); camera.getWorldDirection(vectors.forward);
    vectors.right.set(1, 0, 0).applyQuaternion(camera.quaternion); vectors.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const place = (card: PrivateCatalogPlacement, mesh: CardMesh, rank: number) => {
      const progress = privateCatalogEntrance(entrance, card.phase), scale = .12 + .88 * progress;
      const layer = rank - (owner.wanted.length - 1) / 2;
      vectors.start.copy(vectors.cameraPosition).addScaledVector(vectors.forward, 32 + layer * .05)
        .addScaledVector(vectors.right, layer * .032).addScaledVector(vectors.up, layer * .022);
      vectors.target.set(card.position.x, card.position.y + Math.sin(time * card.frequency + card.phase) * card.amplitude, card.position.z);
      if (progress === 1) mesh.position.copy(vectors.target); else mesh.position.lerpVectors(vectors.start, vectors.target, progress);
      mesh.quaternion.copy(camera.quaternion);
      if (progress < 1) {
        mesh.rotateZ(layer * .006 * (1 - progress));
        mesh.rotateY(card.side * Math.sin(progress * Math.PI) * .32);
      }
      mesh.userData.privateFlight = progress;
      // Do not leave a second copy directly behind the enlarged work.
      const factor = THREE.MathUtils.damp(mesh.userData.privateSize ?? 1, next!.detailKey === card.entry.key ? 0 : 1, 13, Math.min(delta, .1));
      mesh.userData.privateSize = factor;
      const aspect = Number(mesh.userData.privateAspect);
      const height = Math.min(card.height, 32 / aspect) * scale * factor;
      mesh.scale.set(height * aspect, height, Math.max(height, height * aspect) * PAPER_THICKNESS_RATIO);
      const reveal = Math.min(1, (mesh.userData.privateReveal ?? 0) + Math.max(Math.min(delta, .1) / .42, Math.min(.45, travelled / 64)));
      mesh.userData.privateReveal = reveal;
      const opacity = privateCatalogOpacity(owner.candidates[rank].distance, owner.boundary);
      // Cards passed by the avatar must not become giant walls in the
      // chase camera. The distant mist itself stays centered on the actor.
      const depth = vectors.point.subVectors(mesh.position, vectors.cameraPosition).dot(vectors.forward);
      const clearance = THREE.MathUtils.smoothstep(depth, 12 * progress, 38 * progress + .001);
      mesh.material.opacity = THREE.MathUtils.lerp(1, opacity, progress) * clearance * THREE.MathUtils.smoothstep(reveal, 0, 1);
    };
    const travelled = owner.previousPlayer.distanceTo(vectors.player);
    owner.previousPlayer.copy(vectors.player);
    // Keep the stack and its layer order stable throughout both flights.
    if (!owner.wanted.length || entrance === 1) {
      if (!owner.candidates.length || owner.regionCenter.distanceToSquared(vectors.player) >= 24 * 24) {
        owner.regionCenter.copy(vectors.player);
        owner.candidates = createPrivateCatalogRegion(next!.entries, next!.seed, owner.anchor, vectors.player, owner.at)
          .map(card => ({ card, distance: 0 }));
      }
      camera.updateMatrixWorld();
      vectors.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      vectors.frustum.setFromProjectionMatrix(vectors.matrix);
      // The signed distance to the viewport changes continuously while turning.
      // Warm the outer band before it becomes visible, even on narrow screens.
      for (const item of owner.candidates) {
        const p = item.card.position;
        vectors.point.set(p.x, p.y, p.z);
        let edge = Infinity;
        for (const plane of vectors.frustum.planes) edge = Math.min(edge, plane.distanceToPoint(vectors.point));
        item.distance = Math.max(Math.hypot(p.x - vectors.player.x, p.z - vectors.player.z), PRIVATE_CATALOG_MIST_FAR - (edge + 18) * 3.2);
      }
      owner.candidates.sort((a, b) => a.distance - b.distance);
      owner.boundary = Math.min(PRIVATE_CATALOG_MIST_FAR, owner.candidates[MAX_SHEETS]?.distance ?? Infinity);
      const count = Math.min(owner.candidates.length, MAX_SHEETS);
      let changed = owner.wanted.length !== count;
      for (let i = 0; i < count; i++) {
        const card = owner.candidates[i].card;
        if (!owner.byKey.has(card.instanceKey)) changed = true;
        owner.wanted[i] = card;
      }
      owner.wanted.length = count;
      if (changed) {
        owner.byKey = new Map(owner.wanted.map(card => [card.instanceKey, card]));
        for (const [key, mesh] of owner.meshes) if (!owner.byKey.has(key)) {
          owner.group.remove(mesh); mesh.material.map = null; mesh.material.dispose(); owner.meshes.delete(key);
        }
        owner.warmPaths = [...new Set([...owner.wanted.map(card => card.entry.coverPath), ...owner.warmPaths])].slice(0, MAX_SHEETS);
        owner.pool.setWanted(owner.warmPaths);
      }
    }
    for (let rank = 0; rank < owner.wanted.length; rank++) {
      const card = owner.wanted[rank], existing = owner.meshes.get(card.instanceKey);
      if (existing) { place(card, existing, rank); continue; }
      const asset = owner.pool.get(card.entry.coverPath); if (!asset) continue;
      const { material, beforeRender } = createPrivateCardMaterial(asset.texture, camera), mesh = new THREE.Mesh(owner.geometry, material);
      mesh.name = "Private catalog card"; mesh.userData.privateCatalogKey = card.entry.key; mesh.userData.privateCoverPath = card.entry.coverPath;
      mesh.userData.privateCatalogInstanceKey = card.instanceKey;
      mesh.userData.privateAspect = asset.aspect;
      mesh.onBeforeRender = beforeRender;
      place(card, mesh, rank);
      owner.meshes.set(card.instanceKey, mesh); owner.group.add(mesh);
    }
    const selection = choose(), entry = selection?.entry ?? null, key = entry?.key ?? null;
    owner.accents.update(selection?.mesh ?? null, owner.meshes.values(), delta, time);
    if (key !== owner.nearKey) { owner.nearKey = key; owner.nearChange = next!.onNearChange; next!.onNearChange(entry); }
  });
  return null;
}
