import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type TouchEvent } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { Pencil } from "lucide-react";
import { Navigate, useNavigate } from "react-router-dom";
import { flushSync } from "react-dom";
import BookDeckViewer from "@/components/books/BookDeckViewer";
import BookDeckViewport, { type BookDeckChoice, type BookDeckHandle } from "@/components/books/BookDeckViewport";
import BookLibraryPanel from "@/components/books/BookLibraryPanel";
import { bookDeckEntry, type BookDeckDirection } from "@/components/books/bookDeckState";
import { prepareBookDeckPages } from "@/components/books/prepareBookDeck";
import { libraryStyles } from "@/components/books/PublicBookLibrary";
import SectionNavigation from "@/components/navigation/SectionNavigation";
import ArtworkImageCarousel from "@/components/artworks/ArtworkImageCarousel";
import DecodedImage from "@/components/artworks/DecodedImage";
import { useInlineSiteEditing } from "@/components/SiteEditControl";
import { PortfolioProjectEditor, ProjectModal } from "@/components/admin/PrivatePortfolioManager";
import { portfolioSpring, usePortfolioAccess } from "@/components/portfolio/PortfolioAccess";
import { getPrivateNotebookMemory } from "@/components/portfolio/privateNotebookSession";
import PrivateGridLab from "@/components/portfolio/PrivateGridLab";
import { usePrivateNotebookHint } from "@/components/portfolio/usePrivateNotebookHint";
import { usePrivateOceanEntry } from "@/components/portfolio/ocean/usePrivateOceanEntry";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import usePrivatePortfolioAnalytics from "@/hooks/usePrivatePortfolioAnalytics";
import { PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";
import { getPortfolioSessionEpoch, getPortfolioSections, withPortfolioSections, isPortfolioEditor, PORTFOLIO_CHANGE, PORTFOLIO_ENABLED, readPortfolio, resolvePortfolioMedia, savePortfolio, toViewerBook, type PortfolioManifest, type PortfolioProject, type PortfolioSection } from "@/services/privatePortfolioRepository";
import "@/styles/private-portfolio.css";
type PrivateBookView = ReturnType<typeof toViewerBook>;
type PrivateIncomingBook = { id: string; view: PrivateBookView; page: number; autoOpen: boolean; direction: BookDeckDirection };

const PER_PAGE = 12;
const excludedTarget = "input,textarea,select,a,[contenteditable=true],[data-book-comment-ui],[data-portfolio-navigation],[data-inline-editor],.decoded-image-retry";
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
function pageCount(projects: PortfolioProject[]) { return Math.max(1, Math.ceil(projects.length / PER_PAGE)); }
function pageProjects(projects: PortfolioProject[], page: number) { return projects.slice(Math.max(0, page) * PER_PAGE, (Math.max(0, page) + 1) * PER_PAGE); }
function wheelSectionDelta(event: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean }, height: number) {
  if (event.ctrlKey || !Number.isFinite(event.deltaY) || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return 0;
  return event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? Math.max(1, height) : 1);
}
function bookInteractionOpen() { return !!document.querySelector(".public-book-viewport.is-magnified,.public-book-viewport.is-zoom-closing,.book-comment-focus-overlay,.book-comment-draft-panel"); }
function mediaFrame(ratio: number, width: number, height: number) {
  const w = Math.min(Math.max(80, width - 40), 1100, Math.max(80, height * .56) * ratio);
  return { width: w, height: w / ratio };
}
interface MediaPool { controller: AbortController; urls: Record<string, string>; releases: Array<() => void>; pending: Map<string, Promise<void>> }
function newPool(): MediaPool { return { controller: new AbortController(), urls: Object.create(null), releases: [], pending: new Map() }; }
function sectionNotebooks(section: PortfolioSection | undefined) { return section?.kind === "notebook" ? section.notebooks : []; }
function sectionProjects(section: PortfolioSection | undefined) { return section?.kind === "grid" ? section.projects : []; }
function updateSectionProject(manifest: PortfolioManifest, sectionId: string, project: PortfolioProject) {
  const sections = getPortfolioSections(manifest), current = sections.find((section) => section.id === sectionId);
  if (current?.kind !== "grid" || !current.projects.some((item) => item.id === project.id)) throw new Error("Il progetto non è più disponibile in questa sezione.");
  return withPortfolioSections(manifest, sections.map((section) => section.id === sectionId && section.kind === "grid" ? { ...section, projects: section.projects.map((item) => item.id === project.id ? project : item) } : section));
}
function SectionPane({ index, active, locked, progress, children }: { index: number; active: boolean; locked: boolean; progress: MotionValue<number>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), y = useTransform(progress, (value) => `${(index - value) * 100}%`);
  useLayoutEffect(() => { if (ref.current) ref.current.inert = !active || locked; }, [active, locked]);
  return <motion.div ref={ref} className="private-section-panel" style={{ y, pointerEvents: active && !locked ? "auto" : "none" }} aria-hidden={!active}>{children}</motion.div>;
}
function BookLifetime({ bookId, onDispose, children }: { bookId: string; onDispose: (id: string) => void; children: ReactNode }) {
  useEffect(() => () => onDispose(bookId), [bookId, onDispose]);
  return children;
}

