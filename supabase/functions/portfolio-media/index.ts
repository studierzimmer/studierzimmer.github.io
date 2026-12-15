/** Read-only private media gateway. Deploy with verify_jwt=false: Portfolio's
 * 256-bit guest capability is authenticated by sz_portfolio_read on EVERY call.
 * No token/query logs, signed URL, public fallback, caller bucket or writes.
 */
const PRIVATE_PATH = /^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/;
const TOKEN = /^[a-f0-9]{64}$/;
const BUCKET = "sz-private-portfolio-v1";
const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_ORIGINS = new Set([
  "https://www.studierzimmer.ch", "https://studierzimmer.ch",
  "http://localhost:8080", "http://127.0.0.1:8080",
]);
type Environment = { get(name: string): string | undefined };
type Dependencies = { fetch: typeof fetch; env: Environment };
class Rejected extends Error { constructor(readonly status: number) { super("Request rejected"); } }
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const text = (value: unknown, min: number, max: number) => typeof value === "string" && value.length >= min && value.length <= max;
function manifestPaths(value: unknown): Set<string> | null {
  if (!object(value)) return null;
  const found = new Set<string>();
  const paths = (list: unknown, min: number, max: number, collect: boolean) => {
    if (!Array.isArray(list) || list.length < min || list.length > max || !list.every(path => typeof path === "string" && PRIVATE_PATH.test(path))) return false;
    if (collect) list.forEach(path => found.add(path));
    return true;
  };
  const book = (entry: unknown, collect: boolean, needsId: boolean) => object(entry) && (!needsId || text(entry.id, 1, 100)) && text(entry.title, 1, 200) &&
    ["a4_long_edge", "a4_short_edge", "square"].includes(String(entry.format)) && paths(entry.pages, 0, 300, collect);
  const notebooks = (entries: unknown, collect: boolean) => Array.isArray(entries) && entries.length <= 50 && entries.every(entry => book(entry, collect, true));
  const projects = (entries: unknown, collect: boolean) => Array.isArray(entries) && entries.length <= 300 && entries.every(entry => object(entry) && text(entry.id, 1, 100) &&
    text(entry.title, 1, 200) && text(entry.description, 0, 15000) && (entry.year === undefined || (Number.isInteger(entry.year) && Number(entry.year) >= 0 && Number(entry.year) <= 9999)) && paths(entry.images, 1, 40, collect));
  // Validate compatibility fields too, but never let stale aliases restore
  // access after an explicit canonical section/notebook list removes a path.
  if (!book(value.book, false, false) || !projects(value.projects, false)) return null;
  if (value.notebooks !== undefined && !notebooks(value.notebooks, false)) return null;
  if (value.sections !== undefined) {
    if (!Array.isArray(value.sections) || value.sections.length > 50) return null;
    const ids = new Set<string>();
    for (const section of value.sections) {
      if (!object(section) || !text(section.id, 1, 100) || ids.has(String(section.id)) || !text(section.title, 1, 200)) return null;
      ids.add(String(section.id));
      if (section.kind === "notebook") { if (!notebooks(section.notebooks, true)) return null; }
      else if (section.kind === "grid") { if (!projects(section.projects, true)) return null; }
      else return null;
    }
  } else {
    if (value.notebooks === undefined) { if (!book(value.book, true, false)) return null; }
    else if (!notebooks(value.notebooks, true)) return null;
    if (!projects(value.projects, true)) return null;
  }
  return found;
}
async function bounded(body: ReadableStream<Uint8Array> | null, headers: Headers, limit: number, signal: AbortSignal) {
  const declared = headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) throw new Rejected(400);
  if (!body) return new Uint8Array();
  const reader = body.getReader(), chunks: Uint8Array[] = [];
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", cancel, { once: true });
  let total = 0;
  try {
    while (true) {
      if (signal.aborted) throw new Rejected(503);
      const { done, value } = await reader.read();
      if (signal.aborted) throw new Rejected(503);
      if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel(); throw new Rejected(400); }
      chunks.push(value);
    }
  } finally { signal.removeEventListener("abort", cancel); reader.releaseLock(); }
  const bytes = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}
