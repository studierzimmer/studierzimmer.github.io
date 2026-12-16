// Actual DEV-only helpers/store/scene under isolated R3F, image and repository
// mocks, using real Three math/materials. No browser, network, token or DB writes.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url),THREE=require("three");
const read=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8");
const compile=source=>ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const plain=value=>JSON.parse(JSON.stringify(value));
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve();};
const defer=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};};
const path=i=>"media/00000000-0000-4000-8000-"+String(i).padStart(12,"0")+".jpg";
const helpers={};vm.runInNewContext(compile(read("src/components/portfolio/ocean/privateCatalog.ts")),{exports:helpers,AbortController});
const accents={};vm.runInNewContext(compile(read("src/components/portfolio/ocean/privateOceanPaperAccents.ts")),{exports:accents,require});
const book={id:"b",title:"Private book",format:"square",pages:[path(1),path(2)]},project={id:"p",title:"Private image",description:"",images:[path(3),path(4)],year:2026};
const manifest={book,notebooks:[book],projects:[project],sections:[{id:"books",title:"Books",kind:"notebook",notebooks:[book]},{id:"jewelry",title:"Jewelry",kind:"grid",projects:[project]}]};
const sheets=helpers.flattenPrivateCatalog(manifest);
assert.equal(sheets.length,3); assert.equal(sheets[1].pageIndex,1); assert.equal(sheets[1].coverPath,path(2));
assert.equal(sheets[0].notebook,sheets[1].notebook,"pages share one complete notebook snapshot");
const entries=sheets.filter(item=>!item.pageIndex);
const publishedApi={},publicReads=[];
vm.runInNewContext(compile(read("src/components/portfolio/ocean/publicOceanBooks.ts")),{exports:publishedApi,require:id=>{
  assert.equal(id,"@/services/bookRepository");
  return {
    listPublishedBooks:async()=>[{id:"pub",title:"Ink",is_published:true},{id:"draft",is_published:false},{id:"broken",is_published:true}],
    listBookPages:async id=>{
      publicReads.push(id);if(id==="broken")throw Error("unavailable");
      return Array.from({length:6},(_,i)=>({id:"pg"+i,book_id:id,storage_path:"books/"+i+".jpg",public_url:"/pages/"+i+".jpg"}));
    },
  };
}});
const publishedEntries=await publishedApi.publishedOceanPages();
assert.equal(publishedEntries,await publishedApi.publishedOceanPages(),"warmup is reused on hold");
assert.deepEqual(publicReads,["pub","broken"],"never request drafts; one unavailable book does not cancel the rest");
assert.equal(publishedEntries.length,6);
assert.ok(publishedEntries.every((sheet,i)=>sheet.pageIndex===i && sheet.publicBook.pages[i].public_url==="/pages/"+i+".jpg"));
assert.equal(entries.length,2,"flatten canonical sections once, not compatibility aliases");assert.equal(entries[0].coverPath,path(1));assert.equal(entries[1].coverPath,path(3));assert.equal(entries[0].notebook.pages.length,2);
assert.equal(helpers.flattenPrivateCatalog({...manifest,sections:[]}).length,0);assert.equal(helpers.flattenPrivateCatalog({...manifest,sections:undefined}).length,0,"caller explicitly supplies canonical sections");
entries[0].notebook.pages.push(path(99));assert.equal(book.pages.length,2,"flattened metadata never mutates the manifest");
const many=Array.from({length:31},(_,i)=>({...entries[i%2],key:"card-"+i,coverPath:path(i+1)}));
for (const count of [1,2,3,4,5,6,9,16,19,20,31]) {
  const cards = many.slice(0,count);
  cards.push({...cards[0],key:"another-project-same-cover"});
  const at=helpers.createArchiveDeck(cards, "travel-"+count);
  const seen=new Set();
  for(let x=-32;x<32;x++)for(let z=-32;z<32;z++) {
    const here=at(x,z); if(!here)continue;
    seen.add(here.key);
    for (const [dx,dz] of [[0,1],[1,1],[1,0],[1,-1]]) {
      assert.notEqual(here.coverPath,at(x+dx,z+dz)?.coverPath,"no horizontal, vertical or diagonal duplicate at "+[x,z]);
    }
  }
  assert.equal(seen.size,cards.length,"every project remains accessible, including duplicate covers");
  assert.ok([at(-1,0),at(0,0)].some(item=>item?.kind==="notebook"), "book is in the first pair");
}
{
  const origin={x:10,y:15,z:-20}, field=(seed,heading=0)=>helpers.createPrivateCatalogRegion(many,seed,{...origin,heading},origin);
  const first=field("seed-a"),again=field("seed-a"),other=field("seed-b");
  assert.deepEqual(plain(first),plain(again));assert.notDeepEqual(plain(first),plain(other));
  assert.ok(Math.abs(first.filter(card=>card.side===1).length-first.filter(card=>card.side===-1).length)<=1,"both sides are balanced even with an odd catalogue");
  for(const card of first){assert.equal(card.height,20);assert.ok(Math.abs(card.position.x-10)>=32);assert.ok(Number.isFinite(card.phase));}
  assert.deepEqual(many.map(entry=>entry.key),Array.from({length:31},(_,i)=>"card-"+i),"shuffle does not reorder source metadata");
  for(const heading of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const cards=field("orientation",heading).filter(card=>Number(card.instanceKey.split(":")[2])>=0),forward=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
    for(const card of cards){const relative=new THREE.Vector3(card.position.x-10,0,card.position.z+20);assert.ok(relative.dot(forward)>20,"cards advance along Ocean figure's actual local +Z forward");assert.equal(Math.sign(relative.x*Math.cos(heading)-relative.z*Math.sin(heading)),card.side);}
  }
  assert.deepEqual(plain(helpers.privateCatalogPreviewSize(6000,4000)),{width:416,height:277});assert.deepEqual(plain(helpers.privateCatalogPreviewSize(200,100)),{width:200,height:100});assert.deepEqual(plain(helpers.privateCatalogPreviewSize(100,4000)),{width:10,height:416});assert.throws(()=>helpers.privateCatalogPreviewSize(0,100));assert.throws(()=>helpers.privateCatalogPreviewSize(Infinity,100));
  const anchor={x:0,y:15,z:0,heading:0},region=helpers.createPrivateCatalogRegion(entries,"endless",anchor,anchor),shifted=helpers.createPrivateCatalogRegion(entries,"endless",anchor,{x:72,y:15,z:0}),overlap=new Map(shifted.map(card=>[card.instanceKey,card]));
  assert.ok(region.length<100);assert.equal(new Set(region.map(card=>card.instanceKey)).size,region.length);for(const card of region)if(overlap.has(card.instanceKey))assert.deepEqual(plain(card),plain(overlap.get(card.instanceKey)),"crossing local regions never remaps a world slot");
  for(const key of ["slot:-1:0","slot:0:0"]){const card=region.find(card=>card.instanceKey===key);assert.ok(card);assert.ok(Math.hypot(card.position.x,card.position.y-15,card.position.z)<80,"first bilateral pair remains reachable");}
  for(const card of region){const [,x,z]=card.instanceKey.split(":").map(Number);assert.ok(Math.abs(card.position.x-(x+.5)*64)<1e-8);assert.ok(Math.abs(card.position.z-(z+.5)*64)<1e-8);}
  const repeated=helpers.createPrivateCatalogRegion([entries[0]],"repeat",anchor,anchor);assert.equal(new Set(repeated.map(card=>card.entry.key)).size,1);assert.equal(new Set(repeated.map(card=>card.instanceKey)).size,repeated.length,"repeated content has unique world instance identities");
  for(const [x,z]of[[4000,0],[-4000,0],[0,4000],[0,-4000]]){const far=helpers.createPrivateCatalogRegion(entries,"endless",anchor,{x,y:15,z});assert.ok(far.length>30);assert.ok(far.every(card=>Math.hypot(card.position.x-x,card.position.z-z)<=312));}
  assert.equal(helpers.privateCatalogOpacity(0),1);assert.equal(helpers.privateCatalogOpacity(190),1);assert.equal(helpers.privateCatalogOpacity(278),0);assert.equal(helpers.privateCatalogOpacity(1000),0);assert.ok(helpers.privateCatalogOpacity(140)>helpers.privateCatalogOpacity(210));assert.ok(Math.abs(helpers.privateCatalogOpacity(277.999))<1e-8);
  for(const phase of [0,1,2,Math.PI,Math.PI*1.9]){assert.equal(helpers.privateCatalogEntrance(0,phase),0);assert.equal(helpers.privateCatalogEntrance(1,phase),1);let last=-1;for(let i=0;i<=100;i++){const value=helpers.privateCatalogEntrance(i/100,phase);assert.ok(value>=last);last=value;}assert.equal(helpers.privateCatalogEntrance(.4,phase),helpers.privateCatalogEntrance(.4,phase),"reverse uses exactly the same sampled curve");}assert.notEqual(helpers.privateCatalogEntrance(.2,0),helpers.privateCatalogEntrance(.2,Math.PI));
}
{
  const jobs=[],released=[],pool=helpers.createPrivateCatalogResourcePool({load:(path,signal)=>{const job={path,signal,...defer()};jobs.push(job);return job.promise;}});
  pool.setWanted(Array.from({length:25},(_,i)=>path(i+1)));await flush();assert.equal(pool.snapshot().size,16);assert.equal(jobs.length,3);assert.equal(pool.snapshot().active,3);
  for(let offset=0;offset<16;offset+=3){for(const job of jobs.slice(offset,offset+3))job.resolve({value:job.path,release:()=>released.push(job.path)});await flush();assert.ok(pool.snapshot().active<=3);}
  assert.equal(pool.snapshot().ready,16);pool.setWanted([path(50)]);await flush();assert.equal(released.length,16);assert.equal(pool.snapshot().size,1);const late=jobs.at(-1);pool.dispose();assert.equal(late.signal.aborted,true);late.resolve({value:late.path,release:()=>released.push(late.path)});await flush();assert.equal(released.length,17);assert.equal(pool.snapshot().size,0);
}
class Events{listeners=new Map();addEventListener(name,fn){if(!this.listeners.has(name))this.listeners.set(name,new Set());this.listeners.get(name).add(fn);}removeEventListener(name,fn){this.listeners.get(name)?.delete(fn);}fire(name,event={}){for(const fn of [...(this.listeners.get(name)??[])])fn(event);}count(){return[...this.listeners.values()].reduce((sum,list)=>sum+list.size,0);}}
function storeFixture(enabled=true){const exports={};vm.runInNewContext(compile(read("src/components/portfolio/ocean/privateOceanCatalogStore.ts")),{exports,require:id=>id==="react"?{useSyncExternalStore:(_subscribe,get)=>get()}:id==="@/lib/privatePortfolioLab"?{PRIVATE_PORTFOLIO_LAB:enabled}:(()=>{throw Error(id);})()});return exports;}
{
  const entrance=()=>.4,store=storeFixture(),config={entries,epoch:7,seed:"seed",entrance,onOpen(){},onNearChange(){},token:"must-not-retain"};let notifications=0;const stop=store.subscribePrivateOceanCatalog(()=>notifications++);store.setPrivateOceanCatalog(config);assert.equal(store.getPrivateOceanCatalog().token,undefined);assert.equal(store.getPrivateOceanCatalog().entrance,entrance);store.setPrivateOceanCatalog(null);assert.equal(notifications,2);stop();
  const production=storeFixture(false);production.setPrivateOceanCatalog(config);assert.equal(production.getPrivateOceanCatalog(),null,"disabled production branch never retains catalogue metadata");
}
function sceneFixture({heading=0,parentHeading=0,autoImages=true,sameCover=false,initialEntrance=1}={}){
  const store=storeFixture(),window=new Events(),host={style:{display:"block",visibility:"visible"},getAttribute:name=>name==="data-render-active"||name==="data-explore"?"1":null,hasAttribute:()=>false};
  const canvases=[],draws=[],document=Object.assign(new Events(),{hidden:false,getElementById:()=>host,createElement:name=>{assert.equal(name,"canvas");const context={drawImage:(...args)=>draws.push(args)},canvas={width:0,height:0,getContext:kind=>{assert.equal(kind,"2d");return context;}};canvases.push(canvas);return canvas;}});const frames=new Map();let frameId=0;
  window.requestAnimationFrame=fn=>{frames.set(++frameId,fn);return frameId;};window.cancelAnimationFrame=id=>frames.delete(id);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(55,1.8,.1,90000),player=new THREE.Group(),parent=new THREE.Group();player.position.set(0,15,0);player.rotation.y=heading;parent.rotation.y=parentHeading;parent.add(player);scene.add(parent);scene.updateMatrixWorld(true);const forward=new THREE.Vector3(Math.sin(heading+parentHeading),0,Math.cos(heading+parentHeading));camera.position.copy(player.position).addScaledVector(forward,-100);camera.position.y=38;camera.lookAt(forward.clone().multiplyScalar(20).add(new THREE.Vector3(0,25,0)));camera.updateMatrixWorld();
  const calls=[],released=[],images=[],clears=[],opens=[],near=[],slots=[],pending=[];let cursor=0,time=0,frame,unlocked=true,epoch=7,entrance=initialEntrance;
  const changed=(a,b)=>!a||a.length!==b.length||b.some((value,i)=>!Object.is(value,a[i]));
  const hooks={useRef(initial){const i=cursor++;return slots[i]??={current:initial};},useCallback(fn,deps){const i=cursor++,old=slots[i];if(!old||changed(old.deps,deps))slots[i]={value:fn,deps};return slots[i].value;},useLayoutEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||changed(old.deps,deps))pending.push(()=>{old?.cleanup?.();slots[i]={deps,cleanup:fn()};});}};
  const gl={getContext:()=>({isContextLost:()=>false}),getRenderTarget:()=>null,setRenderTarget(){},clear(){clears.push("clear");},render(current){assert.equal(current,scene);assert.equal(scene.children.some(child=>child.name.includes("local catalog")&&child.visible),false,"synchronous scrub must render without any private geometry");clears.push("render");}};
  class Image{constructor(){images.push(this);this.naturalWidth=6000;this.naturalHeight=4000;}set src(value){this.value=value;if(value&&autoImages)queueMicrotask(()=>this.onload?.());}get src(){return this.value;}}
  const invalidate=()=>{},api={},context={exports:api,window,document,Image,AbortController,require:id=>{
    if(id==="react")return hooks;if(id==="@react-three/fiber")return{useThree:()=>({scene,camera,gl,invalidate}),useFrame:(fn,priority)=>{assert.ok(priority===undefined||priority<=0,"catalogue must never take over R3F's automatic render loop");frame=fn;}};
    if(id==="three")return THREE;if(id==="@/lib/privatePortfolioLab")return{PRIVATE_PORTFOLIO_LAB:true};if(id==="./privateCatalog")return helpers;if(id==="./privateOceanCatalogStore")return store;if(id==="./privateOceanPaperAccents")return accents;
    if(id==="@/services/privatePortfolioRepository")return{PORTFOLIO_CHANGE:"portfolio-change",isPortfolioUnlocked:()=>unlocked,getPortfolioSessionEpoch:()=>epoch,resolvePortfolioMedia:async(paths,admin,signal)=>{assert.equal(admin,false);assert.equal(paths.length,1);const record={paths,signal,id:calls.length};calls.push(record);let done=false;return{urls:{[paths[0]]:"blob:private-"+record.id},release(){if(!done){done=true;released.push(record.id);}}};}};
    throw Error(id);
  }};
  vm.runInNewContext(compile(read("src/components/portfolio/ocean/PrivateOceanCatalogScene.tsx")+"\nexport const __test={createPrivateCardMaterial,erasePrivateFrame};"),context);
  const config={entries:sameCover?many.map(entry=>({...entry,coverPath:path(1)})):many,epoch:7,seed:"test-entry",entrance:()=>entrance,onOpen:entry=>opens.push(entry),onNearChange:entry=>near.push(entry)};store.setPrivateOceanCatalog(config);
  const render=()=>{cursor=0;pending.length=0;api.default({playerRef:playerRef});pending.splice(0).forEach(fn=>fn());};const playerRef={current:player};render();
  return{store,config,window,document,host,scene,camera,player,gl,calls,released,images,canvases,draws,clears,opens,near,frames,api,render,setEntrance(value){entrance=value;},
    async tick(delta=.2){time+=delta;frame({clock:{elapsedTime:time}},delta);await flush();},key(extra={}){const event={key:"Enter",repeat:false,defaultPrevented:false,target:{closest:()=>null},preventDefault(){this.defaultPrevented=true;},...extra};window.fire("keydown",event);return event;},
    lock(){unlocked=false;epoch++;window.fire("portfolio-change");},changeEpoch(){epoch++;window.fire("portfolio-change");},unmount(){for(const slot of slots)slot?.cleanup?.();},
  };
}
{
  const f=sceneFixture();f.store.setPrivateOceanCatalog({...f.config,entries:publishedEntries});f.render();
  for(let i=0;i<16;i++)await f.tick(.08);
  const group=f.scene.children.find(child=>child.name.includes("local catalog"));
  assert.ok(group.children.length>0,"published sheets pass the texture pool allowlist");
  assert.equal(f.calls.length,0,"public sheets never call the private resolver");
  assert.ok(f.images.every(img=>img.crossOrigin==="anonymous"));
  f.key();assert.ok(f.opens[0].publicBook.pages[f.opens[0].pageIndex],"Enter resolves the selected published leaf");
  f.unmount();
}
{
  const f=sceneFixture();for(let i=0;i<8;i++)await f.tick();
  const group=f.scene.children.find(child=>child.name.includes("local catalog"));assert.ok(group);assert.ok(group.children.length>0);assert.ok(group.renderOrder>5,"the transparent ocean must be rendered before the private cards");assert.ok(f.calls.length<=24);assert.ok(group.children.length<=24);
  for(const mesh of group.children){assert.ok(mesh.quaternion.equals(f.camera.quaternion),"every plane copies exactly the same camera quaternion");assert.ok(Math.abs(mesh.scale.x/mesh.scale.y-1.5)<1e-10,"natural image ratio is preserved");assert.equal(mesh.scale.y,20);assert.ok(mesh.material.map.image.width<=416);assert.ok(mesh.material.map.image.height<=416);assert.equal(mesh.material.map.generateMipmaps,false);assert.equal(mesh.material.map.minFilter,THREE.LinearFilter);}
  assert.ok(f.draws.every(draw=>draw[3]<=416&&draw[4]<=416));assert.ok(f.images.every(image=>image.src===""),"decoded6K originals are released immediately after a bounded canvas copy");assert.equal(f.released.length,f.calls.length,"original Blob leases are not held for the life of GPU previews");
  assert.ok(f.near.some(entry=>entry!==null));f.key();assert.equal(f.opens.length,1);f.key({repeat:true});f.key({target:{closest:()=>({})}});assert.equal(f.opens.length,1,"repeat/editable/control Enter does not open again");
  const centered=group.children[0],nearer=group.children[1],forward=f.camera.getWorldDirection(new THREE.Vector3());centered.position.copy(f.camera.position).addScaledVector(forward,110);nearer.position.copy(f.player.position).add(new THREE.Vector3(1,0,0));f.key();assert.equal(f.opens.at(-1).key,centered.userData.privateCatalogKey,"a center-ray card takes priority over a nearer off-axis fallback");
  const opened=f.opens.length;f.store.setPrivateOceanCatalog({...f.config,paused:true});f.render();await f.tick();f.key();assert.equal(f.opens.length,opened,"overlay pause keeps the world rendering but blocks selection");assert.equal(f.scene.children.includes(group),true,"pause does not discard/reload all private textures");
  const disposed=[];for(const mesh of group.children){mesh.material.addEventListener("dispose",()=>disposed.push("material"));mesh.material.map.addEventListener("dispose",()=>disposed.push("texture"));}group.children[0].geometry.addEventListener("dispose",()=>disposed.push("geometry"));
  f.lock();assert.equal(f.scene.children.includes(group),false,"lock removes geometry synchronously, before a React/frame update");assert.equal(f.released.length,f.calls.length);assert.ok(f.canvases.every(canvas=>canvas.width===0&&canvas.height===0),"lock erases every CPU preview canvas too");assert.ok(disposed.includes("geometry"));assert.ok(disposed.includes("texture"));assert.deepEqual(f.clears.slice(-2),["clear","render"]);assert.equal(f.frames.size,1,"one clean follow-up frame owns water refresh");const queued=[...f.frames.values()];f.frames.clear();queued.forEach(fn=>fn());assert.deepEqual(f.clears.slice(-2),["clear","render"]);f.unmount();assert.equal(f.frames.size,0);assert.equal(f.window.count(),0);assert.equal(f.document.count(),0);
}
{
  const f=sceneFixture({heading:Math.PI/4,parentHeading:Math.PI/4});for(let i=0;i<8;i++)await f.tick();const group=f.scene.children.find(child=>child.name.includes("local catalog"));assert.ok(group.children.length>0);for(const mesh of group.children){const [,column,row]=mesh.userData.privateCatalogInstanceKey.split(":").map(Number);assert.ok(Math.abs(mesh.position.x-(row+.5)*64)<1e-8);assert.ok(Math.abs(mesh.position.z+(column+.5)*64)<1e-8,"world-heading includes rotated parent, while the field extends in every direction");}f.unmount();
}
{
  const f=sceneFixture({autoImages:false});await f.tick();f.key();assert.equal(f.opens.length,0,"metadata-only or still-loading cards cannot become Enter targets");assert.equal(f.images.length,2,"only two full-source decodes may be in flight");f.lock();await flush();assert.ok(f.images.every(image=>image.src===""));f.unmount();
}
{
  const f=sceneFixture({sameCover:true});for(let i=0;i<8;i++)await f.tick();const group=f.scene.children.find(child=>child.name.includes("local catalog"));assert.ok(group.children.length>0);assert.ok(group.children.length<=24,"shared cover paths cannot bypass the mesh budget");assert.equal(f.calls.length,1);f.unmount();
}
{
  const f=sceneFixture();for(let i=0;i<8;i++)await f.tick();const group=f.scene.children.find(child=>child.name.includes("local catalog"));f.camera.position.set(0,25,-20);f.camera.lookAt(0,25,20);f.camera.updateMatrixWorld();for(const mesh of group.children)mesh.position.set(0,25,-35);f.key();assert.equal(f.opens.length,0,"near but behind-camera cards are ineligible");for(const mesh of group.children){mesh.position.set(0,25,10);mesh.visible=false;}f.key();assert.equal(f.opens.length,0,"hidden card meshes are ineligible");group.children[0].visible=true;f.key();assert.equal(f.opens.length,1,"a visible loaded forward card remains eligible");f.unmount();
}
{
  const f=sceneFixture({initialEntrance:0});for(let i=0;i<8;i++)await f.tick();const group=f.scene.children.find(child=>child.name.includes("local catalog"));assert.ok(group.children.length>0);const initial=group.children.map(mesh=>({key:mesh.userData.privateCatalogInstanceKey,position:mesh.position.clone()}));
  const depths=new Set(),normal=f.camera.getWorldDirection(new THREE.Vector3());
  for(const mesh of group.children){
    assert.ok(mesh.position.distanceTo(f.camera.position)<34);assert.equal(mesh.scale.y,2.4);
    assert.equal(mesh.geometry.type,"BoxGeometry");assert.equal(mesh.material.side,THREE.FrontSide);
    assert.ok(Math.abs(mesh.scale.z/Math.max(mesh.scale.x,mesh.scale.y)-.15/297)<1e-10);
    depths.add(mesh.position.clone().sub(f.camera.position).dot(normal).toFixed(3));
    const {uv,normal:n}=mesh.geometry.attributes;
    for(let i=0;i<n.count;i++)assert.equal(uv.getX(i)>=0,n.getZ(i)===1,"only front is printed");
  }
  assert.equal(depths.size,group.children.length,"each sheet occupies a unique depth in the stack");
  f.key();assert.equal(f.opens.length,0,"uncommitted entrance cards cannot open details");
  f.setEntrance(1); f.camera.userData.archiveZoom=0; await f.tick(0);
  for (const mesh of group.children) assert.ok(mesh.position.distanceTo(initial.find(item=>item.key===mesh.userData.privateCatalogInstanceKey).position)<1e-10,"still centered until the camera approaches");
  f.camera.userData.archiveZoom=.5; await f.tick(0);
  assert.ok(group.children.some(mesh=>mesh.scale.y>2.4&&mesh.scale.y<20));const halfway=new Map(group.children.map(mesh=>[mesh.userData.privateCatalogInstanceKey,mesh.position.clone()]));
  f.camera.userData.archiveZoom=1;
  f.setEntrance(.85);await f.tick(0);f.setEntrance(.5);await f.tick(0);for(const mesh of group.children)assert.ok(mesh.position.distanceTo(halfway.get(mesh.userData.privateCatalogInstanceKey))<1e-10,"reverse retraces each seeded camera-parallel fan without timers/React state");
  f.setEntrance(0);await f.tick(0);for(const mesh of group.children)assert.ok(mesh.position.distanceTo(initial.find(item=>item.key===mesh.userData.privateCatalogInstanceKey).position)<1e-10);f.lock();assert.equal(f.scene.children.includes(group),false);f.unmount();
}
{
  const f=sceneFixture({sameCover:true});for(let i=0;i<12;i++)await f.tick();const group=f.scene.children.find(child=>child.name.includes("local catalog")),initial=new Map(group.children.map(mesh=>[mesh.userData.privateCatalogInstanceKey,{mesh,content:mesh.userData.privateCatalogKey,x:mesh.position.x,z:mesh.position.z}]));
  for(const mesh of group.children){assert.equal(mesh.material.transparent,true);assert.equal(mesh.material.depthWrite,false);const radius=Math.hypot(mesh.position.x-f.player.position.x,mesh.position.z-f.player.position.z);assert.ok(mesh.material.opacity<=helpers.privateCatalogOpacity(radius)+1e-10,"peripheral falloff never brightens the radial mist");assert.ok(mesh.material.opacity>=0);}
  assert.ok(group.children.some(mesh=>mesh.material.opacity===1),"near sheets stay fully opaque");
  const first=group.children[0],opacity=first.material.opacity;f.camera.position.z-=20;f.camera.updateMatrixWorld();await f.tick(0);assert.equal(first.material.opacity,opacity,"mist follows character radius, not camera zoom/distance");
  f.player.position.x+=20;f.camera.position.x+=20;f.camera.updateMatrixWorld();for(let i=0;i<3;i++)await f.tick();let retained=0;for(const mesh of group.children){const previous=initial.get(mesh.userData.privateCatalogInstanceKey);if(previous){retained++;assert.equal(mesh,previous.mesh,"a visible stable world slot retains its mesh instead of being remapped");assert.equal(mesh.userData.privateCatalogKey,previous.content);assert.equal(mesh.position.x,previous.x);assert.equal(mesh.position.z,previous.z);}}assert.ok(retained>0);
  for(const [x,z]of[[1200,0],[-1200,0],[0,1200],[0,-1200]]){const delta=new THREE.Vector3(x-f.player.position.x,0,z-f.player.position.z);f.player.position.add(delta);f.camera.position.add(delta);f.camera.updateMatrixWorld();for(let i=0;i<10;i++)await f.tick();assert.ok(group.children.length>0,"endless field repopulates in every direction");assert.ok(group.children.length<=24);assert.equal(new Set(group.children.map(mesh=>mesh.userData.privateCatalogInstanceKey)).size,group.children.length);assert.ok(group.children.every(mesh=>mesh.material.opacity<=1));}
  assert.equal(f.calls.length,1,"repeated world instances reuse one authorized GPU source when cover is shared");f.lock();assert.ok(f.canvases.every(canvas=>canvas.width===0&&canvas.height===0));f.unmount();
}
{
  const f=sceneFixture();await f.tick();await f.tick();f.changeEpoch();assert.equal(f.scene.children.some(child=>child.name.includes("local catalog")),false,"a changed session epoch hides old content even while a replacement session is unlocked");await flush();assert.equal(f.released.length,f.calls.length);f.unmount();
}
{
  const f=sceneFixture();await f.tick();await f.tick();f.store.setPrivateOceanCatalog(null);assert.ok(f.clears.length>=2,"store clear scrubs synchronously");assert.ok(f.calls.every(call=>call.signal.aborted),"pending media are cancelled in the same store-clear call");await flush();assert.equal(f.released.length,f.calls.length);f.unmount();
  const texture=new THREE.Texture(),camera=new THREE.PerspectiveCamera(),{material,beforeRender}=f.api.__test.createPrivateCardMaterial(texture,camera),shader={uniforms:{},fragmentShader:THREE.ShaderLib.basic.fragmentShader};material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/privateScreenOnly < 0\.5\) discard/);
  beforeRender({getRenderTarget:()=>null},null,camera);assert.equal(shader.uniforms.privateScreenOnly.value,1);beforeRender({getRenderTarget:()=>({})},null,camera);assert.equal(shader.uniforms.privateScreenOnly.value,0,"private pixels never enter water refraction captures");beforeRender({getRenderTarget:()=>null},null,new THREE.PerspectiveCamera());assert.equal(shader.uniforms.privateScreenOnly.value,0,"private pixels never enter reflected-camera captures");material.dispose();texture.dispose();
}
// Sweep a sheet from beyond the side of the viewport, with no change in
// distance from the player. A newly admitted slot must never snap to opaque.
{
  const f=sceneFixture({sameCover:true});
  for(let i=0;i<20;i++)await f.tick(.05);
  const group=f.scene.children.find(child=>child.name.includes("local catalog"));
  const initial=f.camera.quaternion.clone(), axis=new THREE.Vector3(0,1,0);
  const previous=new Map(), transitions=new Set();
  for(let frame=0;frame<250;frame++){
    f.camera.quaternion.copy(initial).premultiply(new THREE.Quaternion().setFromAxisAngle(axis,frame*.006));
    f.camera.updateMatrixWorld(); await f.tick(1/60);
    const now=new Map(group.children.map(mesh=>[mesh.userData.privateCatalogInstanceKey,mesh.material.opacity]));
    if(frame) for(const key of new Set([...now.keys(),...previous.keys()])){
      const before=previous.get(key)??0,after=now.get(key)??0;
      assert.ok(Math.abs(after-before)<.15,"gradual fringe, including admission and retirement of "+key);
      if(after>.1 && after<.9 && Math.abs(after-before)>.001)transitions.add(key);
    }
    previous.clear(); for(const [key,value]of now)previous.set(key,value);
  }
  assert.ok(transitions.size>=3,"turning produces multi-frame falloff for several sheets");
  f.unmount();
}
// Steady travel, with the same camera offset as the character. Check what
// is actually on screen rather than just counting previously mounted meshes.
for (const aspect of [1.55, .49]) {
  const f = sceneFixture({heading:0});
  f.camera.aspect = aspect; f.camera.updateProjectionMatrix();
  for (let frame=0; frame<24; frame++) await f.tick(.04);
  const group=f.scene.children.find(child=>child.name.includes("local catalog"));
  let blank=0, longest=0;
  for (let frame=0; frame<240; frame++) {
    const speed = frame < 80 ? 100 : frame < 160 ? 300 : 750;
    f.player.position.z += speed/30;
    f.camera.position.copy(f.player.position).add(new THREE.Vector3(0,22,-70));
    f.camera.lookAt(f.player.position.clone().add(new THREE.Vector3(0,6,0)));
    f.camera.updateMatrixWorld(); await f.tick(1/30);
    const readable=group.children.some(mesh=>{
      const clip=mesh.position.clone().project(f.camera);
      return mesh.material.opacity>.8 && Math.abs(clip.x)<1 && Math.abs(clip.y)<1 && clip.z<1;
    });
    blank = readable ? 0 : blank+1; longest=Math.max(longest,blank);
  }
  assert.ok(longest < 6, "no empty stretches at avatar/vehicle speed: "+longest+" frames in aspect "+aspect);
  f.unmount();
}
assert.doesNotMatch(read("src/components/portfolio/ocean/PrivateOceanCatalogScene.tsx"),/\.lookAt\(|getPublicUrl|createSignedUrl|localStorage|sessionStorage/);
console.log("PASS: endless reproducible region slots in every direction,64-unit grid/reachable first pair, unique instances + shared textures, stable visible-slot retention,solid day previews, outer mist 190..278; reversible fan,416px/2-decode/24-mesh bounds, visible-only Enter, transparent no-depth-write/no-target mirrors and synchronous lock disposal (fully offline).");
