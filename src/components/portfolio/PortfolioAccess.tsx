import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type DragEvent, type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useInlineSiteEditing } from "@/contexts/InlineSiteEditingContext";
import { isPortfolioUnlocked, PORTFOLIO_CHANGE, PORTFOLIO_ENABLED, unlockPortfolio } from "@/services/privatePortfolioRepository";
import { PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";

// eslint-disable-next-line react-refresh/only-export-components -- Shared entrance/layout spring is part of the access API.
export const portfolioSpring = { type: "spring" as const, stiffness: 190, damping: 19, mass: .9 };

/** Stable word boxes preserve wrapping; only their individual inner letters move. */
export function PortfolioHoldText({ text }: { text: string }) {
  return <>{text.split(/(\s+)/).map((word,index)=>/^\s+$/.test(word)?word:<span className="private-hold-word" key={index}>{Array.from(word).map((letter,letterIndex)=><span className="private-hold-leaf private-hold-text" key={letterIndex}>{letter}</span>)}</span>)}</>;
}

// eslint-disable-next-line react-refresh/only-export-components -- Shared public access hook, kept compatible with the supplied package.
export function usePortfolioAccess(): boolean {
  const [unlocked, setUnlocked] = useState(isPortfolioUnlocked);
  useEffect(() => {
    const update = () => setUnlocked(isPortfolioUnlocked());
    const visible = () => { if (!document.hidden) update(); };
    window.addEventListener(PORTFOLIO_CHANGE, update);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener(PORTFOLIO_CHANGE, update);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  useEffect(() => {
    if (!unlocked) return;
    const timer = window.setInterval(() => { if (!document.hidden) setUnlocked(isPortfolioUnlocked()); }, 1000);
    return () => window.clearInterval(timer);
  }, [unlocked]);
  return unlocked;
}

type PortfolioGesture = {
  kind: "pointer" | "key" | "automatic";
  id: number | string;
  x: number;
  y: number;
  target: HTMLButtonElement | null;
  timer: number;
  started: number;
  fired: boolean;
};
const holdKey = (event: { key: string }) => event.key === "Enter" ? "Enter" : event.key === " " || event.key === "Spacebar" ? "Space" : null;
const holdDuration = 4000;
const visualHoldDelay = 2000;
const vibrationDuration = 420;
const intentionalHoldDuration = 250;
const chargeDrainDuration = 520;
type HoldBounds = { left: number; top: number; right: number; bottom: number };
type PortfolioChaos = { seed: number; delay: number; speed: number; age: number; dx: number; dy: number; turnIn: number; trail: Array<{ x: number; y: number }> };
type HoldBody = { element: HTMLElement; anchor: HTMLElement; index: number; held: boolean; axis: "x" | "y"; x: number; y: number; paintedX: number; paintedY: number; jitterX: number; jitterY: number; quakePhase: number; quakeStrength: number; vx: number; vy: number; angle: number; spin: number; chaos?: PortfolioChaos };
function portfolioChaosRandom(state: { seed: number }) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}
function createPortfolioChaos(index: number, seed: number): PortfolioChaos {
  const state = { seed: (seed ^ Math.imul(index + 1, 2654435761)) >>> 0 };
  const direction = Math.floor(portfolioChaosRandom(state) * 4);
  const delay = portfolioChaosRandom(state) * .82;
  const speed = 125 + portfolioChaosRandom(state) * 235;
  const turnIn = .32 + portfolioChaosRandom(state) * 1.05;
  return { seed: state.seed, delay, speed, age: 0, dx: [1, 0, -1, 0][direction], dy: [0, 1, 0, -1][direction], turnIn, trail: [] };
}
function stepPortfolioChaos(body: HoldBody, delta: number, charge: number, bounds: HoldBounds) {
  const chaos = body.chaos;
  if (!chaos) return;
  const step = Math.min(.04, Math.max(0, delta));
  chaos.age += step;
  if (chaos.age < chaos.delay) { body.vx = 0; body.vy = 0; return; }
  chaos.turnIn -= step;
  if (chaos.turnIn <= 0) {
    const x = chaos.dx;
    if (portfolioChaosRandom(chaos) < .5) { chaos.dx = -chaos.dy; chaos.dy = x; }
    else { chaos.dx = chaos.dy; chaos.dy = -x; }
    chaos.turnIn = .32 + portfolioChaosRandom(chaos) * 1.05;
  }
  const ramp = Math.min(1, (chaos.age - chaos.delay) / .85);
  const speed = chaos.speed * (.14 + .86 * ramp * ramp) * (.25 + .75 * Math.max(0, Math.min(1, charge)));
  body.vx = chaos.dx * speed; body.vy = chaos.dy * speed;
  body.x += body.vx * step; body.y += body.vy * step;
  if (bounds.left > bounds.right) { body.x = (bounds.left + bounds.right) / 2; chaos.dx = 0; body.vx = 0; }
  else if (body.x < bounds.left) { body.x = bounds.left; chaos.dx = Math.abs(chaos.dx); body.vx = Math.abs(body.vx); }
  else if (body.x > bounds.right) { body.x = bounds.right; chaos.dx = -Math.abs(chaos.dx); body.vx = -Math.abs(body.vx); }
  if (bounds.top > bounds.bottom) { body.y = (bounds.top + bounds.bottom) / 2; chaos.dy = 0; body.vy = 0; }
  else if (body.y < bounds.top) { body.y = bounds.top; chaos.dy = Math.abs(chaos.dy); body.vy = Math.abs(body.vy); }
  else if (body.y > bounds.bottom) { body.y = bounds.bottom; chaos.dy = -Math.abs(chaos.dy); body.vy = -Math.abs(body.vy); }
  body.axis = chaos.dx === 0 ? "y" : "x";
}
function paintPortfolioTrail(body: HoldBody) {
  const chaos = body.chaos;
  if (!chaos || body.element.tagName === "IMG") return;
  const previous = chaos.trail;
  if (chaos.age >= chaos.delay && Math.hypot(body.vx, body.vy) > 1 && previous.length) {
    const offsets = [previous[previous.length - 1], previous[0]].map((point, index) => {
      const x = Math.max(-24, Math.min(24, point.x - body.paintedX)).toFixed(2);
      const y = Math.max(-24, Math.min(24, point.y - body.paintedY)).toFixed(2);
      return `${x}px ${y}px ${index ? "1.5" : ".5"}px rgb(150 150 150 / ${index ? ".06" : ".13"})`;
    });
    body.element.style.setProperty("--portfolio-hold-trail", offsets.join(","));
  } else body.element.style.removeProperty("--portfolio-hold-trail");
  previous.push({ x: body.paintedX, y: body.paintedY });
  if (previous.length > 3) previous.shift();
}
function scatterDirection() {
  return [[1,0],[0,1],[-1,0],[0,-1]][Math.min(3,Math.floor(Math.random()*4))];
}
function samplePortfolioQuake(progress: number, phase: number, index: number, envelope = 1, axis: "x" | "y" = index % 2 ? "y" : "x") {
  const charge = Math.max(0, Math.min(1, progress)), decay = Math.max(0, Math.min(1, envelope));
  const amplitude = (1.5 * Math.sqrt(charge) + 2.5 * charge * charge) * decay;
  const angularAmplitude = (.35 * Math.sqrt(charge) + 1.25 * charge * charge) * decay;
  const angle = phase + index * 1.73;
  return { x: axis === "x" ? Math.sin(angle) * amplitude : 0, y: axis === "y" ? Math.cos(angle * 1.19) * amplitude : 0, angle: Math.sin(angle * .73) * angularAmplitude, amplitude, angularAmplitude };
}
function stepPortfolioScatter(body: HoldBody, delta: number, charge: number, bounds: HoldBounds) {
  const speed = (28 * charge + 1100 * charge * charge) * (1 + (body.index % 3) * .11);
  const magnitude = Math.hypot(body.vx, body.vy) || 1;
  body.vx = body.vx / magnitude * speed;
  body.vy = body.vy / magnitude * speed;
  body.x += body.vx * delta; body.y += body.vy * delta;
  if (bounds.left > bounds.right) { body.x = (bounds.left + bounds.right) / 2; body.vx = 0; }
  else if (body.x < bounds.left) { body.x = bounds.left; body.vx = Math.abs(body.vx); }
  else if (body.x > bounds.right) { body.x = bounds.right; body.vx = -Math.abs(body.vx); }
  if (bounds.top > bounds.bottom) { body.y = (bounds.top + bounds.bottom) / 2; body.vy = 0; }
  else if (body.y < bounds.top) { body.y = bounds.top; body.vy = Math.abs(body.vy); }
  else if (body.y > bounds.bottom) { body.y = bounds.bottom; body.vy = -Math.abs(body.vy); }
}
function stepPortfolioReturn(body: HoldBody, delta: number) {
  // Substeps keep the same damped spring stable on slower mobile frames.
  let remaining = delta;
  while (remaining > 0) {
    const step = Math.min(remaining, 1 / 120); remaining -= step;
    body.vx += (-190 * body.x - 19 * body.vx) * step;
    body.vy += (-190 * body.y - 19 * body.vy) * step;
    body.spin += (-190 * body.angle - 19 * body.spin) * step;
    body.x += body.vx * step; body.y += body.vy * step; body.angle += body.spin * step;
  }
  return Math.hypot(body.x, body.y) < .15 && Math.hypot(body.vx, body.vy) < .8 && Math.abs(body.angle) < .05;
}
function stepPortfolioInertia(body: HoldBody, delta: number, bounds: HoldBounds) {
  const decay = Math.exp(-9 * delta), travel = (1 - decay) / 9;
  body.x += body.vx * travel; body.y += body.vy * travel; body.vx *= decay; body.vy *= decay;
  if (bounds.left > bounds.right) { body.x = (bounds.left + bounds.right) / 2; body.vx = 0; }
  else if (body.x < bounds.left) { body.x = bounds.left; body.vx = Math.abs(body.vx); }
  else if (body.x > bounds.right) { body.x = bounds.right; body.vx = -Math.abs(body.vx); }
  if (bounds.top > bounds.bottom) { body.y = (bounds.top + bounds.bottom) / 2; body.vy = 0; }
  else if (body.y < bounds.top) { body.y = bounds.top; body.vy = Math.abs(body.vy); }
  else if (body.y > bounds.bottom) { body.y = bounds.bottom; body.vy = -Math.abs(body.vy); }
  return Math.hypot(body.vx, body.vy) < 3;
}

/** Ordinary BIO activation stays native; a four-second hold opens access. */
// eslint-disable-next-line react-refresh/only-export-components -- Home consumes these handlers without a wrapper component.
export function usePortfolioHold(open: () => void, enabled: boolean) {
  const reduced = useReducedMotion();
  const quiet = useRef(Boolean(reduced));
  quiet.current = Boolean(reduced);
  const chargeSurface = useRef<HTMLElement | null>(null);
  const visual = useRef({ frame: null as number | null, charge: 0, bodies: [] as HoldBody[], phase: "idle" as "idle" | "hold" | "settle" | "frozen" | "chaos" | "return", epoch: 0, finish: null as ((completed: boolean) => void) | null, resume: null as (() => void) | null });
  const current = useRef({ open, enabled });
  current.current = { open, enabled };
  const hold = useRef<PortfolioGesture | null>(null);
  const consumed = useRef(false);
  const stopFrame = useCallback(() => {
    if (visual.current.frame !== null) window.cancelAnimationFrame(visual.current.frame);
    visual.current.frame = null;
    visual.current.resume = null;
    visual.current.epoch++;
    visual.current.finish?.(false);
    visual.current.finish = null;
  }, []);
  const resetLeaves = useCallback(() => {
    for (const body of visual.current.bodies) {
      body.element.style.removeProperty("transform");
      body.element.style.removeProperty("--portfolio-hold-trail");
    }
    visual.current.bodies = [];
    chargeSurface.current?.removeAttribute("data-portfolio-returning");
    chargeSurface.current?.removeAttribute("data-portfolio-frozen");
    chargeSurface.current?.removeAttribute("data-portfolio-chaos");
  }, []);
  const paintCharge = useCallback((value: number, holding: boolean) => {
    const charge = Math.max(0, Math.min(1, value));
    visual.current.charge = charge;
    const surface = chargeSurface.current;
    if (!surface) return;
    // Only inner title leaves move; layout / route / blossom transforms stay owned
    // by their existing parents. Frozen modal leaves retain their exact pose.
    if (holding && !quiet.current) surface.setAttribute("data-portfolio-holding", "");
    else surface.removeAttribute("data-portfolio-holding");
    if (charge === 0) {
      for (const property of ["--portfolio-hold-charge", "--portfolio-hold-ink"]) surface.style.removeProperty(property);
      return;
    }
    surface.style.setProperty("--portfolio-hold-charge", charge.toFixed(4));
    surface.style.setProperty("--portfolio-hold-ink", "rgb(150 150 150)");
  }, []);
  const drainCharge = useCallback((immediate = false) => {
    stopFrame();
    const epoch = visual.current.epoch;
    const initial = visual.current.charge;
    visual.current.phase = "return";
    chargeSurface.current?.removeAttribute("data-portfolio-frozen");
    paintCharge(initial, false);
    if (immediate || document.hidden) { paintCharge(0, false); resetLeaves(); visual.current.phase = "idle"; return Promise.resolve(true); }
    if (quiet.current) resetLeaves();
    if (initial === 0 && visual.current.bodies.every((body) => body.x === 0 && body.y === 0 && body.angle === 0)) { paintCharge(0, false); resetLeaves(); visual.current.phase = "idle"; return Promise.resolve(true); }
    for (const body of visual.current.bodies) {
      // Start from the exact last painted position, including its vibration.
      body.x = body.paintedX; body.y = body.paintedY;
      body.vx = 0; body.vy = 0; body.spin = 0;
      body.element.style.removeProperty("--portfolio-hold-trail");
      body.element.style.setProperty("transform", `translate3d(${body.x}px, ${body.y}px, 0) rotate(${body.angle}deg)`);
    }
    if (visual.current.bodies.length) chargeSurface.current?.setAttribute("data-portfolio-returning", "");
    const started = window.performance.now();
    let last = started;
    return new Promise<boolean>((resolve) => {
      visual.current.finish = resolve;
      const finish = () => {
        paintCharge(0, false); resetLeaves(); visual.current.frame = null; visual.current.phase = "idle";
        visual.current.finish = null; resolve(true);
      };
      const drain = (now: number) => {
        if (visual.current.epoch !== epoch) return;
        if (document.hidden) { finish(); return; }
        const progress = Math.min(1, Math.max(0, (now - started) / chargeDrainDuration));
        paintCharge(initial * (1 - progress) ** 3, false);
        if (quiet.current) resetLeaves();
        const delta = Math.min(.04, Math.max(0, (now - last) / 1000)); last = now;
        let settled = true;
        for (const body of visual.current.bodies) {
          if (!stepPortfolioReturn(body, delta)) settled = false;
          body.paintedX = body.x; body.paintedY = body.y;
          body.element.style.setProperty("transform", `translate3d(${body.x.toFixed(3)}px, ${body.y.toFixed(3)}px, 0) rotate(${body.angle.toFixed(3)}deg)`);
        }
        if ((progress === 1 && settled) || now - started >= 1800) finish();
        else visual.current.frame = window.requestAnimationFrame(drain);
      };
      visual.current.frame = window.requestAnimationFrame(drain);
    });
  }, [paintCharge, resetLeaves, stopFrame]);
  const clear = useCallback((suppressClick = false, immediate = false) => {
    const gesture = hold.current;
    hold.current = null;
    if (!gesture) {
      if (immediate && visual.current.phase === "return") {
        const complete = visual.current.finish; visual.current.finish = null;
        stopFrame(); paintCharge(0, false); resetLeaves(); visual.current.phase = "idle"; complete?.(true);
      } else if (immediate && visual.current.phase === "settle") {
        stopFrame(); visual.current.phase = "frozen";
      } else if (immediate && visual.current.phase !== "frozen") void drainCharge(true);
      return;
    }
    window.clearTimeout(gesture.timer);
    if (suppressClick || gesture.fired || window.performance.now() - gesture.started >= intentionalHoldDuration) consumed.current = true;
    void drainCharge(immediate);
    if (gesture.kind === "pointer") {
      try { if (gesture.target?.hasPointerCapture?.(Number(gesture.id))) gesture.target.releasePointerCapture(Number(gesture.id)); } catch { /* Contact already ended. */ }
    }
  }, [drainCharge, paintCharge, resetLeaves, stopFrame]);
  const freeze = useCallback((gesture: PortfolioGesture) => {
    hold.current = null;
    window.clearTimeout(gesture.timer);
    stopFrame();
    visual.current.phase = "settle";
    for (const body of visual.current.bodies) {
      // Retain the last painted jitter separately: the continuing, decaying
      // oscillation must begin at that exact pose rather than jump to its base.
      body.x = body.paintedX - body.jitterX; body.y = body.paintedY - body.jitterY;
      if (body.held) { body.vx = 0; body.vy = 0; }
      body.spin = 0;
    }
    paintCharge(visual.current.charge, false);
    chargeSurface.current?.setAttribute("data-portfolio-frozen", "");
    if (gesture.kind === "pointer") {
      try { if (gesture.target?.hasPointerCapture?.(Number(gesture.id))) gesture.target.releasePointerCapture(Number(gesture.id)); } catch { /* Contact already ended. */ }
    }
    const epoch = visual.current.epoch, started = window.performance.now();
    let last = started;
    const settle = (now: number) => {
      if (visual.current.epoch !== epoch) return;
      const delta = Math.min(.04, Math.max(0, (now - last) / 1000)); last = now;
      const elapsed = Math.max(0, now - started), envelope = (1 - Math.min(1, elapsed / 800)) ** 2;
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft ?? 0) + 18, top = (viewport?.offsetTop ?? 0) + 18;
      const right = left + (viewport?.width ?? window.innerWidth) - 36, bottom = top + (viewport?.height ?? window.innerHeight) - 36;
      let resting = true;
      for (const body of visual.current.bodies) {
        const rect = body.anchor.getBoundingClientRect(), homeLeft = rect.left + body.element.offsetLeft, homeTop = rect.top + body.element.offsetTop;
        if (!body.held && !stepPortfolioInertia(body, delta, { left: left - homeLeft, top: top - homeTop, right: right - homeLeft - body.element.offsetWidth, bottom: bottom - homeTop - body.element.offsetHeight })) resting = false;
        const quake = samplePortfolioQuake(body.quakeStrength, body.quakePhase + elapsed / 1000 * (24 + body.quakeStrength * 35), body.index, envelope, body.axis);
        body.jitterX = quake.x; body.jitterY = quake.y;
        body.paintedX = Number((body.x + quake.x).toFixed(3)); body.paintedY = Number((body.y + quake.y).toFixed(3)); body.angle = Number(quake.angle.toFixed(3));
        if (body.held && envelope === 0) body.element.style.removeProperty("transform");
        else body.element.style.setProperty("transform", `translate3d(${body.paintedX}px, ${body.paintedY}px, 0) rotate(${body.angle}deg)`);
      }
      if (quiet.current || document.hidden || (resting && envelope <= .001) || elapsed >= 800) { visual.current.frame = null; visual.current.phase = "frozen"; }
      else visual.current.frame = window.requestAnimationFrame(settle);
    };
    if (quiet.current || !visual.current.bodies.length) visual.current.phase = "frozen";
    else visual.current.frame = window.requestAnimationFrame(settle);
  }, [paintCharge, stopFrame]);
  const continueChaos = useCallback((gesture: PortfolioGesture) => {
    hold.current = null;
    window.clearTimeout(gesture.timer);
    stopFrame();
    visual.current.phase = "chaos";
    paintCharge(visual.current.charge, false);
    if (gesture.kind === "pointer") {
      try { if (gesture.target?.hasPointerCapture?.(Number(gesture.id))) gesture.target.releasePointerCapture(Number(gesture.id)); } catch { /* Contact already ended. */ }
    }
    const epoch = visual.current.epoch;
    let last = window.performance.now();
    const frame = (now: number) => {
      visual.current.frame = null;
      if (visual.current.epoch !== epoch || visual.current.phase !== "chaos" || document.hidden) return;
      if (quiet.current) { resetLeaves(); return; }
      const delta = Math.min(.04, Math.max(0, (now - last) / 1000)); last = now;
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft ?? 0) + 18, top = (viewport?.offsetTop ?? 0) + 18;
      const right = left + (viewport?.width ?? window.innerWidth) - 36, bottom = top + (viewport?.height ?? window.innerHeight) - 36;
      const measured = visual.current.bodies.map((body) => ({ body, rect: body.anchor.getBoundingClientRect() }));
      for (const { body, rect } of measured) {
        const homeLeft = rect.left + body.element.offsetLeft, homeTop = rect.top + body.element.offsetTop;
        stepPortfolioChaos(body, delta, 1, { left: left - homeLeft, top: top - homeTop, right: right - homeLeft - body.element.offsetWidth, bottom: bottom - homeTop - body.element.offsetHeight });
        body.quakePhase += delta * 59;
        const quake = samplePortfolioQuake(body.quakeStrength, body.quakePhase, body.index, 1, body.axis);
        body.jitterX = quake.x; body.jitterY = quake.y;
        body.paintedX = Number((body.x + quake.x).toFixed(3)); body.paintedY = Number((body.y + quake.y).toFixed(3)); body.angle = Number(quake.angle.toFixed(3));
        body.element.style.setProperty("transform", `translate3d(${body.paintedX}px, ${body.paintedY}px, 0) rotate(${body.angle}deg)`);
        paintPortfolioTrail(body);
      }
      visual.current.frame = window.requestAnimationFrame(frame);
    };
    const resume = () => {
      if (visual.current.epoch !== epoch || visual.current.phase !== "chaos" || visual.current.frame !== null || document.hidden || !visual.current.bodies.length || quiet.current) return;
      last = window.performance.now();
      visual.current.frame = window.requestAnimationFrame(frame);
    };
    visual.current.resume = resume;
    resume();
  }, [paintCharge, resetLeaves, stopFrame]);
  const begin = useCallback((gesture: Omit<PortfolioGesture, "timer" | "fired" | "started">) => {
    clear();
    stopFrame();
    resetLeaves();
    paintCharge(0, false);
    visual.current.phase = "hold";
    const started = window.performance.now();
    let last = started;
    const seed = PRIVATE_PORTFOLIO_LAB ? Math.floor(Math.random() * 4294967296) : 0;
    visual.current.bodies = quiet.current ? [] : [...(chargeSurface.current?.querySelectorAll<HTMLElement>(".private-hold-leaf") ?? [])].map((element, index) => {
      const chaos = PRIVATE_PORTFOLIO_LAB ? createPortfolioChaos(index, seed) : undefined;
      const direction = chaos ? [chaos.dx, chaos.dy] : scatterDirection();
      const body: HoldBody = { element, anchor: element.closest<HTMLElement>(".private-hold-anchor") ?? element, index, held: Boolean(element.closest("[data-portfolio-hold-trigger]")), axis: direction[0] === 0 ? "y" : "x", x: 0, y: 0, paintedX: 0, paintedY: 0, jitterX: 0, jitterY: 0, quakePhase: 0, quakeStrength: 0, vx: direction[0], vy: direction[1], angle: 0, spin: 0, ...(chaos ? { chaos } : {}) };
      return body;
    });
    chargeSurface.current?.removeAttribute("data-portfolio-returning");
    if (PRIVATE_PORTFOLIO_LAB && !quiet.current) chargeSurface.current?.setAttribute("data-portfolio-chaos", "");
    const next: PortfolioGesture = { ...gesture, timer: 0, started, fired: false };
    next.timer = window.setTimeout(() => {
      if (hold.current !== next) return;
      if (!current.current.enabled || !PORTFOLIO_ENABLED || document.hidden) { clear(true, true); return; }
      next.fired = true;
      consumed.current = true;
      if (PRIVATE_PORTFOLIO_LAB) continueChaos(next); else freeze(next);
      current.current.open();
    }, holdDuration);
    hold.current = next;
    const charge = (now: number) => {
      if (hold.current !== next) return;
      if (!current.current.enabled || document.hidden) { clear(true, true); return; }
      if (now - started < visualHoldDelay) { last = now; visual.current.frame = window.requestAnimationFrame(charge); return; }
      const progress = Math.min(1, Math.max(0, (now - started - visualHoldDelay) / (holdDuration - visualHoldDelay)));
      const seconds = Math.max(0, now - started - visualHoldDelay) / 1000;
      const quakePhase = seconds * 24 + seconds * seconds * 8.75;
      const scatter = Math.min(1, Math.max(0, (now - started - visualHoldDelay - vibrationDuration) / (holdDuration - visualHoldDelay - vibrationDuration)));
      paintCharge(progress, true);
      if (quiet.current) resetLeaves();
      const delta = Math.min(.04, Math.max(0, (now - last) / 1000)); last = now;
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft ?? 0) + 18, top = (viewport?.offsetTop ?? 0) + 18;
      const right = left + (viewport?.width ?? window.innerWidth) - 36, bottom = top + (viewport?.height ?? window.innerHeight) - 36;
      // Read stable anchors first (not the transformed leaves), including on
      // resize / browser chrome changes. Writes follow after all measurements.
      const measured = visual.current.bodies.map((body) => ({ body, rect: body.anchor.getBoundingClientRect() }));
      for (const { body, rect } of measured) {
        const homeLeft = rect.left + body.element.offsetLeft, homeTop = rect.top + body.element.offsetTop;
        const bounds = { left: left - homeLeft, top: top - homeTop, right: right - homeLeft - body.element.offsetWidth, bottom: bottom - homeTop - body.element.offsetHeight };
        if (body.chaos && scatter > 0) stepPortfolioChaos(body, delta, scatter, bounds);
        else if (!body.held && scatter > 0) stepPortfolioScatter(body, delta, scatter, bounds);
        const quake = samplePortfolioQuake(progress, quakePhase, body.index, 1, body.axis);
        body.quakePhase = quakePhase; body.quakeStrength = progress; body.jitterX = quake.x; body.jitterY = quake.y;
        body.paintedX = Number((body.x + quake.x).toFixed(3)); body.paintedY = Number((body.y + quake.y).toFixed(3));
        body.angle = Number(quake.angle.toFixed(3));
        if (body.held && progress === 0) body.element.style.removeProperty("transform");
        else body.element.style.setProperty("transform", `translate3d(${body.paintedX}px, ${body.paintedY}px, 0) rotate(${body.angle}deg)`);
        if (body.chaos) paintPortfolioTrail(body);
      }
      visual.current.frame = window.requestAnimationFrame(charge);
    };
    visual.current.frame = window.requestAnimationFrame(charge);
  }, [clear, continueChaos, freeze, paintCharge, resetLeaves, stopFrame]);
  const move = useCallback((event: { pointerId: number; clientX: number; clientY: number }) => {
    const gesture = hold.current;
    if (gesture?.kind === "pointer" && gesture.id === event.pointerId && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 10) clear(true);
  }, [clear]);
  const pointerEnd = useCallback((event: { pointerId: number }, cancelled = false) => {
    if (hold.current?.kind === "pointer" && hold.current.id === event.pointerId) clear(cancelled);
  }, [clear]);
  const keyEnd = useCallback((event: { key: string; preventDefault: () => void }) => {
    const gesture = hold.current;
    if (gesture?.kind !== "key" || gesture.id !== holdKey(event)) return;
    event.preventDefault();
    const short = !gesture.fired && window.performance.now() - gesture.started < intentionalHoldDuration && current.current.enabled && !document.hidden;
    clear();
    if (short) gesture.target?.click();
  }, [clear]);
  useEffect(() => {
    const cancel = () => {
      if (PRIVATE_PORTFOLIO_LAB && visual.current.phase === "chaos") {
        if (visual.current.frame !== null) window.cancelAnimationFrame(visual.current.frame);
        visual.current.frame = null;
      } else clear(true, true);
    };
    const exit = () => { stopFrame(); clear(true, true); void drainCharge(true); };
    const resume = () => { if (PRIVATE_PORTFOLIO_LAB && !document.hidden) visual.current.resume?.(); };
    const visibility = () => { if (document.hidden) cancel(); else resume(); };
    const up = (event: PointerEvent) => pointerEnd(event);
    const pointerCancel = (event: PointerEvent) => pointerEnd(event, true);
    const userInput = (event: Event) => {
      if ((event.target as Element | null)?.closest?.(".privacy-consent-panel,.privacy-consent-control")) return;
      if (hold.current?.kind === "automatic") clear(true);
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("focus", resume);
    window.addEventListener("portfolio:before-exit", exit);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", pointerCancel);
    window.addEventListener("keyup", keyEnd);
    window.addEventListener("pointerdown", userInput, true);
    window.addEventListener("keydown", userInput, true);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      exit();
      window.removeEventListener("blur", cancel);
      window.removeEventListener("focus", resume);
      window.removeEventListener("portfolio:before-exit", exit);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", pointerCancel);
      window.removeEventListener("keyup", keyEnd);
      window.removeEventListener("pointerdown", userInput, true);
      window.removeEventListener("keydown", userInput, true);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [clear, drainCharge, keyEnd, move, pointerEnd, stopFrame]);
  useEffect(() => { if ((!enabled || !PORTFOLIO_ENABLED) && hold.current) clear(true, true); }, [clear, enabled]);
  const startAutomatically = useCallback(() => {
    if (!current.current.enabled || !PORTFOLIO_ENABLED || document.hidden || hold.current || visual.current.phase !== "idle") return false;
    consumed.current = true;
    begin({ kind: "automatic", id: "automatic", x: 0, y: 0, target: null });
    return true;
  }, [begin]);
  return {
    chargeSurface,
    returnHome: drainCharge,
    startAutomatically,
    onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
      if (event.button !== 0 || !event.isPrimary) return;
      // Even an unlocked/disabled hold starts a fresh ordinary click. The long
      // gesture's click may have been swallowed while the menu was inert.
      consumed.current = false;
      if (!current.current.enabled || !PORTFOLIO_ENABLED) return;
      begin({ kind: "pointer", id: event.pointerId, x: event.clientX, y: event.clientY, target: event.currentTarget });
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Window handlers still cancel outside the button. */ }
    },
    onPointerMove: move,
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => pointerEnd(event),
    onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => pointerEnd(event, true),
    onLostPointerCapture: (event: ReactPointerEvent<HTMLButtonElement>) => pointerEnd(event, true),
    onPointerLeave(event: ReactPointerEvent<HTMLButtonElement>) { if (event.pointerType === "mouse") pointerEnd(event, true); },
    onKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
      const key = holdKey(event);
      if (!key || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent?.isComposing) return;
      if (!event.repeat && !hold.current) consumed.current = false;
      if (!current.current.enabled || !PORTFOLIO_ENABLED) return;
      event.preventDefault(); // Enter normally clicks on keydown; Space on keyup.
      if (event.repeat || hold.current?.kind === "key") return;
      consumed.current = false;
      begin({ kind: "key", id: key, x: 0, y: 0, target: event.currentTarget });
    },
    onKeyUp: keyEnd,
    onBlur: () => clear(true),
    onContextMenu(event: ReactMouseEvent<HTMLButtonElement>) { if (current.current.enabled && PORTFOLIO_ENABLED) event.preventDefault(); },
    onDragStart(event: DragEvent<HTMLButtonElement>) { if (current.current.enabled && PORTFOLIO_ENABLED) event.preventDefault(); },
    shouldOpen() {
      if (consumed.current) { consumed.current = false; return false; }
      return true;
    },
  };
}

