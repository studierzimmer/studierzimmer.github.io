// Actual repository under isolated IndexedDB/auth/Storage mocks. No network,
// credentials, database connection, real browser storage or uploaded assets.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
function compile(source, require, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require, URL, ...globals });
  return exports;
}
const localHelper = compile(read("src/lib/analyticsTrafficExclusion.ts"));
const cacheHelpers = compile(read("src/lib/privatePortfolioMediaCache.ts"), () => { throw Error("No cache dependencies"); }, { Blob, AbortController });
const pathA = "media/00000000-0000-4000-8000-000000000001.jpg";
const pathB = "media/00000000-0000-4000-8000-000000000002.png";
const token = "a".repeat(64);
const remoteManifest = { book: { title: "Private book", format: "square", pages: [pathA] }, projects: [{ id: "original-project", title: "Original title", description: "Original description", images: [pathA, pathB] }] };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function fixture({ dev = true, demo = true, remote = false, lab = false, hostname = "127.0.0.1", rpc, download, edgeFetch, sessionStorageBlocked = false, sessionData = new Map() } = {}) {
  let now = Date.parse("2026-12-15T12:00:00Z"), uuid = 0, timerId = 0, bookImports = 0, authListener;
  const local = new Map(), sessions = sessionData, timers = new Map(), calls = [], clients = [], edges = [], downloads = [], events = [], created = [], blobs = [], revoked = [], sessionReads = [], sessionWrites = [];
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const clone = (value) => value instanceof Blob || value === undefined ? value : structuredClone(value);
  const indexedDB = { open(name) {
    assert.equal(name, "sz-private-portfolio-demo-v1");
    const request = {};
    queueMicrotask(() => {
      request.result = {
        objectStoreNames: { contains: () => true },
        transaction(store, mode) {
          assert.equal(store, "data"); const transaction = {};
          transaction.objectStore = () => ({
            get(key) { const result = {}; queueMicrotask(() => { result.result = clone(local.get(key)); result.onsuccess(); }); return result; },
            put(value, key) { assert.equal(mode, "readwrite"); local.set(key, clone(value)); queueMicrotask(() => transaction.oncomplete()); },
          }); return transaction;
        },
      }; request.onsuccess();
    }); return request;
  } };
  const storage = (owner) => ({
    async upload(path, file, options) { assert.equal(owner, "admin"); calls.push(["upload", path]); assert.equal(options.upsert, false); return { data: { path }, error: null }; },
    async download(path, options, parameters) {
      assert.equal(parameters.cache, "no-store"); assert.ok(parameters.signal instanceof AbortSignal);
      downloads.push({ owner, path, signal: parameters.signal });
      if (download) return download(path, owner, parameters.signal);
      return { data: new Blob(["private image"], { type: "image/jpeg" }), error: null };
    },
    getPublicUrl() { throw new Error("Private assets must never use public URLs"); },
    createSignedUrl() { throw new Error("Guest assets must never use arbitrary signing"); },
  });
  const supabase = {
    async rpc(name, input) {
      if (dev && demo && localHelper.automaticAnalyticsTrafficExclusion(false, hostname) === "local") throw new Error("Demo must never call Supabase");
      calls.push([name, input]);
      if (rpc) return rpc(name, input);
      return { data: name === "sz_portfolio_unlock" ? { status: "ok", token, expires_at: new Clock(now + 8 * 3600000).toISOString() } : name === "sz_portfolio_read" ? remoteManifest : null, error: null };
    },
    storage: { from(bucket) { assert.equal(bucket, "sz-private-portfolio-v1"); return storage("admin"); } },
    auth: { onAuthStateChange(callback) { authListener = callback; return { data: { subscription: { unsubscribe() {} } } }; } },
  };
  class BlobURL extends URL { static createObjectURL(blob) { assert.ok(blob instanceof Blob); blobs.push(blob); const url = `blob:private-${created.length + 1}`; created.push(url); return url; } static revokeObjectURL(url) { revoked.push(url); } }
  const window = {
    location: { hostname },
    sessionStorage: {
      getItem: (key) => { sessionReads.push(key); return sessions.get(key) ?? null; },
      setItem(key, value) { sessionWrites.push(key); if (sessionStorageBlocked) throw new Error("blocked"); sessions.set(key, value); },
      removeItem(key) { if (sessionStorageBlocked) throw new Error("blocked"); sessions.delete(key); },
    }, dispatchEvent(event) { events.push(event.type); },
  };
  let source = read("src/services/privatePortfolioRepository.ts");
  for (const [key, value] of Object.entries({ DEV: dev, VITE_PRIVATE_PORTFOLIO_DEMO: String(demo), VITE_PRIVATE_PORTFOLIO_REMOTE: String(remote), VITE_SUPABASE_URL: "https://example.invalid", VITE_SUPABASE_PUBLISHABLE_KEY: "test-public-key", VITE_SUPABASE_ANON_KEY: "test-public-key" })) source = source.replaceAll(`import.meta.env.${key}`, JSON.stringify(value));
  const api = compile(source, (id) => {
    if (id === "@/lib/supabase") return { supabase, supabaseConfigured: true };
    if (id === "@/lib/analyticsTrafficExclusion") return localHelper;
    if (id === "@/lib/privatePortfolioLab") return { PRIVATE_PORTFOLIO_LAB: lab };
    if (id === "@/lib/privatePortfolioMediaCache") return cacheHelpers;
    if (id === "@supabase/supabase-js") throw new Error("Guest media must not create a Storage SDK client");
    if (id === "@/services/bookRepository") {
      bookImports++;
      return { builtInNotebook: () => ({ id: "builtin" }), listBookPages: async (id) => { assert.equal(id, "builtin"); return Array.from({ length: 15 }, (_, index) => ({ storage_path: `local:/demo/page-${index}.jpg` })); } };
    }
    throw new Error(`Unexpected dependency ${id}`);
  }, {
    window, indexedDB, Blob, TextEncoder, AbortController, AbortSignal, Date: Clock, Event, URL: BlobURL,
    crypto: { randomUUID: () => `00000000-0000-4000-8000-${String(++uuid).padStart(12, "0")}` },
    setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, at: now + delay }); return id; }, clearTimeout(id) { timers.delete(id); },
    async fetch(url, options) {
      assert.equal(url, "https://example.invalid/functions/v1/portfolio-media");
      assert.equal(options.method, "POST");assert.equal(options.cache, "no-store");assert.equal(options.credentials, "omit");assert.equal(options.redirect, "error");assert.equal(options.referrerPolicy, "no-referrer");
      assert.deepEqual(Object.keys(options.headers).sort(), ["Content-Type", "apikey"]);assert.equal(options.headers.apikey, "test-public-key");assert.equal(options.headers["Content-Type"], "application/json");
      assert.ok(options.signal instanceof AbortSignal);
      const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body).sort(),["path","token"]);assert.equal(body.token,token);assert.match(body.path,/^media\//);
      assert.equal(url.includes(token),false);assert.equal(url.includes(body.path),false);
      edges.push({url,options});downloads.push({owner:"guest",path:body.path,signal:options.signal});
      if(edgeFetch)return edgeFetch(url,options);
      const result=download?await download(body.path,"guest",options.signal):{data:new Blob(["private image"],{type:"image/jpeg"}),error:null};
      if(result.error)return new Response(JSON.stringify({error:"denied"}),{status:403,headers:{"content-type":"application/json"}});
      return new Response(result.data,{headers:{"content-type":result.data.type||"image/jpeg"}});
    },
  });
  return { api, local, sessions, calls, clients, edges, downloads, events, created, blobs, revoked, sessionReads, sessionWrites, get bookImports() { return bookImports; }, get timers() { return timers.size; },
    advance(ms) { now += ms; for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.callback(); } },
    auth(event, id) { authListener?.(event, id ? { user: { id } } : null); },
  };
}

