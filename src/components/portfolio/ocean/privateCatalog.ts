import type { PortfolioManifest, PortfolioNotebook, PortfolioProject } from "@/services/privatePortfolioRepository";
import type { Book, BookPage } from "@/types/books";

export interface PrivateCatalogEntry {
  key: string;
  sectionId: string;
  title: string;
  kind: "notebook" | "project";
  coverPath: string;
  notebook?: PortfolioNotebook;
  publicBook?: { book: Book; pages: BookPage[] };
  pageIndex?: number;
  project?: PortfolioProject;
}
export interface PrivateCatalogPlacement {
  instanceKey: string;
  entry: PrivateCatalogEntry;
  position: { x: number; y: number; z: number };
  side: -1 | 1;
  height: number;
  phase: number;
  amplitude: number;
  frequency: number;
}
const PRIVATE_PATH = /^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/;
export const PRIVATE_CATALOG_PREVIEW_EDGE = 416;
export const PRIVATE_CATALOG_SPACING = 64;
export const PRIVATE_CATALOG_MIST_NEAR = 190;
export const PRIVATE_CATALOG_MIST_FAR = 278;
export const PRIVATE_CATALOG_REGION_RADIUS = 312;
/** The last visible row must be fully in mist before a slot is recycled. */
export function privateCatalogOpacity(distance: number, boundary = PRIVATE_CATALOG_MIST_FAR): number {
  const width = Math.min(PRIVATE_CATALOG_MIST_FAR - PRIVATE_CATALOG_MIST_NEAR, boundary * .4);
  const t = Math.min(1, Math.max(0, 1 + (distance - boundary) / width));
  return Number.isFinite(t) ? 1 - t * t * (3 - 2 * t) : 0;
}
/** GPU-only preview dimensions. Original private bytes/detail remain intact. */
export function privateCatalogPreviewSize(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) throw new Error("Invalid preview dimensions");
  const scale = Math.min(1, PRIVATE_CATALOG_PREVIEW_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
/** A reversible stagger driven by the aperture, never React state or timers. */
export function privateCatalogEntrance(progress: number, phase: number): number {
  const clamped = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const delay = ((phase / (Math.PI * 2)) % 1 + 1) % 1 * .22;
  const t = Math.min(1, Math.max(0, (clamped - delay) / (1 - delay)));
  return t * t * (3 - 2 * t);
}

/** Canonical sections only: compatibility aliases must never duplicate cards. */
export function flattenPrivateCatalog(manifest: PortfolioManifest): PrivateCatalogEntry[] {
  if (!Array.isArray(manifest.sections)) return [];
  const entries: PrivateCatalogEntry[] = [], keys = new Set<string>();
  for (const section of manifest.sections) {
    if (!section || typeof section.id !== "string") continue;
    if (section.kind === "notebook" && Array.isArray(section.notebooks)) {
      for (const notebook of section.notebooks) {
        if (!notebook || typeof notebook.id !== "string" || typeof notebook.title !== "string" || !Array.isArray(notebook.pages)) continue;
        if (!notebook.id || !notebook.title) continue;
        const copy = { ...notebook, pages: [...notebook.pages] };
        copy.pages.forEach((coverPath, pageIndex) => {
          const key = JSON.stringify([section.id, "notebook", notebook.id, pageIndex]);
          if (typeof coverPath !== "string" || !PRIVATE_PATH.test(coverPath) || keys.has(key)) return;
          keys.add(key);
          entries.push({ key, sectionId: section.id, title: notebook.title, kind: "notebook", coverPath, pageIndex, notebook: copy });
        });
      }
    } else if (section.kind === "grid" && Array.isArray(section.projects)) {
      for (const project of section.projects) {
        if (!project || typeof project.id !== "string" || typeof project.title !== "string" || !Array.isArray(project.images)) continue;
        const coverPath = project?.images?.[0], key = JSON.stringify([section.id, "project", project?.id]);
        if (!project?.id || !project.title || typeof coverPath !== "string" || !PRIVATE_PATH.test(coverPath) || keys.has(key)) continue;
        keys.add(key); entries.push({ key, sectionId: section.id, title: project.title, kind: "project", coverPath, project: { ...project, images: [...project.images] } });
      }
    }
  }
  return entries;
}
function randomFor(seed: string | number) {
  let state = 2166136261;
  for (const letter of String(seed)) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state += 0x6d2b79f5;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}
const mod = (value: number, period: number) => ((value % period) + period) % period;

/** Shuffle covers once per visit, independent of chunk boundaries. Advancing
 * one row skips at least two columns in the permutation, so the four corners
 * of any 2×2 block are distinct, including across zero and negative slots. */
export function createArchiveDeck(entries: PrivateCatalogEntry[], seed: string | number) {
  const grouped = new Map<string, PrivateCatalogEntry[]>();
  for (const entry of entries) {
    const group = grouped.get(entry.coverPath);
    if (group) group.push(entry);
    else grouped.set(entry.coverPath, [entry]);
  }
  const random = randomFor(seed), deck = [...grouped.values()];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const books = entries.filter(entry => entry.kind === "notebook" && !entry.pageIndex);
  if (books.length) {
    const book = books[Math.floor(random() * books.length)];
    const source = deck.findIndex(group => group.includes(book)), dest = Math.floor(random() * Math.min(deck.length, 2));
    [deck[source], deck[dest]] = [deck[dest], deck[source]];
    const variants = deck[dest], i = variants.indexOf(book);
    [variants[i], variants[0]] = [variants[0], variants[i]];
  }
  // With fewer than four covers, leave holes rather than duplicate neighbours.
  const period = Math.max(4, deck.length), stride = Math.floor(Math.sqrt(period));
  const offset = period >= stride * stride + stride - 1 ? random() : 0;
  return (column: number, row: number) => {
    const index = column + 1 + row * stride + Math.floor(row * offset);
    const variants = deck[mod(index, period)];
    return variants?.[mod(Math.floor(index / period) + row, variants.length)];
  };
}

/** Infinite stable world slots, generated only around the current player. */
export function createPrivateCatalogRegion(entries: PrivateCatalogEntry[], seed: string | number, anchor: { x: number; y: number; z: number; heading?: number }, player: { x: number; y: number; z: number }, at = createArchiveDeck(entries, seed)): PrivateCatalogPlacement[] {
  if (!entries.length) return [];
  const angle = Number.isFinite(anchor.heading) ? anchor.heading! : 0, cosine = Math.cos(angle), sine = Math.sin(angle), step = PRIVATE_CATALOG_SPACING;
  const dx = player.x - anchor.x, dz = player.z - anchor.z, localX = dx * cosine - dz * sine, localZ = dx * sine + dz * cosine;
  const minX = Math.floor((localX - PRIVATE_CATALOG_REGION_RADIUS) / step), maxX = Math.ceil((localX + PRIVATE_CATALOG_REGION_RADIUS) / step);
  const minZ = Math.floor((localZ - PRIVATE_CATALOG_REGION_RADIUS) / step), maxZ = Math.ceil((localZ + PRIVATE_CATALOG_REGION_RADIUS) / step);
  const placements: PrivateCatalogPlacement[] = [];
  for (let column = minX; column <= maxX; column++) for (let row = minZ; row <= maxZ; row++) {
    const x = (column + .5) * step, z = (row + .5) * step;
    if (Math.hypot(x - localX, z - localZ) > PRIVATE_CATALOG_REGION_RADIUS) continue;
    const entry = at(column, row);
    if (!entry) continue;
    const random = randomFor(`${seed}:slot:${column}:${row}`);
    placements.push({ instanceKey: `slot:${column}:${row}`, entry, side: x < 0 ? -1 : 1, height: 20,
      position: { x: anchor.x + x * cosine + z * sine, y: anchor.y + 13 + random() * 7, z: anchor.z - x * sine + z * cosine },
      phase: random() * Math.PI * 2, amplitude: 1.2 + random() * 1.2, frequency: .65 + random() * .35 });
  }
  return placements;
}

export interface PrivateCatalogResource<T> { value: T; release: () => void }
/** Small cancellable ownership pool; no token, persistence, global image cache
 * or unbounded catalogue download. Removed/late resources release immediately. */
export function createPrivateCatalogResourcePool<T>({ load, onChange, limit = 16, concurrency = 3, published }: {
  load: (path: string, signal: AbortSignal) => Promise<PrivateCatalogResource<T>>;
  onChange?: () => void; limit?: number; concurrency?: number;
  published?: ReadonlyMap<string, string>;
}) {
  type Record = { state: "queued" | "loading" | "ready" | "failed"; controller: AbortController; resource?: PrivateCatalogResource<T> };
  const records = new Map<string, Record>();
  let disposed = false, active = 0;
  const maximum = Math.max(1, Math.min(24, Math.floor(limit))), parallel = Math.max(1, Math.min(4, Math.floor(concurrency)));
  const discard = (record: Record) => { record.controller.abort(); record.resource?.release(); record.resource = undefined; };
  const pump = () => {
    if (disposed) return;
    for (const [path, record] of records) {
      if (active >= parallel) break;
      if (record.state !== "queued") continue;
      active++; record.state = "loading";
      void Promise.resolve().then(() => {
        if (disposed || record.controller.signal.aborted || records.get(path) !== record) throw new Error("Accesso annullato");
        return load(path, record.controller.signal);
      }).then(resource => {
        if (disposed || records.get(path) !== record || record.controller.signal.aborted) { resource.release(); return; }
        record.resource = resource; record.state = "ready"; onChange?.();
      }).catch(() => { if (!disposed && records.get(path) === record) record.state = "failed"; }).finally(() => { active--; pump(); });
    }
  };
  return {
    setWanted(paths: string[]) {
      if (disposed) return;
      const desired = [...new Set(paths.filter(path => PRIVATE_PATH.test(path) || published?.has(path)))].slice(0, maximum), wanted = new Set(desired);
      for (const [path, record] of records) if (!wanted.has(path)) { records.delete(path); discard(record); }
      for (const path of desired) {
        const record = records.get(path);
        if (record && record.state !== "queued") continue;
        // A turn may move a previously distant sheet to the front of the queue.
        if (record) records.delete(path);
        records.set(path, record ?? { state: "queued", controller: new AbortController() });
      }
      pump();
    },
    get(path: string) { return records.get(path)?.resource?.value; },
    snapshot() { return { size: records.size, active, ready: [...records.values()].filter(record => record.state === "ready").length }; },
    dispose() { if (disposed) return; disposed = true; records.forEach(discard); records.clear(); },
  };
}
