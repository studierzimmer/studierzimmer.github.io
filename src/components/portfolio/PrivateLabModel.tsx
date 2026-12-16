import { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { AnimationMixer, Box3, LoadingManager, Sphere, type Group, type Material, type Texture, type Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";

function disposeModel(scene: Group) {
  const textures = new Set<Texture>(), materials = new Set<Material>();
  scene.traverse(object => {
    const mesh = object as unknown as { geometry?: { dispose(): void }; material?: Material | Material[] };
    mesh.geometry?.dispose();
    for (const material of mesh.material ? Array.isArray(mesh.material) ? mesh.material : [mesh.material] : []) {
      materials.add(material);
      for (const value of Object.values(material)) if (value && typeof value === "object" && "isTexture" in value) textures.add(value as Texture);
    }
  });
  textures.forEach(texture => { texture.dispose(); if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close(); });
  materials.forEach(material => material.dispose());
}
function Model({ url, active, onError, onReady }: { url: string; active: boolean; onError: (message: string) => void; onReady: () => void }) {
  const [object, setObject] = useState<{ scene: Group; scale: number; position: Vector3 } | null>(null), { invalidate } = useThree();
  const [mixer, setMixer] = useState<AnimationMixer | null>(null);
  const animated = useRef(false);
  useEffect(() => {
    let live = true, loaded: Group | null = null, animation: AnimationMixer | null = null;
    const manager = new LoadingManager();
    manager.setURLModifier(request => {
      if (request === url || request.startsWith("blob:") || request.startsWith("data:")) return request;
      throw new Error("Risorse esterne al GLB non consentite.");
    });
    new GLTFLoader(manager).load(url, gltf => {
      if (!live) { disposeModel(gltf.scene); return; }
      loaded = gltf.scene;
      const sphere = new Box3().setFromObject(loaded, true).getBoundingSphere(new Sphere());
      const scale = Number.isFinite(sphere.radius) && sphere.radius > 0 ? 1.65 / sphere.radius : 1;
      animation = new AnimationMixer(loaded); gltf.animations.forEach(clip => animation!.clipAction(clip).play());
      animated.current = gltf.animations.length > 0;
      setMixer(animation); setObject({ scene: loaded, scale, position: sphere.center.multiplyScalar(-scale) }); invalidate(); onReady();
    }, undefined, () => { if (live) onError("This GLB could not be opened. Use a self-contained model with embedded textures."); });
    return () => { live = false; animated.current = false; animation?.stopAllAction(); if (loaded) { animation?.uncacheRoot(loaded); disposeModel(loaded); } };
  }, [url, invalidate, onError, onReady]);
  useFrame((_, delta) => { if (active && animated.current) { mixer?.update(Math.min(delta, .05)); invalidate(); } });
  return object ? <group scale={object.scale} position={object.position}><primitive object={object.scene} dispose={null} /></group> : null;
}
export default function PrivateLabModel({ url, active }: { url: string; active: boolean }) {
  const [error, setError] = useState(""), [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  return error ? <div role="alert">{error}<button type="button" onClick={() => { setError(""); setReady(false); }}>Retry</button></div> : <>{!ready && <div className="private-lab-model-loading"><QuietLoadingIndicator label="3D model"/></div>}<Canvas resize={{ offsetSize: true }} frameloop="demand" dpr={[1, 1.5]} camera={{ position: [0, 0, 5], fov: 40 }} gl={{ alpha: true, antialias: true }}>
    <ambientLight intensity={1.2} /><directionalLight position={[4, 5, 5]} intensity={2} />
    <Model url={url} active={active} onError={setError} onReady={onReady} /><OrbitControls enablePan={false} minDistance={2} maxDistance={12} />
  </Canvas></>;
}
