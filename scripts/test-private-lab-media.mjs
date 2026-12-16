// Offline actual local-draft helpers. No network or production data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('src/services/privateLabMediaRepository.ts');
const exports={},stores=new Map(),events=new EventTarget(),revoked=[];let editor=true,unlocked=true,epoch=0,uuid=0;
const indexedDB={open(name){assert.equal(name,'sz-portfolio-lab-drafts-v1');const r={};queueMicrotask(()=>{
 r.result={objectStoreNames:{contains:s=>stores.has(s)},createObjectStore(s){stores.set(s,new Map());},transaction(s){const t={};t.objectStore=()=>({get(k){const q={};queueMicrotask(()=>{q.result=stores.get(s).get(JSON.stringify(k));q.onsuccess();});return q;},put(v,k){stores.get(s).set(JSON.stringify(k),v);queueMicrotask(()=>t.oncomplete());}});return t;}};r.onupgradeneeded();r.onsuccess();});return r;}};
class URLs extends URL{static createObjectURL(){return'blob:owned';}static revokeObjectURL(url){revoked.push(url);}}
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText,{exports,Blob,TextDecoder,DataView,Uint8Array,indexedDB,window:events,Event,URL:URLs,crypto:{randomUUID:()=>`00000000-0000-4000-8000-${String(++uuid).padStart(12,'0')}`},require:id=>id==='@/lib/privatePortfolioLab'?{PRIVATE_LOCAL_DRAFTS:true}:id==='@/services/privatePortfolioRepository'?{isPortfolioEditor:real=>editor&&real,isPortfolioUnlocked:()=>unlocked,getPortfolioSessionEpoch:()=>epoch,PORTFOLIO_CHANGE:'private-change'}:(()=>{throw Error(id);})()});
const a='media/00000000-0000-4000-8000-000000000001.jpg',b='media/00000000-0000-4000-8000-000000000002.png';
const project={id:'same-id',title:'Original',images:[a,b],description:'Original text',year:2026},before=JSON.stringify(project),admin=()=>true;
const initial=await exports.loadLabMedia('__proto__',project,admin);assert.equal(initial[0].caption,'');initial[1].caption='Second photo\nOriginal text';
const file=new File([Uint8Array.of(1,2,255)],'Full-original.png',{type:'image/png'}),image=await exports.addLabMedia(file,admin),video=await exports.addLabMedia(new File(['video-original'],'Film.mp4',{type:'video/mp4'}),admin);
await exports.saveLabMedia('__proto__',project,[video,initial[1],image,initial[0]],admin);
const loaded=await exports.loadLabMedia('__proto__',project,admin);assert.deepEqual(Array.from(loaded,item=>item.path),[a,video.path,b,image.path]);assert.equal(loaded[2].caption,'Second photo\nOriginal text');
assert.equal((await exports.loadLabMedia('other-section',project,admin))[1].caption,'','section IDs isolate identical product IDs');
const stored=stores.get('assets').get(JSON.stringify(image.path));assert.deepEqual(new Uint8Array(await stored.arrayBuffer()),Uint8Array.of(1,2,255),'original bytes never recompressed');
const lease=await exports.resolveLabMedia(image.path,admin);editor=false;unlocked=false;epoch++;events.dispatchEvent(new Event('private-change'));assert.deepEqual(revoked,[lease.url]);lease.release();assert.equal(revoked.length,1);
await assert.rejects(exports.resolveLabMedia(image.path,admin));unlocked=true;
await assert.rejects(exports.saveLabMedia('section',project,[],()=>false));assert.equal(JSON.stringify(project),before,'server content never mutated');editor=true;
for(const bad of [{name:'x.constructor',type:'',size:1},{name:'x.png',type:'image/png',size:8388609},{name:'x.mp4',type:'video/mp4',size:104857601}])await assert.rejects(exports.addLabMedia(bad,admin));
await assert.rejects(exports.resolveLabMedia('https://invalid.test/image.jpg',admin));
const aborted=new AbortController();aborted.abort();await assert.rejects(exports.resolveLabMedia(image.path,admin,aborted.signal));
const pending=exports.resolveLabMedia(image.path,admin);epoch++;await assert.rejects(pending,/cambiata/,'late local reads cannot mint a URL after a session change');
const prior=stores.get('projects').get(JSON.stringify(['__proto__',project.id])),lateSave=exports.saveLabMedia('__proto__',project,[{path:a,kind:'image',caption:'must not commit'}],admin);epoch++;await assert.rejects(lateSave,/cambiata/);assert.equal(stores.get('projects').get(JSON.stringify(['__proto__',project.id])),prior);
assert.doesNotMatch(source,/\.rpc\(|\.from\(|localStorage|sessionStorage|fetch\(/,'local media never call cloud APIs/store auth');
function glb(json){const text=JSON.stringify(json),body=new TextEncoder().encode(text+' '.repeat((4-text.length%4)%4)),bytes=new Uint8Array(20+body.length),view=new DataView(bytes.buffer);view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,bytes.length,true);view.setUint32(12,body.length,true);view.setUint32(16,0x4e4f534a,true);bytes.set(body,20);return bytes;}
for(const uri of ['https://invalid.test/leak.png','external.bin','../photo.jpg','blob:unknown'])await assert.rejects(exports.validateLabGlb(new Blob([glb({asset:{version:'2.0'},images:[{uri}]})])),/esterni/);
await assert.rejects(exports.validateLabGlb(new Blob(['not a GLB'])));
const model=await exports.addLabMedia(new File([glb({asset:{version:'2.0'},images:[{uri:'data:image/png;base64,AA=='}]})],'Embedded.glb',{type:'model/gltf-binary'}),admin);assert.equal(model.kind,'model');
const disabled={};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText,{exports:disabled,require:id=>id==='@/lib/privatePortfolioLab'?{PRIVATE_LOCAL_DRAFTS:false}:{isPortfolioEditor:()=>true,isPortfolioUnlocked:()=>true,getPortfolioSessionEpoch:()=>0},indexedDB:{open(){throw Error('must never open');}}});
await assert.rejects(disabled.loadLabMedia('one',project,admin),/Accesso/);
// Production reads the original manifest after unlock without opening the
// local draft database, including for a signed-in editor.
for (const [guest,owner] of [[false,false],[true,false],[false,true]]) {
 const api={},react={useState:initial=>[typeof initial==='function'?initial():initial,()=>{}],useCallback:fn=>fn,useRef:current=>({current}),useEffect:run=>run()?.()};
 const imports={
   react,'@/lib/privatePortfolioLab':{PRIVATE_LOCAL_DRAFTS:false,PRIVATE_PORTFOLIO_LAB:true},
   '@/contexts/InlineSiteEditingContext':{useInlineSiteEditing:()=>({isAdmin:owner})},
   '@/services/privatePortfolioRepository':{isPortfolioEditor:flag=>flag,isPortfolioUnlocked:()=>guest,PORTFOLIO_CHANGE:'private-change'},
   '@/services/privateLabMediaRepository':{...disabled,loadLabMedia:()=>assert.fail('remote build opened a local draft')}
 };
 vm.runInNewContext(ts.transpileModule(read('src/components/portfolio/usePrivateLabMedia.ts'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText,{exports:api,require:id=>imports[id],window:events});
 const draft=api.usePrivateLabDraft(project,'one');
 assert.equal(draft.allowed,guest||owner);
 assert.equal(draft.canEdit,false);
 assert.deepEqual(Array.from(draft.items,i=>i.path),project.images);
}
const viewerSource=read('src/components/portfolio/PrivateLabProjectMedia.tsx');
const walk=(tree,predicate)=>Array.isArray(tree)?tree.flatMap(node=>walk(node,predicate)):tree?.props?[...(predicate(tree)?[tree]:[]),...walk(tree.props.children,predicate)]:[];
function viewerFixture(items,local={}){
 let cursor=0,refCursor=0,memoCursor=0;const state=[],refs=[],memos=[],dimensions=[],jsx=(type,props)=>({type,props});
 const memo=(factory,deps)=>{const i=memoCursor++;if(!memos[i]||!deps.every((d,j)=>Object.is(d,memos[i].deps[j])))memos[i]={deps,value:factory()};return memos[i].value;};
 const react={lazy:()=> 'LazyModel',Suspense:'Suspense',useRef(value){const i=refCursor++;return refs[i]??(refs[i]={current:value});},useEffect(){},useMemo:memo,useCallback:(fn,deps)=>memo(()=>fn,deps),useState(initial){const i=cursor++;if(!(i in state))state[i]=i===0?local:typeof initial==='function'?initial():initial;return[state[i],value=>state[i]=typeof value==='function'?value(state[i]):value];}};
 const api={};vm.runInNewContext(ts.transpileModule(viewerSource,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:api,document:{hidden:false},require:id=>id==='@/lib/privatePortfolioLab'?{PRIVATE_LOCAL_DRAFTS:true}:id==='react'?react:id==='react/jsx-runtime'?{jsx,jsxs:jsx}:id==='framer-motion'?{motion:{div:'motion.div'},useDragControls:()=>({start(){}})}:id==='./usePrivateLabMedia'?{usePrivateLabDraft:()=>({items,allowed:true,admin:()=>false})}:id.includes('ArtworkImageCarousel')?{default:'Carousel'}:id.includes('DecodedImage')?{default:'DecodedImage'}:id.includes('QuietLoadingIndicator')?{default:'Quiet'}:id.endsWith('.css')||id.includes('privateLabMediaRepository')?{}:(()=>{throw Error(id);})()});
 const render=(patch={})=>{cursor=0;refCursor=0;memoCursor=0;return api.PrivateLabProjectMedia({project,sectionId:'jewelry',urls:{[a]:'blob:original-a',[b]:'blob:original-b'},width:320,height:180,viewportWidth:390,open:true,active:true,reducedMotion:false,onFirstDimensions:(w,h)=>dimensions.push([w,h]),...patch});};
 return{render,dimensions};
}
{
 const f=viewerFixture([{path:a,kind:'image',caption:'First caption'},{path:b,kind:'image',caption:'Second caption'}]);let tree=f.render();assert.equal(tree.props.style.height,180,'absolute carousel keeps its real geometric frame');
 const carousel=walk(tree,node=>node.type==='Carousel')[0];assert.deepEqual(Array.from(carousel.props.images),['blob:original-a','blob:original-b']);
 assert.equal(walk(tree,node=>node.props.className==='private-lab-media-title')[0].props.children,project.title);
 assert.equal(walk(f.render(),node=>node.type==='Carousel')[0].props.images,carousel.props.images,'unchanged source URLs keep a stable array across unrelated parent renders');
 assert.equal(walk(tree,node=>node.props.className==='private-lab-media-caption')[0].props.children,'First caption');carousel.props.onIndexChange(1);tree=f.render();assert.equal(walk(tree,node=>node.props.className==='private-lab-media-caption')[0].props.children,'Second caption');
 walk(tree,node=>node.type==='DecodedImage')[0].props.onLoad({currentTarget:{naturalWidth:9000,naturalHeight:4000}});assert.deepEqual(f.dimensions,[[9000,4000]]);
 let closed=0;tree=f.render({onTogglePreview:()=>closed++});walk(tree,n=>n.type==='Carousel')[0].props.onImageClick();assert.equal(closed,1);
 assert.equal(walk(f.render({copyVisible:false}),n=>n.props.className==='private-lab-media-copy')[0].props['aria-hidden'],true);
 const added='media/00000000-0000-4000-8000-000000000003.jpg',g=viewerFixture([{path:a,kind:'image',caption:'First'},{path:added,kind:'image',caption:'Arriving'},{path:b,kind:'image',caption:'Chosen'}]);
 let gtree=g.render();walk(gtree,n=>n.type==='Carousel')[0].props.onIndexChange(1);gtree=g.render({urls:{[a]:'blob:original-a',[added]:'blob:arriving',[b]:'blob:original-b'}});
 assert.equal(walk(gtree,n=>n.props.className==='private-lab-media-caption')[0].props.children,'Chosen','arriving earlier sources do not change the selected photo caption');
}
{
 const media=[{path:a,kind:'image',caption:''},{path:video.path,kind:'video',caption:'Film caption'},{path:model.path,kind:'model',caption:'3D caption'}],f=viewerFixture(media,{[video.path]:'blob:video',[model.path]:'blob:model'});let tree=f.render();
 assert.equal(walk(tree,node=>node.props.className==='private-lab-media-caption')[0].props.children,project.description,'curated global description remains the fallback');
 let closed=0;tree=f.render({onTogglePreview:()=>closed++});const deck=walk(tree,n=>n.props.className==='private-lab-media-deck')[0];assert.equal(deck.props.dragMomentum,false,'one projection spring owns release, never double inertia');
 walk(tree,n=>n.type==='DecodedImage')[0].props.onClick();assert.equal(closed,1);deck.props.onDragStart();walk(tree,n=>n.type==='DecodedImage')[0].props.onClick();assert.equal(closed,1,'swipe never also closes the preview');deck.props.onPointerCancel();
 walk(tree,node=>node.type==='button'&&node.props.children==='next')[0].props.onClick();tree=f.render();const film=walk(tree,node=>node.type==='video')[0];assert.equal(film.props.controls,true);assert.equal(film.props.autoPlay,undefined);assert.equal(film.props.src,'blob:video');
 walk(tree,node=>node.type==='button'&&node.props.children==='next')[0].props.onClick();tree=f.render();assert.equal(walk(tree,node=>node.type==='LazyModel').length,1);assert.equal(walk(f.render({open:false}),node=>node.type==='LazyModel').length,0,'closed detail never retains a Canvas');
}
assert.match(read('src/components/portfolio/PrivateLabModel.tsx'),/setURLModifier/);assert.match(read('src/components/portfolio/PrivateLabModel.tsx'),/request\.startsWith\("blob:"\).*request\.startsWith\("data:"\)/);assert.match(read('src/components/portfolio/PrivateLabModel.tsx'),/texture\.dispose\(\)/);
assert.doesNotMatch(viewerSource,/opacity|fade/);
assert.doesNotMatch(viewerSource,/project\.year/);
const css=read('src/components/portfolio/private-lab-media.css');
assert.match(css,/\.private-lab-media-title, \.private-lab-media-caption\s*\{[^}]*font: inherit/,'title and active caption share font and size');
assert.match(css,/\.private-lab-media-copy\s*\{[^}]*top: 100%[^}]*font-size: var\(--private-preview-font-size/,'unified copy sits below image and shares grid typography');
console.log('PASS: local-only caption/media persistence and permissions, original cover/bytes, sections/order, Blob cleanup, self-contained GLB, real carousel caption index, mixed video/model lazy controls and closing; no network/production writes.');
