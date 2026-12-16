// Offline UI/state regressions. All auth, uploads, storage and saves are mocks.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const defer = () => { let resolve,reject; const promise=new Promise((yes,no)=>{resolve=yes;reject=no;}); return {promise,resolve,reject}; };
const flush = async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
const nodes = (v, type) => Array.isArray(v)?v.flatMap(x=>nodes(x,type)):v?.props?[...(v.type===type?[v]:[]),...nodes(v.props.children,type)]:[];
const text = v=>Array.isArray(v)?v.map(text).join(" "):v?.props?text(v.props.children):typeof v==="string"?v:"";
const mockSections=m=>structuredClone(m.sections??[{id:"portfolio-notebooks",title:"Notebook",kind:"notebook",notebooks:m.notebooks??[{id:"portfolio-default",...m.book}]},{id:"portfolio-projects",title:"Progetti",kind:"grid",projects:m.projects}]);
const mockWithSections=(m,sections)=>{const copy=structuredClone(sections),notebooks=copy.find(section=>section.kind==="notebook")?.notebooks??[],projects=copy.find(section=>section.kind==="grid")?.projects??[],first=notebooks[0]??{title:"Portfolio",format:"a4_long_edge",pages:[]};return {...m,sections:copy,notebooks,projects,book:{title:first.title,format:first.format,pages:[...first.pages]}};};
function fixture(initialManifest) {
  const slots=[],effects=[];let cursor=0,admin=false,confirmed=true;
  const react={
    useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==="function"?initial():initial;return[slots[i],v=>{slots[i]=typeof v==="function"?v(slots[i]):v;}];},
    useRef(initial){const i=cursor++;return slots[i]??={current:initial};},
    useEffect(callback,deps){const i=cursor++,old=effects[i];if(!old||deps.some((v,j)=>v!==old.deps[j]))effects[i]={callback,deps,pending:true,cleanup:old?.cleanup};},
    useLayoutEffect(){},
  };
  const requests=[],saves=[],uploads=[],events=new EventTarget(),api={};
  const manifest=initialManifest??{book:{title:"Notebook privato",format:"square",pages:["media/a.jpg"]},projects:[]};
  const repo={PORTFOLIO_DEMO:true,PORTFOLIO_CHANGE:"portfolio-change",EMPTY_PORTFOLIO:{book:{title:"Portfolio",format:"a4_long_edge",pages:[]},projects:[]},getPortfolioSections:mockSections,withPortfolioSections:mockWithSections,isDemoAdmin:()=>admin,enterDemoAdmin:p=>admin=p==="admin-local",leaveDemoAdmin:()=>{admin=false;},readPortfolio:()=>{const r=defer();requests.push(r);return r.promise;},savePortfolio:async m=>{saves.push(m);},uploadPortfolioImage:async file=>{uploads.push(file);return `media/new-${uploads.length}.jpg`;},changePortfolioPassword:async()=>{},resolvePortfolioMedia(){throw new Error("Manager preview must stay in the lazy preview component");}};
  const source=ts.transpileModule(read("src/components/admin/PrivatePortfolioManager.tsx"),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const jsx=(type,props,key)=>({type,props:props??{},key});
  const additions={"@/lib/privatePortfolioLab":{PRIVATE_LOCAL_DRAFTS:false},"@/contexts/InlineSiteEditingContext":{useInlineSiteEditing:()=>({isAdmin:true})},"@/components/portfolio/PrivateLabMediaEditor":{PrivateLabMediaEditor:"PrivateLabMediaEditor"},"@/components/QuietLoadingIndicator":{default:"QuietLoadingIndicator"}};
  vm.runInNewContext(source,{exports:api,require:id=>additions[id]??(id==="react"?react:id==="react-dom"?{createPortal:v=>v}:id==="react/jsx-runtime"?{jsx,jsxs:jsx}:id==="react-router-dom"?{useNavigate:()=>()=>{}}:id==="@/services/privatePortfolioRepository"?repo:id.endsWith(".css")?{}:(()=>{throw Error(id);})()),window:events,Event,crypto,console,confirm:()=>confirmed});
  const render=()=>{cursor=0;const tree=api.default();for(const e of effects)if(e?.pending){e.cleanup?.();e.pending=false;e.cleanup=e.callback();}return tree;};
  const change=(tree,label,value)=>{const labelNode=nodes(tree,"label").find(n=>text(n).startsWith(label));const input=nodes(labelNode,"input")[0]??nodes(labelNode,"select")[0];assert.ok(input,`field ${label}`);input.props.onChange({target:{value}});};
  return{api,render,change,requests,saves,uploads,manifest,setConfirm:value=>confirmed=value,unmount:()=>effects.forEach(e=>e?.cleanup?.())};
}
const plain=value=>JSON.parse(JSON.stringify(value));
async function openManager(manifest){
  const f=fixture(manifest);let tree=f.render();f.change(tree,"Password admin","admin-local");tree=f.render();nodes(tree,"form")[0].props.onSubmit({preventDefault(){}});f.render();
  f.requests[0].resolve(f.manifest);await flush();return f;
}
const button=(tree,label)=>{const found=nodes(tree,"button").find(node=>text(node)===label||node.props["aria-label"]===label);assert.ok(found,`button ${label}`);return found;};
{
  const f=fixture();let t=f.render();assert.match(text(t),/admin locale/);assert.equal(f.requests.length,0);
  f.change(t,"Password admin","wrong");t=f.render();nodes(t,"form")[0].props.onSubmit({preventDefault(){}});t=f.render();assert.match(text(t),/errata/);assert.equal(f.requests.length,0);
  f.change(t,"Password admin","admin-local");t=f.render();nodes(t,"form")[0].props.onSubmit({preventDefault(){}});t=f.render();assert.equal(f.requests.length,1);assert.equal(nodes(t,"form").length,0,"no editor before the authenticated read completes");
  f.requests[0].reject(Error("Read failed"));await flush();t=f.render();assert.match(text(t),/Read failed/);assert.equal(nodes(t,"input").length,0,"failed reads cannot expose empty editable manifests");assert.equal(f.saves.length,0);
  nodes(t,"button").find(n=>text(n)==="riprova").props.onClick();f.render();assert.equal(f.requests.length,2);
  f.requests[1].resolve(f.manifest);await flush();t=f.render();assert.match(text(t),/Notebook attivo/);f.change(t,"Titolo","Notebook aggiornato");t=f.render();
  nodes(t,"button").find(n=>text(n)==="salva notebook").props.onClick();await flush();assert.equal(f.saves.length,1);assert.equal(f.saves[0].book.title,"Notebook aggiornato");assert.deepEqual(Array.from(f.saves[0].book.pages),["media/a.jpg"]);
  f.unmount();
}
{
  const projects=[{id:"project-untouched",title:"Original project",description:"Keep description",images:["media/project.jpg"]}];
  const first={id:"one",title:"One",format:"square",pages:["media/one.jpg"]},second={id:"two",title:"Two",format:"a4_long_edge",pages:["media/two-a.jpg","media/two-b.jpg"]};
  const manifest={book:{title:first.title,format:first.format,pages:[...first.pages]},notebooks:[first,second],projects};
  const f=await openManager(manifest);let tree=f.render();assert.equal(f.saves.length,0,"read/select never seed or save notebook content");
  f.change(tree,"Notebook","two");tree=f.render();assert.equal(nodes(tree,"select").find(node=>node.props["aria-label"]==="Notebook privato").props.value,"two");
  f.change(tree,"Titolo","Second edited");tree=f.render();f.change(tree,"Formato","a4_short_edge");tree=f.render();
  button(tree,"Sposta pagina 2 prima").props.onClick();tree=f.render();button(tree,"Rimuovi pagina 1").props.onClick();tree=f.render();
  button(tree,"salva notebook").props.onClick();await flush();
  let saved=f.saves.at(-1);assert.deepEqual(plain(saved.notebooks[0]),first);assert.deepEqual(plain(saved.notebooks[1]),{...second,title:"Second edited",format:"a4_short_edge",pages:["media/two-a.jpg"]});assert.deepEqual(plain(saved.projects),projects);assert.deepEqual(plain(saved.book),manifest.book);
  tree=f.render();const append=nodes(nodes(tree,"label").find(node=>text(node).startsWith("Aggiungi pagine")),"input")[0];append.props.onChange({target:{files:[{name:"upload.jpg"}]}});await flush();
  saved=f.saves.at(-1);assert.deepEqual(Array.from(saved.notebooks[1].pages),["media/two-a.jpg","media/new-1.jpg"]);assert.deepEqual(plain(saved.notebooks[0]),first);assert.deepEqual(plain(saved.projects),projects);
  tree=f.render();button(tree,"+ aggiungi notebook").props.onClick();tree=f.render();f.change(tree,"Titolo","Third private");tree=f.render();button(tree,"salva notebook").props.onClick();await flush();
  saved=f.saves.at(-1);assert.equal(saved.notebooks.length,3);const thirdId=saved.notebooks[2].id;assert.notEqual(thirdId,"one");assert.notEqual(thirdId,"two");assert.equal(saved.notebooks[2].title,"Third private");
  for(let i=0;i<2;i++){tree=f.render();button(tree,"Sposta notebook prima").props.onClick();}
  tree=f.render();button(tree,"salva notebook").props.onClick();await flush();saved=f.saves.at(-1);assert.equal(saved.notebooks[0].id,thirdId);assert.equal(saved.book.title,"Third private","reordering mirrors the new first notebook into legacy alias");
  tree=f.render();button(tree,"elimina notebook").props.onClick();tree=f.render();button(tree,"salva notebook").props.onClick();await flush();saved=f.saves.at(-1);assert.equal(saved.notebooks.length,2);assert.equal(saved.book.title,"One");
  for(let i=0;i<2;i++){tree=f.render();button(tree,"elimina notebook").props.onClick();}
  tree=f.render();button(tree,"salva notebook").props.onClick();await flush();saved=f.saves.at(-1);assert.deepEqual(plain(saved.notebooks),[]);assert.deepEqual(plain(saved.book),{title:"Portfolio",format:"a4_long_edge",pages:[]});assert.deepEqual(plain(saved.projects),projects,"deleting all notebooks does not delete projects or archived images");
  assert.deepEqual(manifest.notebooks,[first,second],"manager drafts never mutate the original manifest/read result");f.unmount();
}
{
  const notebooks=Array.from({length:50},(_,i)=>({id:`n${i}`,title:`Notebook ${i}`,format:"square",pages:[]}));
  const f=await openManager({book:{title:"Notebook 0",format:"square",pages:[]},notebooks,projects:[]});let tree=f.render();
  assert.equal(button(tree,"+ aggiungi notebook").props.disabled,true,"manager enforces 50-notebook cap before an action");
  const replace=nodes(nodes(tree,"label").find(node=>text(node).startsWith("Sostituisci tutte")),"input")[0];replace.props.onChange({target:{files:Array.from({length:301},()=>({name:"too-many.jpg"}))}});await flush();tree=f.render();
  assert.match(text(tree),/300 pagine/);assert.equal(f.uploads.length,0,"oversized page batch is rejected before upload");assert.equal(f.saves.length,0);f.unmount();
}
{
  const originalSections=[
    {id:"notebooks-a",title:"Original notebooks",kind:"notebook",notebooks:[{id:"book-a",title:"Book A",format:"square",pages:["media/a.jpg"]}]},
    {id:"grid-a",title:"Projects",kind:"grid",projects:[{id:"project-a",title:"Project A",description:"untouched",images:["media/p.jpg"],year:2024}]},
    {id:"jewelry",title:"Jewelry",kind:"grid",projects:[{id:"jewel-a",title:"Ring",description:"gold",images:["media/r.jpg"],year:2025},{id:"jewel-b",title:"Chain",description:"silver",images:["media/c.jpg"],year:2026}]},
    {id:"notebooks-b",title:"Second notebooks",kind:"notebook",notebooks:[{id:"book-b",title:"Book B",format:"a4_long_edge",pages:["media/b.jpg"]}]},
  ];
  const manifest=mockWithSections({book:{title:"Old alias",format:"square",pages:[]},projects:[]},originalSections),f=await openManager(manifest);let tree=f.render();
  assert.equal(f.saves.length,0,"canonical sections read does not autosave or convert legacy content");
  f.change(tree,"Sezione","notebooks-b");tree=f.render();f.change(tree,"Titolo","Edited B");tree=f.render();button(tree,"salva notebook").props.onClick();await flush();
  let saved=f.saves.at(-1);assert.deepEqual(plain(saved.sections.slice(0,3)),originalSections.slice(0,3),"editing second notebook section preserves every other section");assert.equal(saved.sections[3].notebooks[0].title,"Edited B");assert.equal(saved.book.title,"Book A");
  tree=f.render();f.change(tree,"Sezione","jewelry");tree=f.render();button(tree,"Modifica progetto Ring").props.onClick();tree=f.render();
  const editor=nodes(tree,f.api.PortfolioProjectEditor)[0];assert.ok(editor);await editor.props.onSave({...editor.props.project,title:"Edited ring",year:2027});tree=f.render();
  saved=f.saves.at(-1);assert.deepEqual(plain(saved.sections[1]),originalSections[1]);assert.equal(saved.sections[2].projects[0].title,"Edited ring");assert.equal(saved.sections[2].projects[0].year,2027);assert.deepEqual(plain(saved.projects),originalSections[1].projects,"editing Jewelry does not overwrite first grid alias");
  button(tree,"Sposta progetto Chain prima").props.onClick();await flush();tree=f.render();button(tree,"Elimina progetto Chain").props.onClick();await flush();saved=f.saves.at(-1);assert.equal(saved.sections[2].projects.length,1);assert.deepEqual(plain(saved.sections[1]),originalSections[1]);
  tree=f.render();f.change(tree,"Tipo nuova sezione","grid");tree=f.render();button(tree,"+ aggiungi sezione").props.onClick();tree=f.render();f.change(tree,"Nome sezione","New gallery");tree=f.render();button(tree,"+ aggiungi progetto").props.onClick();tree=f.render();
  const newEditor=nodes(tree,f.api.PortfolioProjectEditor)[0];await newEditor.props.onSave({...newEditor.props.project,title:"New item",description:"new",images:["media/new.jpg"],year:0});tree=f.render();saved=f.saves.at(-1);const added=saved.sections.at(-1);assert.equal(added.kind,"grid");assert.equal(added.projects[0].year,0);assert.equal(added.title,"New gallery");
  f.setConfirm(false);button(tree,"elimina sezione").props.onClick();tree=f.render();button(tree,"salva sezioni").props.onClick();await flush();assert.equal(f.saves.at(-1).sections.length,5,"declining confirmation leaves a populated section intact");f.setConfirm(true);
  for(let i=0;i<4;i++){tree=f.render();button(tree,"Sposta sezione prima").props.onClick();}
  tree=f.render();button(tree,"salva sezioni").props.onClick();await flush();saved=f.saves.at(-1);assert.equal(saved.sections[0].id,added.id);assert.equal(saved.projects[0].title,"New item","first matching grid alias follows an explicit reorder");
  tree=f.render();button(tree,"elimina sezione").props.onClick();tree=f.render();button(tree,"salva sezioni").props.onClick();await flush();saved=f.saves.at(-1);assert.equal(saved.sections.length,4);assert.deepEqual(plain(saved.projects),originalSections[1].projects);assert.equal(f.uploads.length,0,"section metadata operations never delete or re-upload assets");
  assert.deepEqual(manifest.sections,originalSections,"draft section operations never mutate the original backend manifest");f.unmount();
}
{
  const sections=Array.from({length:50},(_,i)=>({id:`s${i}`,title:`Grid ${i}`,kind:"grid",projects:Array.from({length:i===0?300:0},(_,j)=>({id:`p${j}`,title:`P${j}`,description:"",images:["media/p.jpg"]}))}));
  const f=await openManager(mockWithSections({},sections)),tree=f.render();assert.equal(button(tree,"+ aggiungi sezione").props.disabled,true);assert.equal(button(tree,"+ aggiungi progetto").props.disabled,true,"per-grid project cap is independent of other sections");assert.equal(f.saves.length,0);f.unmount();
}
{
  const home=read("src/pages/PortfolioHome.tsx"),app=read("src/App.tsx");
  assert.match(home,/usePortfolioHold\(showPassword, !editing && !unlocked && !passwordBlocking\)/);
  assert.match(home,/unlocked && !editing/);assert.match(home,/layout="position"/);assert.match(home,/data-menu-entry="portfolio"/);
  assert.match(home,/useLayoutEffect\(\(\) => \{\s*const menuNode = menu.current, adminNode = adminSurface.current;\s*if \(menuNode\) menuNode.inert = passwordBlocking/);
  assert.match(home,/return \(\) => \{ if \(menuNode\) menuNode.inert = false; if \(adminNode\) adminNode.inert = false; \}/);
  assert.match(app,/PORTFOLIO_DEMO && new URLSearchParams/);assert.match(app,/path="\/portfolio" element=\{<PrivatePortfolio/);
  const launch=read("scripts/preview-private-portfolio.mjs");
  for(const key of ["VITE_PRIVATE_PORTFOLIO_REMOTE: \"false\"","VITE_PRIVATE_PORTFOLIO_DEMO: \"true\"","127.0.0.1","--strictPort"])assert.ok(launch.includes(key));
  assert.doesNotMatch(launch,/writeFile|git push|gh-pages|\.rpc\(/);
}
{
  const source=read("src/App.tsx");
  assert.doesNotMatch(source,/previousPath\.current[\s\S]{0,500}lockPortfolio\(/,"same-document navigation retains the unlocked in-memory session");
  assert.match(source,/addEventListener\("pagehide", forget\)/);assert.match(source,/removeEventListener\("pagehide", forget\)/);
}

// Actual lazy admin thumbnail helper: only selected references, cancellation
// and Blob release. This never invokes the repository or a storage API.
function previewFixture(){
  const source=read("src/components/admin/PrivatePortfolioManager.tsx"),ast=ts.createSourceFile("PrivatePortfolioManager.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),helper=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==="PortfolioAdminPreviews");assert.ok(helper);
  let cursor=0;const slots=[],effects=[],requests=[],releases=[],api={};
  const jsx=(type,props)=>({type,props});
  vm.runInNewContext(ts.transpileModule(helper.getText(ast)+"\nexports.preview=PortfolioAdminPreviews;",{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
    exports:api,AbortController,QuietLoadingIndicator:"QuietLoadingIndicator",
    useState(initial){const index=cursor++;if(!(index in slots))slots[index]=initial;return[slots[index],value=>slots[index]=value];},
    useEffect(callback,deps){const index=cursor++,old=effects[index];if(!old||deps.some((value,j)=>value!==old.deps[j]))effects[index]={deps,callback,pending:true,cleanup:old?.cleanup};},
    resolvePortfolioMedia(paths,admin,signal){assert.equal(admin,true,"preview must use verified admin Storage branch");const result=defer();requests.push({paths:[...paths],signal,result});return result.promise;},
    require:name=>{assert.equal(name,"react/jsx-runtime");return{jsx,jsxs:jsx};},
  });
  return{requests,releases,render(paths){cursor=0;const tree=api.preview({paths});for(const effect of effects)if(effect?.pending){effect.cleanup?.();effect.pending=false;effect.cleanup=effect.callback();}return tree;},finish(index){const request=requests[index];request.result.resolve({urls:Object.fromEntries(request.paths.map(path=>[path,"blob:"+path])),release:()=>releases.push(index)});},unmount(){effects.forEach(effect=>effect?.cleanup?.());}};
}
{
  const f=previewFixture(),paths=Array.from({length:20},(_,i)=>"media/"+i+".jpg");f.render([...paths,paths[0]]);assert.equal(f.requests.length,1);assert.equal(f.requests[0].paths.length,12,"previews deduplicate and cap selected covers instead of loading the private catalogue");
  f.render([...paths]);assert.equal(f.requests.length,1,"equivalent references reuse the selected thumbnail request");
  f.render(["media/next.jpg"]);assert.equal(f.requests[0].signal.aborted,true);f.finish(0);await flush();assert.deepEqual(f.releases,[0],"late old-section results release their Blob URLs immediately");
  f.finish(1);await flush();let tree=f.render(["media/next.jpg"]);assert.equal(nodes(tree,"img")[0].props.src,"blob:media/next.jpg");assert.equal(nodes(tree,"img")[0].props.loading,"lazy");
  f.unmount();assert.equal(f.requests[1].signal.aborted,true);assert.deepEqual(f.releases,[0,1],"unmount releases selected privileged thumbnail URLs");
}
{
  const f=previewFixture();f.render(["media/late.jpg"]);f.unmount();f.finish(0);await flush();assert.deepEqual(f.releases,[0]);
  const source=read("src/components/admin/PrivatePortfolioManager.tsx");assert.doesNotMatch(source,/getPublicUrl|createSignedUrl|\.remove\(/,"manager metadata/preview operations never publicize or delete private assets");
}

// Exercise the actual internal modal helper separately: its portal must block
// background forms while project editing/uploading, without touching auth/data.
function modalFixture(initialInert=false) {
  const source=read("src/components/admin/PrivatePortfolioManager.tsx");
  const ast=ts.createSourceFile("PrivatePortfolioManager.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const helper=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==="ProjectModal");
  assert.ok(helper,"project editing must retain a real modal boundary");
  let busy=false,closed=0,cursor=0,cleanup,focused=null;
  const refs=[],listeners=new Map(),root={inert:initialInert},body={kind:"body"},portals=[];
  const document={body,activeElement:null,getElementById:id=>id==="root"?root:null};
  const field=name=>({name,disabled:false,isConnected:true,focus(){focused=this;document.activeElement=this;}});
  const first=field("title"),last=field("save"),previous=field("background edit button");
  previous.closest=()=>root.inert?{}:null;document.activeElement=previous;
  const panel={focus(){focused=this;document.activeElement=this;},querySelector:selector=>selector==='[aria-busy="true"]'&&busy?{}:null,querySelectorAll:()=>[first,last].filter(input=>!input.disabled)};
  const api={},jsx=(type,props)=>({type,props});
  vm.runInNewContext(ts.transpileModule(`${helper.getText(ast)}\nexports.ProjectModal=ProjectModal;`,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
    exports:api,document,
    window:{addEventListener:(name,callback)=>listeners.set(name,callback),removeEventListener:(name,callback)=>{if(listeners.get(name)===callback)listeners.delete(name);}},
    useRef(initial){const i=cursor++;return refs[i]??={current:initial};},
    useLayoutEffect(callback){if(!cleanup)cleanup=()=>callback();},
    createPortal:(tree,host)=>{portals.push(host);return tree;},
    require:name=>{assert.equal(name,"react/jsx-runtime");return {jsx,jsxs:jsx};},
  });
  let tree;
  const render=()=>{cursor=0;tree=api.ProjectModal({children:{type:"mock editor",props:{}},onClose:()=>closed++});tree.props.children.props.ref.current=panel;return tree;};
  render();cleanup=cleanup();
  const key=(name,shiftKey=false)=>{const event={key:name,shiftKey,prevented:false,preventDefault(){this.prevented=true;}};listeners.get("keydown")?.(event);return event;};
  return {root,body,portals,first,last,previous,panel,document,key,render,
    backdrop(){tree.props.onClick({target:tree,currentTarget:tree});},
    childClick(){tree.props.onClick({target:panel,currentTarget:tree});},
    setBusy(value){busy=value;first.disabled=value;last.disabled=value;},
    cleanup:()=>cleanup(),get closed(){return closed;},get focused(){return focused;},get listeners(){return listeners.size;},
  };
}
{
  const f=modalFixture();
  assert.equal(f.portals[0],f.body,"modal portal escapes the inert application root");
  assert.equal(f.root.inert,true);assert.equal(f.focused,f.first,"entry focuses the first editor field");
  f.document.activeElement=f.last;assert.equal(f.key("Tab").prevented,true);assert.equal(f.focused,f.first,"Tab wraps to the first field");
  f.key("Tab",true);assert.equal(f.focused,f.last,"Shift+Tab wraps to the last field");
  f.setBusy(true);assert.equal(f.key("Escape").prevented,true);f.backdrop();assert.equal(f.closed,0,"Escape/backdrop cannot close a saving or uploading editor");
  f.key("Tab");assert.equal(f.focused,f.panel,"an editor with all fields disabled still traps focus");
  f.setBusy(false);f.key("Tab",true);assert.equal(f.focused,f.last,"Shift+Tab from the fallback panel reaches the last available field");
  f.childClick();assert.equal(f.closed,0,"clicking inside the editor never dismisses it");
  f.key("Escape");assert.equal(f.closed,1);f.backdrop();assert.equal(f.closed,2);
  f.cleanup();assert.equal(f.root.inert,false);assert.equal(f.focused,f.previous,"cleanup restores the initiating control after removing inert");assert.equal(f.listeners,0);
}
{
  const f=modalFixture(true);f.previous.isConnected=false;f.cleanup();
  assert.equal(f.root.inert,true,"cleanup preserves an application root already inert before this modal");
  assert.notEqual(f.focused,f.previous,"removed or still-inert background targets never regain focus");assert.equal(f.listeners,0);
}
console.log("PASS: fail-closed admin; configurable section kinds/add/select/title/order/confirm-delete/scoped notebook+grid/year/limits with aliases/other content preserved; lazy admin12-cover previews/abort/Blob cleanup; session/modal/launcher safety (no network or DB writes).");
