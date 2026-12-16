import { useCallback, useEffect, useRef, useState } from "react";
import { useInlineSiteEditing } from "@/contexts/InlineSiteEditingContext";
import { PRIVATE_LOCAL_DRAFTS, PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";
import { isPortfolioEditor, isPortfolioUnlocked, PORTFOLIO_CHANGE, type PortfolioProject } from "@/services/privatePortfolioRepository";
import { loadLabMedia, originalLabMedia, PRIVATE_LAB_MEDIA_CHANGE } from "@/services/privateLabMediaRepository";

export function usePrivateLabDraft(project: PortfolioProject, sectionId: string) {
  const { isAdmin } = useInlineSiteEditing();
  const latest = useRef(isAdmin); latest.current = isAdmin;
  const admin = useCallback(() => latest.current, []);
  const [revision, setRevision] = useState(0), [items, setItems] = useState(() => originalLabMedia(project));
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const reload = useCallback(() => setRevision(value => value + 1), []);
  const allowed = PRIVATE_PORTFOLIO_LAB && (isPortfolioEditor(isAdmin) || isPortfolioUnlocked());
  const imageKey = JSON.stringify(project.images);
  const context = useRef("");
  useEffect(() => {
    window.addEventListener(PORTFOLIO_CHANGE, reload); window.addEventListener(PRIVATE_LAB_MEDIA_CHANGE, reload);
    return () => { window.removeEventListener(PORTFOLIO_CHANGE, reload); window.removeEventListener(PRIVATE_LAB_MEDIA_CHANGE, reload); };
  }, [reload]);
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    const key = JSON.stringify([sectionId, project.id, imageKey]);
    if (context.current !== key) { context.current = key; setItems(originalLabMedia(project)); }
    if (!allowed || !PRIVATE_LOCAL_DRAFTS) { setLoading(false); return; }
    void loadLabMedia(sectionId, project, admin).then(next => { if (active) setItems(next); }).catch(failure => { if (active) setError(failure instanceof Error ? failure.message : String(failure)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // The full-resolution original paths, not transient Blob URLs, identify a draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, project.id, imageKey, admin, allowed, revision]);
  return { items, setItems, loading, error, reload, allowed, admin, canEdit: PRIVATE_LOCAL_DRAFTS && isPortfolioEditor(isAdmin) };
}