function GridPane({ projects, urls, active, offset, progress, promoting, blossoming, reduced, onOpen }: {
  projects: PortfolioProject[]; urls: Record<string, string>; active: boolean; offset: number; progress: MotionValue<number>;
  promoting: boolean; blossoming: boolean; reduced: boolean; onOpen: (project: PortfolioProject, button: HTMLButtonElement) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useTransform(progress, (value) => `${(offset + value) * 100}%`);
  useLayoutEffect(() => { if (ref.current) ref.current.inert = !active; }, [active]);
  return <motion.div ref={ref} className="private-grid-page" style={{ x: promoting ? `${offset * 100}%` : x, pointerEvents: active ? "auto" : "none" }} aria-hidden={!active}>
    <div className="private-grid">{projects.map((project, index) => <motion.article key={project.id} className="private-project-tile" initial={false} animate={{ scale: blossoming ? 1 : 0 }} transition={reduced ? { duration: 0 } : { ...portfolioSpring, delay: index * .022 }}>
      <div className="private-project-preview">
        {urls[project.images[0]] ? <DecodedImage src={urls[project.images[0]]} alt="" draggable={false} /> : <QuietLoadingIndicator label="Image" />}
        <button type="button" className="private-project-open" aria-label={`Open ${project.title}`} onClick={(event) => onOpen(project, event.currentTarget)} />
      </div><span className="private-project-title">{project.title}</span>
    </motion.article>)}</div>
  </motion.div>;
}

export default function PrivatePortfolio() {
  const navigate = useNavigate();
  const unlocked = usePortfolioAccess();
  const { isAdmin, authLoading } = useInlineSiteEditing();
  const editor = isPortfolioEditor(isAdmin);
  const activeSectionId = useRef("portfolio-notebooks");
  const sessionEpoch = getPortfolioSessionEpoch(), sessionMemory = getPrivateNotebookMemory(sessionEpoch, activeSectionId.current);
  const [revision, setRevision] = useState(0);
  const [manifest, setManifest] = useState<PortfolioManifest | null>(null);
  const [viewer, setViewer] = useState<ReturnType<typeof toViewerBook> | null>(null);
  const [selectedNotebookId, setSelectedNotebookId] = useState(() => sessionMemory.selectedId), [notebookListOpen, setNotebookListOpen] = useState(false);
  const [notebookBusy, setNotebookBusy] = useState(false), [notebookError, setNotebookError] = useState("");
  const [incomingNotebook, setIncomingNotebook] = useState<PrivateIncomingBook | null>(null), [autoOpenBookId, setAutoOpenBookId] = useState<string | null>(null);
  const [readyNotebookBookId, setReadyNotebookBookId] = useState<string | null>(null);
  const [notebookStage, setNotebookStage] = useState<"is-outside" | "is-entering" | "is-visible">("is-outside");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [gridErrors, setGridErrors] = useState<Record<string, string>>({});
  const [sectionIndex, setSectionIndex] = useState(0), [targetSectionIndex, setTargetSectionIndex] = useState(0);
  const [sectionBooks, setSectionBooks] = useState(() => new Map<string, PrivateBookView>());
  const sectionBooksRef = useRef(sectionBooks); sectionBooksRef.current = sectionBooks;
  const readyBooks = useRef(new Set<string>());
  const [moving, setMoving] = useState(false), [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null), [detailOpen, setDetailOpen] = useState(false);
  const [detailRatio, setDetailRatio] = useState(1), [detailLoading, setDetailLoading] = useState(false), [detailError, setDetailError] = useState("");
  const [detailRevision, setDetailRevision] = useState(0), [editing, setEditing] = useState(false), [saving, setSaving] = useState(false);
  const [toolbarVisible, setToolbarVisible] = useState(true);
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [, repaint] = useState(0);
  const reduced = !!useReducedMotion();
  const transition = useMemo(() => reduced ? { duration: 0 } : portfolioSpring, [reduced]);
  const root = useRef<HTMLElement>(null), bookPanel = useRef<HTMLDivElement>(null), gridPanel = useRef<HTMLDivElement>(null), dialog = useRef<HTMLDivElement>(null);
  const navigationFrame = useRef<HTMLDivElement>(null);
  const pool = useRef(newPool()), alive = useRef(true), sequence = useRef(0), phase = useRef<"idle" | "drag" | "mode" | "page" | "notebook">("idle");
  const animation = useRef<{ stop: () => void } | null>(null), savingRef = useRef(false);
  const routeLeaving = useRef(false), routeExitEpoch = useRef(0);
  const wheelStream = useRef({ sum: 0, direction: 0, locked: false, timer: null as number | null });
  const selectedRef = useRef(selectedId), currentSize = useRef(size), pageMemory = useRef<Record<string, number>>(sessionMemory.pages), previousPage = useRef(0);
  const selectedNotebook = useRef(selectedNotebookId), notebookRequest = useRef(0);
  const notebookMemory = useRef(sessionMemory);
  if (notebookMemory.current !== sessionMemory) { notebookMemory.current = sessionMemory; pageMemory.current = sessionMemory.pages; selectedNotebook.current = sessionMemory.selectedId; }
  const deckRef = useRef<BookDeckHandle>(null), notebookAbort = useRef<AbortController | null>(null);
  const notebookLoadingId = useRef<string | null>(null);
  const notebookScroll = useRef<HTMLDivElement>(null);
  const notebookReady = useRef<{ id: string; finish: (ready: boolean) => void } | null>(null);
  const waitNotebookReadyRef = useRef<(id: string, signal: AbortSignal) => Promise<boolean>>();
  const pendingNotebook = useRef<{ id: string; direction?: BookDeckDirection } | null>(null);
  const selectNotebookRef = useRef<(id: string, direction?: BookDeckDirection) => Promise<void>>();
  const activeViewer = useRef(viewer); activeViewer.current = viewer;
  const restoreFocus = useRef<HTMLElement | null>(null), suppressClick = useRef(0);
  const position = useMotionValue(0), pageProgress = useMotionValue(0);
  const idlePageProgress = useMotionValue(0);
  selectedRef.current = selectedId; currentSize.current = size;
  const sections = useMemo(() => manifest ? getPortfolioSections(manifest) : [], [manifest]);
  const section = sections[sectionIndex], mode = section?.kind === "grid" ? "grid" : "book";
  // Keep the empty notebook projection stable: otherwise each moving-state
  // render recreates nextPage and tears down its active pointer stream.
  const projects = useMemo(() => sectionProjects(section), [section]), count = pageCount(projects), promoting = previousPage.current !== page;
  const notebooks = sectionNotebooks(section);
  const notebookChoices = useMemo(() => manifest ? sectionNotebooks(getPortfolioSections(manifest)[sectionIndex]).map((notebook) => ({ notebook, book: toViewerBook(manifest, {}, notebook).book })) : [], [manifest, sectionIndex]);
  const notebookChoicesRef = useRef(notebookChoices); notebookChoicesRef.current = notebookChoices;
  const trackPrivate = usePrivatePortfolioAnalytics({ unlocked, loaded: Boolean(manifest) && !loading, mode, viewRevision: sectionIndex,
    bookReady: Boolean(viewer?.pages.length) && readyNotebookBookId === viewer?.book.id && notebookStage === "is-visible",
    ownerOrAuthPending: isAdmin || editor || authLoading !== false });
  const detail = projects.find((project) => project.id === selectedId);
  const frame = mediaFrame(detailRatio, size.w, size.h);
  useEffect(() => {
    if (mode !== "book" || readyNotebookBookId !== viewer?.book.id || notebookStage === "is-visible") return;
    if (reduced) { setNotebookStage("is-visible"); return; }
    if (notebookStage !== "is-outside") return;
    const timer = window.setTimeout(() => setNotebookStage("is-entering"), 180);
    return () => window.clearTimeout(timer);
  }, [mode, readyNotebookBookId, viewer?.book.id, notebookStage, reduced]);

  useEffect(() => {
    alive.current = true;
    const resize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    const change = () => setRevision((value) => value + 1);
    const visibility = (event: Event) => { const data = (event as CustomEvent<{ section: string; visible: boolean }>).detail; if (data?.section === "portfolio") setToolbarVisible(data.visible); };
    window.addEventListener("resize", resize); window.addEventListener(PORTFOLIO_CHANGE, change); window.addEventListener("portfolio:toolbar-visibility", visibility);
    return () => { alive.current = false; animation.current?.stop(); notebookAbort.current?.abort(); notebookReady.current?.finish(false); window.removeEventListener("resize", resize); window.removeEventListener(PORTFOLIO_CHANGE, change); window.removeEventListener("portfolio:toolbar-visibility", visibility); };
  }, []);
  useEffect(() => {
    const current = newPool(); pool.current = current;
    animation.current?.stop(); phase.current = "idle"; position.set(0); pageProgress.set(0);
    setSectionIndex(0); setTargetSectionIndex(0); setMoving(false); setSectionBooks(new Map()); readyBooks.current.clear(); activeSectionId.current = "portfolio-notebooks";
    notebookRequest.current++; setNotebookListOpen(false); setNotebookBusy(false); setNotebookError("");
    notebookAbort.current?.abort(); notebookReady.current?.finish(false); pendingNotebook.current = null; notebookLoadingId.current = null;
    setIncomingNotebook(null); setAutoOpenBookId(null); setReadyNotebookBookId(null); setNotebookStage("is-outside");
    setUrls({}); setGridErrors({}); setManifest(null); setViewer(null); setSelectedId(null); setDetailOpen(false); setEditing(false);
    return () => { current.controller.abort(); current.releases.forEach((release) => release()); };
  }, [unlocked, editor, sessionEpoch, position, pageProgress]);
  const ensureMedia = useCallback(async (paths: string[]) => {
    const current = pool.current;
    const unique = [...new Set(paths.filter(Boolean))];
    const missing = unique.filter((path) => !current.urls[path] && !current.pending.has(path));
    if (missing.length) {
      const work = resolvePortfolioMedia(missing, editor, current.controller.signal).then((assets) => {
        if (!alive.current || current !== pool.current || current.controller.signal.aborted) { assets.release(); return; }
        current.releases.push(assets.release); Object.assign(current.urls, assets.urls); setUrls({ ...current.urls });
      }).finally(() => missing.forEach((path) => current.pending.delete(path)));
      missing.forEach((path) => current.pending.set(path, work));
    }
    await Promise.all(unique.map((path) => current.pending.get(path)));
    if (!alive.current || current !== pool.current || current.controller.signal.aborted) throw new DOMException("Accesso annullato", "AbortError");
    return current.urls;
  }, [editor]);
  const loadGridProject = useCallback(async (sectionId: string, project: PortfolioProject) => {
    const owner = pool.current, key = JSON.stringify([sectionId, project.id]);
    setGridErrors((current) => ({ ...current, [key]: "" }));
    try { await ensureMedia(project.images); }
    catch { if (alive.current && owner === pool.current) setGridErrors((current) => ({ ...current, [key]: "This item could not be loaded." })); }
  }, [ensureMedia]);
  const warmGridStart = useCallback((sectionId: string, projects: PortfolioProject[], gridPage: number) => {
    pageProjects(projects, gridPage).slice(0, 2).forEach((project) => { void loadGridProject(sectionId, project); });
  }, [loadGridProject]);
  useEffect(() => {
    if (!manifest || !notebookListOpen || !notebookScroll.current) return;
    let active = true, running = 0;
    const queued: string[] = [], requested = new Set<string>();
    const pump = () => {
      while (active && running < 2 && queued.length) {
        const id = queued.shift()!, notebook = sectionNotebooks(getPortfolioSections(manifest)[sectionIndex]).find((item) => item.id === id);
        if (!notebook) continue;
        running++;
        void ensureMedia([notebook.pages[0], notebook.pages[notebook.pages.length - 1]].filter(Boolean)).catch(() => undefined).finally(() => { running--; pump(); });
      }
    };
    const request = (node: HTMLElement) => { const id = node.dataset.previewBookId; if (id && !requested.has(id)) { requested.add(id); queued.push(id); pump(); } };
    const rows = [...notebookScroll.current.querySelectorAll<HTMLElement>("[data-preview-book-id]")];
    if (typeof IntersectionObserver === "undefined") { rows.slice(0, 4).forEach(request); return () => { active = false; }; }
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) { request(entry.target as HTMLElement); observer.unobserve(entry.target); } }), { root: notebookScroll.current, rootMargin: "160px" });
    rows.forEach((row) => observer.observe(row));
    return () => { active = false; queued.length = 0; observer.disconnect(); };
  }, [manifest, sectionIndex, notebookListOpen, ensureMedia]);
  useEffect(() => {
    if (!manifest || notebookListOpen || mode !== "book") return;
    const choices = sectionNotebooks(getPortfolioSections(manifest)[sectionIndex]), index = choices.findIndex((choice) => choice.id === selectedNotebookId);
    const paths = [choices[index - 1], choices[index + 1]].filter(Boolean).flatMap((choice) => [choice.pages[0], choice.pages[choice.pages.length - 1]]).filter(Boolean);
    void ensureMedia(paths).catch(() => undefined);
  }, [manifest, sectionIndex, selectedNotebookId, notebookListOpen, mode, ensureMedia]);
  useEffect(() => {
    if (!PORTFOLIO_ENABLED || !unlocked) return;
    const ticket = ++sequence.current, owner = pool.current;
    notebookRequest.current++; notebookAbort.current?.abort(); notebookReady.current?.finish(false); pendingNotebook.current = null; notebookLoadingId.current = null;
    animation.current?.stop(); phase.current = "idle"; setMoving(false); setNotebookBusy(false); setIncomingNotebook(null);
    let active = true;
    setLoading(true); setError("");
    void (async () => {
      try {
        const next = await readPortfolio(editor);
        if (!active || !alive.current || ticket !== sequence.current || owner !== pool.current) return;
        const ordered = getPortfolioSections(next), index = Math.max(0, ordered.findIndex((item) => item.id === activeSectionId.current)), target = ordered[index];
        const memory = getPrivateNotebookMemory(sessionEpoch, target?.id ?? "portfolio-notebooks");
        const available = sectionNotebooks(target), chosen = available.find((book) => book.id === memory.selectedId) ?? available[0];
        const gridPage = Math.min(memory.gridPage, pageCount(sectionProjects(target)) - 1);
        const assets = chosen ? await ensureMedia(chosen.pages) : owner.urls;
        if (!active || !alive.current || ticket !== sequence.current || owner !== pool.current) return;
        const prepared = chosen ? toViewerBook(next, assets, chosen) : null;
        const entry = chosen ? bookDeckEntry(memory.pages, chosen.id, chosen.pages.length) : null;
        if (prepared && entry) await prepareBookDeckPages(prepared.pages, entry.page, owner.controller.signal);
        if (!active || !alive.current || ticket !== sequence.current || owner !== pool.current) return;
        activeSectionId.current = target?.id ?? "portfolio-notebooks"; notebookMemory.current = memory; pageMemory.current = memory.pages;
        selectedNotebook.current = chosen?.id ?? ""; memory.selectedId = selectedNotebook.current; setSelectedNotebookId(selectedNotebook.current);
        if (chosen && entry) memory.pages[chosen.id] = entry.page;
        memory.gridPage = gridPage; setSectionIndex(index); setTargetSectionIndex(index); position.set(index); setPage(gridPage); previousPage.current = gridPage;
        if (target && prepared) setSectionBooks((current) => new Map(current).set(target.id, prepared));
        setNotebookStage(activeViewer.current ? "is-visible" : "is-outside");
        setManifest(next); setViewer(prepared); setAutoOpenBookId(entry?.autoOpen ? prepared?.book.id ?? null : null);
      } catch (failure) { if (active && alive.current && ticket === sequence.current) setError(errorMessage(failure)); }
      finally { if (active && alive.current && ticket === sequence.current) setLoading(false); }
    })();
    return () => { active = false; };
  }, [unlocked, editor, sessionEpoch, revision, ensureMedia, position]);
  useEffect(() => {
    if (!manifest || !unlocked) return;
    let active = true;
    const ordered = getPortfolioSections(manifest), current = ordered[sectionIndex], jobs = [...pageProjects(sectionProjects(current), page)];
    const worker = async () => { while (active && jobs.length) { const project = jobs.shift()!; await loadGridProject(current.id, project); } };
    void Promise.all([worker(), worker()]).then(() => {
      const next = ordered[sectionIndex + 1];
      if (active && next?.kind === "grid") warmGridStart(next.id, next.projects, getPrivateNotebookMemory(sessionEpoch, next.id).gridPage);
    });
    return () => { active = false; };
  }, [manifest, sectionIndex, page, unlocked, sessionEpoch, loadGridProject, warmGridStart]);
  useEffect(() => {
    if (!detail || !detailOpen) return;
    let active = true; setDetailLoading(true); setDetailError("");
    void ensureMedia(detail.images).catch((failure) => { if (active && alive.current) setDetailError(errorMessage(failure)); }).finally(() => { if (active && alive.current) setDetailLoading(false); });
    return () => { active = false; };
  }, [detail, detailOpen, detailRevision, ensureMedia]);
  useEffect(() => { if (!editor) setEditing(false); }, [editor]);
  useEffect(() => { if (selectedId && manifest && !detail) { setDetailOpen(false); setSelectedId(null); setEditing(false); } }, [selectedId, manifest, detail]);
  useLayoutEffect(() => {
    if (bookPanel.current) bookPanel.current.inert = mode !== "book" || moving || !!selectedId;
    if (gridPanel.current) gridPanel.current.inert = mode !== "grid" || moving || (!PRIVATE_PORTFOLIO_LAB && !!selectedId);
  }, [mode, moving, selectedId, manifest]);
  useLayoutEffect(() => {
    if (previousPage.current !== page) { previousPage.current = page; pageProgress.set(0); repaint((value) => value + 1); }
  }, [page, pageProgress]);

  // Normalized coordinates keep both panes exactly aligned through an orientation change.
  const move = useCallback((value: MotionValue<number>, target: number) => new Promise<boolean>((resolve) => {
    animation.current?.stop();
    if (reduced) { value.set(target); resolve(true); return; }
    let settled = false;
    const finish = (completed: boolean) => { if (!settled) { settled = true; resolve(completed); } };
    const controls = animate(value, target, { ...portfolioSpring, onComplete: () => { animation.current = null; finish(true); } });
    animation.current = { stop: () => { controls.stop(); finish(false); } };
  }), [reduced]);
  const show = useCallback(async (requestedIndex: number) => {
    if (routeLeaving.current || !manifest || !sections.length || (phase.current !== "idle" && phase.current !== "drag") || selectedRef.current || bookInteractionOpen()) return;
    const dragged = phase.current === "drag";
    const nextIndex = Math.max(0, Math.min(sections.length - 1, requestedIndex)), next = sections[nextIndex];
    phase.current = "mode"; setMoving(true); setTargetSectionIndex(nextIndex);
    const owner = pool.current, context = sequence.current, controller = new AbortController(); notebookAbort.current = controller;
    const valid = () => alive.current && owner === pool.current && context === sequence.current && !controller.signal.aborted;
    try {
      const memory = getPrivateNotebookMemory(sessionEpoch, next.id), nextPage = Math.min(memory.gridPage, pageCount(sectionProjects(next)) - 1);
      let prepared: PrivateBookView | null = null, chosenId = "", entry = { page: 0, autoOpen: false };
      if (nextIndex !== sectionIndex && next.kind === "grid") warmGridStart(next.id, next.projects, nextPage);
      if (nextIndex !== sectionIndex && next.kind === "notebook") {
        const chosen = next.notebooks.find((book) => book.id === memory.selectedId) ?? next.notebooks[0];
        if (chosen) {
          const assets = await ensureMedia(chosen.pages); if (!valid()) return;
          const cached = sectionBooksRef.current.get(next.id);
          prepared = cached && cached.book.id === toViewerBook(manifest, {}, chosen).book.id && cached.book.title === chosen.title && cached.book.page_format === chosen.format && cached.pages.length === chosen.pages.length && cached.pages.every((page, index) => page.storage_path === chosen.pages[index]) ? cached : toViewerBook(manifest, assets, chosen);
          chosenId = chosen.id; entry = bookDeckEntry(memory.pages, chosen.id, chosen.pages.length);
          await prepareBookDeckPages(prepared.pages, entry.page, controller.signal); if (!valid()) return;
          const ready = prepared.pages.length && (cached !== prepared || !readyBooks.current.has(prepared.book.id)) ? waitNotebookReadyRef.current?.(prepared.book.id, controller.signal) : Promise.resolve(true);
          const view = prepared; flushSync(() => setSectionBooks((current) => new Map(current).set(next.id, view)));
          if (!await ready) { if (valid()) throw new Error("La sezione sta ancora preparando il notebook. Riprova: la sezione corrente resta aperta."); return; }
          if (!valid()) return;
        }
      }
      if (!valid()) return;
      const completed = await move(position, nextIndex);
      if (completed && valid()) {
        if (dragged) suppressClick.current = Date.now() + 350;
        if (nextIndex !== sectionIndex) flushSync(() => {
          activeSectionId.current = next.id; notebookMemory.current = memory; pageMemory.current = memory.pages;
          if (chosenId) { memory.selectedId = chosenId; memory.pages[chosenId] = entry.page; }
          selectedNotebook.current = chosenId; setSelectedNotebookId(chosenId); memory.gridPage = nextPage;
          previousPage.current = nextPage; pageProgress.set(0); setPage(nextPage); setViewer(prepared); setSectionIndex(nextIndex); setNotebookListOpen(false);
          setReadyNotebookBookId(prepared?.pages.length ? prepared.book.id : null); setNotebookStage("is-visible"); setAutoOpenBookId(entry.autoOpen ? prepared?.book.id ?? null : null);
        });
      } else if (valid()) position.set(sectionIndex);
    } catch (failure) { if (valid()) { position.set(sectionIndex); setTargetSectionIndex(sectionIndex); setError(errorMessage(failure)); } }
    finally { controller.abort(); if (notebookAbort.current === controller) notebookAbort.current = null; if (alive.current && owner === pool.current && context === sequence.current) { phase.current = "idle"; setMoving(false); } }
  }, [manifest, sections, sectionIndex, sessionEpoch, ensureMedia, move, position, pageProgress, warmGridStart]);
  const nextPage = useCallback(async (delta: number) => {
    if (routeLeaving.current || !manifest || mode !== "grid" || (phase.current !== "idle" && phase.current !== "drag") || selectedRef.current) return;
    const dragged = phase.current === "drag";
    const next = Math.max(0, Math.min(count - 1, page + delta));
    phase.current = "page"; setMoving(true);
    const owner = pool.current;
    try {
      if (next !== page) warmGridStart(activeSectionId.current, projects, next);
      if (!alive.current || owner !== pool.current || routeLeaving.current) return;
      const completed = await move(pageProgress, next === page ? 0 : next > page ? -1 : 1);
      if (completed && alive.current && owner === pool.current) { if (dragged) suppressClick.current = Date.now() + 350; notebookMemory.current.gridPage = next; setPage(next); phase.current = "idle"; setMoving(false); }
    } catch (failure) { if (alive.current && owner === pool.current) { if (dragged) suppressClick.current = Date.now() + 350; pageProgress.set(0); setError(errorMessage(failure)); phase.current = "idle"; setMoving(false); } }
  }, [manifest, mode, projects, count, page, move, pageProgress, warmGridStart]);
  const closeNotebookList = useCallback(() => {
    setNotebookListOpen(false);
  }, []);
  const handleBookPageChange = useCallback((bookId: string, value: number) => {
    if (activeViewer.current?.book.id !== bookId) return;
    const choice = notebookChoicesRef.current.find((entry) => entry.book.id === bookId);
    if (choice) pageMemory.current[choice.notebook.id] = value;
  }, []);
  const disposeNotebook = useCallback((bookId: string) => { readyBooks.current.delete(bookId); }, []);
  const handleNotebookReady = useCallback((bookId: string) => {
    readyBooks.current.add(bookId);
    if (activeViewer.current?.book.id === bookId) setReadyNotebookBookId(bookId);
    if (notebookReady.current?.id === bookId) notebookReady.current.finish(true);
  }, []);
  const waitNotebookReady = useCallback((bookId: string, signal: AbortSignal) => new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ready: boolean) => { if (settled) return; settled = true; window.clearTimeout(timer); signal.removeEventListener("abort", cancel); if (notebookReady.current?.finish === finish) notebookReady.current = null; resolve(ready); };
    const cancel = () => finish(false), timer = window.setTimeout(() => finish(false), 6000);
    notebookReady.current?.finish(false); notebookReady.current = { id: bookId, finish };
    signal.addEventListener("abort", cancel, { once: true }); if (signal.aborted) cancel();
  }), []);
  waitNotebookReadyRef.current = waitNotebookReady;
  const selectNotebook = useCallback(async (id: string, requestedDirection?: BookDeckDirection) => {
    if (routeLeaving.current || !manifest || loading || (phase.current !== "idle" && phase.current !== "notebook")) return;
    const next = sectionNotebooks(getPortfolioSections(manifest)[sectionIndex]).find((book) => book.id === id);
    if (!next) return;
    if (phase.current === "notebook") { if (notebookLoadingId.current !== id) { pendingNotebook.current = { id, direction: requestedDirection }; notebookAbort.current?.abort(); } setNotebookListOpen(false); return; }
    if (id === selectedNotebook.current) { setNotebookListOpen(false); return; }
    const ticket = ++notebookRequest.current, owner = pool.current, memoryOwner = notebookMemory.current;
    const controller = new AbortController(); notebookAbort.current = controller; notebookLoadingId.current = id;
    const owns = () => alive.current && owner === pool.current && memoryOwner === notebookMemory.current && ticket === notebookRequest.current;
    const valid = () => owns() && !controller.signal.aborted;
    let committed = false, incomingReady = false;
    phase.current = "notebook"; setMoving(true); setNotebookBusy(true); setNotebookListOpen(false); setNotebookError(""); setAutoOpenBookId(null);
    try {
      const assets = await ensureMedia(next.pages);
      if (!valid()) return;
      const prepared = toViewerBook(manifest, assets, next), entry = bookDeckEntry(pageMemory.current, id, prepared.pages.length);
      await prepareBookDeckPages(prepared.pages, entry.page, controller.signal);
      if (!valid()) return;
      const currentIndex = notebookChoices.findIndex((choice) => choice.notebook.id === selectedNotebook.current), nextIndex = notebookChoices.findIndex((choice) => choice.notebook.id === id);
      const direction = requestedDirection ?? (nextIndex < currentIndex ? -1 : 1);
      if (activeViewer.current?.pages.length && prepared.pages.length && deckRef.current) {
        const ready = waitNotebookReady(prepared.book.id, controller.signal);
        flushSync(() => setIncomingNotebook({ id, view: prepared, page: entry.page, autoOpen: entry.autoOpen, direction }));
        if (!await ready) { if (valid()) throw new Error("Il notebook sta ancora preparando le immagini. Riprova: quello corrente resta aperto."); return; }
        incomingReady = true;
        if (!valid() || !await deckRef.current?.commit(direction) || !valid()) return;
      }
      flushSync(() => {
        selectedNotebook.current = id; notebookMemory.current.selectedId = id; setSelectedNotebookId(id); setViewer(prepared); pageMemory.current[id] = entry.page;
        setSectionBooks((current) => new Map(current).set(activeSectionId.current, prepared));
        setIncomingNotebook(null); setReadyNotebookBookId(incomingReady ? prepared.book.id : null); setNotebookStage(incomingReady ? "is-visible" : "is-outside"); setAutoOpenBookId(entry.autoOpen ? prepared.book.id : null);
      });
      committed = true;
      trackPrivate("notebook_select");
    } catch (failure) { if (valid()) setNotebookError(errorMessage(failure)); }
    finally {
      if (owns() && !committed) { await deckRef.current?.reset(); if (owns()) setIncomingNotebook(null); }
      controller.abort();
      if (notebookAbort.current === controller) { notebookAbort.current = null; notebookLoadingId.current = null; }
      if (owns()) {
        phase.current = "idle"; setMoving(false); setNotebookBusy(false);
        const queued = pendingNotebook.current; pendingNotebook.current = null;
        if (queued && queued.id !== selectedNotebook.current) void Promise.resolve().then(() => { if (alive.current && owner === pool.current && phase.current === "idle") void selectNotebookRef.current?.(queued.id, queued.direction); });
      }
    }
  }, [manifest, loading, sectionIndex, ensureMedia, notebookChoices, waitNotebookReady, trackPrivate]);
  selectNotebookRef.current = selectNotebook;
  const gesture = useRef<{ id: number; x: number; y: number; axis: "x" | "y" | null; kind: string; touchId: number | null; owner: HTMLElement; hintPosition?: number; axisStartY?: number } | null>(null);
  const nativeBlock = useRef<{ kind: string; touchId: number | null } | null>(null);
  const nativeReleaseTimer = useRef<number | null>(null);
  const { cancel: cancelHint, takeover: takeoverHint, restore: restoreHint, layer: hintLayer } = usePrivateNotebookHint({ enabled: PRIVATE_PORTFOLIO_LAB && mode === "book" && !loading && !moving && !selectedId && !notebookListOpen,
    ready: Boolean(viewer?.pages.length) && readyNotebookBookId === viewer?.book.id && notebookStage === "is-visible", position, sectionIndex, reduced });
  const oceanEntry = usePrivateOceanEntry({ root, manifest, bookId: viewer?.pages.length ? viewer.book.id : undefined,
    enabled: PRIVATE_PORTFOLIO_LAB && mode === "book" && !loading && !moving && !selectedId && !notebookListOpen && !editing && (!viewer?.pages.length || (readyNotebookBookId === viewer.book.id && notebookStage === "is-visible")),
    onClaim: () => {
      if (routeLeaving.current || phase.current !== "idle" || editing || notebookListOpen || selectedRef.current || bookInteractionOpen()) return false;
      takeoverHint(); gesture.current = null; phase.current = "mode"; setMoving(true); setToolbarVisible(false); return true;
    },
    onRelease: () => {
      phase.current = "idle";
      if (!alive.current) return;
      setMoving(false); if (!routeLeaving.current) { setToolbarVisible(true); restoreHint(); }
    },
  });
  useLayoutEffect(() => { if (navigationFrame.current) navigationFrame.current.inert = Boolean(selectedId) || oceanEntry.active; }, [selectedId, oceanEntry.active]);
  const start = (event: PointerEvent<HTMLElement>) => {
    cancelHint(event.pointerId);
    if (routeLeaving.current || phase.current !== "idle" || selectedRef.current || notebookListOpen || loading || !event.isPrimary || event.button !== 0 || bookInteractionOpen()) return;
    const target = event.target as Element;
    if (target.closest(excludedTarget) || (target.closest("button") && !target.closest(".private-project-preview"))) return;
    // Observe without claiming: page taps / double-taps / horizontal folds keep
    // their native pointer + compatibility stream until vertical intent wins.
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null, kind: event.pointerType, touchId: null, owner: event.currentTarget };
  };
  const rememberTouch = (event: TouchEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || current.kind !== "touch") return;
    const touch = Array.from(event.changedTouches).find((contact) => Math.hypot(contact.clientX - current.x, contact.clientY - current.y) < 12);
    if (touch) current.touchId = touch.identifier;
  };
  useEffect(() => {
    const releaseNative = () => {
      nativeBlock.current = null;
      if (nativeReleaseTimer.current !== null) window.clearTimeout(nativeReleaseTimer.current);
      nativeReleaseTimer.current = null;
    };
    const blockNative = (event: Event) => {
      const owner = nativeBlock.current;
      if (!owner) return;
      const touchEvent = event.type.startsWith("touch");
      if (touchEvent !== (owner.kind === "touch")) return;
      if (touchEvent && owner.touchId !== null && !Array.from((event as globalThis.TouchEvent).changedTouches).some((touch) => touch.identifier === owner.touchId)) return;
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === "mouseup" || event.type === "touchend" || event.type === "touchcancel") releaseNative();
    };
    const pointerMove = (event: globalThis.PointerEvent) => {
      const current = gesture.current;
      if (!current || current.id !== event.pointerId) return;
      const dx = event.clientX - current.x, dy = event.clientY - current.y;
      // Yield at the shared deck's earlier threshold, before its horizontal
      // stream could later bend vertically and be claimed by the mode switch.
      if (!current.axis && mode === "book" && Math.abs(dx) >= 8 && Math.abs(dx) >= Math.abs(dy) * 1.1) { gesture.current = null; return; }
      if (!current.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 12) {
        if (Math.abs(dy) > Math.abs(dx) * 1.25) {
          if (mode === "book") {
            const claim = new CustomEvent("book-deck-drag-claim", { cancelable: true, detail: { bookId: viewer?.book.id, pointerId: current.id } });
            if (!window.dispatchEvent(claim)) { gesture.current = null; return; }
            void deckRef.current?.reset(); // A pending outside-paper deck contact must not survive vertical takeover.
            releaseNative(); nativeBlock.current = { kind: current.kind, touchId: current.touchId };
          }
          current.axis = "y";
          if (PRIVATE_PORTFOLIO_LAB) { current.hintPosition = takeoverHint(); current.axisStartY = event.clientY; }
        } else if (Math.abs(dx) > Math.abs(dy) * 1.25 && mode === "grid") current.axis = "x";
        else if (Math.abs(dx) > Math.abs(dy) * 1.25) { gesture.current = null; return; }
        else return;
        phase.current = "drag"; setMoving(true);
        try { current.owner?.setPointerCapture(current.id); } catch { /* Window handlers still finish a contact that ended before capture. */ }
      }
      if (!current.axis) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (current.axis === "y") {
        const value = current.hintPosition !== undefined ? current.hintPosition - (event.clientY - current.axisStartY!) / Math.max(1, currentSize.current.h) : sectionIndex - dy / Math.max(1, currentSize.current.h), last = Math.max(0, sections.length - 1);
        position.set(value < 0 ? value * .18 : value > last ? last + (value - last) * .18 : value);
      }
      else {
        const boundary = (page === 0 && dx > 0) || (page === count - 1 && dx < 0);
        pageProgress.set(dx / currentSize.current.w * (boundary ? .22 : 1));
      }
    };
    const finish = (event: globalThis.PointerEvent) => {
      const current = gesture.current;
      if (!current || current.id !== event.pointerId) return;
      gesture.current = null;
      try { if (current.owner?.hasPointerCapture(current.id)) current.owner.releasePointerCapture(current.id); } catch { /* Browser already released it. */ }
      const dx = event.clientX - current.x, dy = event.clientY - current.y;
      if (!current.axis) { if (Math.hypot(dx, dy) > 12) suppressClick.current = Date.now() + 350; return; }
      suppressClick.current = Date.now() + 350;
      event.preventDefault(); event.stopImmediatePropagation();
      // Pointerup precedes its compatibility touchend/mouseup. Keep that one
      // owned stream blocked through the end, with a bounded missing-end fallback.
      if (nativeBlock.current) nativeReleaseTimer.current = window.setTimeout(releaseNative, 500);
      if (event.type !== "pointercancel" && current.axis === "y" && Math.abs(dy) > 75) { void show(sectionIndex + (dy < 0 ? 1 : -1)); return; }
      if (event.type !== "pointercancel" && current.axis === "x" && Math.abs(dx) > Math.max(48, currentSize.current.w * .12)) { void nextPage(dx < 0 ? 1 : -1); return; }
      void move(current.axis === "x" ? pageProgress : position, current.axis === "x" ? 0 : sectionIndex).then(() => { if (alive.current) { suppressClick.current = Date.now() + 350; phase.current = "idle"; setMoving(false); } });
    };
    const cancel = () => {
      const current = gesture.current;
      gesture.current = null;
      try { if (current?.owner?.hasPointerCapture(current.id)) current.owner.releasePointerCapture(current.id); } catch { /* Contact already ended. */ }
      releaseNative();
      if (phase.current !== "drag") return;
      animation.current?.stop(); position.set(sectionIndex); pageProgress.set(0); phase.current = "idle"; if (alive.current) setMoving(false);
    };
    const hidden = () => { if (document.hidden) cancel(); };
    const compatibilityEvents = ["mousemove", "mouseup", "touchmove", "touchend", "touchcancel"];
    compatibilityEvents.forEach((name) => window.addEventListener(name, blockNative, { passive: false, capture: true }));
    window.addEventListener("pointermove", pointerMove, { passive: false, capture: true }); window.addEventListener("pointerup", finish, true); window.addEventListener("pointercancel", finish, true);
    window.addEventListener("blur", cancel); document.addEventListener("visibilitychange", hidden);
    window.addEventListener("portfolio:before-exit", cancel);
    return () => { cancel(); compatibilityEvents.forEach((name) => window.removeEventListener(name, blockNative, true)); window.removeEventListener("pointermove", pointerMove, true); window.removeEventListener("pointerup", finish, true); window.removeEventListener("pointercancel", finish, true); window.removeEventListener("blur", cancel); window.removeEventListener("portfolio:before-exit", cancel); document.removeEventListener("visibilitychange", hidden); };
  }, [mode, sectionIndex, sections.length, page, count, position, pageProgress, show, nextPage, move, viewer, notebookListOpen, takeoverHint]);
  useEffect(() => {
    const prepareExit = (event: Event) => {
      const request = (event as CustomEvent<{ pathname?: string; waitUntil: (promise: Promise<unknown>) => void }>).detail;
      if (request?.pathname !== "/portfolio") return;
      const epoch = ++routeExitEpoch.current;
      takeoverHint();
      routeLeaving.current = true; pendingNotebook.current = null;
      notebookAbort.current?.abort(); notebookReady.current?.finish(false); animation.current?.stop();
      const preparation = Promise.resolve().then(async () => {
        await deckRef.current?.reset();
        if (Math.abs(position.get() - sectionIndex) > .00001) await move(position, sectionIndex);
        if (!alive.current || epoch !== routeExitEpoch.current || !routeLeaving.current) return;
        // The route coordinator must see a settled, non-inert active pane,
        // including an empty notebook/grid, before it measures its outro.
        flushSync(() => {
          phase.current = "idle"; position.set(sectionIndex); pageProgress.set(0);
          setMoving(false); setNotebookBusy(false); setIncomingNotebook(null); setNotebookListOpen(false); setToolbarVisible(false);
        });
      });
      request.waitUntil(preparation);
    };
    const cancelExit = () => { routeExitEpoch.current++; routeLeaving.current = false; };
    window.addEventListener("portfolio:before-exit", prepareExit); window.addEventListener("portfolio:before-exit-cancel", cancelExit);
    return () => { cancelExit(); window.removeEventListener("portfolio:before-exit", prepareExit); window.removeEventListener("portfolio:before-exit-cancel", cancelExit); };
  }, [sectionIndex, position, pageProgress, move, takeoverHint]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      cancelHint();
      if (routeLeaving.current) return;
      if (event.key === "Escape" && notebookListOpen) { event.preventDefault(); closeNotebookList(); return; }
      if (editing || notebookListOpen || (event.target as Element | null)?.closest(excludedTarget) || bookInteractionOpen()) return;
      if (event.key === "Escape" && selectedRef.current) { event.preventDefault(); setDetailOpen(false); return; }
      if (selectedRef.current || phase.current !== "idle" || loading) return;
      if (event.key === "ArrowDown") { event.preventDefault(); takeoverHint(); void show(sectionIndex + 1); }
      else if (event.key === "ArrowUp") { event.preventDefault(); takeoverHint(); void show(sectionIndex - 1); }
      else if (mode === "grid" && (event.key === "ArrowRight" || event.key === "ArrowLeft")) { event.preventDefault(); void nextPage(event.key === "ArrowRight" ? 1 : -1); }
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [editing, notebookListOpen, loading, mode, sectionIndex, show, nextPage, closeNotebookList, cancelHint, takeoverHint]);
  useEffect(() => () => { if (wheelStream.current.timer !== null) window.clearTimeout(wheelStream.current.timer); }, []);
  useEffect(() => {
    if (!PRIVATE_PORTFOLIO_LAB) return;
    const wheel = (event: WheelEvent) => {
      if (!root.current?.contains(event.target as Node)) return;
      cancelHint();
      const target = event.target as Element | null;
      if (routeLeaving.current || editing || notebookListOpen || selectedRef.current || bookInteractionOpen() || target?.closest(`${excludedTarget},[data-book-view-controls],[data-portfolio-annotation]`)) return;
      const button = target?.closest("button");
      if (button && !(button.closest(".private-project-tile") && button.matches(".private-project-open,.private-project-title"))) return;
      const delta = wheelSectionDelta(event, currentSize.current.h); if (!delta || !manifest || loading) return;
      event.preventDefault();
      const stream = wheelStream.current;
      if (stream.timer !== null) window.clearTimeout(stream.timer);
      stream.timer = window.setTimeout(() => { stream.locked = false; stream.sum = 0; stream.direction = 0; stream.timer = null; }, 180);
      if (stream.locked || phase.current !== "idle") return;
      const direction = Math.sign(delta); if (stream.direction !== direction) stream.sum = 0;
      stream.direction = direction; stream.sum += delta;
      if (Math.abs(stream.sum) < 64) return;
      stream.locked = true; stream.sum = 0;
      takeoverHint(); void show(sectionIndex + direction);
    };
    window.addEventListener("wheel", wheel, { passive: false }); return () => window.removeEventListener("wheel", wheel);
  }, [editing, notebookListOpen, manifest, loading, sectionIndex, show, cancelHint, takeoverHint]);
  useEffect(() => {
    if ((!detailOpen && !(PRIVATE_PORTFOLIO_LAB && selectedId)) || !dialog.current || editing) return;
    dialog.current.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialog.current) return;
      const targets = Array.from(dialog.current.querySelectorAll<HTMLElement>("button:not(:disabled),a[href],input,textarea,select,[tabindex='0']")).filter((node) => !node.closest("[inert]"));
      const first = targets[0], last = targets[targets.length - 1];
      if (!first) { event.preventDefault(); dialog.current.focus(); }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", trap); return () => window.removeEventListener("keydown", trap);
  }, [detailOpen, selectedId, editing]);
  const finishDetail = useCallback(() => {
    if (!PRIVATE_PORTFOLIO_LAB || detailOpen || !selectedRef.current) return;
    setSelectedId(null); setEditing(false); restoreFocus.current?.focus();
  }, [detailOpen]);
  useEffect(() => {
    if (!PRIVATE_PORTFOLIO_LAB || !selectedId || detailOpen) return;
    if (reduced) { finishDetail(); return; }
    const timer = window.setTimeout(finishDetail, 1000);
    return () => window.clearTimeout(timer);
  }, [selectedId, detailOpen, reduced, finishDetail]);
  const openProject = (project: PortfolioProject, button: HTMLButtonElement) => {
    if (routeLeaving.current || selectedRef.current || phase.current !== "idle" || Date.now() < suppressClick.current) return;
    const image = button.closest(".private-project-preview")?.querySelector("img");
    setDetailRatio(image?.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1);
    restoreFocus.current = button; setSelectedId(project.id); setDetailOpen(true);
    trackPrivate("project_open");
  };
  const deckChoice = (id: string, ownerSection = section): BookDeckChoice | null => {
    const notebook = sectionNotebooks(ownerSection).find((entry) => entry.id === id);
    const choice = notebook && manifest ? { notebook, book: toViewerBook(manifest, {}, notebook).book } : undefined;
    if (!choice) return null;
    const memory = getPrivateNotebookMemory(sessionEpoch, ownerSection?.id ?? activeSectionId.current);
    const entry = bookDeckEntry(memory.pages, id, choice.notebook.pages.length);
    return { book: choice.book, previewUrls: [entry.page, entry.page + 1].map((index) => urls[choice.notebook.pages[index]]).filter(Boolean), edgeUrl: urls[choice.notebook.pages[0]] };
  };
  const notebookViewer = (view: PrivateBookView, initialPage: number, autoOpen = false) => <BookLifetime key={JSON.stringify([view.book.id, view.book.page_format, view.pages.map((page) => page.storage_path)])} bookId={view.book.id} onDispose={disposeNotebook}><BookDeckViewer
    book={view.book} pages={view.pages} initialPage={initialPage}
    onBookPageChange={handleBookPageChange} onReady={handleNotebookReady}
    autoOpenOnActivate={autoOpen && readyNotebookBookId === view.book.id}
    controlsActive={view.book.id === viewer?.book.id && mode === "book" && (!moving || notebookBusy) && !selectedId && toolbarVisible}
    onList={() => setNotebookListOpen((open) => !open)} listExpanded={notebookListOpen}
    listControls="private-notebook-list" listLabel="Choose a Portfolio notebook" bookMotionClassName={view.book.id === viewer?.book.id ? notebookStage : "is-visible"} /></BookLifetime>;
  const notebookList = <BookLibraryPanel id="private-notebook-list" open={notebookListOpen} loading={loading} scrollRef={notebookScroll} selectedId={selectedNotebookId} onSelect={(id) => void selectNotebook(id)} onClose={closeNotebookList} emptyMessage="No private notebooks configured." books={notebooks.map((notebook) => ({ id: notebook.id, title: notebook.title, preview: { cover: urls[notebook.pages[0]] ? { src: urls[notebook.pages[0]] } : null, lastPage: urls[notebook.pages[notebook.pages.length - 1]] ? { src: urls[notebook.pages[notebook.pages.length - 1]] } : null } }))} />;
  const navigation = <SectionNavigation section="portfolio" title={section?.title || "Portfolio"} onIndex={() => navigate("/")} onList={section?.kind === "notebook" && !viewer?.pages.length ? () => setNotebookListOpen((open) => !open) : undefined} listExpanded={notebookListOpen} listControls="private-notebook-list" listLabel="Choose a Portfolio notebook" />;
  if (!PORTFOLIO_ENABLED || !unlocked) return <Navigate to="/" replace />;
  return <main ref={root} className={`private-portfolio-page public-book-shell is-sketches${PRIVATE_PORTFOLIO_LAB ? " is-portfolio-lab" : ""}`} style={{ touchAction: notebookListOpen ? "pan-y" : "none" }} onPointerDownCapture={(event) => { oceanEntry.onPointerDownCapture(event); start(event); }} onTouchStartCapture={rememberTouch} tabIndex={0} aria-label="Portfolio" aria-describedby="private-portfolio-gestures">
    <style>{libraryStyles}</style>
    {PRIVATE_PORTFOLIO_LAB ? <motion.div ref={navigationFrame} className="private-navigation-frame" aria-hidden={Boolean(selectedId) || oceanEntry.active} initial={false} animate={{ x: selectedId || oceanEntry.active ? size.w + 64 : 0 }} transition={transition}>{navigation}</motion.div> : navigation}
    {notebookList}
    <p id="private-portfolio-gestures" className="sr-only">Swipe up for the next section and down for the previous section. Swipe sideways within grids to change page. Keyboard: Down for the next section, Up for the previous section, Left and Right for grid pages.</p>
    <div className="private-route-content" data-blossom data-private-route-content style={{ position: "absolute", inset: 0 }}>
    {hintLayer}
    {!manifest ? <div className="private-status" role={error ? "alert" : "status"}>{error || <QuietLoadingIndicator label="Portfolio" />}{error && <button type="button" onClick={() => setRevision((value) => value + 1)}>Retry</button>}</div> : <>
      {error && <div className="private-load-error" role="alert">{error}<button type="button" onClick={() => setRevision((value) => value + 1)}>Retry</button></div>}
      {sections.length === 0 && <p className="private-status">No sections configured.</p>}
      {sections.map((entry, index) => {
        if (Math.abs(index - sectionIndex) > 1 && index !== targetSectionIndex) return null;
        const active = index === sectionIndex, memory = getPrivateNotebookMemory(sessionEpoch, entry.id);
        const currentPage = active ? page : Math.min(memory.gridPage, pageCount(sectionProjects(entry)) - 1);
        const books = sectionNotebooks(entry), chosen = books.find((book) => book.id === (active ? selectedNotebookId : memory.selectedId)) ?? books[0], selected = chosen?.id ?? "";
        const selectedIndex = books.findIndex((book) => book.id === selected);
        const cached = active ? viewer : sectionBooks.get(entry.id);
        const snapshot = cached && chosen && cached.book.id === toViewerBook(manifest, {}, chosen).book.id && cached.book.title === chosen.title && cached.book.page_format === chosen.format && cached.pages.length === chosen.pages.length && cached.pages.every((page, index) => page.storage_path === chosen.pages[index]) ? cached : null;
        return <SectionPane key={entry.id} index={index} active={active && (!selectedId || PRIVATE_PORTFOLIO_LAB)} locked={moving || loading} progress={position}>
          {entry.kind === "notebook" ? <motion.div ref={active ? bookPanel : undefined} className="private-book-panel" onAnimationEnd={(event) => { if (active && event.animationName === "public-book-blossom" && event.target instanceof Element && event.target.classList.contains("public-book-stage") && event.target.closest<HTMLElement>("[data-book-deck-id]")?.dataset.bookDeckId === activeViewer.current?.book.id) setNotebookStage("is-visible"); }}>
            {snapshot?.pages.length ? <BookDeckViewport ref={active ? deckRef : undefined} active={deckChoice(selected, entry) ?? { book: snapshot.book, previewUrls: [] }} previous={deckChoice(books[selectedIndex - 1]?.id ?? "", entry)} next={deckChoice(books[selectedIndex + 1]?.id ?? "", entry)} disabled={!active || moving || notebookListOpen || !!selectedId} locked={active && notebookBusy} incoming={active && incomingNotebook ? { choice: deckChoice(incomingNotebook.id, entry) ?? { book: incomingNotebook.view.book, previewUrls: [] }, direction: incomingNotebook.direction, content: notebookViewer(incomingNotebook.view, incomingNotebook.page) } : null} onSelect={(book, direction) => { const choice = notebookChoices.find((item) => item.book.id === book.id); if (choice) void selectNotebook(choice.notebook.id, direction); }}>
              {notebookViewer(snapshot, bookDeckEntry(memory.pages, selected, snapshot.pages.length).page, active && autoOpenBookId === snapshot.book.id && !notebookBusy && !notebookListOpen)}
            </BookDeckViewport> : <p className="private-status">{active ? "No notebook configured" : <QuietLoadingIndicator label="Notebook" />}</p>}
          </motion.div> : <motion.div ref={active ? gridPanel : undefined} className="private-grid-panel">
            {[currentPage - 1, currentPage, currentPage + 1].filter((value) => value >= 0 && value < pageCount(entry.projects)).map((value) => PRIVATE_PORTFOLIO_LAB
              ? <PrivateGridLab key={value} sectionId={entry.id} projects={pageProjects(entry.projects, value)} urls={urls} active={active && value === currentPage && !moving} offset={value - currentPage} progress={active ? pageProgress : idlePageProgress} promoting={active && (promoting || phase.current === "idle")} blossoming reduced={reduced} onOpen={openProject} selectedId={active ? selectedId : null} detailOpen={detailOpen} viewport={size} dialogRef={dialog} onClose={() => setDetailOpen(false)} onReturned={finishDetail} onEdit={editor ? () => setEditing(true) : undefined} feedback={detailError || (detailLoading ? <QuietLoadingIndicator label="Images" /> : null)} onRetry={detailError ? () => setDetailRevision((value) => value + 1) : undefined} loadErrors={Object.fromEntries(entry.projects.map((project) => [project.id, gridErrors[JSON.stringify([entry.id, project.id])]]))} onRetryProject={(id) => { const project = entry.projects.find((item) => item.id === id); if (project) void loadGridProject(entry.id, project); }} />
              : <GridPane key={value} projects={pageProjects(entry.projects, value)} urls={urls} active={active && value === currentPage && !moving && !selectedId} offset={value - currentPage} progress={active ? pageProgress : idlePageProgress} promoting={active && promoting} blossoming={active || targetSectionIndex === index} reduced={reduced} onOpen={openProject} />)}
            {!entry.projects.length && <p className="private-status">No projects configured</p>}
            <motion.div className="private-pagination" initial={false} animate={{ y: PRIVATE_PORTFOLIO_LAB && selectedId ? size.h : 0 }} transition={transition} role="status" aria-live="polite" aria-label={`Page ${currentPage + 1} of ${pageCount(entry.projects)}`}>{currentPage + 1} / {pageCount(entry.projects)}</motion.div>
          </motion.div>}
        </SectionPane>;
      })}
      {notebookError && <div className="private-load-error" role="alert">{notebookError}</div>}
      {!PRIVATE_PORTFOLIO_LAB && <AnimatePresence onExitComplete={() => { setSelectedId(null); setEditing(false); restoreFocus.current?.focus(); }}>
        {detail && detailOpen && <motion.div ref={dialog} key={detail.id} className="private-detail" role="dialog" aria-modal="true" aria-label={detail.title} tabIndex={-1} initial={{ scale: .92 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={transition}>
          <button type="button" className="private-detail-close" aria-label="Torna ai progetti" onClick={() => setDetailOpen(false)}>progetti</button>
          {editor && <button type="button" className="private-detail-edit" aria-label="Modifica progetto" onClick={() => setEditing(true)}><Pencil size={16} strokeWidth={1.25} /></button>}
          <div className="private-detail-media" style={frame}>
            <ArtworkImageCarousel images={detail.images.map((path) => urls[path]).filter(Boolean)} title={detail.title} open active reducedMotion={reduced} width={frame.width} height={frame.height} viewportWidth={size.w}>
              {urls[detail.images[0]] && <DecodedImage src={urls[detail.images[0]]} alt={detail.title} draggable={false} onLoad={(event) => { const image = event.currentTarget; if (image.naturalWidth && image.naturalHeight) setDetailRatio(image.naturalWidth / image.naturalHeight); }} />}
            </ArtworkImageCarousel>
          </div>
          <div className="private-detail-copy"><h1>{detail.title}</h1><p>{detail.description}</p>{detail.year !== undefined && <p>{detail.year}</p>}</div>
          {(detailLoading || detailError) && <div className="private-detail-feedback" role={detailError ? "alert" : "status"}>{detailError || <QuietLoadingIndicator label="Images" />}{detailError && <button type="button" onClick={() => setDetailRevision((value) => value + 1)}>Retry</button>}</div>}
        </motion.div>}
      </AnimatePresence>}
      {editor && detail && editing && <ProjectModal onClose={() => { if (!savingRef.current) setEditing(false); }}><PortfolioProjectEditor key={detail.id} project={detail} onCancel={() => { if (!savingRef.current) setEditing(false); }} onSave={async (project) => {
        if (savingRef.current || !isPortfolioEditor(isAdmin)) return;
        savingRef.current = true; setSaving(true);
        const owner = pool.current;
        try {
          const next = updateSectionProject(manifest, activeSectionId.current, project);
          await savePortfolio(next);
          await ensureMedia(project.images);
          if (alive.current && owner === pool.current) { setManifest(next); setEditing(false); }
        } finally { savingRef.current = false; if (alive.current) setSaving(false); }
      }} sectionId={PRIVATE_PORTFOLIO_LAB ? activeSectionId.current : undefined} /><span className="private-note" role="status">{saving ? <QuietLoadingIndicator label="Saving" /> : null}</span></ProjectModal>}
    </>}
    </div>
    {oceanEntry.layer}
  </main>;
}
