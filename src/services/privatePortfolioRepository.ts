import { createClient } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { automaticAnalyticsTrafficExclusion } from "@/lib/analyticsTrafficExclusion";
import type { Book, BookPage, BookPageFormat } from "@/types/books";

const loopback = typeof window !== "undefined" && automaticAnalyticsTrafficExclusion(false, window.location.hostname) === "local";
export const PORTFOLIO_DEMO = import.meta.env.DEV && import.meta.env.VITE_PRIVATE_PORTFOLIO_DEMO === "true" && loopback;
export const PORTFOLIO_ENABLED = PORTFOLIO_DEMO || import.meta.env.VITE_PRIVATE_PORTFOLIO_REMOTE === "true";
export const PORTFOLIO_CHANGE = "sz:private-portfolio:change";
const BUCKET = "sz-private-portfolio-v1";
const TOKEN_KEY = "sz:private-portfolio:session:v1";
const DEMO_ADMIN_KEY = "sz:private-portfolio:demo-admin:v1";
const PRIVATE_PATH = /^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/;

export interface PortfolioProject { id: string; title: string; description: string; images: string[] }
export interface PortfolioNotebook { id: string; title: string; format: BookPageFormat; pages: string[] }
export interface PortfolioManifest { book: { title: string; format: BookPageFormat; pages: string[] }; notebooks?: PortfolioNotebook[]; projects: PortfolioProject[] }
interface Session { token: string; expires_at: string }
export const EMPTY_PORTFOLIO: PortfolioManifest = { book: { title: "Portfolio", format: "a4_long_edge", pages: [] }, projects: [] };

/** Absence is the original single-book format; an explicit empty list stays empty. */
export function getPortfolioNotebooks(manifest: PortfolioManifest): PortfolioNotebook[] {
  const notebooks = manifest.notebooks === undefined ? [{ id: "portfolio-default", ...manifest.book }] : manifest.notebooks;
  return notebooks.map((notebook) => ({ id: notebook.id, title: notebook.title, format: notebook.format, pages: [...notebook.pages] }));
}

let volatileSession: Session | null = null;
let demoAdmin: boolean | null = null;
let revision = 0;
let adminRevision = 0;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
let armedSession = "";
const mediaReleases = new Set<() => void>();

function notify() { if (typeof window !== "undefined") window.dispatchEvent(new Event(PORTFOLIO_CHANGE)); }
function stored(key: string): string | null { try { return window.sessionStorage.getItem(key); } catch { return null; } }
function store(key: string, value: string | null) {
  try { if (value === null) window.sessionStorage.removeItem(key); else window.sessionStorage.setItem(key, value); } catch { /* Memory remains authoritative when storage is unavailable. */ }
}
// Guest access belongs only to this loaded document. Discard legacy persisted
// tokens without ever reading/restoring them; demo-admin state is independent.
store(TOKEN_KEY, null);
function releaseMedia() { [...mediaReleases].forEach((release) => release()); }
function setSession(next: Session | null, announce = true) {
  revision++;
  releaseMedia();
  volatileSession = next;
  store(TOKEN_KEY, null);
  clearTimeout(expiryTimer); expiryTimer = undefined; armedSession = "";
  if (next) armExpiry(next);
  if (announce) notify();
}
function armExpiry(value: Session) {
  const identity = `${value.token}:${value.expires_at}`;
  if (identity === armedSession) return;
  clearTimeout(expiryTimer); armedSession = identity;
  expiryTimer = setTimeout(() => setSession(null), Math.max(0, Math.min(2147483647, Date.parse(value.expires_at) - Date.now())));
}
function session(): Session | null {
  const candidate = volatileSession;
  if (!candidate || typeof candidate.token !== "string" || typeof candidate.expires_at !== "string" || !Number.isFinite(Date.parse(candidate.expires_at)) ||
    !(PORTFOLIO_DEMO ? candidate.token === "demo" : /^[a-f0-9]{64}$/.test(candidate.token))) return null;
  if (Date.parse(candidate.expires_at) <= Date.now()) { setSession(null, false); return null; }
  volatileSession = candidate as Session;
  armExpiry(volatileSession);
  return volatileSession;
}

