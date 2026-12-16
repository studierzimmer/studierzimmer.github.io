import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";
import { Pencil } from "lucide-react";
import { PrivateLabProjectMedia } from "./PrivateLabProjectMedia";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import { portfolioSpring } from "./PortfolioAccess";
import type { PortfolioProject } from "@/services/privatePortfolioRepository";

type Viewport = { w: number; h: number };
type Slot = { left: number; top: number; width: number; height: number };
/** Equal aspect ratios at both endpoints give FLIP one uniform image scale. */
function projectMediaFrame(ratio: number, slot: Slot, viewport: Viewport, expanded: boolean) {
  const aspect = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  const width = expanded ? Math.min(Math.max(80, viewport.w - 40), 1100, Math.max(80, Math.min(viewport.h * .56, viewport.h - 310)) * aspect) : Math.min(Math.max(1, slot.width), Math.max(1, slot.height) * aspect);
  const height = width / aspect;
  return expanded ? { width, height, left: (viewport.w - width) / 2 - slot.left, top: Math.max(112, (viewport.h - height) / 2 - Math.min(42, viewport.h * .05)) - slot.top } : { width, height, left: slot.width - width, top: slot.height - height };
}
interface TileProps {
  project: PortfolioProject; sectionId: string; index: number; urls: Record<string, string>; selected: boolean; detailOpen: boolean; hasDetail: boolean; active: boolean; blossoming: boolean; reduced: boolean;
  viewport: Viewport; onOpen: (project: PortfolioProject, button: HTMLButtonElement) => void; onReturned: () => void; onCentered?: (top: number) => void; onClose?: () => void; copyVisible?: boolean; loadError?: string; onRetry?: () => void;
}
interface GridProps {
  projects: PortfolioProject[]; sectionId: string; urls: Record<string, string>; active: boolean; offset: number; progress: MotionValue<number>; promoting: boolean; blossoming: boolean; reduced: boolean;
  onOpen: TileProps["onOpen"]; selectedId: string | null; detailOpen: boolean; viewport: Viewport; dialogRef: RefObject<HTMLDivElement>;
  onClose: () => void; onReturned: () => void; onEdit?: () => void; feedback: ReactNode; onRetry?: () => void; loadErrors?: Record<string, string>; onRetryProject?: (id: string) => void;
}

