import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { EMPTY_PORTFOLIO, PORTFOLIO_CHANGE, PORTFOLIO_DEMO, enterDemoAdmin, isDemoAdmin, leaveDemoAdmin, readPortfolio, savePortfolio, uploadPortfolioImage, changePortfolioPassword, getPortfolioSections, withPortfolioSections, resolvePortfolioMedia, type PortfolioManifest, type PortfolioNotebook, type PortfolioProject, type PortfolioSection } from '@/services/privatePortfolioRepository';
import type { BookPageFormat } from '@/types/books';
import { PRIVATE_LOCAL_DRAFTS } from '@/lib/privatePortfolioLab';
import { useInlineSiteEditing } from '@/contexts/InlineSiteEditingContext';
import { PrivateLabMediaEditor } from '@/components/portfolio/PrivateLabMediaEditor';
import QuietLoadingIndicator from '@/components/QuietLoadingIndicator';
import '@/styles/private-portfolio.css';
const fileList = (files:FileList|null)=>Array.from(files??[]);
async function upload(files:File[]) { const paths:string[]=[]; for(const file of files)paths.push(await uploadPortfolioImage(file));return paths; }
function updateSection(manifest:PortfolioManifest,id:string,update:(section:PortfolioSection)=>PortfolioSection):PortfolioManifest {
  return withPortfolioSections(manifest,getPortfolioSections(manifest).map(section=>section.id===id?update(section):section));
}
function PortfolioAdminPreviews({paths}:{paths:string[]}) {
  const [urls,setUrls]=useState<Record<string,string>>({}),[error,setError]=useState('');
  const signature=JSON.stringify([...new Set(paths.filter(Boolean))].slice(0,12));
  useEffect(()=>{
    const selected=JSON.parse(signature) as string[],controller=new AbortController();let live=true,release:(()=>void)|undefined;
    setUrls({});setError('');
    if(selected.length)void resolvePortfolioMedia(selected,true,controller.signal).then(assets=>{
      if(!live||controller.signal.aborted){assets.release();return;}release=assets.release;setUrls(assets.urls);
    }).catch(failure=>{if(live&&!controller.signal.aborted)setError(failure instanceof Error?failure.message:String(failure));});
    return()=>{live=false;controller.abort();release?.();};
  },[signature]);
  const selected=JSON.parse(signature) as string[];
  return <div className="private-admin-preview"><p className="private-note">Anteprima privata · fino a 12 immagini della sezione selezionata</p><div className="private-admin-preview-grid">{selected.map((path,index)=><div key={path}>{urls[path]?<img src={urls[path]} alt={'Anteprima '+(index+1)} loading="lazy"/>:<QuietLoadingIndicator label="Anteprima privata"/>}</div>)}</div>{error&&<p role="alert">{error}</p>}</div>;
}
export function ProjectModal({children,onClose,label='Modifica progetto'}:{children:ReactNode;onClose:()=>void;label?:string}) {
  const panel=useRef<HTMLDivElement>(null),latest=useRef(onClose);latest.current=onClose;
  const close=()=>{if(!panel.current?.querySelector('[aria-busy="true"]'))latest.current();};
  useLayoutEffect(()=>{
    const root=document.getElementById('root'),previous=document.activeElement as HTMLElement|null,wasInert=root?.inert??false;
    if(root)root.inert=true;
    const fields=()=>[...(panel.current?.querySelectorAll<HTMLElement>('input:not(:disabled),textarea:not(:disabled),select:not(:disabled),button:not(:disabled)')??[])];
    (fields()[0]??panel.current)?.focus();
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();if(!panel.current?.querySelector('[aria-busy="true"]'))latest.current();}if(event.key==='Tab'){event.preventDefault();const list=fields(),i=list.indexOf(document.activeElement as HTMLElement);(list.length?list[i<0?(event.shiftKey?list.length-1:0):(i+(event.shiftKey?-1:1)+list.length)%list.length]:panel.current)?.focus();}};
    window.addEventListener('keydown',key,true);
    return()=>{window.removeEventListener('keydown',key,true);if(root)root.inert=wasInert;if(previous?.isConnected&&!previous.closest('[inert]'))previous.focus({preventScroll:true});};
  },[]);
  return createPortal(<div className="private-edit-overlay" onClick={event=>{if(event.target===event.currentTarget)close();}}><div ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>{children}</div></div>,document.body);
}
export function PortfolioProjectEditor({project,sectionId,onSave,onCancel}:{project:PortfolioProject;sectionId?:string;onSave:(project:PortfolioProject)=>Promise<void>;onCancel:()=>void}) {
  const {isAdmin}=useInlineSiteEditing();
  const [draft,setDraft]=useState(project),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const run=async(action:()=>Promise<void>)=>{setBusy(true);setError('');try{await action();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
  return <form className="private-editor" aria-busy={busy} onSubmit={e=>{e.preventDefault();void run(()=>onSave(draft));}}>
    <label>Titolo<input value={draft.title} required disabled={busy} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
    <label>Descrizione<textarea rows={3} value={draft.description} disabled={busy} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
    <label>Anno (facoltativo)<input type="number" min="0" max="9999" step="1" value={draft.year??''} disabled={busy} onChange={e=>setDraft({...draft,year:e.target.value===''?undefined:Number(e.target.value)})}/></label>
    <PortfolioAdminPreviews paths={draft.images}/>
    <label>Aggiungi immagini<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const files=fileList(e.target.files);void run(async()=>{const paths=await upload(files);setDraft(d=>({...d,images:[...d.images,...paths]}));});}}/></label>
    {draft.images.map((path,i)=><div className="private-editor-row" key={`${path}:${i}`}><span>Immagine {i+1}{i===0?' · cover':''}</span><button type="button" disabled={i===0||busy} onClick={()=>setDraft(d=>{const images=[...d.images];[images[i-1],images[i]]=[images[i],images[i-1]];return {...d,images};})}>↑</button><button type="button" disabled={i===draft.images.length-1||busy} onClick={()=>setDraft(d=>{const images=[...d.images];[images[i+1],images[i]]=[images[i],images[i+1]];return {...d,images};})}>↓</button><button type="button" disabled={busy} onClick={()=>setDraft(d=>({...d,images:d.images.filter((_,j)=>j!==i)}))}>×</button></div>)}
    {PRIVATE_LOCAL_DRAFTS&&sectionId&&<PrivateLabMediaEditor project={project} sectionId={sectionId} isAdmin={isAdmin}/>}
    {error&&<p role="alert">{error}</p>}<div className="private-editor-row"><button type="button" disabled={busy} onClick={onCancel}>annulla</button><button type="submit" disabled={busy||!draft.images.length||!draft.title.trim()}>{busy?<QuietLoadingIndicator label="Salvataggio progetto"/>:'salva'}</button></div>
  </form>;
}
export default function PrivatePortfolioManager(){
  const navigate=useNavigate();
  const [allowed,setAllowed]=useState(()=>!PORTFOLIO_DEMO||isDemoAdmin());
  const [m,setM]=useState<PortfolioManifest>(EMPTY_PORTFOLIO),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(''),[pass,setPass]=useState('');
  const [project,setProject]=useState<{sectionId:string;value:PortfolioProject}|null>(null);
  const [loaded,setLoaded]=useState(false),[reload,setReload]=useState(0),[selectedSection,setSelectedSection]=useState('portfolio-notebooks');
  const [selectedNotebook,setSelectedNotebook]=useState('portfolio-default'),[newKind,setNewKind]=useState<'notebook'|'grid'>('notebook');
  const mounted=useRef(true),pending=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{if(!PORTFOLIO_DEMO)return;const update=()=>setAllowed(isDemoAdmin());window.addEventListener(PORTFOLIO_CHANGE,update);return()=>window.removeEventListener(PORTFOLIO_CHANGE,update);},[]);
  useEffect(()=>{
    if(!allowed){setLoaded(false);return;}let live=true;setLoading(true);setLoaded(false);setFeedback('');
    readPortfolio(true).then(value=>{if(live){setM(value);setSelectedSection(current=>getPortfolioSections(value).some(section=>section.id===current)?current:getPortfolioSections(value)[0]?.id??'');setLoaded(true);}})
      .catch(error=>{if(live)setFeedback(error instanceof Error?error.message:String(error));}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[allowed,reload]);
  const run=async(action:()=>Promise<void>)=>{if(pending.current)return;pending.current=true;setBusy(true);setFeedback('');try{await action();if(mounted.current)setFeedback('Salvato');}catch(error){if(mounted.current)setFeedback(error instanceof Error?error.message:String(error));}finally{pending.current=false;if(mounted.current)setBusy(false);}};
  const persist=async(next:PortfolioManifest)=>{if(!loaded)throw new Error('Carica il Portfolio prima di modificarlo.');await savePortfolio(next);if(mounted.current)setM(next);};
  const sections=getPortfolioSections(m),section=sections.find(value=>value.id===selectedSection)??sections[0],sectionIndex=section?sections.findIndex(value=>value.id===section.id):-1;
  const notebooks=section?.kind==='notebook'?section.notebooks:[],projects=section?.kind==='grid'?section.projects:[];
  const notebook=notebooks.find(book=>book.id===selectedNotebook)??notebooks[0],notebookIndex=notebook?notebooks.findIndex(book=>book.id===notebook.id):-1;
  const booksFor=(value:PortfolioManifest)=>{const target=getPortfolioSections(value).find(item=>item.id===section?.id);return target?.kind==='notebook'?target.notebooks:[];};
  const withNotebooks=(value:PortfolioManifest,books:PortfolioNotebook[])=>updateSection(value,section!.id,target=>target.kind==='notebook'?{...target,notebooks:books}:target);
  const updateNotebook=(value:PortfolioManifest,id:string,update:(book:PortfolioNotebook)=>PortfolioNotebook)=>withNotebooks(value,booksFor(value).map(book=>book.id===id?update(book):book));
  const selectSection=(id:string)=>{setSelectedSection(id);setSelectedNotebook('');setProject(null);};
  const reorderSection=(delta:number)=>setM(value=>{const list=getPortfolioSections(value),index=list.findIndex(item=>item.id===section?.id),next=index+delta;if(index<0||next<0||next>=list.length)return value;[list[index],list[next]]=[list[next],list[index]];return withPortfolioSections(value,list);});
  if(!allowed)return <main className="private-demo-admin"><form className="private-editor" onSubmit={event=>{event.preventDefault();if(enterDemoAdmin(pass)){setAllowed(true);setPass('');setFeedback('');}else setFeedback('Password admin locale errata');}}><h1>Portfolio · admin locale</h1><label>Password admin<input type="password" value={pass} onChange={event=>setPass(event.target.value)}/></label><button type="submit">accedi</button><button type="button" onClick={()=>navigate('/')}>Studierzimmer</button>{feedback&&<p role="alert">{feedback}</p>}</form></main>;
  if(loading||!loaded)return <main className="private-admin"><h1>Portfolio Manager</h1>{loading?<QuietLoadingIndicator label="Portfolio"/>:<><p role="alert">{feedback||'Portfolio non disponibile. Nessun dato è stato modificato.'}</p><button type="button" onClick={()=>setReload(value=>value+1)}>riprova</button></>}<button type="button" onClick={()=>navigate('/')}>Studierzimmer</button></main>;
  return <main className={PORTFOLIO_DEMO?'private-demo-admin':'private-admin'}>
    <header className="private-editor-row"><h1>Portfolio Manager</h1>{PORTFOLIO_DEMO&&<><button onClick={()=>navigate('/')}>Studierzimmer</button><button onClick={()=>{leaveDemoAdmin();setAllowed(false);}}>log out</button></>}</header>
    {PORTFOLIO_DEMO&&<p className="private-note">Bozza locale · nessuna scrittura su Supabase</p>}
    <form className="private-editor" onSubmit={event=>{event.preventDefault();void run(async()=>{await changePortfolioPassword(pass);setPass('');});}}><h2>Password ospiti</h2><label>Nuova password (12–72 byte)<input type="password" autoComplete="new-password" value={pass} required disabled={busy} onChange={event=>setPass(event.target.value)}/></label><button disabled={busy} type="submit">modifica password e revoca sessioni</button></form>
    <section className="private-editor private-admin-section-manager"><h2>Sezioni del Portfolio · {sections.length}</h2>
      <label>Sezione<select aria-label="Sezione privata" value={section?.id??''} disabled={busy||!sections.length} onChange={event=>selectSection(event.target.value)}>{!sections.length&&<option value="">Nessuna sezione</option>}{sections.map(item=><option key={item.id} value={item.id}>{item.title+' · '+(item.kind==='notebook'?'notebook':'griglia')}</option>)}</select></label>
      <ol className="private-admin-sections">{sections.map(item=><li key={item.id}><button type="button" disabled={busy} aria-pressed={section?.id===item.id} onClick={()=>selectSection(item.id)}>{item.title}<small>{item.kind==='notebook'?item.notebooks.length+' notebook':item.projects.length+' progetti'}</small></button></li>)}</ol>
      <div className="private-editor-row"><label>Tipo nuova sezione<select value={newKind} disabled={busy} onChange={event=>setNewKind(event.target.value as 'notebook'|'grid')}><option value="notebook">Notebook</option><option value="grid">Griglia di progetti</option></select></label><button type="button" disabled={busy||sections.length>=50} onClick={()=>{const added:PortfolioSection=newKind==='notebook'?{id:crypto.randomUUID(),title:'Nuova sezione notebook',kind:'notebook',notebooks:[]}:{id:crypto.randomUUID(),title:'Nuova griglia',kind:'grid',projects:[]};setM(value=>withPortfolioSections(value,[...getPortfolioSections(value),added]));selectSection(added.id);}}>+ aggiungi sezione</button></div>
      {section&&<><label>Nome sezione<input value={section.title} maxLength={200} disabled={busy} onChange={event=>setM(value=>updateSection(value,section.id,target=>({...target,title:event.target.value})))}/></label>
      <div className="private-editor-row"><span>Tipo: {section.kind==='notebook'?'notebook':'griglia'}</span><button type="button" aria-label="Sposta sezione prima" disabled={busy||sectionIndex===0} onClick={()=>reorderSection(-1)}>↑</button><button type="button" aria-label="Sposta sezione dopo" disabled={busy||sectionIndex===sections.length-1} onClick={()=>reorderSection(1)}>↓</button><button type="button" disabled={busy} onClick={()=>{if(confirm('Eliminare la sezione «'+section.title+'» e i suoi riferimenti? Nessun file archiviato sarà cancellato.')){const list=sections.filter(item=>item.id!==section.id);setM(value=>withPortfolioSections(value,list));selectSection(list[Math.min(sectionIndex,list.length-1)]?.id??'');}}}>elimina sezione</button></div>
      <PortfolioAdminPreviews key={section.id} paths={section.kind==='notebook'?section.notebooks.map(book=>book.pages[0]).filter(Boolean):section.projects.map(item=>item.images[0]).filter(Boolean)}/></>}
      <p className="private-note">Fino a 50 sezioni. Per usare un altro tipo crea una nuova sezione: i contenuti esistenti non vengono convertiti o eliminati. Conferma titoli e ordine con «salva sezioni».</p>
      <button type="button" disabled={busy} onClick={()=>void run(()=>persist(m))}>salva sezioni</button>
    </section>
    {section?.kind==='notebook'&&<section className="private-editor"><h2>Notebook privati · {notebooks.length}</h2>
      <label>Notebook<select aria-label="Notebook privato" value={notebook?.id??''} disabled={busy||!notebooks.length} onChange={event=>setSelectedNotebook(event.target.value)}>{!notebooks.length&&<option value="">Nessun notebook</option>}{notebooks.map(book=><option key={book.id} value={book.id}>{book.title}</option>)}</select></label>
      <div className="private-editor-row"><button type="button" disabled={busy||notebooks.length>=50} onClick={()=>{const added:PortfolioNotebook={id:crypto.randomUUID(),title:'Nuovo notebook',format:'a4_long_edge',pages:[]};setM(value=>withNotebooks(value,[...booksFor(value),added]));setSelectedNotebook(added.id);}}>+ aggiungi notebook</button>
      {notebook&&<><button type="button" aria-label="Sposta notebook prima" disabled={busy||notebookIndex===0} onClick={()=>setM(value=>{const list=booksFor(value),index=list.findIndex(book=>book.id===notebook.id);if(index<=0)return value;[list[index-1],list[index]]=[list[index],list[index-1]];return withNotebooks(value,list);})}>↑</button><button type="button" aria-label="Sposta notebook dopo" disabled={busy||notebookIndex===notebooks.length-1} onClick={()=>setM(value=>{const list=booksFor(value),index=list.findIndex(book=>book.id===notebook.id);if(index<0||index>=list.length-1)return value;[list[index+1],list[index]]=[list[index],list[index+1]];return withNotebooks(value,list);})}>↓</button><button type="button" disabled={busy} onClick={()=>{if(confirm('Eliminare il notebook «'+notebook.title+'» dal Portfolio? Le immagini archiviate non saranno cancellate.')){const list=notebooks.filter(book=>book.id!==notebook.id);setM(value=>withNotebooks(value,list));setSelectedNotebook(list[Math.min(notebookIndex,list.length-1)]?.id??'');}}}>elimina notebook</button></>}
      </div>
      <p className="private-note">Fino a 50 notebook · 300 pagine ciascuno. I notebook e il loro ordine si confermano con «salva notebook».</p>
      {notebook&&<><h3>Notebook attivo</h3><label>Titolo<input value={notebook.title} disabled={busy} onChange={event=>setM(value=>updateNotebook(value,notebook.id,book=>({...book,title:event.target.value})))}/></label><label>Formato<select value={notebook.format} disabled={busy} onChange={event=>setM(value=>updateNotebook(value,notebook.id,book=>({...book,format:event.target.value as BookPageFormat})))}><option value="a4_long_edge">A4 verticale</option><option value="a4_short_edge">A4 orizzontale</option><option value="square">Quadrato</option></select></label>
      <label>Sostituisci tutte le pagine (ordine selezionato)<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{const files=fileList(event.target.files);if(files.length)void run(async()=>{if(files.length>300)throw new Error('Massimo 300 pagine per notebook.');const paths=await upload(files);await persist(updateNotebook(m,notebook.id,book=>({...book,pages:paths})));});}}/></label><label>Aggiungi pagine<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>{const files=fileList(event.target.files);if(files.length)void run(async()=>{if(notebook.pages.length+files.length>300)throw new Error('Massimo 300 pagine per notebook.');const paths=await upload(files);await persist(updateNotebook(m,notebook.id,book=>({...book,pages:[...book.pages,...paths]})));});}}/></label>
      <details><summary>{notebook.pages.length} pagine · riordina</summary>{notebook.pages.map((path,index)=><div key={path+':'+index} className="private-editor-row"><span>Pagina {index+1}</span><button type="button" aria-label={'Sposta pagina '+(index+1)+' prima'} disabled={index===0||busy} onClick={()=>setM(value=>updateNotebook(value,notebook.id,book=>{const pages=[...book.pages];[pages[index-1],pages[index]]=[pages[index],pages[index-1]];return {...book,pages};}))}>↑</button><button type="button" aria-label={'Sposta pagina '+(index+1)+' dopo'} disabled={index===notebook.pages.length-1||busy} onClick={()=>setM(value=>updateNotebook(value,notebook.id,book=>{const pages=[...book.pages];[pages[index+1],pages[index]]=[pages[index],pages[index+1]];return {...book,pages};}))}>↓</button><button type="button" aria-label={'Rimuovi pagina '+(index+1)} disabled={busy} onClick={()=>setM(value=>updateNotebook(value,notebook.id,book=>({...book,pages:book.pages.filter((_,page)=>page!==index)})))}>×</button></div>)}</details></>}
      <button type="button" disabled={busy} onClick={()=>void run(()=>persist(m))}>salva notebook</button>
    </section>}
    {section?.kind==='grid'&&<section className="private-editor"><h2>{section.title} · progetti</h2><button type="button" disabled={busy||projects.length>=300} onClick={()=>setProject({sectionId:section.id,value:{id:crypto.randomUUID(),title:'',description:'',images:[]}})}>+ aggiungi progetto</button>
      {projects.map((item,index)=><div className="private-editor-row" key={item.id}><span>{item.title+' · '+item.images.length+(item.year===undefined?'':' · '+item.year)}</span><button type="button" aria-label={'Sposta progetto '+item.title+' prima'} disabled={busy||index===0} onClick={()=>void run(async()=>{const list=[...projects];[list[index-1],list[index]]=[list[index],list[index-1]];await persist(updateSection(m,section.id,target=>target.kind==='grid'?{...target,projects:list}:target));})}>↑</button><button type="button" aria-label={'Sposta progetto '+item.title+' dopo'} disabled={busy||index===projects.length-1} onClick={()=>void run(async()=>{const list=[...projects];[list[index+1],list[index]]=[list[index],list[index+1]];await persist(updateSection(m,section.id,target=>target.kind==='grid'?{...target,projects:list}:target));})}>↓</button><button type="button" aria-label={'Modifica progetto '+item.title} disabled={busy} onClick={()=>setProject({sectionId:section.id,value:item})}>modifica</button><button type="button" aria-label={'Elimina progetto '+item.title} disabled={busy} onClick={()=>{if(confirm('Eliminare il progetto «'+item.title+'» dalla sezione? I file restano archiviati.'))void run(()=>persist(updateSection(m,section.id,target=>target.kind==='grid'?{...target,projects:target.projects.filter(value=>value.id!==item.id)}:target)));}}>×</button></div>)}
    </section>}
    {project&&<ProjectModal onClose={()=>setProject(null)}><PortfolioProjectEditor key={project.sectionId+':'+project.value.id} project={project.value} sectionId={project.sectionId} onCancel={()=>setProject(null)} onSave={async next=>{
      const target=getPortfolioSections(m).find(value=>value.id===project.sectionId);if(target?.kind!=='grid')throw new Error('Sezione non disponibile.');
      const found=target.projects.some(value=>value.id===next.id);if(!found&&target.projects.length>=300)throw new Error('Massimo 300 progetti per sezione.');
      await persist(updateSection(m,target.id,value=>value.kind==='grid'?{...value,projects:found?value.projects.map(item=>item.id===next.id?next:item):[...value.projects,next]}:value));if(mounted.current)setProject(null);
    }}/></ProjectModal>}
    {feedback&&<p role="status">{feedback}</p>}
  </main>;
}
