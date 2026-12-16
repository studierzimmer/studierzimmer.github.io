import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useDragControls } from "framer-motion";
import ArtworkImageCarousel from "@/components/artworks/ArtworkImageCarousel";
import DecodedImage from "@/components/artworks/DecodedImage";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import { resolveLabMedia } from "@/services/privateLabMediaRepository";
import { PRIVATE_LOCAL_DRAFTS } from "@/lib/privatePortfolioLab";
import type { PortfolioProject } from "@/services/privatePortfolioRepository";
import { usePrivateLabDraft } from "./usePrivateLabMedia";
import "./private-lab-media.css";
const PrivateLabModel = lazy(() => import("./PrivateLabModel"));
interface Props { project: PortfolioProject; sectionId: string; urls: Record<string, string>; width: number; height: number; viewportWidth: number; open: boolean; active: boolean; reducedMotion: boolean; onFirstDimensions?: (width: number, height: number) => void; onTogglePreview?: () => void; copyVisible?: boolean }
export function PrivateLabProjectMedia({ project, sectionId, urls, width, height, viewportWidth, open, active, reducedMotion, onFirstDimensions, onTogglePreview, copyVisible = true }: Props) {
  const draft = usePrivateLabDraft(project, sectionId), [localUrls, setLocalUrls] = useState<Record<string, string>>({}), [current, setCurrent] = useState(0), [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const imagePaths = useRef<string[]>([]);
  const suppressClick = useRef(0);
  const changedImage = useCallback((index: number) => { setCurrent(index); setSelectedPath(imagePaths.current[index] ?? null); }, []);
  const dragControls = useDragControls();
  const [visible, setVisible] = useState(() => !document.hidden), video = useRef<HTMLVideoElement>(null);
  const paths = JSON.stringify(draft.items.map(item => item.path)), imagesOnly = draft.items.every(item => item.kind === "image");
  useEffect(() => { const changed = () => setVisible(!document.hidden); document.addEventListener("visibilitychange", changed); return () => document.removeEventListener("visibilitychange", changed); }, []);
  useEffect(() => {
    const controller = new AbortController(), releases: Array<() => void> = []; let live = true;
    setLocalUrls({}); setError("");
    if (!PRIVATE_LOCAL_DRAFTS || !draft.allowed || !active || !open) return;
    const wanted = draft.items.filter((item, index) => item.path.startsWith("lab-media/") && (imagesOnly || index === current));
    void (async () => {
      const next: Record<string, string> = {};
      for (let index = 0; index < wanted.length; index += 2) await Promise.all(wanted.slice(index, index + 2).map(async item => {
        const media = await resolveLabMedia(item.path, draft.admin, controller.signal);
        if (!live) { media.release(); return; } releases.push(media.release); next[item.path] = media.url;
      }));
      if (live) setLocalUrls(next);
    })().catch(() => { if (live && !controller.signal.aborted) { setError("This local attachment is unavailable."); live = false; controller.abort(); releases.forEach(release => release()); } });
    return () => { live = false; controller.abort(); releases.forEach(release => release()); };
    // Blob URLs belong to this visible detail only, never the public asset cache.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths, draft.allowed, draft.admin, active, open, imagesOnly, imagesOnly ? 0 : current, retry]);
  useEffect(() => { setCurrent(0); setSelectedPath(null); }, [project.id, sectionId]);
  useEffect(() => { if (!open || !active) suppressClick.current = 0; }, [open, active]);
  useEffect(() => { const node = video.current; if (!active || !open || !visible) node?.pause(); return () => { if (node) { node.pause(); node.removeAttribute("src"); node.load(); } }; }, [active, open, visible, current]);
  const source = (path: string) => path.startsWith("lab-media/") ? localUrls[path] : urls[path];
  const imageItems = draft.items.filter(item => source(item.path));
  const imageSignature = JSON.stringify(imageItems.map(item => source(item.path))), pathSignature = JSON.stringify(imageItems.map(item => item.path));
  const images = useMemo(() => JSON.parse(imageSignature) as string[], [imageSignature]);
  const keys = useMemo(() => JSON.parse(pathSignature) as string[], [pathSignature]);
  imagePaths.current = keys;
  if (!draft.allowed) return null;
  const first = draft.items[0], selectedImage = imageItems.find(item => item.path === selectedPath) ?? imageItems[Math.max(0, Math.min(current, imageItems.length - 1))];
  const caption = (imagesOnly ? selectedImage : draft.items[current])?.caption || project.description || "";
  const toggleImage = () => { if (Date.now() >= suppressClick.current) onTogglePreview?.(); };
  const cover = first && source(first.path) ? <DecodedImage src={source(first.path)} alt={project.title} loading="eager" decoding="async" style={{ width, height, objectFit: "contain" }} onClick={imagesOnly ? undefined : toggleImage} onLoad={event => onFirstDimensions?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} /> : <QuietLoadingIndicator label="Image"/>;
  return <section className={`private-lab-project-media${imagesOnly ? "" : " is-mixed"}`} style={{ width, height }} onClickCapture={event => { if (Date.now() < suppressClick.current) { event.preventDefault(); event.stopPropagation(); } }}>
    {imagesOnly ? <ArtworkImageCarousel images={images} imageKeys={keys} title={project.title} width={width} height={height} viewportWidth={viewportWidth} open={open} active={active} reducedMotion={reducedMotion} onIndexChange={changedImage} onImageClick={onTogglePreview}>{cover}</ArtworkImageCarousel> : <div className="private-lab-media-window" style={{ width, height }}>
      <motion.div className="private-lab-media-deck" animate={{ x: -current * width }} transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 190, damping: 24 }} drag={open && active ? "x" : false} dragMomentum={false} dragListener={false} dragControls={dragControls} onPointerDown={event => { if (open && active && !(event.target as Element).closest("video,canvas,button,input,textarea,a")) dragControls.start(event); }} dragConstraints={{ left: -(draft.items.length - 1) * width, right: 0 }} dragElastic={.15} onDragStart={() => { suppressClick.current = Number.POSITIVE_INFINITY; }} onPointerCancel={() => { suppressClick.current = Date.now() + 250; }} onDragEnd={(_, info) => { suppressClick.current = Date.now() + 250; const target = Math.round(current - (info.offset.x + info.velocity.x * .12) / width); setCurrent(Math.max(0, Math.min(draft.items.length - 1, target))); }}>
        {draft.items.map((item, index) => <div key={item.path} className="private-lab-media-slot" aria-hidden={index !== current} style={{ width, height, pointerEvents: index === current ? "auto" : "none" }}>
          {item.kind === "image" ? index === 0 ? cover : source(item.path) && Math.abs(index - current) <= 1 ? <DecodedImage src={source(item.path)} alt={`${project.title} · ${index + 1}`} decoding="async" style={{ width, height, objectFit: "contain" }} onClick={toggleImage} /> : null : source(item.path) && index === current && open && active && visible ? item.kind === "video" ? <video key={item.path} ref={video} src={source(item.path)} controls playsInline preload="metadata" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} /> : <div className="private-lab-model" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}><Suspense fallback={<QuietLoadingIndicator label="3D model"/>}><PrivateLabModel url={source(item.path)} active={visible && active && open && !reducedMotion} /></Suspense></div> : <QuietLoadingIndicator label="Media"/>}
        </div>)}
      </motion.div>
    </div>}
    {!imagesOnly && open && <nav className="private-lab-media-controls" aria-label="Project media" onClick={event => event.stopPropagation()}><button type="button" disabled={current === 0} onClick={() => setCurrent(index => index - 1)}>previous</button><span>{current + 1} / {draft.items.length}</span><button type="button" disabled={current >= draft.items.length - 1} onClick={() => setCurrent(index => index + 1)}>next</button></nav>}
    <motion.div className="private-lab-media-copy" aria-hidden={!open || !copyVisible} initial={false} animate={{ scale: open && copyVisible ? 1 : 0 }} transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 190, damping: 24 }} style={{ pointerEvents: open && copyVisible ? "auto" : "none" }}>
      <h2 className="private-lab-media-title">{project.title}</h2>
      {caption && <p className="private-lab-media-caption">{caption}</p>}
    </motion.div>{error && <div role="alert">{error}<button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
  </section>;
}
