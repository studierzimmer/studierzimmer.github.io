import { getPortfolioSections, type PortfolioManifest } from "@/services/privatePortfolioRepository";
export interface PrivatePreloadItem { path: string; stage: number; pin: boolean }
/** Only likely first-visible originals, never every page of a long notebook. */
export function privatePortfolioPreloadPlan(manifest: PortfolioManifest, slow = false): PrivatePreloadItem[] {
  const sections = getPortfolioSections(manifest), notebooks = sections.flatMap(section => section.kind === "notebook" ? section.notebooks : []);
  const projects = sections.flatMap(section => section.kind === "grid" ? section.projects.slice(0, 12) : []).slice(0, 24);
  const first = notebooks[0], result: PrivatePreloadItem[] = [], seen = new Set<string>(), limit = slow ? 6 : 64;
  const add = (path: string | undefined, stage: number, pin = false) => {
    if (!path || seen.has(path) || result.length >= limit || !/^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path)) return;
    seen.add(path); result.push({ path, stage, pin });
  };
  first?.pages.slice(0, 3).forEach(path => add(path, 0, true));
  projects.forEach(project => add(project.images[0], 1));
  notebooks.slice(0, 16).forEach(book => add(book.pages[0], 2));
  first?.pages.slice(3, 7).forEach(path => add(path, 3));
  projects.forEach(project => project.images.slice(1, 3).forEach(path => add(path, 4)));
  return result;
}
export async function runPrivatePortfolioPreload(plan: PrivatePreloadItem[], options: {
  concurrency: number; signal: AbortSignal; valid: () => boolean;
  load: (item: PrivatePreloadItem) => Promise<{ release: () => void; retained: boolean }>;
  yield: () => Promise<void>; full: () => boolean;
}) {
  const pinned: Array<() => void> = [];
  const release = () => { pinned.splice(0).forEach(finish => finish()); };
  options.signal.addEventListener("abort", release, { once: true });
  try {
    for (const stage of [...new Set(plan.map(item => item.stage))]) {
      if (!options.valid() || options.signal.aborted || (stage > 0 && options.full())) break;
      if (stage > 0) await options.yield();
      const queue = plan.filter(item => item.stage === stage); let next = 0;
      await Promise.all(Array.from({ length: Math.max(1, options.concurrency) }, async () => {
        while (next < queue.length && options.valid() && !options.signal.aborted && (stage === 0 || !options.full())) {
          const item = queue[next++];
          try {
            const lease = await options.load(item);
            if (!options.valid() || options.signal.aborted) { lease.release(); return; }
            if (item.pin && lease.retained) pinned.push(lease.release); else lease.release();
          } catch { if (!options.valid() || options.signal.aborted) return; }
          await options.yield();
        }
      }));
    }
  } catch { release(); }
  return () => { options.signal.removeEventListener("abort", release); release(); };
}
