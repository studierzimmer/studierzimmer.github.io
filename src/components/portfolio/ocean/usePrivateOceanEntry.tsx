import { useCallback, useEffect, useRef, useState, type ComponentType, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";
import { getPortfolioSessionEpoch, isPortfolioUnlocked, type PortfolioManifest } from "@/services/privatePortfolioRepository";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import type { PrivateOceanLabProps } from "./PrivateOceanLab";
interface Options { root: RefObject<HTMLElement>; manifest: PortfolioManifest | null; enabled: boolean; bookId?: string; onClaim: () => boolean; onRelease: () => void }
type Contact = { id: number; bookId?: string; x: number; y: number; touch: boolean; touchId: number | null; owned: boolean; ended: boolean; released: boolean; committed: boolean; timer: number; epoch: number };
const blocked = () => Boolean(document.querySelector(".public-book-viewport.is-magnified,.public-book-viewport.is-zoom-closing,.book-comment-focus-overlay,.book-comment-draft-panel,[data-private-ocean-detail]"));

/** Local alternate gesture: the first2s leave native page events untouched. */
export function usePrivateOceanEntry(options: Options) {
  const latest = useRef(options); latest.current = options;
  const contact = useRef<Contact | null>(null), native = useRef<Contact | null>(null), releaseTimer = useRef<number | null>(null);
  const [session, setSession] = useState<{ id: number; holding: boolean; close: boolean; manifest: PortfolioManifest } | null>(null);
  const [Lab, setLab] = useState<ComponentType<PrivateOceanLabProps> | null>(null);
  const generation = useRef(0), alive = useRef(true), layerActive = useRef(false);
  const capture = useRef<{ node: HTMLElement; id: number } | null>(null), consumedClick = useRef<number | null>(null), consumedTouch = useRef(false);
  const releaseCapture = useCallback(() => {
    const owner = capture.current; capture.current = null;
    try { if (owner?.node.hasPointerCapture?.(owner.id)) owner.node.releasePointerCapture(owner.id); } catch { /* The browser may already have released it. */ }
  }, []);
  const clearNative = useCallback(() => { native.current = null; releaseCapture(); if (releaseTimer.current !== null) window.clearTimeout(releaseTimer.current); releaseTimer.current = null; }, [releaseCapture]);
  const reset = useCallback(() => {
    if (contact.current) window.clearTimeout(contact.current.timer);
    // A fast reverse may close before the physical release. Keep its one native
    // compatibility stream guarded until that release, not until the UI closes.
    contact.current = null; const owned = layerActive.current; layerActive.current = false;
    if (alive.current) setSession(null); if (owned) latest.current.onRelease();
  }, []);
  const cancel = useCallback((force = false) => {
    const current = contact.current;
    if (current) { window.clearTimeout(current.timer); current.ended = true; }
    if (current?.owned || layerActive.current) { if (alive.current) setSession(previous => previous ? { ...previous, holding: false, close: force || previous.close } : previous); }
    else contact.current = null;
  }, []);
  useEffect(() => {
    if (!PRIVATE_PORTFOLIO_LAB || !options.enabled) return;
    let active = true;
    void import("./PrivateOceanLab").then(module => { if (active && alive.current) setLab(() => module.default); if (active) void module.preloadPrivateOceanLab().catch(() => undefined); }).catch(() => { if (layerActive.current) reset(); });
    return () => { active = false; };
  }, [options.enabled, reset]);
  useEffect(() => {
    alive.current = true;
    const move = (event: globalThis.PointerEvent) => {
      const current = contact.current; if (!current || current.id !== event.pointerId) return;
      if (!current.committed && !current.ended && (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 8 || blocked())) {
        // A claimed contact still owns native compatibility events while the
        // aperture reverses; it must never hand a cancelled flip back.
        if (current.owned) { if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation(); }
        cancel(); return;
      }
      if (current.owned && !current.ended) { if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation(); }
    };
    const end = (event: globalThis.PointerEvent) => {
      const current = contact.current ?? native.current; if (!current || current.id !== event.pointerId || current.released) return;
      window.clearTimeout(current.timer); current.ended = true; current.released = true;
      if (contact.current === current) contact.current = null;
      if (!current.owned) return;
      if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation();
      releaseCapture();
      releaseTimer.current = window.setTimeout(clearNative, 500);
      if (alive.current && layerActive.current) setSession(previous => previous ? { ...previous, holding: false } : previous);
    };
    const down = (event: globalThis.PointerEvent) => {
      const owner = native.current, independentMouse = owner?.touch && event.pointerType === "mouse";
      if (event.isPrimary && (!owner || owner.released || independentMouse)) { consumedClick.current = null; consumedTouch.current = false; if (owner?.released) clearNative(); }
      if (contact.current && !contact.current.committed && contact.current.id !== event.pointerId) cancel();
    };
    const touch = (event: TouchEvent) => {
      const current = contact.current;
      if (current?.touch && current.touchId === null && event.changedTouches.length) current.touchId = event.changedTouches[0].identifier;
      if (event.touches.length > 1 && current && !current.committed) cancel();
    };
    const compatibility = (event: Event) => {
      // Some touch streams append a mouse down/up before their click. Keep
      // that same consumed contact from re-arming PageFlip after touchend.
      if (!event.type.startsWith("touch") && consumedTouch.current && consumedClick.current !== null) { if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation(); return; }
      const owner = native.current; if (!owner || event.type.startsWith("touch") !== owner.touch) return;
      if (owner.touch && owner.touchId !== null && !Array.from((event as TouchEvent).changedTouches).some(point => point.identifier === owner.touchId)) return;
      if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation();
      if (["mouseup", "touchend", "touchcancel"].includes(event.type)) clearNative();
    };
    const blur = () => { if (!contact.current?.committed) cancel(); }, hidden = () => { if (document.hidden) blur(); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && contact.current && !contact.current.committed) cancel(); };
    const click = (event: Event) => {
      const id = consumedClick.current; if (id === null) return;
      if ((event as MouseEvent).detail === 0) return; // Keyboard activation is not the consumed physical release.
      const pointerId = (event as globalThis.PointerEvent).pointerId;
      if (typeof pointerId === "number" && pointerId >= 0 && pointerId !== id) return;
      consumedClick.current = null; consumedTouch.current = false; if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation();
    };
    const contextMenu = (event: Event) => {
      if (!contact.current || contact.current.released || !latest.current.root.current?.contains(event.target as Node)) return;
      if (event.cancelable) event.preventDefault(); event.stopImmediatePropagation();
    };
    const exit = () => cancel(true), compatibilityEvents = ["mousedown", "mousemove", "mouseup", "touchmove", "touchend", "touchcancel"];
    window.addEventListener("pointerdown", down, true); window.addEventListener("pointermove", move, { capture: true, passive: false }); window.addEventListener("pointerup", end, true); window.addEventListener("pointercancel", end, true); window.addEventListener("touchstart", touch, { capture: true, passive: true });
    compatibilityEvents.forEach(name => window.addEventListener(name, compatibility, { capture: true, passive: false }));
    window.addEventListener("blur", blur); document.addEventListener("visibilitychange", hidden); window.addEventListener("keydown", escape, true); window.addEventListener("portfolio:before-exit", exit);
    window.addEventListener("click", click, true); window.addEventListener("dblclick", click, true); window.addEventListener("contextmenu", contextMenu, true);
    return () => {
      alive.current = false;
      // This is a request-generation counter, not a rendered DOM ref.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++; reset(); clearNative(); consumedClick.current = null; consumedTouch.current = false;
      window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerup", end, true); window.removeEventListener("pointercancel", end, true); window.removeEventListener("touchstart", touch, true);
      compatibilityEvents.forEach(name => window.removeEventListener(name, compatibility, true)); window.removeEventListener("blur", blur); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("keydown", escape, true); window.removeEventListener("portfolio:before-exit", exit);
      window.removeEventListener("click", click, true); window.removeEventListener("dblclick", click, true); window.removeEventListener("contextmenu", contextMenu, true);
    };
  }, [cancel, clearNative, reset, releaseCapture]);
  const onPointerDownCapture = useCallback((event: PointerEvent<HTMLElement>) => {
    const current = latest.current, target = event.target as Element;
    if (!PRIVATE_PORTFOLIO_LAB || !current.enabled || !current.manifest || contact.current || layerActive.current || (native.current && !native.current.released) || !event.isPrimary || event.button !== 0 || !isPortfolioUnlocked() || blocked() || target.closest("button,a,input,textarea,select,[contenteditable=true],[data-book-comment-ui],[data-portfolio-navigation]") || (current.bookId && !target.closest("[data-book-page-id]"))) return;
    const record: Contact = { id: event.pointerId, bookId: current.bookId, x: event.clientX, y: event.clientY, touch: event.pointerType === "touch", touchId: null, owned: false, ended: false, released: false, committed: false, timer: 0, epoch: getPortfolioSessionEpoch() };
    record.timer = window.setTimeout(() => {
      const next = latest.current;
      if (contact.current !== record || record.ended) return;
      if (!next.enabled || !next.manifest || next.bookId !== record.bookId || !next.root.current?.isConnected || blocked() || !isPortfolioUnlocked() || getPortfolioSessionEpoch() !== record.epoch) { contact.current = null; return; }
      const claim = new CustomEvent("book-deck-drag-claim", { cancelable: true, detail: { bookId: next.bookId, pointerId: record.id } });
      if (!window.dispatchEvent(claim) || !next.onClaim()) { contact.current = null; return; }
      record.owned = true; native.current = record; consumedClick.current = record.id; consumedTouch.current = record.touch; layerActive.current = true;
      // The book becomes inert/hidden during capture. Move an already-claimed
      // physical contact to a stable ancestor before its old target disappears.
      const owner = document.documentElement;
      try { if (owner?.setPointerCapture) { owner.setPointerCapture(record.id); capture.current = { node: owner, id: record.id }; } } catch { /* Window listeners remain the fallback. */ }
      const id = ++generation.current; setSession({ id, holding: true, close: false, manifest: next.manifest });
      void import("./PrivateOceanLab").then(module => { if (alive.current && generation.current === id) setLab(() => module.default); }).catch(reset);
    }, 2000);
    contact.current = record;
  }, [reset]);
  const canCommit = useCallback(() => Boolean(contact.current?.owned && !contact.current.ended && isPortfolioUnlocked() && getPortfolioSessionEpoch() === contact.current.epoch), []);
  const committed = useCallback(() => { if (contact.current) contact.current.committed = true; }, []);
  const layer = PRIVATE_PORTFOLIO_LAB && session ? createPortal(Lab ? <Lab key={session.id} root={options.root} manifest={session.manifest} holding={session.holding} forceClose={session.close} canCommit={canCommit} onCommitted={committed} onClosed={reset} /> : <div data-ocean-control style={{ position: "fixed", zIndex: 300, left: "50%", top: "50%" }}><QuietLoadingIndicator /></div>, document.body) : null;
  return { onPointerDownCapture, layer, active: Boolean(session) };
}
