import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import "./decoded-image.css";

type Phase = "pending" | "closing" | "ready" | "error";
interface Props extends ImgHTMLAttributes<HTMLImageElement> { wrapperClassName?: string }
const APPEAR_DELAY = 140;
const CLOSE_DURATION = 240;

/** One unchanged native source. Bytes are never refetched through a proxy/blob;
 * the indeterminate bar represents loading/decoding, not a fictional percent. */
const DecodedImage = forwardRef<HTMLImageElement, Props>(function DecodedImage({ src, srcSet, sizes, className = "", wrapperClassName = "", style, onLoad, onError, ...props }, forwardedRef) {
  const image = useRef<HTMLImageElement | null>(null), wrapper = useRef<HTMLSpanElement>(null);
  const [attempt, setAttempt] = useState(0);
  const source = `${src ?? ""}\u0000${srcSet ?? ""}\u0000${sizes ?? ""}\u0000${attempt}`;
  const currentSource = useRef(source); currentSource.current = source;
  const [state, setState] = useState<{ source: string; phase: Phase }>({ source, phase: "pending" });
  const phase = state.source === source ? state.phase : "pending";
  const [showBar, setShowBar] = useState(false), [inView, setInView] = useState(false), [documentVisible, setDocumentVisible] = useState(() => !document.hidden);
  const request = useRef({ generation: 0, alive: false, decoding: false, bar: false, phase: "pending" as Phase, appear: 0, close: 0 });
  const attach = useCallback((node: HTMLImageElement | null) => {
    image.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  }, [forwardedRef]);
  const valid = useCallback((generation: number, key: string, node?: HTMLImageElement) => request.current.alive && generation === request.current.generation && key === currentSource.current && (!node || node === image.current), []);
  const reveal = useCallback((generation: number, key: string) => {
    if (!valid(generation, key)) return;
    window.clearTimeout(request.current.appear); window.clearTimeout(request.current.close);
    request.current.phase = "ready"; request.current.bar = false; setShowBar(false); setState({ source: key, phase: "ready" });
  }, [valid]);
  const fail = useCallback((generation: number, key: string) => {
    if (!valid(generation, key)) return;
    window.clearTimeout(request.current.appear); window.clearTimeout(request.current.close);
    request.current.phase = "error"; request.current.bar = false; setShowBar(false); setState({ source: key, phase: "error" });
  }, [valid]);
  const decode = useCallback((node: HTMLImageElement, generation: number, key: string) => {
    if (!valid(generation, key, node) || request.current.decoding || request.current.phase !== "pending" || !node.complete || !node.naturalWidth) return;
    request.current.decoding = true;
    void Promise.resolve().then(() => typeof node.decode === "function" ? node.decode() : undefined).then(() => {
      if (!valid(generation, key, node) || request.current.phase !== "pending") return;
      window.clearTimeout(request.current.appear);
      if (!request.current.bar || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { reveal(generation, key); return; }
      request.current.phase = "closing"; setState({ source: key, phase: "closing" });
      // Fallback also settles when a tab becomes hidden or CSS motion is disabled.
      request.current.close = window.setTimeout(() => reveal(generation, key), CLOSE_DURATION);
    }, () => fail(generation, key));
  }, [valid, reveal, fail]);
  useLayoutEffect(() => {
    const state = request.current;
    const generation = ++state.generation;
    state.alive = true; state.decoding = false; state.bar = false; state.phase = "pending";
    setShowBar(false); setState({ source, phase: "pending" });
    state.appear = window.setTimeout(() => {
      if (valid(generation, source) && state.phase === "pending") { state.bar = true; setShowBar(true); }
    }, APPEAR_DELAY);
    if (image.current) decode(image.current, generation, source);
    return () => { state.alive = false; state.generation++; window.clearTimeout(state.appear); window.clearTimeout(state.close); };
  }, [source, decode, valid]);
  useEffect(() => {
    const visible = () => setDocumentVisible(!document.hidden);
    document.addEventListener("visibilitychange", visible);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "100px" });
    if (observer && wrapper.current) observer.observe(wrapper.current); else setInView(true);
    return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", visible); };
  }, []);
  return <span ref={wrapper} className={`decoded-image ${wrapperClassName}`} data-image-state={phase} data-image-animate={inView && documentVisible ? "true" : "false"} aria-busy={phase === "pending" || phase === "closing"}>
    <img {...props} key={attempt} ref={attach} src={src} srcSet={srcSet} sizes={sizes} className={`decoded-image-media ${className}`} style={{ ...style, visibility: phase === "ready" ? style?.visibility : "hidden" }} onLoad={(event) => {
      onLoad?.(event); decode(event.currentTarget, request.current.generation, source);
    }} onError={(event) => { fail(request.current.generation, source); onError?.(event); }} />
    {showBar && (phase === "pending" || phase === "closing") && <span className={`decoded-image-loader${phase === "closing" ? " is-closing" : ""}`} aria-hidden="true"><span /></span>}
    {phase === "error" && <span className="decoded-image-error"><button type="button" className="decoded-image-retry" onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") event.stopPropagation(); }} onClick={(event) => { event.stopPropagation(); event.preventDefault(); setAttempt((value) => value + 1); }} aria-label={`Riprova il caricamento${props.alt ? `: ${props.alt}` : " dell’immagine"}`}>riprova</button></span>}
  </span>;
});

export default DecodedImage;