export function isPortfolioUnlocked(): boolean { return PORTFOLIO_ENABLED && session() !== null; }
export function getPortfolioSessionEpoch(): number { session(); return revision; }
export function lockPortfolio(): void { setSession(null); }
export function isDemoAdmin(): boolean { return PORTFOLIO_DEMO && (demoAdmin ?? stored(DEMO_ADMIN_KEY) === "1"); }
export function enterDemoAdmin(password: string): boolean {
  if (!PORTFOLIO_DEMO || password !== "admin-local") return false;
  demoAdmin = true; store(DEMO_ADMIN_KEY, "1"); notify(); return true;
}
export function leaveDemoAdmin(): void {
  demoAdmin = false; store(DEMO_ADMIN_KEY, null); adminRevision++; releaseMedia(); notify();
}
export function isPortfolioEditor(realAdmin: boolean): boolean { return PORTFOLIO_ENABLED && (PORTFOLIO_DEMO ? isDemoAdmin() : realAdmin); }

function requireEnabled() { if (!PORTFOLIO_ENABLED) throw new Error("Portfolio non attivo."); }
function requireDemoAdmin() { if (!isDemoAdmin()) throw new Error("Accesso amministratore locale necessario."); }
function checked<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  if (result.error?.code === "PGRST202") {
    const name = result.error.message.match(/\bsz_portfolio_[a-z_]+\b/)?.[0];
    throw new Error(`Il backend del Portfolio non è completo: ${name ? `la funzione «${name}»` : "una funzione necessaria"} non è disponibile con i parametri attesi. Verifica le definizioni dello script V4 completo e lo schema API prima di continuare.`);
  }
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
function remoteAllowed() { requireEnabled(); if (PORTFOLIO_DEMO || !supabaseConfigured) throw new Error("Backend privato non configurato."); }

let databasePromise: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  databasePromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("sz-private-portfolio-demo-v1", 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains("data")) request.result.createObjectStore("data"); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Archivio locale non disponibile."));
    request.onblocked = () => reject(new Error("Chiudi le altre schede demo e riprova."));
  }).catch((error) => { databasePromise = undefined; throw error; });
  return databasePromise;
}
async function readLocal<T>(key: string): Promise<T | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction("data", "readonly").objectStore("data").get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  });
}
async function writeLocal(key: string, value: unknown): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("data", "readwrite");
    transaction.objectStore("data").put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Salvataggio locale non riuscito."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Salvataggio locale interrotto."));
  });
}
async function demoManifest(): Promise<PortfolioManifest> {
  const local = await readLocal<PortfolioManifest>("manifest");
  if (local) return validateManifest(local);
  // Keep the ordinary Home/long-press access import free of notebook assets.
  const { builtInNotebook, listBookPages } = await import("@/services/bookRepository");
  const pages = await listBookPages(builtInNotebook().id);
  const paths = pages.map((page) => page.storage_path);
  return { book: { title: "Portfolio — demo", format: "a4_long_edge", pages: paths }, projects: paths.slice(0, 15).map((path, index) => ({
    id: `demo-${index}`, title: `Studio ${String(index + 1).padStart(2, "0")}`, description: "Contenuto dimostrativo dal notebook incluso nel sito.", images: [path, paths[(index + 1) % paths.length]].filter(Boolean),
  })) };
}
function validPath(path: unknown): path is string {
  return typeof path === "string" && (PRIVATE_PATH.test(path) || (PORTFOLIO_DEMO && path.startsWith("local:/") && !path.startsWith("local://") && !path.includes("\\") && !path.includes("\n")));
}
function boundedText(value: unknown, min: number, max: number): value is string { return typeof value === "string" && value.length >= min && value.length <= max; }
function validateManifest(value: unknown): PortfolioManifest {
  const manifest = value as PortfolioManifest | null;
  if (!manifest || !manifest.book || !Array.isArray(manifest.projects) || manifest.projects.length > 300 ||
    !boundedText(manifest.book.title, 1, 200) || !["a4_long_edge", "a4_short_edge", "square"].includes(manifest.book.format) ||
    !Array.isArray(manifest.book.pages) || manifest.book.pages.length > 300 || !manifest.book.pages.every(validPath)) throw new Error("Il notebook privato non è valido.");
  let notebooks: PortfolioNotebook[] | undefined;
  if (manifest.notebooks !== undefined) {
    if (!Array.isArray(manifest.notebooks) || manifest.notebooks.length > 50) throw new Error("Puoi inserire fino a 50 notebook privati.");
    const notebookIds = new Set<string>();
    notebooks = manifest.notebooks.map((notebook) => {
      if (!notebook || !boundedText(notebook.id, 1, 100) || notebookIds.has(notebook.id) || !boundedText(notebook.title, 1, 200) ||
        !["a4_long_edge", "a4_short_edge", "square"].includes(notebook.format) || !Array.isArray(notebook.pages) || notebook.pages.length > 300 || !notebook.pages.every(validPath)) throw new Error("Un notebook privato non è valido.");
      notebookIds.add(notebook.id);
      return { id: notebook.id, title: notebook.title, format: notebook.format, pages: [...notebook.pages] };
    });
  }
  const ids = new Set<string>();
  for (const project of manifest.projects) {
    if (!project || !boundedText(project.id, 1, 100) || ids.has(project.id) || !boundedText(project.title, 1, 200) || !boundedText(project.description, 0, 15000) ||
      !Array.isArray(project.images) || project.images.length < 1 || project.images.length > 40 || !project.images.every(validPath)) throw new Error("Un progetto privato non è valido.");
    ids.add(project.id);
  }
  if (new TextEncoder().encode(JSON.stringify(manifest)).length > 1000000) throw new Error("Il portfolio è troppo grande.");
  const first = notebooks === undefined ? manifest.book : notebooks[0] ?? EMPTY_PORTFOLIO.book;
  return { book: { title: first.title, format: first.format, pages: [...first.pages] }, ...(notebooks === undefined ? {} : { notebooks }), projects: manifest.projects.map((project) => ({ id: project.id, title: project.title, description: project.description, images: [...project.images] })) };
}