interface PasswordProps { open: boolean; onClose: () => void; onExitComplete: () => void | Promise<void> }

export function PortfolioPassword({ open, onClose, onExitComplete }: PasswordProps) {
  const { settings } = useInlineSiteEditing();
  const [password, setPassword] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const latest = useRef({ open, onClose, onExitComplete });
  latest.current = { open, onClose, onExitComplete };
  const request = useRef({ generation: 0, id: 0, active: false, pending: false });
  const present = useRef(false);
  const restoration = useRef<number | null>(null);
  const lifecycle = useRef({ mounted: true, exit: 0 });
  const reduced = useReducedMotion();
  const invalidate = useCallback(() => {
    request.current.generation++;
    request.current.active = false;
    request.current.pending = false;
  }, []);
  const close = useCallback(() => { invalidate(); latest.current.onClose(); }, [invalidate]);
  const focusInside = useCallback((last = false) => {
    const fields = [...(form.current?.querySelectorAll<HTMLElement>("input:not(:disabled),button:not(:disabled)") ?? [])];
    (last ? fields[fields.length - 1] : fields[0])?.focus({ preventScroll: true });
    if (!fields.length) form.current?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    if (open) {
      lifecycle.current.exit++;
      if (!present.current) previous.current = document.activeElement as HTMLElement | null;
      if (restoration.current !== null) window.cancelAnimationFrame(restoration.current);
      present.current = true;
      request.current.generation++;
      request.current.active = true;
      request.current.pending = false;
      focusInside();
    } else {
      invalidate();
      setPassword(""); setFeedback(""); setBusy(false);
    }
  }, [focusInside, invalidate, open]);
  useLayoutEffect(() => {
    const state = lifecycle.current;
    state.mounted = true;
    const key = (event: KeyboardEvent) => {
      if (!present.current) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (latest.current.open) close(); }
      if (event.key !== "Tab") return;
      event.preventDefault(); event.stopPropagation();
      const fields = [...(form.current?.querySelectorAll<HTMLElement>("input:not(:disabled),button:not(:disabled)") ?? [])];
      if (!fields.length) { form.current?.focus({ preventScroll: true }); return; }
      const current = fields.indexOf(document.activeElement as HTMLElement);
      const index = current < 0 ? event.shiftKey ? fields.length - 1 : 0 : (current + (event.shiftKey ? -1 : 1) + fields.length) % fields.length;
      fields[index].focus({ preventScroll: true });
    };
    const focus = (event: FocusEvent) => { if (present.current && form.current && !form.current.contains(event.target as Node)) focusInside(); };
    window.addEventListener("keydown", key, true);
    document.addEventListener("focusin", focus, true);
    return () => {
      state.mounted = false; state.exit++;
      invalidate(); present.current = false;
      if (restoration.current !== null) window.cancelAnimationFrame(restoration.current);
      window.removeEventListener("keydown", key, true);
      document.removeEventListener("focusin", focus, true);
    };
  }, [close, focusInside, invalidate]);
  const finishedExit = useCallback(() => {
    if (latest.current.open) return;
    present.current = false;
    const exit = ++lifecycle.current.exit;
    // The background is gone now. Home first springs the frozen leaves home;
    // restore focus only after its pigment and inert state have also settled.
    void Promise.resolve(latest.current.onExitComplete()).then(() => {
      if (!lifecycle.current.mounted || lifecycle.current.exit !== exit || latest.current.open) return;
      restoration.current = window.requestAnimationFrame(() => {
        restoration.current = null;
        const target = previous.current;
        if (lifecycle.current.mounted && lifecycle.current.exit === exit && !latest.current.open && target?.isConnected && !target.closest("[inert]")) target.focus({ preventScroll: true });
      });
    });
  }, []);

  return createPortal(<AnimatePresence onExitComplete={finishedExit}>{open && <motion.div key="portfolio-password" className="private-password-overlay" initial={false} role="presentation" style={{ color: "#969696", fontFamily: settings.menu_font_family, fontSize: `${settings.menu_font_size}px`, letterSpacing: `${settings.menu_letter_spacing}px` }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <motion.form ref={form} tabIndex={-1} className="private-password-form" role="dialog" aria-modal="true" aria-label="Password" aria-busy={busy} aria-describedby={feedback ? "portfolio-password-feedback" : undefined}
      initial={{ y: reduced ? 0 : "100vh", scale: reduced ? 1 : .92 }} animate={{ y: 0, scale: 1 }} exit={{ y: reduced ? 0 : "100vh", scale: reduced ? 1 : .92 }} transition={reduced ? { duration: 0 } : portfolioSpring}
      onClick={(event) => event.stopPropagation()} onSubmit={async (event) => {
        event.preventDefault();
        const state = request.current;
        if (!latest.current.open || !state.active || state.pending || !password) return;
        const generation = state.generation, id = ++state.id;
        state.pending = true; setBusy(true); setFeedback("");
        const valid = () => latest.current.open && request.current.active && request.current.generation === generation && request.current.id === id;
        try {
          const ok = await unlockPortfolio(password, valid);
          if (valid()) { if (ok) close(); else setFeedback("Password non corretta"); }
        } catch (error) {
          if (valid()) setFeedback(error instanceof Error ? error.message : "Connessione non disponibile");
        } finally {
          if (valid()) { request.current.pending = false; setBusy(false); }
        }
      }}>
      <label htmlFor="portfolio-password">Password</label>
      <input ref={input} id="portfolio-password" name="portfolio-password" type="password" autoComplete="off" enterKeyHint="go" value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} required />
      {feedback && <p id="portfolio-password-feedback" role="alert">{feedback}</p>}
    </motion.form>
  </motion.div>}</AnimatePresence>, document.body);
}
