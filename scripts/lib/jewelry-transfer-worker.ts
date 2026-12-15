/** One-use server-only transfer template. Deploy with verify_jwt=true.
 * No paths, credentials, capabilities or production configuration live here.
 * Broader book/model/comment reference audits remain an operator prerequisite.
 */
export interface JewelryTransferItem {
  id: string;
  source: string;
  destination: string;
  /** Trusted copy-report receipt, fixed at deployment; never accepted in a request.
   * Required for cold-start-safe retries after an original has been removed. */
  sha256?: string;
  bytes?: number;
}
export interface JewelryTransferConfig {
  capabilityHash: string;
  expiresAt: number;
  rowIds: string[];
  items: JewelryTransferItem[];
}
interface Dependencies {
  fetch: typeof fetch;
  env: { get(name: string): string | undefined } | ((name: string) => string | undefined);
  now?: () => number;
}
type Receipt = { sha256: string; bytes: number };
type FileReport = Receipt & { source: string; destination: string; state: "copied" | "reused" | "retired" | "already-retired" };
const SOURCE_BUCKET = "site-assets";
const DESTINATION_BUCKET = "sz-private-portfolio-v1";
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const BATCH_SIZE = 8;
const MAX_LIFETIME = 2 * 60 * 60 * 1000;
const HEX = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
class Rejected extends Error {
  constructor(readonly code: string, readonly status = 409) { super(code); }
}
const reply = (status: number, value: unknown) => new Response(JSON.stringify(value), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});
const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");
function safePath(path: string) {
  return path.length > 0 && path.length <= 2048 && !/[\\%?#\u0000-\u001f\u007f]/.test(path) &&
    path.split("/").every(part => part.length > 0 && part !== "." && part !== "..");
}
function fixedSource(source: string, origin: string) {
  let path = source;
  if (/^https?:\/\//i.test(source)) {
    const url = new URL(source), prefix = "/storage/v1/object/public/" + SOURCE_BUCKET + "/";
    if (url.origin !== origin || !url.pathname.startsWith(prefix) || url.search || url.hash) throw new Rejected("invalid_configuration", 500);
    path = decodeURIComponent(url.pathname.slice(prefix.length));
  }
  if (!safePath(path)) throw new Rejected("invalid_configuration", 500);
  return path;
}
async function digest(bytes: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer))].map(value => value.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(left: string, right: string) {
  let mismatch = 0;
  for (let index = 0; index < 64; index++) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}
async function boundedBytes(response: Pick<Response, "headers" | "body">, limit: number) {
  const declared = response.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) throw new Rejected("object_too_large");
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Rejected("object_too_large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}
function referencedSources(value: unknown, sources: string[], found = new Set<string>()) {
  if (typeof value === "string") {
    let decoded = value;
    try { decoded = decodeURIComponent(value); } catch { /* Raw references still checked. */ }
    for (const source of sources) if (value.includes(source) || decoded.includes(source)) found.add(source);
  } else if (Array.isArray(value)) value.forEach(item => referencedSources(item, sources, found));
  else if (value && typeof value === "object") Object.values(value).forEach(item => referencedSources(item, sources, found));
  return found;
}

export function createJewelryTransferHandler(configuration: JewelryTransferConfig, dependencies: Dependencies) {
  const now = dependencies.now ?? Date.now, createdAt = now();
  const environment = dependencies.env;
  const getEnv = typeof environment === "function" ? environment : (name: string) => environment.get(name);
  const base = getEnv("SUPABASE_URL") ?? "", serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  let config: JewelryTransferConfig;
  let origin = "";
  try {
    const url = new URL(base);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/" || !serviceKey || !HEX.test(configuration.capabilityHash) ||
      !Number.isSafeInteger(configuration.expiresAt) || configuration.expiresAt > createdAt + MAX_LIFETIME ||
      configuration.items.length !== 68 || configuration.rowIds.length !== 19 || new Set(configuration.rowIds).size !== 19 || !configuration.rowIds.every(id => UUID.test(id))) throw new Error();
    origin = url.origin;
    config = { capabilityHash: configuration.capabilityHash, expiresAt: configuration.expiresAt, rowIds: [...configuration.rowIds], items: configuration.items.map(item => {
      if (!item || typeof item.id !== "string" || !item.id || item.id.length > 100 || !/^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(item.destination) ||
        (item.sha256 !== undefined && !HEX.test(item.sha256)) || (item.bytes !== undefined && (!Number.isSafeInteger(item.bytes) || item.bytes <= 0 || item.bytes > MAX_FILE_BYTES)) ||
        ((item.sha256 === undefined) !== (item.bytes === undefined))) throw new Error();
      return { id: item.id, source: fixedSource(item.source, origin), destination: item.destination, ...(item.sha256 === undefined ? {} : { sha256: item.sha256, bytes: item.bytes }) };
    }) };
    if (new Set(config.items.map(item => item.source)).size !== 68 || new Set(config.items.map(item => item.destination)).size !== 68) throw new Error();
  } catch { return async (_request: Request) => reply(500, { error: "invalid_configuration" }); }

  const receipts = new Map<string, Receipt>();
  for (const item of config.items) if (item.sha256 && item.bytes) receipts.set(item.destination, { sha256: item.sha256, bytes: item.bytes });
  let busy = false;
  const active = () => { if (now() >= config.expiresAt) throw new Rejected("expired", 410); };
  const request = async (path: string, options: RequestInit = {}) => {
    active();
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 30000);
    try {
      return await dependencies.fetch(origin + path, { ...options, redirect: "error", cache: "no-store", signal: controller.signal,
        headers: { apikey: serviceKey, authorization: "Bearer " + serviceKey, ...options.headers } });
    } finally { clearTimeout(timer); }
  };
  const missing = async (response: Response) => {
    if (response.status === 404) return true;
    if (response.status !== 400) return false;
    try { return (await response.clone().json()).statusCode === "404"; } catch { return false; }
  };
  const objectPath = (bucket: string, path: string) => "/storage/v1/object/" + bucket + "/" + encodePath(path);
  const download = async (bucket: string, path: string): Promise<Uint8Array | null> => {
    const response = await request(objectPath(bucket, path));
    if (await missing(response)) return null;
    if (!response.ok) throw new Rejected("storage_read_failed", 502);
    const bytes = await boundedBytes(response, MAX_FILE_BYTES);
    if (!bytes.length) throw new Rejected("empty_object");
    return bytes;
  };
  const fingerprint = async (bytes: Uint8Array): Promise<Receipt> => ({ sha256: await digest(bytes), bytes: bytes.length });
  const identical = (left: Receipt, right: Receipt) => left.bytes === right.bytes && constantTimeEqual(left.sha256, right.sha256);
  const checkPrivateBucket = async () => {
    const response = await request("/storage/v1/bucket/" + DESTINATION_BUCKET);
    if (!response.ok) throw new Rejected("private_bucket_unavailable", 502);
    const bucket = await response.json();
    if (bucket.id !== DESTINATION_BUCKET || bucket.public !== false) throw new Rejected("private_bucket_required");
  };
  const allRows = async (table: "artworks" | "site_settings", select: string) => {
    const rows: Record<string, unknown>[] = [];
    for (let offset = 0; ; offset += 1000) {
      const response = await request("/rest/v1/" + table + "?select=" + select + "&order=id.asc&limit=1000&offset=" + offset, { headers: { Prefer: "count=exact" } });
      if (!response.ok) throw new Rejected("reference_check_failed", 502);
      const page = await response.json(), range = response.headers.get("content-range");
      if (!Array.isArray(page) || !range || !/^(?:\d+-\d+|\*)\/\d+$/.test(range)) throw new Rejected("reference_check_incomplete");
      const total = Number(range.split("/")[1]);
      if (!Number.isSafeInteger(total) || total < rows.length + page.length || (page.length && Number(range.split("-")[0]) !== offset)) throw new Rejected("reference_check_incomplete");
      rows.push(...page);
      if (rows.length === total) break;
      if (!page.length || page.length < 1000 || rows.length > 100000) throw new Rejected("reference_check_incomplete");
    }
    if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Rejected("reference_check_incomplete");
    return rows;
  };
  const checkReferences = async () => {
    const sources = config.items.map(item => item.source), ids = new Set(config.rowIds);
    const artworks = await allRows("artworks", "id,portfolio_section_id,media_url,poster_url,additional_images");
    const fixedRows = artworks.filter(row => typeof row.id === "string" && ids.has(row.id));
    if (fixedRows.length !== config.rowIds.length || fixedRows.some(row => row.portfolio_section_id !== "jewelry")) throw new Rejected("retirement_marker_required");
    const originalRefs = referencedSources(fixedRows, sources);
    if (sources.some(source => !originalRefs.has(source))) throw new Rejected("original_references_changed");
    if (referencedSources(artworks.filter(row => !ids.has(String(row.id))), sources).size) throw new Rejected("shared_artwork_reference");
    if (referencedSources(await allRows("site_settings", "id,data"), sources).size) throw new Rejected("shared_settings_reference");
  };
  const checkAllDestinationsExist = async () => {
    for (let offset = 0; offset < config.items.length; offset += 4) {
      await Promise.all(config.items.slice(offset, offset + 4).map(async item => {
        const response = await request(objectPath(DESTINATION_BUCKET, item.destination), { method: "HEAD" });
        if (!response.ok) throw new Rejected("private_copy_missing");
      }));
    }
  };

  return async (incoming: Request): Promise<Response> => {
    try {
      if (incoming.method !== "POST") return reply(405, { error: "post_required" });
      active();
      if (!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(incoming.headers.get("authorization") ?? "")) return reply(401, { error: "authorization_required" });
      const capability = incoming.headers.get("x-transfer-capability") ?? "";
      if (!HEX.test(capability) || !constantTimeEqual(await digest(new TextEncoder().encode(capability)), config.capabilityHash)) return reply(403, { error: "capability_required" });
      const input = JSON.parse(new TextDecoder().decode(await boundedBytes(incoming, 512)));
      if (!input || Array.isArray(input) || Object.keys(input).sort().join(",") !== "action,offset" || !["copy", "retire"].includes(input.action) ||
        !Number.isSafeInteger(input.offset) || input.offset < 0 || input.offset >= config.items.length || input.offset % BATCH_SIZE !== 0) return reply(400, { error: "invalid_request" });
      if (busy) return reply(409, { error: "batch_busy" });
      busy = true;
      try {
        await checkPrivateBucket();
        const batch = config.items.slice(input.offset, input.offset + BATCH_SIZE), files: FileReport[] = [];
        if (input.action === "copy") {
          for (const item of batch) {
            const source = await download(SOURCE_BUCKET, item.source);
            if (!source) throw new Rejected("source_missing");
            const hash = await fingerprint(source), known = receipts.get(item.destination);
            if (known && !identical(hash, known)) throw new Rejected("source_changed");
            let destination = await download(DESTINATION_BUCKET, item.destination), state: FileReport["state"] = "reused";
            if (!destination) {
              const mime = item.destination.endsWith(".png") ? "image/png" : item.destination.endsWith(".webp") ? "image/webp" : "image/jpeg";
              const uploaded = await request(objectPath(DESTINATION_BUCKET, item.destination), { method: "POST", headers: { "content-type": mime, "x-upsert": "false", "cache-control": "no-store" }, body: source as BodyInit });
              if (!uploaded.ok && uploaded.status !== 409) {
                let duplicate = false;
                if (uploaded.status === 400) { try { const problem = await uploaded.json(); duplicate = problem.statusCode === "409" || problem.error === "Duplicate"; } catch { /* Non-duplicate errors stay fatal. */ } }
                if (!duplicate) throw new Rejected("private_upload_failed", 502);
              } else if (uploaded.ok) state = "copied";
            }
            // Always re-download, even an existing or concurrently uploaded object.
            destination = await download(DESTINATION_BUCKET, item.destination);
            if (!destination || !identical(hash, await fingerprint(destination))) throw new Rejected("copy_hash_mismatch");
            receipts.set(item.destination, hash);
            files.push({ source: item.source, destination: item.destination, ...hash, state });
          }
        } else {
          if (config.items.some(item => !receipts.has(item.destination))) throw new Rejected("all_copy_receipts_required");
          await checkReferences();
          await checkAllDestinationsExist();
          const originals: string[] = [];
          for (const item of batch) {
            const source = await download(SOURCE_BUCKET, item.source), destination = await download(DESTINATION_BUCKET, item.destination);
            if (!destination) throw new Rejected("private_copy_missing");
            const targetHash = await fingerprint(destination), known = receipts.get(item.destination);
            if (!known) throw new Rejected("retirement_receipt_required");
            if (!source) {
              if (!known || !identical(known, targetHash)) throw new Rejected("source_missing_unverified");
              files.push({ source: item.source, destination: item.destination, ...targetHash, state: "already-retired" });
              continue;
            }
            const sourceHash = await fingerprint(source);
            if (!identical(sourceHash, targetHash) || (known && !identical(known, sourceHash))) throw new Rejected("retire_hash_mismatch");
            receipts.set(item.destination, sourceHash);
            originals.push(item.source);
            files.push({ source: item.source, destination: item.destination, ...sourceHash, state: "retired" });
          }
          // Recheck live markers/references after downloads, immediately before
          // deleting only the verified original batch through the Storage API.
          await checkReferences(); active();
          if (originals.length) {
            const removed = await request("/storage/v1/object/" + SOURCE_BUCKET, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefixes: originals }) });
            if (!removed.ok) throw new Rejected("public_retirement_failed", 502);
            for (const path of originals) if (await download(SOURCE_BUCKET, path)) throw new Rejected("public_retirement_incomplete");
          }
        }
        return reply(200, { action: input.action, offset: input.offset, processed: files.length, nextOffset: input.offset + BATCH_SIZE < config.items.length ? input.offset + BATCH_SIZE : null,
          counts: { copied: files.filter(file => file.state === "copied").length, reused: files.filter(file => file.state === "reused").length, retired: files.filter(file => file.state === "retired").length, alreadyRetired: files.filter(file => file.state === "already-retired").length }, files });
      } finally { busy = false; }
    } catch (error) {
      if (error instanceof Rejected) return reply(error.status, { error: error.code });
      if (error instanceof SyntaxError) return reply(400, { error: "invalid_request" });
      return reply(502, { error: "operation_failed" });
    }
  };
}
