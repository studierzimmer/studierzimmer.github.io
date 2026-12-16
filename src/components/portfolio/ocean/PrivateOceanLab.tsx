import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useReducedMotion } from "framer-motion";
import { PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";
import { preloadOceanAssets } from "@/components/SkyOceanBackground";
import { activateOceanWorld, cancelOceanWorldPreparation, prepareOceanWorld } from "@/components/ocean/oceanWorldHost";
import { useOceanControlsTransition } from "@/components/ocean/useOceanControlsTransition";
import { useInlineSiteEditing } from "@/components/SiteEditControl";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import BookDeckViewer from "@/components/books/BookDeckViewer";
import BookLibraryPanel from "@/components/books/BookLibraryPanel";
import { libraryStyles } from "@/components/books/PublicBookLibrary";
import { PrivateLabProjectMedia } from "@/components/portfolio/PrivateLabProjectMedia";
import { getPortfolioSessionEpoch, isPortfolioUnlocked, PORTFOLIO_CHANGE, resolvePortfolioMedia, toViewerBook, type PortfolioManifest } from "@/services/privatePortfolioRepository";
import { listPublishedCharacters } from "@/services/characterRepository";
import type { Character3D } from "@/types/characters3d";
import { flattenPrivateCatalog, type PrivateCatalogEntry } from "./privateCatalog";
import { setPrivateOceanCatalog } from "./privateOceanCatalogStore";
import "@/styles/ocean-page.css";
import "./private-ocean-lab.css";

export interface PrivateOceanLabProps { root: RefObject<HTMLElement>; manifest: PortfolioManifest; holding: boolean; forceClose?: boolean; canCommit: () => boolean; onCommitted: () => void; onClosed: () => void }
const send = (name: string, detail?: unknown) => window.dispatchEvent(new CustomEvent(name, { detail }));
const frames: Keyframe[] = [{ transform: "scale(0)", offset: 0, easing: "ease" }, { transform: "scale(1.7)", offset: .5, easing: "ease" }, { transform: "scale(.92)", offset: .72, easing: "ease" }, { transform: "scale(9)", offset: .88, easing: "ease" }, { transform: "scale(9)", offset: 1 }];
const timing = { duration: 3000, delay: 1500, easing: "linear", fill: "both" as const };
const PORTAL_LAYER = "data-private-ocean-detail-layer";
const magnifiedBook = () => Boolean(document.querySelector(".public-book-stage.is-magnified,.public-book-viewport.is-zoom-closing"));
const publicSheets = () => import("./publicOceanBooks").then(module => module.publishedOceanPages()).catch(() => []);
// eslint-disable-next-line react-refresh/only-export-components -- Explicit local asset-only warmup, never creates Canvas/audio.
export function preloadPrivateOceanLab(): Promise<void> {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!PRIVATE_PORTFOLIO_LAB || connection?.saveData || connection?.effectiveType?.includes("2g")) return Promise.resolve();
  void publicSheets();
  return preloadOceanAssets();
}
function inputLock(locked: boolean) {
  const host = document.getElementById("global-sky-ocean-bg");
  if (locked) host?.setAttribute("data-private-input-locked", "1");
  else host?.removeAttribute("data-private-input-locked");
  send("private-portfolio-input-lock", { locked });
}
function releaseControls() {
  send("ocean-controls-release"); send("explore-joystick-contact", { active: false }); send("explore-joystick", { x: 0, z: 0 }); send("explore-vertical", { y: 0 }); send("explore-sprint", { active: false });
}
function reverseAnimation(animation: Animation): Promise<unknown> {
  const delay = Number(animation.effect?.getTiming().delay ?? 0);
  if (delay > 0 && typeof animation.currentTime === "number") { animation.effect?.updateTiming({ delay: 0 }); animation.currentTime = Math.max(0, animation.currentTime - delay); }
  animation.playbackRate = -Math.abs(animation.playbackRate || 1);
  if (typeof animation.currentTime === "number" && animation.currentTime <= 0) { animation.pause(); return Promise.resolve(); }
  animation.play(); return animation.finished.catch(() => undefined);
}
function captureSnapshot(root: HTMLElement) {
  const container = document.createElement("div"); container.className = "private-ocean-clones"; container.setAttribute("aria-hidden", "true"); container.inert = true;
  const nodes = [...root.querySelectorAll<HTMLElement>("[data-book-page-id]:not([data-book-page-visible=false]),.private-project-tile,.private-pagination,[data-portfolio-navigation]")].filter(node => {
    const rect = node.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth && getComputedStyle(node).visibility !== "hidden" && getComputedStyle(node).display !== "none";
  });
  const clones = nodes.map(node => {
    const clone = node.cloneNode(true) as HTMLElement, rect = node.getBoundingClientRect(), computed = getComputedStyle(node);
    clone.removeAttribute("id"); clone.querySelectorAll("[id]").forEach(child => child.removeAttribute("id"));
    Object.assign(clone.style, { position: "fixed", inset: "auto", left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px", margin: "0", transform: "none", scale: "1", visibility: "visible", display: computed.display, pointerEvents: "none", font: computed.font, color: computed.color, transformOrigin: "center", animation: "none" });
    container.appendChild(clone); return clone;
  });
  document.body.appendChild(container);
  const app = document.getElementById("root"), stage = root.closest<HTMLElement>(".route-stage");
  const previous = { inert: root.inert, visibility: root.style.visibility, pointerEvents: root.style.pointerEvents, background: root.style.backgroundColor, app: app?.hasAttribute("data-ocean-surface"), stageClass: stage?.classList.contains("is-ocean-surface"), stageBackground: stage?.style.backgroundColor };
  // Capture is complete before mutating any live page/layout/hit target.
  root.inert = true; root.classList.add("is-ocean-held"); root.style.backgroundColor = "transparent"; root.style.visibility = "hidden"; root.style.pointerEvents = "none";
  app?.setAttribute("data-ocean-surface", ""); if (stage) { stage.classList.add("is-ocean-surface"); stage.style.backgroundColor = "transparent"; }
  let restored = false;
  return { container, clones, restore() {
    if (restored) return; restored = true; container.remove();
    root.style.backgroundColor = previous.background; root.style.pointerEvents = previous.pointerEvents;
    if (isPortfolioUnlocked() || !root.isConnected) { root.classList.remove("is-ocean-held"); root.style.visibility = previous.visibility; root.inert = previous.inert; }
    if (app && !previous.app) app.removeAttribute("data-ocean-surface");
    if (stage) { if (!previous.stageClass) stage.classList.remove("is-ocean-surface"); stage.style.backgroundColor = previous.stageBackground ?? ""; }
  } };
}

export default function PrivateOceanLab(props: PrivateOceanLabProps) {
  const latest = useRef(props); latest.current = props;
  const { settings } = useInlineSiteEditing(), reduced = Boolean(useReducedMotion());
  const circle = useRef<SVGCircleElement>(null), machine = useRef<{ close: (immediate?: boolean) => void } | null>(null);
  const [active, setActive] = useState(false), [pending, setPending] = useState(true), [detail, setDetail] = useState<PrivateCatalogEntry | null>(null), [near, setNear] = useState<PrivateCatalogEntry | null>(null);
  const [figures, setFigures] = useState(false), [characters, setCharacters] = useState<Character3D[]>([]), [characterError, setCharacterError] = useState(false), [characterRetry, setCharacterRetry] = useState(0), [detached, setDetached] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 }), [ship, setShip] = useState(false);
  const world = useRef<HTMLElement>(null), apertureMotion = useRef<Animation | null>(null);
  const figuresRef = useRef(false); figuresRef.current = figures;
  const joystick = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null), held = useRef(new Map<number, HTMLElement>());
  const epoch = useRef(getPortfolioSessionEpoch()), seed = useRef(crypto.getRandomValues(new Uint32Array(1))[0]);
  const [privateEntries] = useState(() => flattenPrivateCatalog(props.manifest));
  const catalog = useRef(privateEntries);
  const mask = "private-ocean-" + useId().replace(/:/g, ""), detailRef = useRef(detail); detailRef.current = detail;
  const alive = useRef(true), phase = useRef<"preparing" | "opening" | "active" | "closing">("preparing");
  const snapshotReleased = useRef(false);
  const publishCatalog = useCallback((paused: boolean) => setPrivateOceanCatalog({ entries: catalog.current, epoch: epoch.current, seed: seed.current, paused,
    detailKey: detailRef.current?.key,
    // The mask opens around a stationary stack. The scene multiplies this
    // gate by the actual camera approach, never an independent timeout.
    entrance: () => {
      if (phase.current === "active") return 1;
      if (phase.current !== "closing" || !snapshotReleased.current) return 0;
      const progress = apertureMotion.current?.effect?.getComputedTiming().progress ?? 0;
      return Math.max(0, Math.min(1, (progress - .7) / .3));
    },
    onOpen: entry => {
      if (!alive.current || phase.current !== "active" || !isPortfolioUnlocked()) return;
      releaseControls(); inputLock(true); setDetail(entry); setFigures(false);
    },
    onNearChange: entry => { if (alive.current) setNear(entry); },
  }), []);
  const resetControls = useCallback(() => {
    joystick.current = null;
    held.current.forEach((element, id) => { try { if (element.hasPointerCapture?.(id)) element.releasePointerCapture(id); } catch { /* Ended. */ } });
    held.current.clear(); if (alive.current) setKnob({ x: 0, y: 0 }); releaseControls();
  }, []);
  const controls = useOceanControlsTransition({ enabled: active && !detail, reduced, detached, releaseInputs: resetControls });
  useLayoutEffect(() => {
    if (!PRIVATE_PORTFOLIO_LAB || !props.root.current || !isPortfolioUnlocked()) { latest.current.onClosed(); return; }
    alive.current = true; phase.current = "preparing"; snapshotReleased.current = false;
    const snapshot = captureSnapshot(props.root.current), animations: Animation[] = [], quakes: Animation[] = [];
    let disposed = false, closing = false, committed = false, reducedTimer: number | null = null;
    // Merge once per visit. Never reshuffle a field that the visitor is
    // exploring, or publish a stale response after a cancelled hold.
    void publicSheets().then(pages => {
      if (disposed || closing || committed || !pages.length || !isPortfolioUnlocked() || getPortfolioSessionEpoch() !== epoch.current) return;
      catalog.current = [...privateEntries, ...pages];
      if (phase.current === "opening") publishCatalog(true);
    });
    const stopAnimations = () => { animations.forEach(animation => animation.cancel()); quakes.forEach(animation => animation.cancel()); if (reducedTimer !== null) window.clearTimeout(reducedTimer); };
    const dispose = () => {
      if (disposed) return; disposed = true;
      setPrivateOceanCatalog(null); apertureMotion.current = null; resetControls(); stopAnimations(); cancelOceanWorldPreparation();
      const host = document.getElementById("global-sky-ocean-bg");
      host?.removeAttribute("data-private-archive");
      send("private-archive-view");
      if (host) { host.setAttribute("data-render-active", "0"); host.setAttribute("data-audio-active", "0"); host.setAttribute("data-explore", "0"); host.removeAttribute("data-private-input-locked"); host.style.display = "none"; host.style.visibility = "hidden"; }
      send("explore-mode", { enabled: false }); send("skyocean-audio", { active: false }); send("skyocean-render", { active: false }); send("private-portfolio-input-lock", { locked: false });
      snapshot.restore();
    };
    const close = async (immediate = false) => {
      if (disposed || (closing && !immediate)) return;
      closing = true; phase.current = "closing";
      resetControls(); inputLock(true);
      if (alive.current) { setActive(false); setDetail(null); setPending(false); }
      if (reducedTimer !== null) window.clearTimeout(reducedTimer);
      if (!immediate && isPortfolioUnlocked()) {
        if (committed) publishCatalog(true);
        snapshot.container.style.display = "";
        const returning = animations.map(reverseAnimation);
        snapshot.clones.forEach((clone, index) => {
          if (!quakes[index] || committed) return;
          const { translate, rotate } = getComputedStyle(clone);
          quakes[index].cancel();
          const settle = clone.animate([{ translate, rotate }, { translate: "0px", rotate: "0deg" }], { duration: 180, easing: "ease-out" });
          animations.push(settle); returning.push(settle.finished.catch(() => undefined));
        });
        await Promise.all(returning);
      }
      if (disposed) return;
      dispose(); if (alive.current) latest.current.onClosed();
    };
    machine.current = { close: immediate => { void close(immediate); } };
    if (!reduced) snapshot.clones.forEach((clone, index) => {
      if (!clone.animate) return;
      // Separate properties from the flight transform: a warm world must not
      // cancel the tremor, and an early release can ease out from any frame.
      const tremor = Array.from({ length: 33 }, (_, i) => {
        const force = Math.min(1, i / 18, (32 - i) / 5);
        const sign = (i + index) % 2 ? 1 : -1;
        return { translate: sign * force * 3 + "px " + Math.sin(i * 2.2 + index) * force * 2 + "px", rotate: sign * force * .46 + "deg" };
      });
      quakes.push(clone.animate(tremor, { duration: timing.delay + 380, easing: "linear" }));
    });
    const opened = () => {
      if (disposed || closing) return;
      if (!latest.current.holding || !latest.current.canCommit() || !isPortfolioUnlocked() || getPortfolioSessionEpoch() !== epoch.current) { void close(); return; }
      committed = true; snapshotReleased.current = true; phase.current = "active"; snapshot.container.style.display = "none";
      latest.current.onCommitted(); setPending(false); setActive(true); publishCatalog(false);
      const host = document.getElementById("global-sky-ocean-bg"); host?.setAttribute("data-explore", "1"); host?.setAttribute("data-audio-active", "0"); inputLock(false); send("explore-mode", { enabled: true }); send("skyocean-audio", { active: false });
    };
    void prepareOceanWorld(settings.ocean_environment).then(ready => {
      if (disposed || closing) return;
      if (!ready) { void close(true); return; }
      if (!latest.current.holding || !latest.current.canCommit()) { void close(); return; }
      const host = activateOceanWorld(settings.ocean_environment);
      host.setAttribute("data-private-archive", "1"); host.setAttribute("data-audio-active", "0"); host.setAttribute("data-explore", "0");
      send("private-archive-view");
      inputLock(true); send("skyocean-render", { active: true }); send("skyocean-audio", { active: false });
      phase.current = "opening"; setPending(false); publishCatalog(true);
      if (reduced || !circle.current?.animate) {
        reducedTimer = window.setTimeout(() => { if (circle.current) circle.current.style.transform = "scale(9)"; opened(); }, 4500); return;
      }
      const aperture = circle.current.animate(frames, { ...timing }); apertureMotion.current = aperture; animations.push(aperture);
      snapshot.clones.forEach((clone, index) => {
        const rect = clone.getBoundingClientRect();
        const x = (innerWidth - rect.width) / 2 - rect.left;
        const y = (innerHeight - rect.height) / 2 - rect.top;
        const layer = index - (snapshot.clones.length - 1) / 2;
        const gathered = "translate3d(" + (x + layer * 3) + "px," + (y - layer * 2) + "px," + (-96 - index * 3) + "px) rotate(" + (index % 2 ? 3 : -3) + "deg)";
        if (clone.animate) animations.push(clone.animate([
          { transform: "translate3d(0,0,0) scale(1)", offset: 0 },
          { transform: gathered + " scale(.15)", offset: .48 },
          { transform: gathered + " scale(.09)", offset: .7 },
          { transform: gathered + " scale(0)", offset: .88 },
          { transform: gathered + " scale(0)", offset: 1 },
        ], { ...timing }));
      });
      aperture.finished.then(opened).catch(() => undefined);
    }).catch(() => { void close(true); });
    const privacy = () => { if (!isPortfolioUnlocked() || getPortfolioSessionEpoch() !== epoch.current) void close(true); };
    const cameraState = (event: Event) => { if (alive.current) setDetached(Boolean((event as CustomEvent<{ detached: boolean }>).detail?.detached)); };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !committed || (detailRef.current && magnifiedBook())) return;
      event.preventDefault();
      if (detailRef.current) setDetail(null);
      else if (figuresRef.current) setFigures(false);
      else void close();
    };
    window.addEventListener(PORTFOLIO_CHANGE, privacy); window.addEventListener("ocean-camera-state", cameraState); window.addEventListener("keydown", key); window.addEventListener("blur", resetControls); send("ocean-camera-state-request");
    return () => { alive.current = false; machine.current = null; window.removeEventListener(PORTFOLIO_CHANGE, privacy); window.removeEventListener("ocean-camera-state", cameraState); window.removeEventListener("keydown", key); window.removeEventListener("blur", resetControls); dispose(); };
    // One captured DOM/world transaction per claimed contact, never on a detail re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if ((!props.holding && phase.current !== "active") || props.forceClose) machine.current?.close(); }, [props.holding, props.forceClose]);
  useLayoutEffect(() => {
    if (!PRIVATE_PORTFOLIO_LAB || !active || !detail) return;
    // The existing viewer intentionally portals its controls and zoomed book
    // into body. Raise only this local detail's layers, then restore exactly.
    const body = document.body, previous = body.getAttribute(PORTAL_LAYER);
    body.setAttribute(PORTAL_LAYER, mask);
    return () => {
      if (body.getAttribute(PORTAL_LAYER) !== mask) return;
      if (previous === null) body.removeAttribute(PORTAL_LAYER); else body.setAttribute(PORTAL_LAYER, previous);
    };
  }, [active, detail, mask]);
  useEffect(() => {
    if (!active || phase.current !== "active") return;
    const locked = Boolean(detail || figures);
    inputLock(locked); resetControls(); publishCatalog(locked);
    if (!locked) world.current?.focus({ preventScroll: true });
  }, [active, detail, figures, publishCatalog, resetControls]);
  useEffect(() => {
    if (!active) return;
    const update = (event: Event) => setShip((event as CustomEvent<{ kind: string }>).detail?.kind === "ship");
    window.addEventListener("ocean-active-character-change", update);
    send("ocean-active-character-state-request"); send("ocean-camera-state-request");
    return () => window.removeEventListener("ocean-active-character-change", update);
  }, [active]);
  useEffect(() => {
    if (!figures) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest("[data-ocean-panel],[data-ocean-panel-toggle]")) setFigures(false);
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [figures]);
  useEffect(() => {
    if (!figures || characters.length) return; let live = true;
    void listPublishedCharacters().then(items => { if (live) { setCharacters(items); setCharacterError(false); } }).catch(() => { if (live) setCharacterError(true); });
    return () => { live = false; };
  }, [figures, characters.length, characterRetry]);
  const endJoystick = (id: number, jump = false) => {
    held.current.delete(id); if (joystick.current?.id !== id) return;
    if (jump && !joystick.current.moved && phase.current === "active" && !detail) send("explore-jump");
    joystick.current = null; setKnob({ x: 0, y: 0 }); send("explore-joystick-contact", { active: false }); send("explore-joystick", { x: 0, z: 0 });
  };
  if (!PRIVATE_PORTFOLIO_LAB) return null;
  return <main ref={world} tabIndex={-1} className="ocean-page private-ocean-lab" aria-label="Private ocean portfolio">
    <svg className="ocean-aperture" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><mask id={mask} maskUnits="userSpaceOnUse" x="-100" y="-100" width="300" height="300"><rect x="-100" y="-100" width="300" height="300" fill="white" /><circle ref={circle} cx="50" cy="50" r="9" fill="black" style={{ transform: "scale(0)", transformOrigin: "50px 50px" }} /></mask></defs><rect width="100" height="100" fill={settings.menu_background_color || "#fff"} mask={`url(#${mask})`} /></svg>
    {pending && <div className="private-ocean-pending"><QuietLoadingIndicator label="Preparing ocean" /></div>}
    {active && !detail && <>
      <div className="ocean-tools" data-ocean-control><div ref={controls.tools} className="ocean-tools-inner ocean-controls-scale">
        <button onClick={() => machine.current?.close()}>Exit</button><button data-ocean-panel-toggle aria-expanded={figures} onClick={() => setFigures(value => !value)}>Avatar</button>
        {detached && !figures && <button disabled={controls.phase !== "visible"} onClick={controls.begin}>Re-Center</button>}
        {ship && !figures && <button onClick={() => { if (!controls.busy()) send("ocean-ship-surface"); }}>Surface</button>}
        {near && !figures && <button onClick={() => { resetControls(); inputLock(true); setDetail(near); }}>Enter · {near.title}</button>}
      </div></div>
      {figures && <section data-ocean-control data-ocean-panel className="ocean-figures" aria-label="Choose an avatar">
        {!characters.length && !characterError && <QuietLoadingIndicator label="Loading avatars" />}
        {characterError && <button onClick={() => { setCharacterError(false); setCharacterRetry(value => value + 1); }}>Retry</button>}
        {characters.map(character => <button key={character.id} onClick={() => { resetControls(); send("ocean-character-select", { character }); setFigures(false); }}>{character.name}</button>)}
      </section>}
      <div data-ocean-control className="ocean-movement"><div ref={controls.movement} className="ocean-movement-inner ocean-controls-scale">
        <button className="ocean-movement-descend" aria-label="Move down" onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); held.current.set(event.pointerId, event.currentTarget); send("explore-vertical", { y: -1 }); }} onPointerUp={event => { held.current.delete(event.pointerId); send("explore-vertical", { y: 0 }); }} onPointerCancel={() => send("explore-vertical", { y: 0 })} onLostPointerCapture={() => send("explore-vertical", { y: 0 })}>↓</button>
        <div role="button" aria-label="Move avatar; tap to jump" tabIndex={0} className="ocean-joystick" onKeyDown={event => { if (event.key === "Enter") send("explore-jump"); }} onPointerDown={event => {
          if (joystick.current) return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); held.current.set(event.pointerId, event.currentTarget); joystick.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }; send("explore-joystick-contact", { active: true, pointerId: event.pointerId });
        }} onPointerMove={event => { const origin = joystick.current; if (!origin || origin.id !== event.pointerId) return; const dx = event.clientX - origin.x, dy = event.clientY - origin.y, divisor = Math.max(1, Math.hypot(dx, dy) / 32); if (Math.hypot(dx, dy) > 5) origin.moved = true; const x = dx / divisor, y = dy / divisor; setKnob({ x, y }); send("explore-joystick", { x: x / 32, z: -y / 32 }); }} onPointerUp={event => endJoystick(event.pointerId, true)} onPointerCancel={event => endJoystick(event.pointerId)} onLostPointerCapture={event => endJoystick(event.pointerId)}><span style={{ transform: `translate(${knob.x}px,${knob.y}px)` }} /></div>
        <button className="ocean-movement-ascend" aria-label="Move up" onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); held.current.set(event.pointerId, event.currentTarget); send("explore-vertical", { y: 1 }); }} onPointerUp={event => { held.current.delete(event.pointerId); send("explore-vertical", { y: 0 }); }} onPointerCancel={() => send("explore-vertical", { y: 0 })} onLostPointerCapture={() => send("explore-vertical", { y: 0 })}>↑</button>
        <button className="ocean-movement-roll-left" aria-label="Turn left" onClick={() => send("explore-roll-step", { direction: -1 })}>↶</button><button className="ocean-movement-roll-right" aria-label="Turn right" onClick={() => send("explore-roll-step", { direction: 1 })}>↷</button>
      </div></div>
    </>}
    {detail && <PrivateOceanDetail entry={detail} entries={catalog.current} manifest={props.manifest} reduced={reduced} onClose={() => setDetail(null)} onSelect={setDetail} />}
  </main>;
}

