// Explicit read-only HTTP probe. A synthetic, short-lived test session is
// authorized/revoked separately by the operator. Its plaintext never leaves
// process memory except in the authenticated request body, never stdout/disk.
import { randomBytes, createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { loadEnv } from "vite";
if (!process.argv.includes("--approved-probe")) {
  console.log("No requests made. Requires --approved-probe and a separately authorized synthetic session.");
  process.exit(0);
}
const env=loadEnv("production",process.cwd(),"VITE_");
if(env.VITE_SUPABASE_URL!=="https://pmpspnvfgkzprgntihtx.supabase.co")throw Error("Unexpected project");
const token=randomBytes(32).toString("hex"),tokenHash=createHash("sha256").update(token).digest("hex");
const key=env.VITE_SUPABASE_PUBLISHABLE_KEY||env.VITE_SUPABASE_ANON_KEY;
console.log(JSON.stringify({ready:true,tokenHash}));
const input=createInterface({input:process.stdin,crlfDelay:Infinity});
let path;
for await(const line of input){
 if(line.trim()==="quit")break;
 if(line.trim()!=="probe"){console.log(JSON.stringify({error:"Use probe or quit"}));continue;}
 try{
  if(!path){
   const response=await fetch(env.VITE_SUPABASE_URL+"/rest/v1/rpc/sz_portfolio_read",{method:"POST",signal:AbortSignal.timeout(20000),headers:{apikey:key,"content-type":"application/json"},body:JSON.stringify({p_token:token})});
   const manifest=await response.json();
   if(!response.ok||!manifest)throw Error("Synthetic session was not authorized");
   path=manifest.sections?.flatMap(section=>section.kind==="grid"?section.projects.flatMap(project=>project.images):section.notebooks.flatMap(book=>book.pages))[0];
   if(!/^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path??""))throw Error("No private test image");
  }
  const post=body=>fetch(env.VITE_SUPABASE_URL+"/functions/v1/portfolio-media",{method:"POST",signal:AbortSignal.timeout(30000),headers:{apikey:key,"content-type":"application/json"},body:JSON.stringify(body)});
  const valid=await post({token,path});
  const bytes=new Uint8Array(await valid.arrayBuffer());
  const anonymous=await post({path});
  const invalid=await post({token:"0".repeat(64),path});
  const orphan=await post({token,path:"media/00000000-0000-4000-8000-000000000000.jpg"});
  console.log(JSON.stringify({validStatus:valid.status,bytes:bytes.length,sha256:valid.ok?createHash("sha256").update(bytes).digest("hex"):null,cacheControl:valid.headers.get("cache-control"),anonymousStatus:anonymous.status,invalidStatus:invalid.status,orphanStatus:orphan.status}));
 }catch(error){console.log(JSON.stringify({error:error instanceof Error?error.message:"Probe failed"}));}
}
input.close();
