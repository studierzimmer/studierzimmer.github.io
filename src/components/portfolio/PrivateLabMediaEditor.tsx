import { useEffect, useRef, useState } from "react";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import { addLabMedia, originalLabMedia, saveLabMedia } from "@/services/privateLabMediaRepository";
import { isPortfolioEditor, type PortfolioProject } from "@/services/privatePortfolioRepository";
import { usePrivateLabDraft } from "./usePrivateLabMedia";
import "./private-lab-media.css";

export function PrivateLabMediaEditor({ project, sectionId, isAdmin }: { project: PortfolioProject; sectionId: string; isAdmin: boolean }) {
  const draft = usePrivateLabDraft(project, sectionId), [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
  const alive = useRef(true), lock = useRef(false), current = useRef(isAdmin); current.current = isAdmin;
  const admin = () => alive.current && current.current;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const canEdit = draft.canEdit && isPortfolioEditor(isAdmin);
  const run = async (action: () => Promise<void>) => {
    if (lock.current || !canEdit) return; lock.current = true; setBusy(true); setNotice("");
    try { await action(); } catch (failure) { if (alive.current) setNotice(failure instanceof Error ? failure.message : String(failure)); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  if (!draft.allowed || !canEdit) return null;
  const cover = project.images[0];
  return <section className="private-lab-media-editor" aria-label="Didascalie e allegati locali" aria-busy={busy}>
    <h3>Bozza locale · nessuna scrittura Supabase</h3>
    <p>Testo per ogni foto, video o modello. Gli originali online e il pulsante «salva» del progetto restano separati. Questa bozza rimane solo in questo browser.</p>
    {draft.loading ? <QuietLoadingIndicator label="Bozza locale"/> : draft.items.map((item, index) => <article key={item.path}>
      <div className="private-lab-media-editor-row"><span>{index + 1} · {item.kind === "image" ? "foto" : item.kind === "video" ? "video" : "3D"}{item.path === cover ? " · cover originale" : item.path.startsWith("lab-media/") ? " · allegato locale" : " · originale online"}</span>
        <button type="button" disabled={busy || index <= 1} aria-label={`Sposta elemento ${index + 1} prima`} onClick={() => draft.setItems(items => { const next = [...items]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })}>↑</button>
        <button type="button" disabled={busy || index === 0 || index === draft.items.length - 1} aria-label={`Sposta elemento ${index + 1} dopo`} onClick={() => draft.setItems(items => { const next = [...items]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })}>↓</button>
        <button type="button" disabled={busy || item.path === cover} onClick={() => draft.setItems(items => items.filter(value => value.path !== item.path))}>rimuovi dalla bozza</button>
      </div>
      <label>Testo elemento {index + 1}<textarea maxLength={15000} rows={3} value={item.caption} disabled={busy} onChange={event => draft.setItems(items => items.map(value => value.path === item.path ? { ...value, caption: event.target.value } : value))} /></label>
    </article>)}
    <label>Aggiungi foto, video o GLB autonomo<input type="file" multiple disabled={busy || draft.loading} accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.glb" onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ""; void run(async () => { for (const file of files) { const item = await addLabMedia(file, admin); if (alive.current) draft.setItems(items => [...items, item]); } }); }} /></label>
    <div className="private-lab-media-editor-row"><button type="button" disabled={busy || draft.loading} onClick={() => void run(async () => { await saveLabMedia(sectionId, project, draft.items, admin); if (alive.current) setNotice("Bozza salvata in questo browser. Nessun aggiornamento online."); })}>Salva bozza locale</button>
      <button type="button" disabled={busy} onClick={() => draft.setItems(originalLabMedia(project))}>Ripristina foto originali nella bozza</button></div>
    {(notice || draft.error) && <p role="status">{notice || draft.error}</p>}
  </section>;
}