const guestSessionKey = "sz:private-portfolio:session:v1";
for (const mode of [{}, { dev: false, demo: false, remote: true }]) for (const blocked of [false, true]) {
  const persisted = new Map([[guestSessionKey, JSON.stringify({ token: mode.remote ? token : "demo", expires_at: "2026-12-16T00:00:00Z" })]]);
  const fresh = fixture({ ...mode, sessionData: persisted, sessionStorageBlocked: blocked });
  assert.equal(fresh.api.isPortfolioUnlocked(), false, "a reloaded module never restores a previously persisted guest session, even when legacy-key cleanup is blocked");
  assert.equal(fresh.sessionReads.includes(guestSessionKey), false, "legacy guest credentials are never read from storage");
  if (!blocked) assert.equal(persisted.has(guestSessionKey), false, "the obsolete guest-session key is removed at module load");
  await assert.rejects(fresh.api.readPortfolio(), /scaduta/);
  assert.equal(fresh.calls.length, 0, "a stale stored guest session cannot initiate a remote manifest request");
  assert.equal(await fresh.api.unlockPortfolio(mode.remote ? "guest-password" : "portfolio"), true);
  assert.equal(fresh.api.isPortfolioUnlocked(), true);
  assert.equal(fresh.sessionWrites.includes(guestSessionKey), false, "new guest tokens are kept exclusively in module memory");
  const reloaded = fixture({ ...mode, sessionData: persisted, sessionStorageBlocked: blocked });
  assert.equal(reloaded.api.isPortfolioUnlocked(), false, "refresh removes access in both DEMO and explicitly enabled REMOTE modes");
}

