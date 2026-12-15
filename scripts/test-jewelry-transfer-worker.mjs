// Actual server handler under mocked fetch/env only. Never deploys, connects to
// a database, uses real credentials or writes any production object.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { webcrypto } from "node:crypto";
const source=fs.readFileSync(new URL("./lib/jewelry-transfer-worker.ts",import.meta.url),"utf8"),api={};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:api,crypto:webcrypto,Response,Request,Headers,TextEncoder,TextDecoder,URL,AbortController,setTimeout,clearTimeout});
const cap="a".repeat(64),origin="https://fixture.invalid",key="fixture-server-key";
const sha=async bytes=>Buffer.from(await webcrypto.subtle.digest("SHA-256",bytes)).toString("hex");
const uuid=i=>"00000000-0000-4000-8000-"+String(i).padStart(12,"0");
async function fixture(receipts=false){
  let time=1700000000000;
  const flags={marker:true,sharedArtwork:false,sharedSettings:false,public:false,race:false,corrupt:false,truncated:false,changed:false};
  const rowIds=Array.from({length:19},(_,i)=>uuid(i+1)),items=[],originals=new Map(),privateFiles=new Map(),calls=[];
  for(let i=0;i<68;i++){
    const bytes=new TextEncoder().encode("full-resolution-fixture-"+i),item={id:rowIds[i%19],source:"artworks/source-"+i+".jpg",destination:"media/"+uuid(i+100)+".jpg"};
    originals.set(item.source,bytes);if(receipts){item.sha256=await sha(bytes);item.bytes=bytes.length;privateFiles.set(item.destination,bytes.slice());}items.push(item);
  }
  const config={capabilityHash:await sha(new TextEncoder().encode(cap)),expiresAt:time+3600000,rowIds,items};
  const fetch=async(input,options={})=>{
    const url=new URL(input),method=options.method??"GET";
    assert.equal(url.origin,origin);assert.equal(options.redirect,"error");assert.equal(options.cache,"no-store");assert.equal(options.headers.apikey,key);assert.equal(options.headers.authorization,"Bearer "+key);
    calls.push({path:url.pathname,method,body:options.body});
    if(url.pathname==="/storage/v1/bucket/sz-private-portfolio-v1")return Response.json({id:"sz-private-portfolio-v1",public:flags.public});
    if(url.pathname.startsWith("/rest/v1/")){
      assert.equal(method,"GET","worker must never mutate SQL metadata");let rows;
      if(url.pathname==="/rest/v1/artworks")rows=[...rowIds.map(id=>({id,portfolio_section_id:flags.marker?"jewelry":null,media_url:"",poster_url:null,additional_images:items.filter(item=>item.id===id&&(!flags.changed||item!==items[0])).map(item=>origin+"/storage/v1/object/public/site-assets/"+item.source)})),...(flags.sharedArtwork?[{id:uuid(999),media_url:items[0].source}]:[])];
      else if(url.pathname==="/rest/v1/site_settings")rows=[{id:"main",data:flags.sharedSettings?{logo:items[0].source}:{untouched:true}}];else throw Error("unexpected table");
      const offset=Number(url.searchParams.get("offset")),limit=Number(url.searchParams.get("limit"));assert.equal(limit,1000);assert.equal(url.searchParams.get("order"),"id.asc");
      const page=rows.slice(offset,offset+limit),range=(page.length?offset+"-"+(offset+page.length-1):"*")+"/"+rows.length;
      return Response.json(page,{headers:flags.truncated?{}:{"content-range":range}});
    }
    if(url.pathname==="/storage/v1/object/site-assets"&&method==="DELETE"){
      const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body),["prefixes"]);assert.ok(body.prefixes.length<=8);
      for(const path of body.prefixes){assert.ok(items.some(item=>item.source===path));originals.delete(path);}return Response.json(body.prefixes.map(name=>({name})));
    }
    const match=url.pathname.match(/^\/storage\/v1\/object\/(site-assets|sz-private-portfolio-v1)\/(.+)$/);assert.ok(match);
    const store=match[1]==="site-assets"?originals:privateFiles,path=decodeURIComponent(match[2]);
    if(method==="POST"){
      assert.equal(match[1],"sz-private-portfolio-v1");assert.equal(options.headers["x-upsert"],"false");
      if(store.has(path))return Response.json({error:"Duplicate"},{status:409});
      store.set(path,flags.corrupt?new Uint8Array([99]):new Uint8Array(options.body).slice());return Response.json({Key:path},{status:flags.race?409:200});
    }
    assert.ok(method==="GET"||method==="HEAD");const bytes=store.get(path);
    if(!bytes)return Response.json({statusCode:"404",error:"not_found"},{status:400});
    return new Response(method==="HEAD"?null:bytes,{headers:{"content-type":"image/jpeg","content-length":String(bytes.length)}});
  };
  const dependencies={fetch,env:{get:name=>name==="SUPABASE_URL"?origin:name==="SUPABASE_SERVICE_ROLE_KEY"?key:undefined},now:()=>time},handler=api.createJewelryTransferHandler(config,dependencies);
  const invoke=async(body={action:"copy",offset:0},headers={})=>{
    const response=await handler(new Request(origin+"/functions/v1/fixture",{method:"POST",headers:{authorization:"Bearer aa.bb.cc","x-transfer-capability":cap,"content-type":"application/json",...headers},body:JSON.stringify(body)}));
    return{status:response.status,data:await response.json()};
  };
  return{config,dependencies,handler,invoke,originals,privateFiles,calls,flags,expire:()=>time=config.expiresAt};
}
{
  const f=await fixture();
  for(const headers of [{authorization:""},{authorization:"Bearer invalid"},{"x-transfer-capability":""},{"x-transfer-capability":"b".repeat(64)}])assert.ok((await f.invoke(undefined,headers)).status>=400);
  assert.equal(f.calls.length,0,"auth/capability failures never touch Storage or REST");
  for(const body of [{action:"copy",offset:1},{action:"copy",offset:-8},{action:"copy",offset:72},{action:"copy",offset:"0"},{action:"delete",offset:0},{action:"copy",offset:0,paths:["other"]},{action:"copy",offset:0,manifest:{}},null])assert.equal((await f.invoke(body)).status,400);
  assert.equal(f.calls.length,0);f.expire();assert.equal((await f.invoke()).status,410);assert.equal(f.calls.length,0);
}
{
  const f=await fixture(),copied=await f.invoke();assert.equal(copied.status,200);assert.equal(copied.data.files.length,8);assert.equal(copied.data.counts.copied,8);
  for(const file of copied.data.files){assert.equal(file.sha256,await sha(f.originals.get(file.source)));assert.equal(file.bytes,f.originals.get(file.source).length);assert.deepEqual(f.privateFiles.get(file.destination),f.originals.get(file.source));}
  assert.equal(f.calls.some(call=>call.method==="DELETE"),false);const retried=await f.invoke();assert.equal(retried.status,200);assert.equal(retried.data.counts.reused,8);
  assert.equal(f.calls.filter(call=>call.method==="POST").length,8,"retry must not overwrite previously verified files");
  assert.equal(JSON.stringify(copied.data).includes(key),false);assert.equal(JSON.stringify(copied.data).includes(cap),false);
  assert.equal((await f.invoke({action:"retire",offset:0})).data.error,"all_copy_receipts_required","retirement cannot start before all68 copies have verification receipts");
}
{
  const f=await fixture();f.flags.race=true;const result=await f.invoke();assert.equal(result.status,200);assert.equal(result.data.counts.reused,8,"409 retry still re-downloads and verifies existing content");
}
{
  const f=await fixture();f.flags.corrupt=true;const result=await f.invoke();assert.equal(result.data.error,"copy_hash_mismatch");assert.equal(f.calls.some(call=>call.method==="DELETE"),false,"copy mismatch never removes public originals");
}
for(const flag of ["marker","sharedArtwork","sharedSettings","truncated","changed","public"]){
  const f=await fixture(true);f.flags[flag]=flag!=="marker";const result=await f.invoke({action:"retire",offset:0});assert.notEqual(result.status,200,flag);assert.equal(f.calls.some(call=>call.method==="DELETE"),false,"marker/reference/privacy failures never delete anything");assert.equal(f.originals.size,68);
}
{
  const f=await fixture(true),item=f.config.items[3];f.originals.set(item.source,new Uint8Array([1,2,3]));const result=await f.invoke({action:"retire",offset:0});assert.equal(result.data.error,"retire_hash_mismatch");assert.equal(f.calls.some(call=>call.method==="DELETE"),false,"every pair must verify before the exact-batch delete");
}
{
  const f=await fixture(true);f.privateFiles.delete(f.config.items[67].destination);const result=await f.invoke({action:"retire",offset:0});assert.equal(result.data.error,"private_copy_missing");assert.equal(f.originals.size,68,"a missing copy outside the current batch also blocks retirement");
}
{
  const f=await fixture(true),result=await f.invoke({action:"retire",offset:0});assert.equal(result.status,200);assert.equal(result.data.counts.retired,8);assert.equal(f.originals.size,60);assert.equal(f.privateFiles.size,68);
  const removed=f.calls.filter(call=>call.method==="DELETE");assert.equal(removed.length,1);assert.deepEqual(JSON.parse(removed[0].body).prefixes,f.config.items.slice(0,8).map(item=>item.source));
  assert.equal(f.calls.filter(call=>call.path==="/rest/v1/artworks").length,2,"references rechecked immediately before deletion");
  const retry=await f.invoke({action:"retire",offset:0});assert.equal(retry.status,200);assert.equal(retry.data.counts.alreadyRetired,8);assert.equal(f.calls.filter(call=>call.method==="DELETE").length,1);
  const cold=api.createJewelryTransferHandler(f.config,f.dependencies),response=await cold(new Request(origin+"/functions/v1/fixture",{method:"POST",headers:{authorization:"Bearer aa.bb.cc","x-transfer-capability":cap},body:JSON.stringify({action:"retire",offset:0})}));assert.equal(response.status,200,"trusted fixed receipts make missing-source retries safe after cold start");
  f.privateFiles.set(f.config.items[0].destination,new Uint8Array([9]));assert.equal((await f.invoke({action:"retire",offset:0})).data.error,"source_missing_unverified");
}
{
  const f=await fixture(),bad=structuredClone(f.config);bad.items[0].source="https://untrusted.invalid/private";assert.equal((await api.createJewelryTransferHandler(bad,f.dependencies)(new Request(origin))).status,500);assert.equal(f.calls.length,0);
  bad.items[0].source="../other";assert.equal((await api.createJewelryTransferHandler(bad,f.dependencies)(new Request(origin))).status,500);
  bad.items[0].source=f.config.items[0].source;bad.expiresAt+=3*3600000;assert.equal((await api.createJewelryTransferHandler(bad,f.dependencies)(new Request(origin))).status,500);
}
assert.doesNotMatch(source,/console\.|Deno\.serve|npm:/,"template has no logging, startup/deploy or external dependency");
console.log("PASS: fixed68/19 server-config worker, JWT-shape+constant-time SHA capability/expiry/body guards, copy/hash409 retry, all-copy receipts, marker/shared-reference/private-bucket aborts, exact Storage-only deletion and cold-start safe receipts (mock-only; no deploy/network/DB).");