export function createPortfolioMediaHandler({ fetch: fetchServer, env }: Dependencies) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("origin"), allowed = origin === null || ALLOWED_ORIGINS.has(origin);
    const headers: Record<string, string> = {
      "cache-control": "private, no-store, max-age=0", pragma: "no-cache", vary: "Origin", "x-content-type-options": "nosniff",
      ...(origin && allowed ? { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, apikey, authorization, x-client-info", "access-control-expose-headers": "content-type, content-length" } : {}),
    };
    const reject = (status: number) => new Response(JSON.stringify({ error: status === 401 ? "Unauthorized" : status === 403 ? "Forbidden" : status === 404 ? "Not found" : status >= 500 ? "Unavailable" : "Bad request" }), { status, headers: { ...headers, "content-type": "application/json" } });
    if (!allowed) return reject(403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST" || new URL(request.url).search) return reject(400);
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
    const abort = () => controller.abort();
    if (request.signal.aborted) abort(); else request.signal.addEventListener("abort", abort, { once: true });
    try {
      let input: unknown;
      try { input = JSON.parse(new TextDecoder().decode(await bounded(request.body, request.headers, 512, controller.signal))); }
      catch (error) { if (error instanceof Rejected) throw error; throw new Rejected(400); }
      if (!object(input) || Object.keys(input).sort().join(",") !== "path,token" || typeof input.path !== "string" || !PRIVATE_PATH.test(input.path)) throw new Rejected(400);
      if (typeof input.token !== "string" || !TOKEN.test(input.token)) throw new Rejected(401);
      // Only public configuration is read until body, token, manifest and path
      // authorization have all succeeded. Never forward a caller JWT/header.
      const endpoint = env.get("SUPABASE_URL"), anon = env.get("SUPABASE_ANON_KEY");
      if (!endpoint || !anon) throw new Rejected(503);
      const url = new URL(endpoint);
      if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new Rejected(503);
      const rpcHeaders: Record<string, string> = { apikey: anon, "content-type": "application/json" };
      // Hosted SUPABASE_ANON_KEY is normally the legacy anon JWT. A modern
      // publishable key is an API key, never a valid Authorization bearer JWT.
      if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(anon)) rpcHeaders.authorization = "Bearer " + anon;
      const checked = await fetchServer(url.origin + "/rest/v1/rpc/sz_portfolio_read", { method: "POST", headers: rpcHeaders, body: JSON.stringify({ p_token: input.token }), signal: controller.signal, cache: "no-store", redirect: "error" });
      if (!checked.ok) throw new Rejected(503);
      const rawManifest = await bounded(checked.body, checked.headers, 1000000, controller.signal);
      let manifest: unknown;
      try { manifest = JSON.parse(new TextDecoder().decode(rawManifest)); } catch { throw new Rejected(403); }
      if (manifest === null) throw new Rejected(401);
      const allowedPaths = manifestPaths(manifest);
      if (!allowedPaths || !allowedPaths.has(input.path)) throw new Rejected(403);
      const service = env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!service || controller.signal.aborted) throw new Rejected(503);
      const stored = await fetchServer(url.origin + "/storage/v1/object/" + BUCKET + "/" + input.path.split("/").map(encodeURIComponent).join("/"), {
        method: "GET", headers: { apikey: service, authorization: "Bearer " + service }, signal: controller.signal, cache: "no-store", redirect: "error",
      });
      if (!stored.ok) throw new Rejected(404);
      const mime = (stored.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) throw new Rejected(404);
      let bytes: Uint8Array;
      try { bytes = await bounded(stored.body, stored.headers, MAX_BYTES, controller.signal); }
      catch (error) { if (error instanceof Rejected && error.status === 400) throw new Rejected(404); throw error; }
      if (!bytes.length || controller.signal.aborted) throw new Rejected(404);
      return new Response(new Uint8Array(bytes).buffer, { status: 200, headers: { ...headers, "content-type": mime, "content-length": String(bytes.length), "content-disposition": "inline" } });
    } catch (error) { return reject(error instanceof Rejected ? error.status : 503); }
    finally { clearTimeout(timer); request.signal.removeEventListener("abort", abort); }
  };
}

declare const Deno: { env: Environment; serve(handler: (request: Request) => Promise<Response>): unknown };
Deno.serve(createPortfolioMediaHandler({ fetch, env: Deno.env }));