function PrivateOceanDetail({ entry, entries, manifest, reduced, onClose, onSelect }: { entry: PrivateCatalogEntry; entries: PrivateCatalogEntry[]; manifest: PortfolioManifest; reduced: boolean; onClose: () => void; onSelect: (entry: PrivateCatalogEntry) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({}), [pending, setPending] = useState(true), [error, setError] = useState(false), [retry, setRetry] = useState(0), [list, setList] = useState(false), [ratio, setRatio] = useState(1.4);
  const [loadedEntry, setLoadedEntry] = useState<PrivateCatalogEntry | null>(null), [readyBook, setReadyBook] = useState<string | null>(null);
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  const panel = useRef<HTMLDivElement>(null), pages = useRef(new Map<string, number>());
  const notebookHost = useRef<HTMLDivElement>(null);
  const alive = useRef(true), currentBook = useRef<ReturnType<typeof toViewerBook> | null>(null), currentEntry = useRef(entry), visited = useRef(new Set<string>());
  currentEntry.current = entry;
  const pageContact = useRef<{ id: number; x: number; y: number } | null>(null), suppressBackgroundClick = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { const resize = () => setSize({ width: innerWidth, height: innerHeight }); window.addEventListener("resize", resize); return () => window.removeEventListener("resize", resize); }, []);
  useEffect(() => {
    let active = true, release: (() => void) | null = null; const controller = new AbortController(); setPending(true); setError(false); setUrls({}); setList(false); setLoadedEntry(null); setReadyBook(null); pageContact.current = null; suppressBackgroundClick.current = false;
    // Public snapshots already contain their original read-only URLs. Never pass
    // those paths to the private-media RPC or acquire a private blob lease.
    if (entry.publicBook) { setLoadedEntry(entry); setPending(false); return () => { active = false; controller.abort(); }; }
    const paths = entry.notebook?.pages ?? entry.project?.images ?? [];
    void resolvePortfolioMedia(paths, false, controller.signal).then(result => { if (!active || !isPortfolioUnlocked()) { result.release(); return; } release = result.release; setUrls(result.urls); setLoadedEntry(entry); }).catch(() => { if (active && !controller.signal.aborted) setError(true); }).finally(() => { if (active) setPending(false); });
    return () => { active = false; controller.abort(); release?.(); };
  }, [entry, retry]);
  useEffect(() => { panel.current?.focus(); }, [entry]);
  const loading = pending || (!error && loadedEntry !== entry);
  // Native page nodes and their scheduler must survive list/ready/resize renders.
  const book = useMemo(() => !loading && !error ? entry.publicBook ?? (entry.notebook ? toViewerBook(manifest, urls, entry.notebook) : null) : null, [loading, error, entry.publicBook, entry.notebook, manifest, urls]);
  currentBook.current = book;
  const notebookEntry = Boolean(entry.notebook || entry.publicBook);
  const requestedPage = typeof entry.pageIndex === "number" && Number.isFinite(entry.pageIndex) ? Math.min(Math.max(0, Math.floor(entry.pageIndex)), Math.max(0, (book?.pages.length ?? 1) - 1)) : undefined;
  const initialPage = requestedPage ?? pages.current.get(book?.book.id ?? "") ?? 0;
  const nativeReady = Boolean(book && readyBook === book.book.id);
  useLayoutEffect(() => { if (notebookHost.current) notebookHost.current.inert = !nativeReady || list; }, [nativeReady, list, book]);
  const handleBookReady = useCallback((id: string) => { if (alive.current && currentEntry.current === entry && book && currentBook.current === book && book.book.id === id) setReadyBook(id); }, [book, entry]);
  const handleBookPage = useCallback((id: string, page: number) => { pages.current.set(id, page); }, []);
  const toggleList = useCallback(() => setList(value => !value), []);
  const closeList = useCallback(() => setList(false), []);
  const firstOpen = Boolean(nativeReady && book && initialPage === 0 && !visited.current.has(book.book.id));
  useEffect(() => { if (nativeReady && book && initialPage === 0) visited.current.add(book.book.id); }, [nativeReady, book, initialPage]);
  const notebookChoices = entries.filter(item => item.kind === "notebook" && (item.pageIndex ?? 0) === 0);
  const selectedNotebook = notebookChoices.find(item => entry.publicBook ? item.publicBook?.book.id === entry.publicBook.book.id : Boolean(entry.notebook && item.notebook?.id === entry.notebook.id));
  const blockReleasedDrag = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    if (!notebookEntry || !suppressBackgroundClick.current) return false;
    suppressBackgroundClick.current = false; event.preventDefault(); event.stopPropagation(); return true;
  };
  const maxHeight = Math.max(100, Math.min(size.height * .62, size.height - 192));
  const width = Math.min(size.width - 48, 1100, maxHeight * ratio), height = width / ratio;
  return <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={entry.title} data-private-ocean-detail data-ocean-control className="private-ocean-detail"
    onPointerDownCapture={event => { suppressBackgroundClick.current = false; pageContact.current = notebookEntry && (event.target as Element).closest("[data-book-page-id]") ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null; }}
    onPointerMoveCapture={event => { const contact = pageContact.current; if (contact?.id === event.pointerId && Math.hypot(event.clientX - contact.x, event.clientY - contact.y) > 8) suppressBackgroundClick.current = true; }}
    onPointerUpCapture={event => { const contact = pageContact.current; if (contact?.id === event.pointerId) { if (Math.hypot(event.clientX - contact.x, event.clientY - contact.y) > 8) suppressBackgroundClick.current = true; pageContact.current = null; } }}
    onPointerCancelCapture={() => { if (pageContact.current) suppressBackgroundClick.current = true; pageContact.current = null; }}
    onClick={event => { if (blockReleasedDrag(event)) return; if (event.target === event.currentTarget) onClose(); }} onKeyDownCapture={event => {
    if (event.key === "Enter") {
      const target = event.target as Element | null;
      if (event.repeat || event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || list || magnifiedBook() || target?.closest?.("button,a,input,textarea,select,summary,form,video,audio,canvas,iframe,[contenteditable]:not([contenteditable='false']),[role=button],[role=link],[role=textbox],[role=combobox],[role=menuitem],[role=slider],[tabindex]:not([tabindex='-1']),[data-book-comment-ui],[data-book-view-controls],[data-inline-editor],[data-portfolio-annotation]")) return;
      event.preventDefault(); event.stopPropagation(); onClose(); return;
    }
    if (event.key === "Escape" && list) { event.preventDefault(); event.stopPropagation(); closeList(); return; }
    if (event.key === "Escape" && !magnifiedBook()) { event.preventDefault(); event.stopPropagation(); onClose(); }
    if (event.key === "Tab") {
      const selector = "button:not([disabled]):not([tabindex='-1']),a[href],input,textarea,select,[tabindex='0']";
      const controls = [...(panel.current?.querySelectorAll<HTMLElement>(selector) ?? [])];
      if (document.body.hasAttribute(PORTAL_LAYER)) document.querySelectorAll<HTMLElement>(`body[${PORTAL_LAYER}] > .book-view-controls[aria-hidden='false']`).forEach(portal => controls.push(...portal.querySelectorAll<HTMLElement>(selector)));
      if (!controls.length) { event.preventDefault(); return; }
      const first = controls[0], last = controls[controls.length - 1]; if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel.current)) { event.preventDefault(); first.focus(); }
    }
  }}>
    <style>{libraryStyles}</style>
    {loading ? <QuietLoadingIndicator label="Loading item" /> : error ? <button className="private-ocean-detail-error" onClick={() => setRetry(value => value + 1)}>Retry</button> : book ? <div className={`private-ocean-notebook public-book-shell is-sketches${nativeReady ? "" : " is-preparing"}${list ? " is-list-open" : ""}`} aria-busy={!nativeReady} onClick={event => {
      event.stopPropagation();
      if (blockReleasedDrag(event) || event.defaultPrevented || list || magnifiedBook()) return;
      if (!(event.target as Element).closest("[data-book-page-id],button,a,[role=button],.book-view-controls,[role=dialog] > section")) onClose();
    }}>
      {!nativeReady && <div className="private-ocean-notebook-loading"><QuietLoadingIndicator label="Preparing notebook" /></div>}
      <div ref={notebookHost} className="private-ocean-notebook-viewer"><BookDeckViewer key={`${book.book.id}:${entry.key}:${requestedPage ?? "remembered"}`} book={book.book} pages={book.pages} controlsActive={nativeReady} initialPage={initialPage} onReady={handleBookReady} autoOpenOnActivate={firstOpen} onBookPageChange={handleBookPage} onList={toggleList} listExpanded={list} listControls="private-ocean-notebooks" listLabel="Choose a notebook" /></div>
      <BookLibraryPanel id="private-ocean-notebooks" open={list} selectedId={selectedNotebook?.key ?? entry.key} books={notebookChoices.map(item => ({ id: item.key, title: item.title }))} onSelect={id => { const next = notebookChoices.find(item => item.key === id); if (next && id !== entry.key) onSelect(next); closeList(); }} onClose={closeList} />
    </div> : entry.project ? <div className="private-ocean-project" onClick={event => event.stopPropagation()}>
      <PrivateLabProjectMedia project={entry.project} sectionId={entry.sectionId} urls={urls} width={width} height={height} viewportWidth={size.width} open active reducedMotion={reduced} onTogglePreview={onClose} onFirstDimensions={(w, h) => { if (w > 0 && h > 0) setRatio(w / h); }} />
    </div> : null}
  </div>;
}
