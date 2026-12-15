import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useInlineSiteEditing } from "@/components/SiteEditControl";
import type { MenuKey } from "@/types/siteContent";
import SheetListIcon from "./SheetListIcon";
import "@/styles/section-navigation.css";

interface Props {
  section: MenuKey | string;
  title?: string;
  onIndex?: () => void;
  onInfo?: () => void;
  infoExpanded?: boolean;
  infoControls?: string;
  onList?: () => void;
  listExpanded?: boolean;
  listControls?: string;
  listLabel?: string;
  children?: ReactNode;
  className?: string;
}

export default function SectionNavigation({ section, title, onIndex, onInfo, infoExpanded, infoControls, onList, listExpanded = false, listControls, listLabel = "Apri lista", children, className = "" }: Props) {
  const navigate = useNavigate();
  const { editing, settings, draft, update } = useInlineSiteEditing();
  const content = editing ? draft : settings;
  const item = content.menu_items.find((entry) => entry.id === section);
  const label = title || item?.label || section.toUpperCase();
  const [visible, setVisible] = useState(true);
  const [entered, setEntered] = useState(false);
  const revealed = visible && entered;
  const timeout = useRef<ReturnType<typeof setTimeout>>();
  const items = useRef<HTMLElement>(null);
  const listControl = useRef<HTMLButtonElement>(null);
  const itemsId = `section-navigation-items-${section.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const schedule = useCallback(() => {
    clearTimeout(timeout.current);
    if (!editing) timeout.current = setTimeout(() => setVisible(false), 2400);
  }, [editing]);
  const reveal = useCallback(() => { setVisible(true); schedule(); }, [schedule]);
  useLayoutEffect(() => { if (items.current) items.current.inert = !revealed; if (listControl.current) listControl.current.inert = !revealed; }, [revealed]);
  useEffect(() => {
    let second = 0;
    const first = window.requestAnimationFrame(() => { second = window.requestAnimationFrame(() => setEntered(true)); });
    return () => { window.cancelAnimationFrame(first); window.cancelAnimationFrame(second); };
  }, []);
  useLayoutEffect(() => {
    const node = items.current;
    const shell = node?.closest<HTMLElement>(".public-book-shell.is-sketches");
    const header = node?.parentElement;
    if (!shell || !header) return;
    const previous = shell.style.getPropertyValue("--book-top-clearance");
    const measure = () => {
      const clearance = `${Math.ceil(header.getBoundingClientRect().top + header.offsetHeight + 16)}px`;
      if (shell.style.getPropertyValue("--book-top-clearance") !== clearance) shell.style.setProperty("--book-top-clearance", clearance);
    };
    measure();
    const observer = new ResizeObserver(measure); observer.observe(header);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); if (previous) shell.style.setProperty("--book-top-clearance", previous); else shell.style.removeProperty("--book-top-clearance"); };
  }, [section]);
  useEffect(() => {
    if (editing) setVisible(true);
    schedule();
    const hide = (event: PointerEvent) => {
      if (!editing && !(event.target as Element)?.closest?.(".section-navigation, [data-book-view-controls], [data-inline-editor], input, textarea, [contenteditable=true]")) setVisible(false);
    };
    window.addEventListener("pointerdown", hide);
    return () => { clearTimeout(timeout.current); window.removeEventListener("pointerdown", hide); };
  }, [editing, schedule]);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("portfolio:toolbar-visibility", { detail: { section, visible: revealed } }));
  }, [section, revealed]);
  useEffect(() => {
    const leave = () => { clearTimeout(timeout.current); setVisible(false); };
    window.addEventListener("portfolio:before-exit", leave);
    window.addEventListener("portfolio:before-exit-cancel", reveal);
    return () => { window.removeEventListener("portfolio:before-exit", leave); window.removeEventListener("portfolio:before-exit-cancel", reveal); };
  }, [reveal]);

  useEffect(() => {
    const keepControlsVisible = (event: FocusEvent | PointerEvent | KeyboardEvent) => {
      if (!(event.target as Element)?.closest?.("[data-book-view-controls]")) return;
      reveal();
    };
    document.addEventListener("focusin", keepControlsVisible);
    document.addEventListener("pointerdown", keepControlsVisible);
    document.addEventListener("pointermove", keepControlsVisible);
    document.addEventListener("keydown", keepControlsVisible);
    return () => {
      document.removeEventListener("focusin", keepControlsVisible);
      document.removeEventListener("pointerdown", keepControlsVisible);
      document.removeEventListener("pointermove", keepControlsVisible);
      document.removeEventListener("keydown", keepControlsVisible);
    };
  }, [reveal]);

  return (
    <header className={`section-navigation ${revealed ? "is-revealed" : "is-concealed"} ${onList ? "has-list " : ""}${className}`} data-portfolio-navigation data-section={section} data-navigation-visible={revealed ? "true" : "false"} onPointerEnter={schedule} onPointerLeave={schedule} onPointerMove={schedule} onPointerDownCapture={schedule} onKeyDownCapture={schedule} onFocusCapture={(event) => { if (!(event.target as Element).closest(".section-navigation-reveal")) setVisible(true); schedule(); }} onBlurCapture={schedule}>
      <nav ref={items} id={itemsId} aria-label={`Navigazione ${label}`} aria-hidden={!revealed} data-section-navigation-exit className="section-navigation-items">
        {onInfo && (section === "horlogerie" || section === "jewelry") && <button onClick={onInfo} type="button" data-watch-info-toggle aria-expanded={infoExpanded} aria-controls={infoControls}>Info</button>}
        {editing && item ? <input className="section-title-input" aria-label="Titolo della sezione" value={item.label} onChange={(event) => update({ menu_items: draft.menu_items.map((entry) => entry.id === item.id ? { ...entry, label: event.target.value } : entry) })} /> : <span className="section-navigation-title">{label}</span>}
        {children}
        <button type="button" onClick={onIndex ?? (() => navigate("/"))} className="section-index-link">Studier Zimmer</button>
      </nav>
      {onList && <button ref={listControl} type="button" className="section-navigation-list" tabIndex={revealed ? 0 : -1} aria-hidden={!revealed} aria-label={listLabel} aria-expanded={listExpanded} aria-controls={listControls} onClick={() => { reveal(); onList(); }}><SheetListIcon /></button>}
      <button type="button" className="section-navigation-reveal" aria-label={visible ? "Nascondi navigazione" : "Rivela navigazione"} aria-expanded={revealed} aria-controls={itemsId} onClick={() => visible ? setVisible(false) : reveal()}><span aria-hidden="true">{visible ? "—" : "←"}</span></button>
    </header>
  );
}
