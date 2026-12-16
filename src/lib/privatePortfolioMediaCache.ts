export interface PrivateMediaLease { blob: Blob; retained: boolean; release: () => void }
interface Entry {
  path: string; refs: number; pins: number; touched: number; priority: number; order: number;
  controller: AbortController; started: boolean; blob?: Blob; promise: Promise<Blob>;
  resolve: (blob: Blob) => void; reject: (error: Error) => void;
}
interface Options { maxBytes: number; maxPaths: number; concurrency: number | (() => number); load: (path: string, signal: AbortSignal) => Promise<Blob> }
export function privateMediaLimits(mobile: boolean, slow: boolean) {
  return { maxBytes: (mobile ? 32 : 48) * 1024 * 1024, maxPaths: 64, concurrency: slow ? 1 : mobile ? 2 : 3 };
}
/** Blob-only, document-memory cache. URL ownership remains with each viewer. */
export function createPrivateMediaCache(options: Options) {
  const cached = new Map<string, Entry>(), pending = new Map<string, Entry>();
  let bytes = 0, running = 0, clock = 0, closed = false;
  const abortError = () => new Error("Private media request cancelled.");
  const remove = (entry: Entry) => { if (cached.get(entry.path) === entry) { cached.delete(entry.path); bytes -= entry.blob?.size ?? 0; } };
  const retain = (entry: Entry) => {
    if (!entry.blob || entry.blob.size > options.maxBytes || options.maxPaths < 1) return false;
    while (bytes + entry.blob.size > options.maxBytes || cached.size >= options.maxPaths) {
      const victim = [...cached.values()].filter(item => item.refs === 0 && item.pins === 0).sort((a, b) => a.touched - b.touched)[0];
      if (!victim) return false; remove(victim);
    }
    cached.set(entry.path, entry); bytes += entry.blob.size; return true;
  };
  const pump = () => {
    if (closed) return;
    while (running < Math.max(1, typeof options.concurrency === "function" ? options.concurrency() : options.concurrency)) {
      const entry = [...pending.values()].filter(item => !item.started && !item.controller.signal.aborted).sort((a, b) => b.priority - a.priority || a.order - b.order)[0];
      if (!entry) return;
      entry.started = true; running++;
      void Promise.resolve().then(() => options.load(entry.path, entry.controller.signal)).then(blob => {
        if (closed || entry.controller.signal.aborted) throw abortError();
        if (!(blob instanceof Blob) || !blob.size) throw new Error("Private image unavailable.");
        entry.blob = blob; retain(entry); pending.delete(entry.path); entry.resolve(blob);
      }).catch(error => { if (pending.get(entry.path) === entry) pending.delete(entry.path); entry.reject(error instanceof Error ? error : new Error("Private media unavailable.")); }).finally(() => { running--; pump(); });
    }
  };
  const acquire = (path: string, request: { signal?: AbortSignal; pin?: boolean; foreground?: boolean } = {}): Promise<PrivateMediaLease> => {
    if (closed || request.signal?.aborted) return Promise.reject(abortError());
    let entry = cached.get(path) ?? pending.get(path);
    if (!entry || entry.controller.signal.aborted) {
      let resolve!: (blob: Blob) => void, reject!: (error: Error) => void;
      const promise = new Promise<Blob>((yes, no) => { resolve = yes; reject = no; });
      entry = { path, refs: 0, pins: 0, touched: ++clock, priority: request.foreground === false ? 0 : 1, order: clock, controller: new AbortController(), started: false, promise, resolve, reject };
      pending.set(path, entry);
    }
    const item = entry; item.refs++; if (request.pin) item.pins++; item.touched = ++clock;
    if (request.foreground !== false) item.priority = 1;
    return new Promise((resolve, reject) => {
      let released = false;
      const release = () => {
        if (released) return; released = true;
        request.signal?.removeEventListener("abort", cancel); item.refs = Math.max(0, item.refs - 1); if (request.pin) item.pins = Math.max(0, item.pins - 1);
        if (!item.blob && item.refs === 0 && item.pins === 0) {
          item.controller.abort();
          if (!item.started) { if (pending.get(path) === item) pending.delete(path); item.reject(abortError()); }
        }
      };
      const cancel = () => { release(); reject(abortError()); };
      request.signal?.addEventListener("abort", cancel, { once: true });
      const ready = item.blob ? Promise.resolve(item.blob) : item.promise;
      ready.then(blob => {
        if (released || closed || request.signal?.aborted) { release(); reject(abortError()); return; }
        resolve({ blob, retained: cached.get(path) === item, release });
      }, error => { release(); reject(error); });
      pump();
    });
  };
  return {
    acquire,
    usage: () => ({ bytes, paths: cached.size, pending: pending.size, running, maxBytes: options.maxBytes }),
    clear() { closed = true; for (const entry of pending.values()) { entry.controller.abort(); entry.reject(abortError()); } pending.clear(); cached.clear(); bytes = 0; },
  };
}
