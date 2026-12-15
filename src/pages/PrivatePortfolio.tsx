import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type TouchEvent } from "react";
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
import usePrivatePortfolioAnalytics from "@/hooks/usePrivatePortfolioAnalytics";
import { getPortfolioSessionEpoch, getPortfolioNotebooks, isPortfolioEditor, PORTFOLIO_CHANGE, PORTFOLIO_ENABLED, readPortfolio, resolvePortfolioMedia, savePortfolio, toViewerBook, type PortfolioManifest, type PortfolioProject } from "@/services/privatePortfolioRepository";
import "@/styles/private-portfolio.css";
type PrivateBookView = ReturnType<typeof toViewerBook>;
type PrivateIncomingBook = { id: string; view: PrivateBookView; page: number; autoOpen: boolean; direction: BookDeckDirection };

const PER_PAGE = 12;
const excludedTarget = "input,textarea,select,a,[contenteditable=true],[data-book-comment-ui],[data-portfolio-navigation],[data-inline-editor],.decoded-image-retry";
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
function pageCount(projects: PortfolioProject[]) { return Math.max(1, Math.ceil(projects.length / PER_PAGE)); }
function pageProjects(projects: PortfolioProject[], page: number) { return projects.slice(Math.max(0, page) * PER_PAGE, (Math.max(0, page) + 1) * PER_PAGE); }
function bookInteractionOpen() { return !!document.querySelector(".public-book-viewport.is-magnified,.public-book-viewport.is-zoom-closing,.book-comment-focus-overlay,.book-comment-draft-panel"); }
function mediaFrame(ratio: number, width: number, height: number) {
  const w = Math.min(Math.max(80, width - 40), 1100, Math.max(80, height * .56) * ratio);
  return { width: w, height: w / ratio };
}
interface MediaPool { controller: AbortController; urls: Record<string, string>; releases: Array<() => void>; pending: Map<string, Promise<void>> }
function newPool(): MediaPool { return { controller: new AbortController(), urls: Object.create(null), releases: [], pending: new Map() }; }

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
        {urls[project.images[0]] ? <DecodedImage src={urls[project.images[0]]} alt="" draggable={false} /> : <span aria-label="Caricamento immagine">…</span>}
        <button type="button" className="private-project-open" aria-label={`Apri ${project.title}`} onClick={(event) => onOpen(project, event.currentTarget)} />
      </div><span className="private-project-title">{project.title}</span>
    </motion.article>)}</div>
  </motion.div>;
}

