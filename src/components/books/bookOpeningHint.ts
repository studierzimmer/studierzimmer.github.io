interface HintEngine { getState: () => string; getCurrentPageIndex: () => number; flipNext: () => void; flipPrev: () => void }
interface Options {
  engine: () => HintEngine | undefined;
  canRun: () => boolean;
  atCover: () => boolean;
  intent: () => number;
  consumed: { current: boolean };
  prepare: () => Promise<boolean>;
  subscribe: (listener: () => void) => () => void;
}

/** A finite, input-cancellable invitation, never a user page-turn operation. */
export function scheduleBookOpeningHint(options: Options): () => void {
  if (options.consumed.current) return () => {};
  let stopped = false, preparing = false, timer: number | null = null, unsubscribe = () => {};
  let expiry: number | null = null;
  const intent = options.intent();
  const clean = () => {
    if (timer !== null) window.clearTimeout(timer);
    if (expiry !== null) window.clearTimeout(expiry);
    expiry = null;
    timer = null; unsubscribe();
    window.removeEventListener("pointerdown", cancel, true); window.removeEventListener("keydown", cancel, true); window.removeEventListener("wheel", cancel, true); window.removeEventListener("blur", cancel);
    document.removeEventListener("visibilitychange", hidden);
  };
  const stop = () => { stopped = true; clean(); };
  const cancel = () => { options.consumed.current = true; stop(); };
  const hidden = () => { if (document.hidden) cancel(); };
  const safe = () => !stopped && !document.hidden && options.canRun();
  const later = (callback: () => void, delay: number) => { timer = window.setTimeout(() => { timer = null; callback(); }, delay); };
  const open = () => {
    const engine = options.engine();
    if (!safe() || options.intent() !== intent || !options.atCover() || !engine || engine.getState() !== "read") { cancel(); return; }
    options.consumed.current = true;
    engine.flipNext();
    let checks = 0;
    const waitForOpen = () => {
      if (!safe() || options.engine() !== engine || ++checks > 120) { stop(); return; }
      if (engine.getState() !== "read") { later(waitForOpen, 50); return; }
      if (engine.getCurrentPageIndex() !== 1) { stop(); return; }
      later(() => {
        if (safe() && options.engine() === engine && engine.getState() === "read" && engine.getCurrentPageIndex() === 1) engine.flipPrev();
        stop();
      }, 900);
    };
    later(waitForOpen, 50);
  };
  const prepare = () => {
    if (stopped || preparing || timer !== null || options.consumed.current) return;
    if (!safe() || !options.atCover() || options.intent() !== intent) { cancel(); return; }
    const engine = options.engine();
    if (!engine || engine.getState() !== "read") return;
    preparing = true;
    void options.prepare().then((ready) => {
      preparing = false;
      if (stopped) return;
      if (!ready || !safe() || options.intent() !== intent) { cancel(); return; }
      later(open, 1000);
    }, cancel);
  };
  window.addEventListener("pointerdown", cancel, { capture: true, passive: true }); window.addEventListener("keydown", cancel, true); window.addEventListener("wheel", cancel, { capture: true, passive: true }); window.addEventListener("blur", cancel);
  document.addEventListener("visibilitychange", hidden);
  unsubscribe = options.subscribe(prepare);
  // No listener/polling may survive an indefinitely stalled preparation.
  expiry = window.setTimeout(cancel, 20000);
  prepare();
  return stop;
}