for (const options of [{ dev: false }, { hostname: "example.org" }, { demo: false }]) {
  const f = fixture(options); assert.equal(f.api.PORTFOLIO_DEMO, false); assert.equal(f.api.PORTFOLIO_ENABLED, false);
  assert.equal(await f.api.unlockPortfolio("portfolio"), false); assert.equal(f.api.enterDemoAdmin("admin-local"), false);
  await assert.rejects(f.api.readPortfolio()); await assert.rejects(f.api.savePortfolio(remoteManifest));
  await assert.rejects(f.api.changePortfolioPassword("long enough password"));
  await assert.rejects(f.api.uploadPortfolioImage(new Blob(["x"], { type: "image/png" })));
  assert.equal(f.calls.length, 0); assert.equal(f.bookImports, 0, "disabled feature/Home import never eagerly imports notebooks or calls backend");
}
{
  const f = fixture(); assert.equal(f.api.PORTFOLIO_DEMO, true); assert.equal(f.bookImports, 0);
  assert.equal(await f.api.unlockPortfolio("wrong"), false); assert.equal(await f.api.unlockPortfolio("portfolio", () => false), false);
  assert.equal(f.api.isPortfolioUnlocked(), false); assert.equal(await f.api.unlockPortfolio("portfolio"), true);
  const manifest = await f.api.readPortfolio(); assert.equal(manifest.projects.length, 15); assert.equal(f.bookImports, 1);
  const media = await f.api.resolvePortfolioMedia(manifest.book.pages.slice(0, 2), false);
  assert.equal(media.urls[manifest.book.pages[0]], "/demo/page-0.jpg"); assert.equal(f.created.length, 0);
  await assert.rejects(f.api.resolvePortfolioMedia([pathA], false), /autorizzata/);
  assert.equal(f.api.enterDemoAdmin("wrong"), false); assert.equal(f.api.enterDemoAdmin("admin-local"), true);
  const uploaded = await f.api.uploadPortfolioImage(new Blob(["test image"], { type: "image/png" }));
  assert.ok(f.local.get(uploaded) instanceof Blob);
  await f.api.savePortfolio({ ...manifest, book: { title: "Custom", format: "square", pages: [uploaded] } });
  const preview = await f.api.resolvePortfolioMedia([uploaded], true); assert.ok(preview.urls[uploaded].startsWith("blob:"));
  f.api.leaveDemoAdmin(); assert.deepEqual(f.revoked, f.created, "logout immediately revokes the owned private preview URLs"); preview.release();
  assert.equal(f.revoked.length, 1, "release is idempotent");
  assert.equal(f.api.isDemoAdmin(), false); await assert.rejects(f.api.savePortfolio(manifest), /amministratore/);
  assert.equal(f.calls.length, 0); assert.equal(f.clients.length, 0, "demo cannot make production RPC/upload/download/client calls");
}
{
  const f = fixture({ sessionStorageBlocked: true });
  await f.api.unlockPortfolio("portfolio"); f.api.lockPortfolio(); assert.equal(f.api.isPortfolioUnlocked(), false);
  await f.api.unlockPortfolio("portfolio"); f.advance(8 * 3600000 + 1); assert.equal(f.api.isPortfolioUnlocked(), false, "memory sessions expire and locks cannot resurrect a stale stored token");
}
{
  const f=fixture({dev:false,demo:false,remote:true}),original=plain(remoteManifest),legacy=f.api.getPortfolioNotebooks(remoteManifest);
  assert.deepEqual(plain(legacy),[{id:"portfolio-default",...remoteManifest.book}],"old manifests remain one original notebook without a migration/save");
  legacy[0].pages.push(pathB);assert.deepEqual(plain(remoteManifest),original,"normalization never mutates legacy content");
  assert.deepEqual(plain(f.api.getPortfolioNotebooks({...remoteManifest,notebooks:[]})),[],"explicit empty notebooks never resurrect the legacy alias");
  assert.equal(f.calls.length,0,"notebook helpers never auto-save or call backend");
}
{
  const multiple={...plain(remoteManifest),notebooks:[{id:"first-private",title:"First private",format:"a4_long_edge",pages:[pathA]},{id:"second-private",title:"Second private",format:"a4_short_edge",pages:[pathB]}]};
  const f=fixture({dev:false,demo:false,remote:true,rpc:async(name)=>({data:name==="sz_portfolio_read"?multiple:null,error:null})});
  const loaded=await f.api.readPortfolio(true);assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],"sz_portfolio_read","reading never writes a seeded notebook list");
  assert.deepEqual(plain(loaded.notebooks),multiple.notebooks);assert.deepEqual(plain(loaded.projects),remoteManifest.projects);
  await f.api.savePortfolio(multiple);const saved=f.calls.at(-1)[1].p_manifest;
  assert.deepEqual(plain(saved.book),{title:"First private",format:"a4_long_edge",pages:[pathA]},"save mirrors the first notebook into the required legacy alias");
  assert.deepEqual(plain(saved.notebooks),multiple.notebooks);assert.deepEqual(plain(saved.projects),remoteManifest.projects);
  const second=f.api.toViewerBook(loaded,{[pathB]:"blob:second"},loaded.notebooks[1]);
  assert.equal(second.book.title,"Second private");assert.equal(second.book.page_format,"a4_short_edge");assert.equal(second.pages[0].public_url,"blob:second");
  const reordered={...loaded,notebooks:[loaded.notebooks[1],loaded.notebooks[0]]};
  assert.equal(f.api.toViewerBook(reordered,{},reordered.notebooks[0]).book.id,second.book.id,"reordering retains stable viewer/page-memory identity");
  assert.notEqual(f.api.toViewerBook(loaded,{},loaded.notebooks[0]).pages[0].id,second.pages[0].id,"page IDs do not collide across notebooks");
  await f.api.savePortfolio({...loaded,notebooks:[]});const empty=f.calls.at(-1)[1].p_manifest;
  assert.deepEqual(plain(empty.notebooks),[]);assert.deepEqual(plain(empty.book),plain(f.api.EMPTY_PORTFOLIO.book));assert.deepEqual(plain(empty.projects),remoteManifest.projects);
}
{
  const f=fixture({dev:false,demo:false,remote:true}),notebook={id:"private-one",title:"Private one",format:"square",pages:[pathA]};
  for(const notebooks of [null,{},Array.from({length:51},(_,i)=>({...notebook,id:`n${i}`})),[notebook,{...notebook}],[{...notebook,id:""}],[{...notebook,title:""}],[{...notebook,format:"poster"}],[{...notebook,pages:Array(301).fill(pathA)}],[{...notebook,pages:["https://example.org/public.jpg"]}],[{...notebook,pages:null}]])await assert.rejects(f.api.savePortfolio({...remoteManifest,notebooks}),/notebook/);
  assert.equal(f.calls.length,0,"invalid notebooks fail before any RPC/storage call");
  const maximum=Array.from({length:50},(_,i)=>({...notebook,id:`n${i}`,pages:Array(300).fill(pathA)}));
  await f.api.savePortfolio({...remoteManifest,notebooks:maximum});assert.equal(f.calls.length,1);assert.equal(f.calls[0][1].p_manifest.notebooks.length,50);
}
{
  const f=fixture();f.api.enterDemoAdmin("admin-local");await f.api.unlockPortfolio("portfolio");
  const first=await f.api.uploadPortfolioImage(new Blob(["first"],{type:"image/jpeg"})),second=await f.api.uploadPortfolioImage(new Blob(["second"],{type:"image/png"}));
  await f.api.savePortfolio({...f.api.EMPTY_PORTFOLIO,notebooks:[{id:"one",title:"One",format:"square",pages:[first]},{id:"two",title:"Two",format:"a4_long_edge",pages:[second]}]});
  const media=await f.api.resolvePortfolioMedia([second],false);assert.ok(media.urls[second].startsWith("blob:"),"demo guest allowlist includes a referenced page in any private notebook");media.release();
  const loaded=await f.api.readPortfolio();assert.equal(loaded.notebooks.length,2);assert.equal(loaded.book.pages[0],first);
  await f.api.savePortfolio({...loaded,notebooks:[]});await assert.rejects(f.api.resolvePortfolioMedia([second],false),/autorizzata/);
  assert.equal(f.calls.length,0);assert.equal(f.clients.length,0,"multi-notebook demo remains production-isolated");
}
{
  const f = fixture(); f.api.enterDemoAdmin("admin-local"); await f.api.unlockPortfolio("portfolio");
  await assert.rejects(f.api.changePortfolioPassword("short"), /12/);
  await f.api.changePortfolioPassword("a new demo password"); assert.equal(f.api.isPortfolioUnlocked(), false);
  assert.equal(await f.api.unlockPortfolio("portfolio"), false); assert.equal(await f.api.unlockPortfolio("a new demo password"), true);
  assert.equal(f.calls.length, 0);
}
{
  const pending = deferred(); const f = fixture({ dev: false, demo: false, remote: true, rpc: async () => pending.promise });
  const operation = f.api.unlockPortfolio("guest-password"); f.api.lockPortfolio();
  pending.resolve({ data: { status: "ok", token, expires_at: "2026-12-16T00:00:00Z" }, error: null });
  assert.equal(await operation, false, "locking/cancelling while unlock is pending cannot reopen the portfolio"); assert.equal(f.api.isPortfolioUnlocked(), false);
}
{
  const f = fixture({ dev: false, demo: false, remote: true }); assert.equal(f.api.enterDemoAdmin("admin-local"), false);
  await f.api.unlockPortfolio("guest-password"); const manifest = await f.api.readPortfolio();
  const before = plain(manifest), asset = await f.api.resolvePortfolioMedia([pathA, pathA], false);
  assert.equal(f.downloads.length, 1); assert.equal(f.clients.length, 0); assert.equal(f.edges.length, 1); assert.equal(f.downloads[0].owner, "guest");
  assert.equal(f.calls.at(-1)[0], "sz_portfolio_read"); assert.equal(f.calls.at(-1)[1].p_token, token);
  const viewer = f.api.toViewerBook(manifest, asset.urls); assert.equal(viewer.book.is_published, false); assert.equal(viewer.book.page_format, "square");
  assert.equal(viewer.pages[0].public_url, asset.urls[pathA]); assert.deepEqual(plain(manifest), before);
  f.api.lockPortfolio(); assert.deepEqual(f.revoked, f.created); asset.release(); assert.equal(f.revoked.length, 1);
  await assert.rejects(f.api.resolvePortfolioMedia([pathA], false), /scaduta/);
  await assert.rejects(f.api.savePortfolio({ ...manifest, book: { ...manifest.book, pages: ["local:/demo/page-0.jpg"] } }), /valido/);
  await assert.rejects(f.api.resolvePortfolioMedia(["https://example.org/public.jpg"], true), /Percorso/);
}
{
  const f = fixture({ dev: false, demo: false, remote: true }); await f.api.unlockPortfolio("guest-password");
  const asset = await f.api.resolvePortfolioMedia([pathA], false); f.advance(8 * 3600000 + 1);
  assert.equal(f.api.isPortfolioUnlocked(), false); assert.deepEqual(f.revoked, f.created, "expiry revokes downloaded Blob URLs even without another API request"); asset.release();
}
for (const cancel of ["lock", "signal"]) {
  const pending = deferred();
  const f = fixture({ dev: false, demo: false, remote: true, download: () => pending.promise }); await f.api.unlockPortfolio("guest-password");
  const controller = new AbortController(); const operation = f.api.resolvePortfolioMedia([pathA], false, controller.signal);
  if (cancel === "lock") f.api.lockPortfolio(); else controller.abort();
  pending.resolve({ data: new Blob(["late private image"]), error: null });
  await assert.rejects(operation, /annullato/); assert.equal(f.created.length, 0, "late downloads never create a new Blob URL after lock/abort");
  assert.equal(f.downloads[0].signal.aborted, true);
}
{
  const f = fixture({ dev: false, demo: false, remote: true, download: async (path) => path === pathA ? { data: new Blob(["a"]), error: null } : { data: null, error: { message: "Denied" } } });
  await f.api.unlockPortfolio("guest-password"); await assert.rejects(f.api.resolvePortfolioMedia([pathA, pathB], false), /negato/);
  assert.deepEqual(f.revoked, f.created, "a partial batch failure releases every URL it already created");
}
{
  const f = fixture({ dev: false, demo: false, remote: true }); f.auth("INITIAL_SESSION", "owner");
  const asset = await f.api.resolvePortfolioMedia([pathA], true); assert.equal(f.downloads[0].owner, "admin");
  assert.equal(f.edges.length,0,"owner previews retain the existing authenticated Storage SDK path");
  f.auth("SIGNED_OUT", null); assert.deepEqual(f.revoked, f.created, "owner logout cannot leave privileged Blob previews alive"); asset.release();
}
for(const status of [401,403,404,429,500]){
  const f=fixture({dev:false,demo:false,remote:true,edgeFetch:async()=>new Response(JSON.stringify({error:`Do not display ${token} ${pathA}`}),{status,headers:{"content-type":"application/json"}})});
  await assert.rejects(f.api.resolvePortfolioMedia([pathA],false),/scaduta/);assert.equal(f.edges.length,0,"locked visitors cannot even request the endpoint");
  await f.api.unlockPortfolio("guest-password");
  await assert.rejects(f.api.resolvePortfolioMedia([pathA],false),error=>{
    assert.doesNotMatch(error.message,new RegExp(token));assert.equal(error.message.includes(pathA),false,"server error JSON is never reflected into visible diagnostics");return true;
  });
  assert.equal(f.edges.length,1);assert.equal(f.created.length,0);assert.equal(f.clients.length,0,"denied/not-found responses never fall back to Storage/public/signing");
  assert.equal(f.timers,1,"failed media request clears its timeout and leaves only the session-expiry timer");
}
{
  const bytes=Uint8Array.from({length:8192},(_,index)=>(index*71)%256);
  const f=fixture({dev:false,demo:false,remote:true,edgeFetch:async()=>new Response(bytes,{headers:{"content-type":"image/png"}})});
  await f.api.unlockPortfolio("guest-password");const media=await f.api.resolvePortfolioMedia([pathA,pathA],false);
  assert.equal(f.edges.length,1);assert.equal(f.blobs[0].type,"image/png");assert.deepEqual(new Uint8Array(await f.blobs[0].arrayBuffer()),bytes,"authorized binary bytes/resolution are preserved without conversion or public URLs");
  media.release();assert.deepEqual(f.revoked,f.created);assert.equal(f.timers,1,"finished downloads detach their timeout and abort listener");
}
{
  const f=fixture({dev:false,demo:false,remote:true,edgeFetch:async()=>new Response(JSON.stringify({error:"wrong success body"}),{headers:{"content-type":"application/json"}})});
  await f.api.unlockPortfolio("guest-password");await assert.rejects(f.api.resolvePortfolioMedia([pathA],false),/non valida/);assert.equal(f.created.length,0,"a JSON/HTML body cannot masquerade as an image");
}
{
  let request;
  const f=fixture({dev:false,demo:false,remote:true,edgeFetch:async(_url,options)=>{
    request=options;
    return {ok:true,status:200,headers:{get:()=>"image/jpeg"},blob:()=>new Promise((_resolve,reject)=>options.signal.addEventListener("abort",()=>reject(Error("body aborted")),{once:true}))};
  }});
  await f.api.unlockPortfolio("guest-password");const pending=f.api.resolvePortfolioMedia([pathA],false);
  for(let index=0;index<4;index++)await Promise.resolve();
  f.advance(19999);assert.equal(request.signal.aborted,false);f.advance(1);
  await assert.rejects(pending,/troppo tempo/);assert.equal(request.signal.aborted,true);assert.equal(f.created.length,0);assert.equal(f.timers,1,"20-second limit also covers binary body download and releases timeout state");
}
for (const name of ["sz_portfolio_read", "sz_portfolio_save", "sz_portfolio_set_password", "sz_portfolio_unlock"]) {
  const f = fixture({ dev: false, demo: false, remote: true, rpc: async (method) => {
    assert.equal(method, name);
    return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${method}(p_token) in the schema cache` } };
  } });
  const operation = name === "sz_portfolio_read" ? f.api.readPortfolio(true) : name === "sz_portfolio_save" ? f.api.savePortfolio(remoteManifest) : name === "sz_portfolio_set_password" ? f.api.changePortfolioPassword("long enough password") : f.api.unlockPortfolio("guest-password");
  await assert.rejects(operation, (error) => {
    assert.match(error.message, /backend del Portfolio non è completo/);
    assert.ok(error.message.includes(name)); assert.match(error.message, /parametri attesi/); assert.match(error.message, /V4 completo/);
    assert.doesNotMatch(error.message, /applica|portfolio-update\.sql|migrazione|demo/i, "missing-RPC diagnostics never suggest applying the obsolete archive SQL or loading demo/empty data");
    return true;
  });
  assert.equal(f.bookImports, 0); assert.equal(f.local.size, 0); assert.equal(f.api.isPortfolioUnlocked(), false);
  assert.equal(f.calls.length, 1, "a missing RPC propagates failure without fallback, implicit retries or other backend calls");
}

// Existing secondary client is isolated too; replace embedded PUBLIC build
// configuration with fixture strings before execution, never print its values.
const secondary = read("src/integrations/supabase/client.ts")
  .replace(/const SUPABASE_URL\s*=\s*[^;]+;/, 'const SUPABASE_URL="https://example.invalid";')
  .replace(/const SUPABASE_PUBLISHABLE_KEY\s*=\s*[^;]+;/, 'const SUPABASE_PUBLISHABLE_KEY="public-fixture";');
for (const [dev, hostname, expected] of [[true, "127.0.0.1", true], [true, "[::1]", true], [true, "example.org", false], [false, "127.0.0.1", false]]) {
  let configuration;
  compile(secondary.replaceAll("import.meta.env.DEV", String(dev)).replaceAll("import.meta.env.VITE_PRIVATE_PORTFOLIO_DEMO", '"true"'), (id) => {
    if (id === "@/lib/analyticsTrafficExclusion") return localHelper;
    if (id === "@supabase/supabase-js") return { createClient(url, key, options) { configuration = { url, key, options }; return {}; } };
    throw new Error(`Unexpected dependency ${id}`);
  }, { window: { location: { hostname } }, localStorage: {} });
  assert.equal(configuration.options.auth.persistSession, !expected);
  assert.equal(configuration.options.auth.autoRefreshToken, !expected);
  assert.equal(configuration.options.auth.detectSessionInUrl, !expected);
  if (expected) { assert.equal(configuration.url, "http://127.0.0.1:54321"); await assert.rejects(configuration.options.global.fetch(), /disattivate/); }
}

// Execute the actual main client source too: explicit local demo cannot contact
// either configured backend or reuse production auth, even with live-looking
// build settings present. Everything here uses fixture strings/stubbed fetch.
for (const [dev, hostname, demoFlag, expected] of [
  [true, "127.0.0.1", true, true], [true, "127.2.3.4", true, true], [true, "[::1]", true, true],
  [true, "example.org", true, false], [false, "127.0.0.1", true, false], [true, "127.0.0.1", false, false],
]) {
  let configuration, fetches = 0, timeouts = 0;
  let source = read("src/lib/supabase.ts");
  for (const [name, value] of Object.entries({ DEV: dev, VITE_PRIVATE_PORTFOLIO_DEMO: String(demoFlag), VITE_SUPABASE_URL: "https://example.invalid", VITE_SUPABASE_PUBLISHABLE_KEY: "public-main-fixture", VITE_SUPABASE_ANON_KEY: "public-anon-fixture" })) source = source.replaceAll(`import.meta.env.${name}`, JSON.stringify(value));
  const location = { hostname };
  compile(source, (id) => {
    if (id === "@/lib/analyticsTrafficExclusion") return localHelper;
    if (id === "@supabase/supabase-js") return { createClient(url, key, options) { configuration = { url, key, options }; return {}; } };
    throw new Error(`Unexpected dependency ${id}`);
  }, {
    location, window: { location, setTimeout() { timeouts++; return 1; }, clearTimeout() {} }, AbortController,
    fetch: async () => { fetches++; return { ok: true }; },
  });
  assert.equal(configuration.options.auth.persistSession, !expected);
  assert.equal(configuration.options.auth.autoRefreshToken, !expected);
  assert.equal(configuration.options.auth.detectSessionInUrl, !expected);
  if (expected) {
    assert.equal(configuration.url, "http://127.0.0.1:54321"); assert.equal(configuration.key, "local-demo-no-production-key");
    assert.equal(configuration.options.auth.storageKey, "studierzimmer-portfolio-offline-auth");
    await assert.rejects(configuration.options.global.fetch("https://example.invalid/rest/v1/books"), /disattivate/);
    assert.equal(fetches, 0, "offline mode rejects before any configured/global fetch can execute");
    assert.equal(timeouts, 0, "offline mode does not start even a request timeout");
  } else {
    assert.equal(configuration.url, "https://example.invalid"); assert.equal(configuration.key, "public-main-fixture");
    assert.equal(configuration.options.auth.storageKey, undefined, "production/auth behavior is untouched outside the explicit DEV/loopback demo");
    await configuration.options.global.fetch("https://example.invalid/rest/v1/books");
    assert.equal(fetches, 1, "normal mode still delegates to the mocked configured fetch; no actual network is used");
  }
}
for (const options of [{}, { dev: false, demo: false, remote: true }]) {
  const f = fixture(options), before = f.api.getPortfolioSessionEpoch();
  assert.equal(typeof before, "number"); assert.equal(Number.isSafeInteger(before), true);
  assert.equal(f.api.getPortfolioSessionEpoch(), before); assert.equal(f.calls.length, 0, "reading the nonsecret epoch never calls Supabase");
  await f.api.unlockPortfolio(options.remote ? "guest-password" : "portfolio");
  const unlocked = f.api.getPortfolioSessionEpoch(); assert.ok(unlocked > before); const requests = f.calls.length;
  assert.equal(f.api.getPortfolioSessionEpoch(), unlocked); assert.equal(f.api.isPortfolioUnlocked(), true); assert.equal(f.calls.length, requests, "Home return reads a stable numeric epoch without exposing/fetching credentials");
  f.api.lockPortfolio(); const locked = f.api.getPortfolioSessionEpoch(); assert.ok(locked > unlocked);
  await f.api.unlockPortfolio(options.remote ? "guest-password" : "portfolio"); const again = f.api.getPortfolioSessionEpoch(); assert.ok(again > locked);
  f.advance(8 * 3600000 + 1); assert.ok(f.api.getPortfolioSessionEpoch() > again, "automatic expiry changes the memory scope even without another API request");
}
{
  const sectionBook={id:"section-book",title:"Original notebook title",format:"square",pages:[pathB]};
  const project={id:"section-project",title:"Original project title",description:"Original description\nOriginal line.",images:[pathA]};
  const jewelry={id:"original-jewelry-id",title:"Original Jewelry title",description:"Original Jewelry description",year:2026,images:[pathB,pathA]};
  const sections=[{id:"notebooks",title:"My notebooks",kind:"notebook",notebooks:[sectionBook]},
    {id:"projects",title:"Original projects section",kind:"grid",projects:[project]},
    {id:"jewelry",title:"Fashion and Jewelry",kind:"grid",projects:[jewelry]}];
  const original=plain(remoteManifest),input={...original,sections},before=plain(input);
  const f=fixture({dev:false,demo:false,remote:true,rpc:async(name)=>({data:name==="sz_portfolio_read"?input:null,error:null})});
  assert.deepEqual(plain(f.api.getPortfolioSections(remoteManifest)),[
    {id:"portfolio-notebooks",title:"Notebooks",kind:"notebook",notebooks:[{id:"portfolio-default",...remoteManifest.book}]},
    {id:"portfolio-projects",title:"Progetti",kind:"grid",projects:remoteManifest.projects},
  ],"legacy documents gain presentation-only default sections without rewriting their contents");
  assert.deepEqual(plain(remoteManifest),original);assert.equal(f.calls.length,0);
  const loaded=await f.api.readPortfolio(true);
  assert.deepEqual(plain(loaded.sections),sections,"read preserves all section IDs/order/titles/original image paths/year");
  assert.deepEqual(plain(loaded.book),{title:sectionBook.title,format:sectionBook.format,pages:[pathB]});
  assert.deepEqual(plain(loaded.notebooks),[sectionBook]);assert.deepEqual(plain(loaded.projects),[project],"first notebook/grid aliases remain valid for older clients");
  assert.deepEqual(plain(input),before,"read normalization does not mutate the source manifest");
  await f.api.savePortfolio(loaded);assert.deepEqual(plain(f.calls.at(-1)[1].p_manifest),plain(loaded),"all sections and optional years survive save/reload unchanged");
  const reordered=f.api.withPortfolioSections(loaded,[sections[2],sections[0],sections[1]]);
  assert.deepEqual(plain(reordered.projects),[jewelry]);assert.deepEqual(plain(reordered.sections),[sections[2],sections[0],sections[1]]);
  assert.deepEqual(plain(loaded.sections),sections,"alias updates never mutate the previous section order or records");
  assert.deepEqual([...new Set(f.api.portfolioMediaPaths(reordered))].sort(),[pathA,pathB].sort(),"private allowlist includes originals in every section");
  for(const year of [0,9999]){
    await f.api.savePortfolio({...loaded,sections:[{...sections[2],projects:[{...jewelry,year}]}]});
    assert.equal(f.calls.at(-1)[1].p_manifest.sections[0].projects[0].year,year);
  }
  const withoutYear={...jewelry};delete withoutYear.year;
  await f.api.savePortfolio({...loaded,sections:[{...sections[2],projects:[withoutYear]}]});
  assert.equal(Object.hasOwn(f.calls.at(-1)[1].p_manifest.sections[0].projects[0],"year"),false,"missing years are not silently invented");
  await f.api.savePortfolio({...loaded,sections:[]});const cleared=f.calls.at(-1)[1].p_manifest;
  assert.deepEqual(plain(cleared.sections),[]);assert.deepEqual(plain(cleared.notebooks),[]);assert.deepEqual(plain(cleared.projects),[]);assert.deepEqual(plain(cleared.book),plain(f.api.EMPTY_PORTFOLIO.book));
  assert.deepEqual(plain(f.api.getPortfolioSections(cleared)),[],"explicitly empty sections never resurrect legacy content");
}
{
  const f=fixture();f.api.enterDemoAdmin("admin-local");await f.api.unlockPortfolio("portfolio");
  const images=[];
  for(const [index,type]of["image/jpeg","image/png","image/webp","image/jpeg"].entries())images.push(await f.api.uploadPortfolioImage(new Blob([`Full original bytes ${index}`],{type})));
  const sections=[{id:"books",title:"Private books",kind:"notebook",notebooks:[{id:"private-one",title:"Book",format:"square",pages:[images[0]]}]},
    {id:"projects",title:"Projects",kind:"grid",projects:[{id:"project",title:"Project",description:"Original project",images:[images[1]]}]},
    {id:"jewelry",title:"Jewelry",kind:"grid",projects:[{id:"jewel",title:"Jewel",description:"Original Jewelry",year:2026,images:[images[2]]}]}];
  const manifest=f.api.withPortfolioSections(f.api.EMPTY_PORTFOLIO,sections);
  await f.api.savePortfolio(manifest);const loaded=await f.api.readPortfolio();
  assert.deepEqual(plain(loaded.sections),sections);assert.deepEqual([...new Set(f.api.portfolioMediaPaths(loaded))].sort(),images.slice(0,3).sort());
  const assets=await f.api.resolvePortfolioMedia(images.slice(0,3),false);assert.equal(Object.keys(assets.urls).length,3,"demo guest allowlist includes originals unique to each arbitrary section");assets.release();
  await assert.rejects(f.api.resolvePortfolioMedia([images[3]],false),/autorizzata/,"unreferenced uploads remain denied");
  await f.api.savePortfolio(f.api.withPortfolioSections(loaded,sections.slice(0,2)));
  await assert.rejects(f.api.resolvePortfolioMedia([images[2]],false),/autorizzata/,"removing a section removes guest access to its originals");
  assert.ok(f.local.get(images[2]) instanceof Blob,"removing a section never deletes its original bytes");
  assert.equal(f.calls.length,0);assert.equal(f.clients.length,0,"arbitrary-section demo remains completely remote-isolated");
}
{
  const f=fixture({dev:false,demo:false,remote:true});
  const book={id:"one",title:"Book",format:"square",pages:[pathA]},project={id:"one",title:"Project",description:"Text",images:[pathB]};
  const books={id:"books",title:"Books",kind:"notebook",notebooks:[book]},grid={id:"grid",title:"Grid",kind:"grid",projects:[project]};
  const invalidSections=[null,{},[null],[{}],[books,books],[{...books,id:""}],[{...books,title:null}],[{...books,kind:"unknown"}],[{...books,notebooks:null}],
    [{...books,notebooks:[book,book]}],[books,{...books,id:"other"}],[{...books,notebooks:[{...book,pages:null}]}],[{...books,notebooks:[{...book,pages:["https://example.invalid/public.jpg"]}]}],
    [{...grid,projects:null}],[{...grid,projects:[project,project]}],[{...grid,projects:[{...project,images:[]}]}],[{...grid,projects:[{...project,images:Array(41).fill(pathB)}]}],
    ...[null,"2026",-1,10000,1.5].map(year=>[{...grid,projects:[{...project,year}]}]),
    Array.from({length:51},(_,index)=>({...grid,id:`grid-${index}`}))];
  for(const sections of invalidSections)await assert.rejects(f.api.savePortfolio({...remoteManifest,sections}));
  assert.equal(f.calls.length,0,"malformed sections/duplicate IDs/private paths/year/null/limits fail before RPC");
}
{
  const f=fixture({dev:true,demo:false,remote:true,lab:true});
  await assert.rejects(f.api.prefetchPortfolioMedia(pathA),/scaduta/);assert.equal(f.edges.length,0,"preloading is impossible before successful unlock");
  await f.api.unlockPortfolio("guest-password");
  const warm=await f.api.prefetchPortfolioMedia(pathA,undefined,true);assert.equal(f.edges.length,1);assert.equal(f.created.length,0,"warmup stores original bytes, not visible/public Blob URLs");
  const foreground=await f.api.resolvePortfolioMedia([pathA],false);assert.equal(f.edges.length,1,"actual viewer joins the warmed guest cache, no second POST");
  warm.release();assert.equal(f.revoked.length,0,"releasing a preload pin cannot revoke an active viewer URL");
  const second=await f.api.resolvePortfolioMedia([pathA],false);assert.equal(f.edges.length,1);
  const admin=await f.api.resolvePortfolioMedia([pathA],true);assert.equal(f.downloads.at(-1).owner,"admin");assert.equal(f.edges.length,1,"owner previews never consume a guest-capability cache entry");admin.release();
  foreground.release();second.release();assert.equal(f.api.privatePortfolioMediaCacheUsage().paths,1);
  const active=await f.api.resolvePortfolioMedia([pathA],false);f.api.lockPortfolio();assert.equal(f.api.privatePortfolioMediaCacheUsage().bytes,0);assert.deepEqual([...f.revoked].sort(),[...f.created].sort());active.release();
  await f.api.unlockPortfolio("guest-password");(await f.api.resolvePortfolioMedia([pathA],false)).release();assert.equal(f.edges.length,2,"new epoch cannot reuse prior-session private bytes");
}
{
  const pending=deferred(),f=fixture({dev:true,demo:false,remote:true,lab:true,download:()=>pending.promise});await f.api.unlockPortfolio("guest-password");
  const controller=new AbortController(),warm=f.api.prefetchPortfolioMedia(pathA,controller.signal).catch(error=>error);
  const foreground=f.api.resolvePortfolioMedia([pathA],false);for(let index=0;index<6;index++)await Promise.resolve();
  assert.equal(f.edges.length,1);controller.abort();assert.equal(f.edges[0].options.signal.aborted,false,"foreground ownership keeps the one healthy request alive");
  pending.resolve({data:new Blob(["unchanged original bytes"],{type:"image/jpeg"}),error:null});assert.match((await warm).message,/cancelled/);const visible=await foreground;assert.equal(await f.blobs[0].text(),"unchanged original bytes");visible.release();f.api.lockPortfolio();
}
console.log("PASS: private Portfolio isolation/sections/year/aliases, original assets, expiring sessions/Blob cleanup, local preload single-flight/epoch/pin/refcounts/foreground joins and owner separation (mock-only; no network or DB).");
