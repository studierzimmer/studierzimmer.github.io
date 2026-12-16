import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, type MotionValue } from "framer-motion";
import { portfolioSpring } from "./PortfolioAccess";

/** A finite demonstration only. It never flips a leaf or promotes a section. */
export function usePrivateNotebookHint({ enabled, ready, position, sectionIndex, reduced }: { enabled: boolean; ready: boolean; position: MotionValue<number>; sectionIndex: number; reduced: boolean }) {
  const [visible, setVisible] = useState(false);
  const alive = useRef(true), used = useRef(false), running = useRef(false), version = useRef(0), resting = useRef(sectionIndex), heldPointer = useRef<number | null>(null);
  const controls = useRef<{ stop: () => void } | null>(null); resting.current = sectionIndex;
  const stop = useCallback(() => { version.current++; controls.current?.stop(); controls.current = null; running.current = false; }, []);
  const takeover = useCallback(() => { stop(); heldPointer.current = null; if (alive.current) setVisible(false); return position.get(); }, [position, stop]);
  const restore = useCallback(() => {
    stop(); heldPointer.current = null;
    if (!alive.current || Math.abs(position.get() - resting.current) < .00001) return;
    if (reduced) { position.set(resting.current); return; }
    const token = version.current;
    controls.current = animate(position, resting.current, { ...portfolioSpring, onComplete: () => { if (token === version.current) controls.current = null; } });
  }, [position, reduced, stop]);
  const cancel = useCallback((pointerId?: number) => {
    if (!running.current && !controls.current) return;
    stop(); if (alive.current) setVisible(false);
    // Keep paper still under an already-held native contact. Its release
    // springs back from the exact pose; vertical takeover adopts that pose.
    if (pointerId !== undefined) heldPointer.current = pointerId;
    else restore();
  }, [restore, stop]);
  useEffect(() => {
    alive.current = true;
    const release = (event: PointerEvent) => { if (heldPointer.current === event.pointerId) restore(); };
    const hidden = () => { if (document.hidden) { takeover(); position.set(resting.current); } };
    window.addEventListener("pointerup", release); window.addEventListener("pointercancel", release); window.addEventListener("blur", restore); document.addEventListener("visibilitychange", hidden);
    return () => { alive.current = false; stop(); heldPointer.current = null; window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); window.removeEventListener("blur", restore); document.removeEventListener("visibilitychange", hidden); };
  }, [restore, stop, takeover, position]);
  useEffect(() => {
    if (!enabled || !ready || reduced || document.hidden || used.current) return;
    used.current = true; running.current = true; setVisible(true);
    const token = ++version.current, base = resting.current;
    controls.current = animate(position, [base, base + .035, base - .003, base, base + .035, base - .003, base], {
      duration: 1.65, times: [0, .15, .29, .38, .58, .77, 1], ease: "easeInOut",
      onComplete: () => { if (token !== version.current || !alive.current) return; controls.current = null; running.current = false; setVisible(false); },
    });
    return () => { if (running.current) stop(); if (alive.current) setVisible(false); };
  }, [enabled, ready, reduced, position, stop]);
  return { cancel, takeover, restore, layer: <AnimatePresence>{visible && <motion.div key="notebook-scroll-hint" className="private-scroll-hint" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .18 }}><span>↓</span></motion.div>}</AnimatePresence> };
}