export default function PrivatePortfolio() {
  const navigate = useNavigate();
  const unlocked = usePortfolioAccess();
  const { isAdmin, authLoading } = useInlineSiteEditing();
  const editor = isPortfolioEditor(isAdmin);
  const sessionEpoch = getPortfolioSessionEpoch(), sessionMemory = getPrivateNotebookMemory(sessionEpoch);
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
  const [mode, setMode] = useState<"book" | "grid">("book"), [targetMode, setTargetMode] = useState<"book" | "grid">("book");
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
  const pool = useRef(newPool()), alive = useRef(true), sequence = useRef(0), phase = useRef<"idle" | "drag" | "mode" | "page" | "notebook">("idle");
  const animation = useRef<{ stop: () => void } | null>(null), savingRef = useRef(false);
  const selectedRef = useRef(selectedId), currentSize = useRef(size), pageMemory = useRef<Record<string, number>>(sessionMemory.pages), previousPage = useRef(0);
  const selectedNotebook = useRef(selectedNotebookId), notebookRequest = useRef(0);
  const notebookMemory = useRef(sessionMemory);
  if (notebookMemory.current !== sessionMemory) { notebookMemory.current = sessionMemory; pageMemory.current = sessionMemory.pages; selectedNotebook.current = sessionMemory.selectedId; }
  const deckRef = useRef<BookDeckHandle>(null), notebookAbort = useRef<AbortController | null>(null);
  const notebookLoadingId = useRef<string | null>(null);
  const notebookScroll = useRef<HTMLDivElement>(null);
  const notebookReady = useRef<{ id: string; finish: (ready: boolean) => void } | null>(null);
  const pendingNotebook = useRef<{ id: string; direction?: BookDeckDirection } | null>(null);
  const selectNotebookRef = useRef<(id: string, direction?: BookDeckDirection) => Promise<void>>();
  const activeViewer = useRef(viewer); activeViewer.current = viewer;
  const restoreFocus = useRef<HTMLElement | null>(null), suppressClick = useRef(0);
  const position = useMotionValue(0), pageProgress = useMotionValue(0);
  const bookY = useTransform(position, (value) => `${-value * 100}%`), gridY = useTransform(position, (value) => `${(1 - value) * 100}%`);
  selectedRef.current = selectedId; currentSize.current = size;
  const count = pageCount(manifest?.projects ?? []), promoting = previousPage.current !== page;
  const notebooks = manifest ? getPortfolioNotebooks(manifest) : [];
  const notebookChoices = useMemo(() => manifest ? getPortfolioNotebooks(manifest).map((notebook) => ({ notebook, book: toViewerBook(manifest, {}, notebook).book })) : [], [manifest]);
  const notebookChoicesRef = useRef(notebookChoices); notebookChoicesRef.current = notebookChoices;
  const trackPrivate = usePrivatePortfolioAnalytics({ unlocked, loaded: Boolean(manifest) && !loading, mode,
    bookReady: Boolean(viewer?.pages.length) && readyNotebookBookId === viewer?.book.id && notebookStage === "is-visible",
    ownerOrAuthPending: isAdmin || editor || authLoading !== false });
  const detail = manifest?.projects.find((project) => project.id === selectedId);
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
    setMode("book"); setTargetMode("book"); setMoving(false);
    notebookRequest.current++; setNotebookListOpen(false); setNotebookBusy(false); setNotebookError("");
    notebookAbort.current?.abort(); notebookReady.current?.finish(false); pendingNotebook.current = null; notebookLoadingId.current = null;
    setIncomingNotebook(null); setAutoOpenBookId(null); setReadyNotebookBookId(null); setNotebookStage("is-outside");
    setUrls({}); setManifest(null); setViewer(null); setSelectedId(null); setDetailOpen(false); setEditing(false);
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
  useEffect(() => {
    if (!manifest || !notebookListOpen || !notebookScroll.current) return;
    let active = true, running = 0;
    const queued: string[] = [], requested = new Set<string>();
    const pump = () => {
      while (active && running < 2 && queued.length) {
        const id = queued.shift()!, notebook = getPortfolioNotebooks(manifest).find((item) => item.id === id);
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
  }, [manifest, notebookListOpen, ensureMedia]);
  useEffect(() => {
    if (!manifest || notebookListOpen || mode !== "book") return;
    const choices = getPortfolioNotebooks(manifest), index = choices.findIndex((choice) => choice.id === selectedNotebookId);
    const paths = [choices[index - 1], choices[index + 1]].filter(Boolean).flatMap((choice) => [choice.pages[0], choice.pages[choice.pages.length - 1]]).filter(Boolean);
    void ensureMedia(paths).catch(() => undefined);
  }, [manifest, selectedNotebookId, notebookListOpen, mode, ensureMedia]);
  useEffect(() => {
    if (!PORTFOLIO_ENABLED || !unlocked) return;
    const ticket = ++sequence.current, owner = pool.current;
    let active = true;
    setLoading(true); setError("");
    void (async () => {
      try {
        const next = await readPortfolio(editor);
        if (!active || !alive.current || ticket !== sequence.current || owner !== pool.current) return;
        const available = getPortfolioNotebooks(next), chosen = available.find((book) => book.id === selectedNotebook.current) ?? available[0];
        const assets = await ensureMedia(chosen?.pages ?? []);
        if (!active || !alive.current || ticket !== sequence.current || owner !== pool.current) return;
        const prepared = chosen ? toViewerBook(next, assets, chosen) : null;
        const entry = chosen ? bookDeckEntry(pageMemory.current, chosen.id, chosen.pages.length) : null;
        if (prepared && entry) await prepareBookDeckPages(prepared.pages, entry.page, owner.controller.signal);
        if (!active || !alive.current || ticket !== sequence.current || owner !== pool.current) return;
        selectedNotebook.current = chosen?.id ?? ""; notebookMemory.current.selectedId = selectedNotebook.current; setSelectedNotebookId(selectedNotebook.current);
        if (chosen && entry) pageMemory.current[chosen.id] = entry.page;
        setNotebookStage(activeViewer.current ? "is-visible" : "is-outside");
        setManifest(next); setViewer(prepared); setAutoOpenBookId(entry?.autoOpen ? prepared?.book.id ?? null : null); setPage((value) => Math.min(value, pageCount(next.projects) - 1));
      } catch (failure) { if (active && alive.current && ticket === sequence.current) setError(errorMessage(failure)); }
      finally { if (active && alive.current && ticket === sequence.current) setLoading(false); }
    })();
    return () => { active = false; };
  }, [unlocked, editor, sessionEpoch, revision, ensureMedia]);
  useEffect(() => {
    if (!manifest || !unlocked) return;
    let active = true;
    void ensureMedia(pageProjects(manifest.projects, page).map((project) => project.images[0])).catch((failure) => { if (active && alive.current) setError(errorMessage(failure)); });
    return () => { active = false; };
  }, [manifest, page, unlocked, ensureMedia]);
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
    if (gridPanel.current) gridPanel.current.inert = mode !== "grid" || moving || !!selectedId;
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
  const show = useCallback(async (next: "book" | "grid") => {
    if (!manifest || (phase.current !== "idle" && phase.current !== "drag") || selectedRef.current || bookInteractionOpen() || next === mode) return;
    const dragged = phase.current === "drag";
    phase.current = "mode"; setMoving(true); setTargetMode(next);
    const owner = pool.current;
    try {
      if (next === "grid") await ensureMedia(pageProjects(manifest.projects, page).map((project) => project.images[0]));
      if (!alive.current || owner !== pool.current) return;
      const completed = await move(position, next === "grid" ? 1 : 0);
      if (completed && alive.current && owner === pool.current) { if (dragged) suppressClick.current = Date.now() + 350; setMode(next); phase.current = "idle"; setMoving(false); }
    } catch (failure) { if (alive.current && owner === pool.current) { if (dragged) suppressClick.current = Date.now() + 350; position.set(mode === "grid" ? 1 : 0); setTargetMode(mode); setError(errorMessage(failure)); phase.current = "idle"; setMoving(false); } }
  }, [manifest, mode, page, ensureMedia, move, position]);
  const nextPage = useCallback(async (delta: number) => {
    if (!manifest || mode !== "grid" || (phase.current !== "idle" && phase.current !== "drag") || selectedRef.current) return;
    const dragged = phase.current === "drag";
    const next = Math.max(0, Math.min(count - 1, page + delta));
    phase.current = "page"; setMoving(true);
    const owner = pool.current;
    try {
      if (next !== page) await ensureMedia(pageProjects(manifest.projects, next).map((project) => project.images[0]));
      if (!alive.current || owner !== pool.current) return;
      const completed = await move(pageProgress, next === page ? 0 : next > page ? -1 : 1);
      if (completed && alive.current && owner === pool.current) { if (dragged) suppressClick.current = Date.now() + 350; setPage(next); phase.current = "idle"; setMoving(false); }
    } catch (failure) { if (alive.current && owner === pool.current) { if (dragged) suppressClick.current = Date.now() + 350; pageProgress.set(0); setError(errorMessage(failure)); phase.current = "idle"; setMoving(false); } }
  }, [manifest, mode, count, page, ensureMedia, move, pageProgress]);
  const closeNotebookList = useCallback(() => {
    setNotebookListOpen(false);
  }, []);
  const handleBookPageChange = useCallback((bookId: string, value: number) => {
    if (activeViewer.current?.book.id !== bookId) return;
    const choice = notebookChoicesRef.current.find((entry) => entry.book.id === bookId);
    if (choice) pageMemory.current[choice.notebook.id] = value;
  }, []);
  const handleNotebookReady = useCallback((bookId: string) => {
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
  const selectNotebook = useCallback(async (id: string, requestedDirection?: BookDeckDirection) => {
    if (!manifest || (phase.current !== "idle" && phase.current !== "notebook")) return;
    const next = getPortfolioNotebooks(manifest).find((book) => book.id === id);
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
  }, [manifest, ensureMedia, notebookChoices, waitNotebookReady, trackPrivate]);
  selectNotebookRef.current = selectNotebook;
  const gesture = useRef<{ id: number; x: number; y: number; axis: "x" | "y" | null; kind: string; touchId: number | null; owner: HTMLElement } | null>(null);
  const nativeBlock = useRef<{ kind: string; touchId: number | null } | null>(null);
  const nativeReleaseTimer = useRef<number | null>(null);
  const start = (event: PointerEvent<HTMLElement>) => {
    if (phase.current !== "idle" || selectedRef.current || notebookListOpen || loading || !event.isPrimary || event.button !== 0 || bookInteractionOpen()) return;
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
        } else if (Math.abs(dx) > Math.abs(dy) * 1.25 && mode === "grid") current.axis = "x";
        else if (Math.abs(dx) > Math.abs(dy) * 1.25) { gesture.current = null; return; }
        else return;
        phase.current = "drag"; setMoving(true);
        try { current.owner?.setPointerCapture(current.id); } catch { /* Window handlers still finish a contact that ended before capture. */ }
      }
      if (!current.axis) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (current.axis === "y") {
        const value = (mode === "book" ? 0 : 1) - dy / Math.max(1, currentSize.current.h);
        position.set(value < 0 ? value * .18 : value > 1 ? 1 + (value - 1) * .18 : value);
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
      if (event.type !== "pointercancel" && current.axis === "y" && ((mode === "book" && dy < -75) || (mode === "grid" && dy > 75))) { void show(mode === "book" ? "grid" : "book"); return; }
      if (event.type !== "pointercancel" && current.axis === "x" && Math.abs(dx) > Math.max(48, currentSize.current.w * .12)) { void nextPage(dx < 0 ? 1 : -1); return; }
      void move(current.axis === "x" ? pageProgress : position, current.axis === "x" ? 0 : mode === "book" ? 0 : 1).then(() => { if (alive.current) { suppressClick.current = Date.now() + 350; phase.current = "idle"; setMoving(false); } });
    };
    const cancel = () => {
      const current = gesture.current;
      gesture.current = null;
      try { if (current?.owner?.hasPointerCapture(current.id)) current.owner.releasePointerCapture(current.id); } catch { /* Contact already ended. */ }
      releaseNative();
      if (phase.current !== "drag") return;
      animation.current?.stop(); position.set(mode === "book" ? 0 : 1); pageProgress.set(0); phase.current = "idle"; if (alive.current) setMoving(false);
    };
    const hidden = () => { if (document.hidden) cancel(); };
    const compatibilityEvents = ["mousemove", "mouseup", "touchmove", "touchend", "touchcancel"];
    compatibilityEvents.forEach((name) => window.addEventListener(name, blockNative, { passive: false, capture: true }));
    window.addEventListener("pointermove", pointerMove, { passive: false, capture: true }); window.addEventListener("pointerup", finish, true); window.addEventListener("pointercancel", finish, true);
    window.addEventListener("blur", cancel); document.addEventListener("visibilitychange", hidden);
    return () => { cancel(); compatibilityEvents.forEach((name) => window.removeEventListener(name, blockNative, true)); window.removeEventListener("pointermove", pointerMove, true); window.removeEventListener("pointerup", finish, true); window.removeEventListener("pointercancel", finish, true); window.removeEventListener("blur", cancel); document.removeEventListener("visibilitychange", hidden); };
  }, [mode, page, count, position, pageProgress, show, nextPage, move, viewer]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && notebookListOpen) { event.preventDefault(); closeNotebookList(); return; }
      if (editing || notebookListOpen || (event.target as Element | null)?.closest(excludedTarget) || bookInteractionOpen()) return;
      if (event.key === "Escape" && selectedRef.current) { event.preventDefault(); setDetailOpen(false); return; }
      if (selectedRef.current || phase.current !== "idle" || loading) return;
      if (event.key === "ArrowDown" && mode === "book") { event.preventDefault(); void show("grid"); }
      else if (event.key === "ArrowUp" && mode === "grid") { event.preventDefault(); void show("book"); }
      else if (mode === "grid" && (event.key === "ArrowRight" || event.key === "ArrowLeft")) { event.preventDefault(); void nextPage(event.key === "ArrowRight" ? 1 : -1); }
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [editing, notebookListOpen, loading, mode, show, nextPage, closeNotebookList]);
  useEffect(() => {
    if (!detailOpen || !dialog.current || editing) return;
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
  }, [detailOpen, editing]);
  const openProject = (project: PortfolioProject, button: HTMLButtonElement) => {
    if (phase.current !== "idle" || Date.now() < suppressClick.current) return;
    const image = button.closest(".private-project-preview")?.querySelector("img");
    setDetailRatio(image?.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1);
    restoreFocus.current = button; setSelectedId(project.id); setDetailOpen(true);
    trackPrivate("project_open");
  };
  const deckChoice = (id: string): BookDeckChoice | null => {
    const choice = notebookChoices.find((entry) => entry.notebook.id === id);
    if (!choice) return null;
    const entry = bookDeckEntry(pageMemory.current, id, choice.notebook.pages.length);
    return { book: choice.book, previewUrls: [entry.page, entry.page + 1].map((index) => urls[choice.notebook.pages[index]]).filter(Boolean), edgeUrl: urls[choice.notebook.pages[0]] };
  };
  const activeNotebookIndex = notebookChoices.findIndex((entry) => entry.notebook.id === selectedNotebookId);
  const notebookViewer = (view: PrivateBookView, initialPage: number, autoOpen = false) => <BookDeckViewer
    book={view.book} pages={view.pages} initialPage={initialPage}
    onBookPageChange={handleBookPageChange} onReady={handleNotebookReady}
    autoOpenOnActivate={autoOpen && readyNotebookBookId === view.book.id}
    controlsActive={view.book.id === viewer?.book.id && mode === "book" && (!moving || notebookBusy) && !selectedId && toolbarVisible}
    onList={() => setNotebookListOpen((open) => !open)} listExpanded={notebookListOpen}
    listControls="private-notebook-list" listLabel="Scegli un notebook del Portfolio" bookMotionClassName={view.book.id === viewer?.book.id ? notebookStage : "is-visible"} />;
  const notebookList = <BookLibraryPanel id="private-notebook-list" open={notebookListOpen} loading={loading} scrollRef={notebookScroll} selectedId={selectedNotebookId} onSelect={(id) => void selectNotebook(id)} onClose={closeNotebookList} emptyMessage="Nessun notebook privato configurato." books={notebooks.map((notebook) => ({ id: notebook.id, title: notebook.title, preview: { cover: urls[notebook.pages[0]] ? { src: urls[notebook.pages[0]] } : null, lastPage: urls[notebook.pages[notebook.pages.length - 1]] ? { src: urls[notebook.pages[notebook.pages.length - 1]] } : null } }))} />;
  if (!PORTFOLIO_ENABLED || !unlocked) return <Navigate to="/" replace />;
  return <main ref={root} className="private-portfolio-page public-book-shell is-sketches" style={{ touchAction: notebookListOpen ? "pan-y" : "none" }} onPointerDownCapture={start} onTouchStartCapture={rememberTouch} tabIndex={0} aria-label="Portfolio" aria-describedby="private-portfolio-gestures">
    <style>{libraryStyles}</style>
    <SectionNavigation section="portfolio" title="Portfolio" onIndex={() => navigate("/")} onList={!viewer?.pages.length ? () => setNotebookListOpen((open) => !open) : undefined} listExpanded={notebookListOpen} listControls="private-notebook-list" listLabel="Scegli un notebook del Portfolio" />
    {notebookList}
    <p id="private-portfolio-gestures" className="sr-only">Trascina verso l’alto per i progetti e verso il basso per il quaderno. Nei progetti trascina lateralmente per cambiare pagina. Tastiera: freccia giù per i progetti, freccia su per il quaderno, frecce destra e sinistra per le pagine.</p>
    {!manifest ? <div className="private-status" role={error ? "alert" : "status"}>{error || "Caricamento…"}{error && <button type="button" onClick={() => setRevision((value) => value + 1)}>riprova</button>}</div> : <>
      {error && <div className="private-load-error" role="alert">{error}<button type="button" onClick={() => setRevision((value) => value + 1)}>riprova</button></div>}
      <motion.div ref={bookPanel} className="private-book-panel" style={{ y: bookY, pointerEvents: mode === "book" && !moving && !selectedId ? "auto" : "none" }} aria-hidden={mode !== "book" || !!selectedId} onAnimationEnd={(event) => { if (event.animationName === "public-book-blossom" && event.target instanceof Element && event.target.classList.contains("public-book-stage") && event.target.closest<HTMLElement>("[data-book-deck-id]")?.dataset.bookDeckId === activeViewer.current?.book.id) setNotebookStage("is-visible"); }}>
        {viewer && viewer.pages.length ? <BookDeckViewport ref={deckRef} active={deckChoice(selectedNotebookId) ?? { book: viewer.book, previewUrls: [] }} previous={deckChoice(notebookChoices[activeNotebookIndex - 1]?.notebook.id ?? "")} next={deckChoice(notebookChoices[activeNotebookIndex + 1]?.notebook.id ?? "")} disabled={mode !== "book" || moving || notebookListOpen || !!selectedId} locked={notebookBusy} incoming={incomingNotebook ? { choice: deckChoice(incomingNotebook.id) ?? { book: incomingNotebook.view.book, previewUrls: [] }, direction: incomingNotebook.direction, content: notebookViewer(incomingNotebook.view, incomingNotebook.page) } : null} onSelect={(book, direction) => { const choice = notebookChoices.find((entry) => entry.book.id === book.id); if (choice) void selectNotebook(choice.notebook.id, direction); }}>
          {notebookViewer(viewer, bookDeckEntry(pageMemory.current, selectedNotebookId, viewer.pages.length).page, autoOpenBookId === viewer.book.id && !notebookBusy && !notebookListOpen && mode === "book")}
        </BookDeckViewport> : <p className="private-status">Nessun notebook configurato</p>}
      </motion.div>
      <motion.div ref={gridPanel} className="private-grid-panel" style={{ y: gridY, pointerEvents: mode === "grid" && !moving && !selectedId ? "auto" : "none" }} aria-hidden={mode !== "grid" || !!selectedId}>
        {[page - 1, page, page + 1].filter((value) => value >= 0 && value < count).map((value) => <GridPane key={value} projects={pageProjects(manifest.projects, value)} urls={urls} active={value === page && mode === "grid" && !moving && !selectedId} offset={value - page} progress={pageProgress} promoting={promoting} blossoming={mode === "grid" || targetMode === "grid"} reduced={reduced} onOpen={openProject} />)}
        {!manifest.projects.length && <p className="private-status">Nessun progetto configurato</p>}
        <div className="private-pagination" role="status" aria-live="polite" aria-label={`Pagina ${page + 1} di ${count}`}>{page + 1} / {count}</div>
      </motion.div>
      {notebookError && <div className="private-load-error" role="alert">{notebookError}</div>}
      <AnimatePresence onExitComplete={() => { setSelectedId(null); setEditing(false); restoreFocus.current?.focus(); }}>
        {detail && detailOpen && <motion.div ref={dialog} key={detail.id} className="private-detail" role="dialog" aria-modal="true" aria-label={detail.title} tabIndex={-1} initial={{ scale: .92 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={transition}>
          <button type="button" className="private-detail-close" aria-label="Torna ai progetti" onClick={() => setDetailOpen(false)}>progetti</button>
          {editor && <button type="button" className="private-detail-edit" aria-label="Modifica progetto" onClick={() => setEditing(true)}><Pencil size={16} strokeWidth={1.25} /></button>}
          <div className="private-detail-media" style={frame}>
            <ArtworkImageCarousel images={detail.images.map((path) => urls[path]).filter(Boolean)} title={detail.title} open active reducedMotion={reduced} width={frame.width} height={frame.height} viewportWidth={size.w}>
              {urls[detail.images[0]] && <DecodedImage src={urls[detail.images[0]]} alt={detail.title} draggable={false} onLoad={(event) => { const image = event.currentTarget; if (image.naturalWidth && image.naturalHeight) setDetailRatio(image.naturalWidth / image.naturalHeight); }} />}
            </ArtworkImageCarousel>
          </div>
          <div className="private-detail-copy"><h1>{detail.title}</h1><p>{detail.description}</p></div>
          {(detailLoading || detailError) && <div className="private-detail-feedback" role={detailError ? "alert" : "status"}>{detailError || "Caricamento immagini…"}{detailError && <button type="button" onClick={() => setDetailRevision((value) => value + 1)}>riprova</button>}</div>}
        </motion.div>}
      </AnimatePresence>
      {editor && detail && editing && <ProjectModal onClose={() => { if (!savingRef.current) setEditing(false); }}><PortfolioProjectEditor key={detail.id} project={detail} onCancel={() => { if (!savingRef.current) setEditing(false); }} onSave={async (project) => {
        if (savingRef.current || !isPortfolioEditor(isAdmin)) return;
        savingRef.current = true; setSaving(true);
        const owner = pool.current;
        try {
          const next = { ...manifest, projects: manifest.projects.map((item) => item.id === project.id ? project : item) };
          await savePortfolio(next);
          await ensureMedia(project.images);
          if (alive.current && owner === pool.current) { setManifest(next); setEditing(false); }
        } finally { savingRef.current = false; if (alive.current) setSaving(false); }
      }} /><span className="private-note" role="status">{saving ? "Salvataggio…" : ""}</span></ProjectModal>}
    </>}
  </main>;
}