export function PrivateProjectTile({ project, sectionId, index, urls, selected, detailOpen, hasDetail, active, blossoming, reduced, viewport, onOpen, onReturned, onCentered, onClose, copyVisible, loadError, onRetry }: TileProps) {
  const article = useRef<HTMLElement>(null), slot = useRef<HTMLDivElement>(null), titleSlot = useRef<HTMLDivElement>(null);
  const measureRef = useRef<() => void>(() => {});
  const [ratio, setRatio] = useState(1), [decodedCover, setDecodedCover] = useState<string | null>(null), [bounds, setBounds] = useState({ left: 0, top: 0, width: 1, height: 1, titleLeft: 0, titleTop: 0, titleWidth: 1 });
  useLayoutEffect(() => {
    const node = slot.current, copy = titleSlot.current; if (!node || !copy) return;
    const measure = () => {
      const rect = node.getBoundingClientRect(), title = copy.getBoundingClientRect();
      const next = { left: rect.left, top: rect.top, width: node.offsetWidth || rect.width, height: node.offsetHeight || rect.height, titleLeft: title.left, titleTop: title.top, titleWidth: copy.offsetWidth || title.width };
      setBounds((previous) => Object.keys(next).every((key) => previous[key as keyof typeof previous] === next[key as keyof typeof next]) ? previous : next);
    };
    measureRef.current = measure; measure(); const observer = new ResizeObserver(measure); observer.observe(node); observer.observe(copy);
    window.addEventListener("resize", measure); return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [viewport.w, viewport.h, active]);
  useLayoutEffect(() => { if (article.current) article.current.inert = !active || (hasDetail && !selected); }, [active, hasDetail, selected]);
  const expanded = selected && detailOpen, frame = projectMediaFrame(ratio, bounds, viewport, expanded), away = hasDetail && !selected;
  const transition = reduced ? { duration: 0 } : portfolioSpring;
  const ready = project.images.length > 0 && project.images.every((path) => Boolean(urls[path]));
  const coverUrl = urls[project.images[0]], dimensionsReady = Boolean(coverUrl && decodedCover === coverUrl);
  const activate = (button: HTMLButtonElement) => { measureRef.current(); onOpen(project, button); };
  return <motion.article ref={article} className={`private-project-tile is-lab${selected ? " is-selected" : ""}`} initial={false} style={{ zIndex: selected ? 75 : 1 }} aria-hidden={away || !active} onAnimationComplete={() => { if (!away) measureRef.current(); }}
    animate={{ x: away ? (index % 4 < 2 ? -1 : 1) * (viewport.w + 100) : 0, y: away ? (index % 2 ? 1 : -1) * viewport.h * .3 : 0, scale: blossoming ? 1 : 0 }} transition={reduced ? transition : { ...transition, delay: away ? index * .018 : 0 }}>
    <div ref={slot} className="private-project-preview is-lab">
      <motion.div layout className="private-project-media" style={frame} transition={{ layout: selected ? transition : { duration: 0 } }} onLayoutAnimationComplete={() => { if (selected && detailOpen) onCentered?.(bounds.top + frame.top); else if (selected) onReturned(); }}>
        {ready && <PrivateLabProjectMedia project={project} sectionId={sectionId} urls={urls} open={expanded} active={active || selected} reducedMotion={reduced} width={frame.width} height={frame.height} viewportWidth={viewport.w} onTogglePreview={expanded ? onClose : undefined} copyVisible={copyVisible} onFirstDimensions={(width, height) => { if (width > 0 && height > 0) { setRatio(width / height); setDecodedCover(coverUrl); } }} />}
      </motion.div>
      {!ready && <div className="private-project-loading">{loadError ? <button type="button" aria-label="Retry loading this item" onClick={onRetry}>Retry</button> : <QuietLoadingIndicator label="Project images" />}</div>}
      <button type="button" className="private-project-open" style={frame} disabled={selected || !ready || !dimensionsReady} tabIndex={active && !hasDetail ? 0 : -1} aria-label={`Open ${project.title}`} onClick={(event) => activate(event.currentTarget)} />
    </div>
    <div ref={titleSlot} className="private-project-title-slot"><motion.div className="private-project-grid-copy" style={{ width: bounds.titleWidth }} animate={{ x: selected && hasDetail ? (index % 2 ? -1 : 1) * (viewport.w + 100) : 0 }} transition={transition}>
      <button type="button" className="private-project-title" tabIndex={active && !hasDetail ? 0 : -1} disabled={hasDetail || !ready || !dimensionsReady} onClick={(event) => activate(event.currentTarget)}>{project.title}</button>
    </motion.div></div>
  </motion.article>;
}

export default function PrivateGridLab({ projects, sectionId, urls, active, offset, progress, promoting, blossoming, reduced, onOpen, selectedId, detailOpen, viewport, dialogRef, onClose, onReturned, onEdit, feedback, onRetry, loadErrors = {}, onRetryProject }: GridProps) {
  const ref = useRef<HTMLDivElement>(null), x = useTransform(progress, (value) => `${(offset + value) * 100}%`), selected = projects.find((project) => project.id === selectedId);
  const [centeredTop, setCenteredTop] = useState<number | null>(null);
  useLayoutEffect(() => { if (!selected || !detailOpen) setCenteredTop(null); else if (reduced) setCenteredTop(112); }, [selectedId, detailOpen, reduced, selected]);
  useLayoutEffect(() => {
    const node = ref.current; if (node) node.inert = !active;
    const ownsDialog = active && Boolean(selected);
    if (ownsDialog) (dialogRef as { current: HTMLDivElement | null }).current = node;
    return () => { if (ownsDialog) (dialogRef as { current: HTMLDivElement | null }).current = null; };
  }, [active, selected, dialogRef]);
  return <motion.div ref={ref} className="private-grid-page is-lab" style={{ x: promoting ? `${offset * 100}%` : x, pointerEvents: active ? "auto" : "none", visibility: selectedId && !active ? "hidden" : "visible" }} aria-hidden={!active}
    role={selected ? "dialog" : undefined} aria-modal={selected ? true : undefined} aria-label={selected?.title} tabIndex={selected ? -1 : undefined}>
    {selected && <div className="private-lab-detail-backdrop" aria-hidden="true" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} />}
    <div className="private-grid">{projects.map((project, index) => <PrivateProjectTile key={project.id} project={project} sectionId={sectionId} index={index} urls={urls} selected={project.id === selectedId} detailOpen={detailOpen} hasDetail={Boolean(selectedId)} active={active} blossoming={blossoming} reduced={reduced} viewport={viewport} onOpen={onOpen} onReturned={onReturned} onCentered={setCenteredTop} onClose={onClose} copyVisible={detailOpen && centeredTop !== null} loadError={loadErrors[project.id]} onRetry={() => onRetryProject?.(project.id)} />)}</div>
    {selected && <div className="private-lab-detail-ui">
      {onEdit && <button type="button" className="private-detail-edit" aria-label="Edit project" onClick={onEdit}><Pencil size={16} strokeWidth={1.25} /></button>}
      <motion.div className="private-lab-detail-description" initial={false} animate={{ y: detailOpen ? 0 : viewport.h, scale: detailOpen ? 1 : .9 }} transition={reduced ? { duration: 0 } : portfolioSpring}>
        {feedback && <div role="status">{feedback}{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div>}
      </motion.div>
    </div>}
  </motion.div>;
}
