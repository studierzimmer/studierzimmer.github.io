import { PRIVATE_LOCAL_DRAFTS } from "@/lib/privatePortfolioLab";
import { getPortfolioSessionEpoch, isPortfolioEditor, isPortfolioUnlocked, PORTFOLIO_CHANGE, type PortfolioProject } from "@/services/privatePortfolioRepository";

export type PrivateLabMediaKind = "image" | "video" | "model";
export interface PrivateLabMedia { path: string; kind: PrivateLabMediaKind; caption: string }
export const PRIVATE_LAB_MEDIA_CHANGE = "studierzimmer:portfolio-lab-media-change";
export type LabAdmin = () => boolean;
const localPath = /^lab-media\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|webm|glb)$/;
const originalPath = /^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/;
const databaseName = "sz-portfolio-lab-drafts-v1";
let pendingDatabase: Promise<IDBDatabase> | undefined;
function authorize(admin: LabAdmin, write = false) {
  if (!PRIVATE_LOCAL_DRAFTS || !(isPortfolioEditor(admin()) || (!write && isPortfolioUnlocked()))) throw new Error("Accesso alla bozza locale non consentito.");
}
function guard(admin: LabAdmin, write = false) {
  authorize(admin, write); const epoch = getPortfolioSessionEpoch();
  return () => { authorize(admin, write); if (epoch !== getPortfolioSessionEpoch()) throw new Error("Sessione della bozza locale cambiata."); };
}
function database() {
  pendingDatabase ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      for (const name of ["projects", "assets"]) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Archivio delle bozze locali non disponibile."));
    request.onblocked = () => reject(new Error("Chiudi le altre schede locali e riprova."));
  }).catch(error => { pendingDatabase = undefined; throw error; });
  return pendingDatabase;
}
async function read<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(store, "readonly").objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined); request.onerror = () => reject(request.error);
  });
}
async function write(store: string, key: IDBValidKey, value: unknown, current: () => void) {
  const db = await database();
  current();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite"); transaction.objectStore(store).put(value, key);
    transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error ?? new Error("Salvataggio locale non riuscito.")); transaction.onabort = transaction.onerror;
  });
}
export function originalLabMedia(project: Pick<PortfolioProject, "images">): PrivateLabMedia[] {
  return [...new Set(project.images)].filter(path => originalPath.test(path) || /^local:\/(?!\/)/.test(path)).map(path => ({ path, kind: "image", caption: "" }));
}
export function normalizeLabMedia(project: Pick<PortfolioProject, "images">, value: unknown): PrivateLabMedia[] {
  const originals = originalLabMedia(project), allowed = new Set(originals.map(item => item.path)), seen = new Set<string>();
  const items: PrivateLabMedia[] = [];
  for (const item of Array.isArray(value) ? value.slice(0, 100) : []) {
    if (!item || typeof item !== "object" || typeof item.path !== "string" || seen.has(item.path)) continue;
    const isOriginal = allowed.has(item.path);
    const kind = /\.(mp4|webm)$/.test(item.path) ? "video" : /\.glb$/.test(item.path) ? "model" : "image";
    if (!isOriginal && !localPath.test(item.path)) continue;
    seen.add(item.path); items.push({ path: item.path, kind: isOriginal ? "image" : kind, caption: typeof item.caption === "string" ? item.caption.slice(0, 15000) : "" });
  }
  if (!Array.isArray(value)) for (const original of originals) if (!seen.has(original.path)) items.push(original);
  const cover = originals[0]?.path, index = items.findIndex(item => item.path === cover);
  if (index > 0) items.unshift(...items.splice(index, 1)); else if (index < 0 && originals[0]) items.unshift(originals[0]);
  return items;
}
export async function loadLabMedia(sectionId: string, project: PortfolioProject, admin: LabAdmin): Promise<PrivateLabMedia[]> {
  const current = guard(admin); const saved = await read<PrivateLabMedia[]>("projects", [sectionId, project.id]); current();
  return normalizeLabMedia(project, saved);
}
export async function saveLabMedia(sectionId: string, project: PortfolioProject, items: PrivateLabMedia[], admin: LabAdmin) {
  const current = guard(admin, true), normalized = normalizeLabMedia(project, items); current();
  await write("projects", [sectionId, project.id], normalized, current); current();
  window.dispatchEvent(new Event(PRIVATE_LAB_MEDIA_CHANGE)); return normalized;
}
/** Reject GLBs that would fetch remote/relative buffers or textures. */
export async function validateLabGlb(blob: Blob) {
  const bytes = await blob.arrayBuffer(), view = new DataView(bytes);
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.byteLength || view.getUint32(16, true) !== 0x4e4f534a) throw new Error("Usa un GLB 2.0 autonomo valido.");
  const length = view.getUint32(12, true);
  if (length > bytes.byteLength - 20) throw new Error("GLB incompleto.");
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)).trim());
  for (const entry of [...(json.buffers ?? []), ...(json.images ?? [])]) if (entry.uri !== undefined && (typeof entry.uri !== "string" || !entry.uri.startsWith("data:"))) throw new Error("Il GLB deve contenere tutte le risorse: riferimenti esterni non consentiti.");
}
export async function addLabMedia(file: File, admin: LabAdmin): Promise<PrivateLabMedia> {
  const current = guard(admin, true), extension = file.name.split(".").pop()?.toLowerCase();
  const options: Record<string, { kind: PrivateLabMediaKind; type: string; max: number }> = {
    jpg: { kind: "image", type: "image/jpeg", max: 8 }, jpeg: { kind: "image", type: "image/jpeg", max: 8 }, png: { kind: "image", type: "image/png", max: 8 }, webp: { kind: "image", type: "image/webp", max: 8 },
    mp4: { kind: "video", type: "video/mp4", max: 100 }, webm: { kind: "video", type: "video/webm", max: 100 }, glb: { kind: "model", type: "model/gltf-binary", max: 100 },
  };
  const option = extension && Object.prototype.hasOwnProperty.call(options, extension) ? options[extension] : undefined;
  if (!option || !file.size || file.size > option.max * 1024 * 1024 || (file.type && file.type !== option.type && !(extension === "glb" && file.type === "application/octet-stream"))) throw new Error("Usa JPG/PNG/WebP fino a 8 MB oppure MP4/WebM/GLB fino a 100 MB.");
  if (extension === "glb") await validateLabGlb(file); current();
  const path = `lab-media/${crypto.randomUUID()}.${extension === "jpeg" ? "jpg" : extension}`;
  await write("assets", path, file, current); current(); return { path, kind: option.kind, caption: "" };
}
export async function resolveLabMedia(path: string, admin: LabAdmin, signal?: AbortSignal): Promise<{ url: string; release: () => void }> {
  if (!localPath.test(path)) throw new Error("Percorso della bozza locale non valido.");
  const current = guard(admin); if (signal?.aborted) throw new Error("Caricamento locale annullato.");
  const blob = await read<Blob>("assets", path); current();
  if (signal?.aborted || !(blob instanceof Blob) || !blob.size) throw new Error("Allegato locale non disponibile.");
  const url = URL.createObjectURL(blob); let released = false;
  const release = () => { if (released) return; released = true; URL.revokeObjectURL(url); window.removeEventListener(PORTFOLIO_CHANGE, changed); signal?.removeEventListener("abort", release); };
  const changed = () => { try { current(); } catch { release(); } };
  window.addEventListener(PORTFOLIO_CHANGE, changed); signal?.addEventListener("abort", release, { once: true });
  return { url, release };
}