export async function unlockPortfolio(password: string, commit: () => boolean = () => true): Promise<boolean> {
  if (!PORTFOLIO_ENABLED) return false;
  const epoch = revision;
  let next: Session;
  if (PORTFOLIO_DEMO) {
    if (password !== ((await readLocal<string>("password")) ?? "portfolio")) return false;
    next = { token: "demo", expires_at: new Date(Date.now() + 8 * 3600000).toISOString() };
  } else {
    remoteAllowed();
    const data = checked(await supabase.rpc("sz_portfolio_unlock", { p_password: password })) as { status?: string; token?: string; expires_at?: string } | null;
    if (data?.status === "limited") throw new Error("Troppi tentativi. Riprova tra dieci minuti.");
    if (data?.status !== "ok" || !data.token || !/^[a-f0-9]{64}$/.test(data.token) || !data.expires_at || !(Date.parse(data.expires_at) > Date.now())) return false;
    next = { token: data.token, expires_at: data.expires_at };
  }
  if (epoch !== revision || !commit()) return false;
  setSession(next); return true;
}
export async function changePortfolioPassword(password: string): Promise<void> {
  requireEnabled();
  const bytes = new TextEncoder().encode(password).length;
  if (bytes < 12 || bytes > 72) throw new Error("La password deve contenere da 12 a 72 byte.");
  if (PORTFOLIO_DEMO) { requireDemoAdmin(); await writeLocal("password", password); }
  else { remoteAllowed(); checked(await supabase.rpc("sz_portfolio_set_password", { p_password: password })); }
  lockPortfolio();
}
export async function readPortfolio(admin = false): Promise<PortfolioManifest> {
  requireEnabled();
  const epoch = revision, ownerEpoch = adminRevision;
  if (PORTFOLIO_DEMO) {
    if (admin) requireDemoAdmin(); else if (!isPortfolioUnlocked()) throw new Error("Sessione scaduta.");
    const manifest = await demoManifest();
    if (epoch !== revision || (admin ? ownerEpoch !== adminRevision || !isDemoAdmin() : !isPortfolioUnlocked())) throw new Error("Accesso annullato.");
    return manifest;
  }
  remoteAllowed();
  const token = admin ? null : session()?.token;
  if (!admin && !token) throw new Error("Sessione scaduta.");
  const data = checked(await supabase.rpc("sz_portfolio_read", { p_token: token ?? null }));
  if (!data) { if (!admin) lockPortfolio(); throw new Error("Accesso negato o sessione scaduta."); }
  if (epoch !== revision || (admin ? ownerEpoch !== adminRevision : !isPortfolioUnlocked())) throw new Error("Accesso annullato.");
  return validateManifest(data);
}
export async function savePortfolio(manifest: PortfolioManifest): Promise<void> {
  requireEnabled();
  const safe = validateManifest(manifest);
  if (PORTFOLIO_DEMO) { requireDemoAdmin(); await writeLocal("manifest", safe); }
  else { remoteAllowed(); checked(await supabase.rpc("sz_portfolio_save", { p_manifest: safe })); }
  notify();
}
export async function uploadPortfolioImage(file: File): Promise<string> {
  requireEnabled();
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size <= 0 || file.size > 8 * 1024 * 1024) throw new Error("Usa JPG, PNG o WebP fino a 8 MB.");
  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
  const path = `media/${crypto.randomUUID()}.${extension}`;
  if (PORTFOLIO_DEMO) { requireDemoAdmin(); await writeLocal(path, file); }
  else { remoteAllowed(); checked(await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: "0", upsert: false })); }
  return path;
}

