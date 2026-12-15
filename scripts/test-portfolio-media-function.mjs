// Actual Edge handler under mocked env/fetch. No live project, credentials,
// database, Storage, browser or deployment is contacted.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const source=fs.readFileSync(new URL("../supabase/functions/portfolio-media/index.ts",import.meta.url),"utf8"),api={},timers=new Map();let sequence=0,registered;
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
  exports:api,Response,Request,Headers,TextEncoder,TextDecoder,URL,AbortController,
  Deno:{env:{get(){throw Error("No startup credentials");}},serve(handler){registered=handler;}},
  fetch(){throw Error("No network allowed");},setTimeout(callback,delay){assert.equal(delay,20000);const id=++sequence;timers.set(id,callback);return id;},clearTimeout:id=>timers.delete(id),
});
assert.equal(typeof registered,"function");
const pathA="media/00000000-0000-4000-8000-000000000001.jpg",pathB="media/00000000-0000-4000-8000-000000000002.png";
const token="a".repeat(64),origin="https://fixture.invalid",anon="anon.jwt.fixture",service="server-fixture-secret";
const book={title:"Private book",format:"square",pages:[pathA]},project={id:"p",title:"Private project",description:"",images:[pathB],year:0};
const legacy=()=>({book:structuredClone(book),projects:[]});
const canonical=()=>({book:structuredClone(book),notebooks:[{id:"book-a",...structuredClone(book)}],projects:[],sections:[{id:"n",title:"Notebooks",kind:"notebook",notebooks:[{id:"book-a",...structuredClone(book)}]},{id:"g",title:"Projects",kind:"grid",projects:[]},{id:"jewelry",title:"Jewelry",kind:"grid",projects:[structuredClone(project)]}]});
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
function fixture({manifest=legacy(),mime="image/jpeg",bytes=new Uint8Array([0xff,0xd8,1,2]),storageStatus=200,rpcStatus=200,declared,publicKey=anon,waiting=false}={}){
  const calls=[],envReads=[];
  const handler=api.createPortfolioMediaHandler({env:{get(name){envReads.push(name);return name==="SUPABASE_URL"?origin:name==="SUPABASE_ANON_KEY"?publicKey:name==="SUPABASE_SERVICE_ROLE_KEY"?service:undefined;}},fetch:async(url,options)=>{
    calls.push({url,options});assert.equal(options.cache,"no-store");assert.equal(options.redirect,"error");assert.ok(options.signal instanceof AbortSignal);
    if(url===origin+"/rest/v1/rpc/sz_portfolio_read"){
      assert.equal(options.method,"POST");assert.equal(options.headers.apikey,publicKey);assert.equal(options.headers.authorization,publicKey===anon?"Bearer "+anon:undefined);
      const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body),["p_token"]);assert.equal(body.p_token,token);
      assert.equal(envReads.includes("SUPABASE_SERVICE_ROLE_KEY"),false,"public-credential token verification must precede any service-key read");
      if(waiting)await new Promise((resolve,reject)=>options.signal.addEventListener("abort",()=>reject(Error("aborted")),{once:true}));
      return Response.json(manifest,{status:rpcStatus});
    }
    assert.match(url,new RegExp("^"+origin+"/storage/v1/object/sz-private-portfolio-v1/media/[a-f0-9-]{36}\\.(jpg|png|webp)$"));
    assert.equal(options.method,"GET");assert.equal(options.headers.apikey,service);assert.equal(options.headers.authorization,"Bearer "+service);
    return new Response(bytes,{status:storageStatus,headers:{"content-type":mime,...(declared===undefined?{}:{"content-length":String(declared)})}});
  }});
  const invoke=(body={token,path:pathA},headers={},query="")=>handler(new Request(origin+"/functions/v1/portfolio-media"+query,{method:"POST",headers:{"content-type":"application/json",...headers},body:typeof body==="string"?body:JSON.stringify(body)}));
  return{handler,invoke,calls,envReads};
}
{
  for(const body of [{token,path:"../x"},{token,path:"media/%2e%2e.jpg"},{token,path:"https://other.invalid/file"},{token,path:pathA,bucket:"public"},{token,path:pathA,anything:true},null,"invalid-json","x".repeat(513)]){
    const f=fixture(),response=await f.invoke(body);assert.equal(response.status,400);assert.equal(f.calls.length,0);assert.equal(f.envReads.length,0,"invalid body/path cannot read env configuration");
  }
  const f=fixture();assert.equal((await f.invoke({token:"short",path:pathA})).status,401);assert.equal(f.calls.length,0);
  assert.equal((await f.invoke(undefined,{},"?token="+token)).status,400,"capabilities are never accepted in query strings");assert.equal(f.envReads.length,0);
}
{
  for(const browserOrigin of ["https://www.studierzimmer.ch","https://studierzimmer.ch","http://localhost:8080","http://127.0.0.1:8080"]){
    const f=fixture(),preflight=await f.handler(new Request(origin+"/functions/v1/portfolio-media",{method:"OPTIONS",headers:{origin:browserOrigin}}));assert.equal(preflight.status,204);assert.equal(preflight.headers.get("access-control-allow-origin"),browserOrigin);assert.equal(f.envReads.length,0);
    const response=await f.invoke(undefined,{origin:browserOrigin,authorization:"Bearer caller-ignored"});assert.equal(response.status,200);assert.equal(response.headers.get("access-control-allow-origin"),browserOrigin);assert.equal(response.headers.get("vary"),"Origin");
  }
  for(const browserOrigin of ["https://attacker.invalid","null","http://localhost:5173","https://www.studierzimmer.ch.attacker.invalid"]){
    const f=fixture(),response=await f.invoke(undefined,{origin:browserOrigin});assert.equal(response.status,403);assert.equal(response.headers.get("access-control-allow-origin"),null);assert.equal(f.calls.length,0);assert.equal(f.envReads.length,0);
  }
}
{
  const f=fixture(),response=await f.invoke();assert.equal(response.status,200);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array([0xff,0xd8,1,2]));
  assert.match(response.headers.get("cache-control"),/no-store/);assert.equal(response.headers.get("x-content-type-options"),"nosniff");assert.equal(response.headers.get("content-type"),"image/jpeg");assert.equal(response.headers.get("content-length"),"4");assert.equal(response.headers.get("access-control-allow-origin"),null);
  assert.equal(f.calls.length,2);assert.equal(f.calls.some(call=>call.url.includes(token)),false);assert.equal(f.calls.some(call=>/public\/|sign\//.test(call.url)),false);
}
{
  const f=fixture({manifest:null}),response=await f.invoke();assert.equal(response.status,401);assert.equal(f.calls.length,1);assert.equal(f.envReads.includes("SUPABASE_SERVICE_ROLE_KEY"),false,"invalid/expired session cannot touch privileged Storage");
}
{
  const f=fixture({manifest:canonical(),mime:"image/png"});assert.equal((await f.invoke({token,path:pathB})).status,200,"canonical third Jewelry section authorizes its own image");
  const second=fixture({manifest:{...legacy(),notebooks:[{id:"a",...book},{id:"b",title:"Second",format:"a4_long_edge",pages:[pathB]}]},mime:"image/png"});assert.equal((await second.invoke({token,path:pathB})).status,200);
  const oldProjects=fixture({manifest:{...legacy(),projects:[project]},mime:"image/png"});assert.equal((await oldProjects.invoke({token,path:pathB})).status,200);
}
for(const manifest of [{...legacy(),sections:[]},{...legacy(),notebooks:[]},{...legacy(),sections:null},{...legacy(),sections:[{id:"bad",title:"Bad",kind:"grid",projects:[{...project,images:"not-an-array"}]}]},{...legacy(),sections:[{id:"bad",title:"Bad",kind:"unknown",pages:[pathA]}]},{...legacy(),notebooks:[{id:"bad",title:"Bad",format:"square",pages:["https://example.invalid/x"]}]}]){
  const f=fixture({manifest}),response=await f.invoke();assert.equal(response.status,403,"malformed or explicit-empty canonical lists cannot leak a path from stale aliases");assert.equal(f.calls.length,1);assert.equal(f.envReads.includes("SUPABASE_SERVICE_ROLE_KEY"),false);
}
{
  const f=fixture(),response=await f.invoke({token,path:pathB});assert.equal(response.status,403);assert.equal(f.calls.length,1);assert.equal(f.envReads.includes("SUPABASE_SERVICE_ROLE_KEY"),false);
}
for(const options of [{mime:"image/svg+xml"},{mime:"application/octet-stream"},{bytes:new Uint8Array()},{declared:8*1024*1024+1},{bytes:new Uint8Array(8*1024*1024+1)},{storageStatus:403},{storageStatus:404}]){
  const f=fixture(options),response=await f.invoke();assert.equal(response.status,404);const error=await response.text();assert.doesNotMatch(error,/fixture|media\/|server-fixture|aaaaaaaa|storage|bucket/i);
}
{
  const f=fixture({publicKey:"sb_publishable_fixture"});assert.equal((await f.invoke()).status,200,"modern public keys go only in apikey, not an invalid JWT bearer");
  const unavailable=fixture({rpcStatus:500});assert.equal((await unavailable.invoke()).status,503);assert.equal(unavailable.envReads.includes("SUPABASE_SERVICE_ROLE_KEY"),false);
}
{
  const f=fixture({waiting:true}),pending=f.invoke();await flush();assert.equal(f.calls.length,1);assert.equal(timers.size,1);[...timers.values()][0]();assert.equal((await pending).status,503,"one20-second abort covers authenticated operation");assert.equal(f.envReads.includes("SUPABASE_SERVICE_ROLE_KEY"),false);
}
assert.equal(timers.size,0,"all response paths clear timeout handles");
assert.doesNotMatch(source,/console\.|getPublicUrl|createSignedUrl|\.upload\(|\.remove\(/,"proxy never logs, publicizes, signs or mutates objects");
console.log("PASS: actual portfolio-media handler, strict body/path/token/canonical references before service credentials; public-only token RPC, known-origin CORS, private GET/no-store/nosniff/image8MB bounds,20s abort and generic failures (offline; no deploy/network/DB).");