function guestStorage(token: string) {
  remoteAllowed();
  // Isolated anonymous auth state: never reuse the owner's JWT or auth storage.
  return createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY, {
    global: { headers: { "x-portfolio-token": token }, fetch: async (input: RequestInfo | URL, options: RequestInit = {}) => {
      const controller = new AbortController();
      const signal = options.signal;
      const abort = () => controller.abort();
      if (signal?.aborted) abort(); else signal?.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, 20000);
      try { return await fetch(input, { ...options, signal: controller.signal, cache: "no-store" }); }
      finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
    } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "sz-portfolio-guest-auth" },
  }).storage.from(BUCKET);
}

export async function resolvePortfolioMedia(paths: string[], admin: boolean, signal?: AbortSignal): Promise<{ urls: Record<string, string>; release: () => void }> {
  requireEnabled();
  if (!paths.every(validPath)) throw new Error("Percorso privato non valido.");
  if (PORTFOLIO_DEMO && admin) requireDemoAdmin();
  const token = admin ? null : session()?.token;
  if (!admin && !token) throw new Error("Sessione scaduta.");
  const epoch = revision, ownerEpoch = adminRevision;
  const urls: Record<string, string> = {}, owned = new Set<string>();
  const downloadController = new AbortController();
  let released = false;
  const release = () => {
    released = true;
    downloadController.abort();
    owned.forEach((url) => URL.revokeObjectURL(url)); owned.clear();
    mediaReleases.delete(release); signal?.removeEventListener("abort", release);
  };
  const assertCurrent = () => {
    if (released || signal?.aborted || epoch !== revision || (admin ? ownerEpoch !== adminRevision || (PORTFOLIO_DEMO && !isDemoAdmin()) : !isPortfolioUnlocked() || session()?.token !== token)) throw new Error("Accesso annullato o sessione scaduta.");
  };
  mediaReleases.add(release); signal?.addEventListener("abort", release, { once: true });
  try {
    assertCurrent();
    if (PORTFOLIO_DEMO && !admin) {
      const manifest = await demoManifest();
      const allowed = new Set([...getPortfolioNotebooks(manifest).flatMap((notebook) => notebook.pages), ...manifest.projects.flatMap((project) => project.images)]);
      if (paths.some((path) => !allowed.has(path))) throw new Error("Immagine non autorizzata.");
    }
    if (!PORTFOLIO_DEMO) remoteAllowed();
    const storage = PORTFOLIO_DEMO ? null : admin ? supabase.storage.from(BUCKET) : guestStorage(token!);
    const unique = [...new Set(paths)];
    for (let index = 0; index < unique.length; index += 4) {
      const batch = await Promise.allSettled(unique.slice(index, index + 4).map(async (path) => {
        assertCurrent();
        if (PORTFOLIO_DEMO && path.startsWith("local:")) { urls[path] = path.slice(6); return; }
        const blob = PORTFOLIO_DEMO ? await readLocal<Blob>(path) : checked(await storage!.download(path, {}, { signal: downloadController.signal, cache: "no-store" }));
        assertCurrent();
        if (!(blob instanceof Blob) || !blob.size) throw new Error("Immagine non disponibile.");
        const url = URL.createObjectURL(blob); owned.add(url); urls[path] = url;
      }));
      const failure = batch.find((item) => item.status === "rejected");
      if (failure?.status === "rejected") throw failure.reason;
    }
    assertCurrent();
    return { urls, release };
  } catch (error) { release(); throw error; }
}

export function toViewerBook(manifest: PortfolioManifest, urls: Record<string, string>, selected?: PortfolioNotebook): { book: Book; pages: BookPage[] } {
  const notebook = selected ?? getPortfolioNotebooks(manifest)[0] ?? { id: "portfolio-empty", ...EMPTY_PORTFOLIO.book };
  const book: Book = { id: `private-portfolio-v1:${notebook.id}`, title: notebook.title, slug: "private-portfolio", storage_folder: "private", category: "portfolio", description: "", is_published: false, is_featured: false, sort_order: 0, page_format: notebook.format, created_at: "", updated_at: "" };
  return { book, pages: notebook.pages.map((path, index) => ({ id: `${book.id}:page-${index}`, book_id: book.id, storage_path: path, file_name: `Page ${index + 1}`, page_number: index + 1, created_at: "", public_url: urls[path] ?? "" })) };
}

if (PORTFOLIO_ENABLED && !PORTFOLIO_DEMO) {
  let owner: string | null | undefined;
  supabase.auth.onAuthStateChange((_event, value) => {
    const next = value?.user.id ?? null;
    if (owner !== undefined && owner !== next) { adminRevision++; releaseMedia(); notify(); }
    owner = next;
  });
}
