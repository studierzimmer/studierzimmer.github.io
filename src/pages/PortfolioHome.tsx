import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { PortfolioPassword, usePortfolioHold, usePortfolioAccess, portfolioSpring } from "@/components/portfolio/PortfolioAccess";
import LoadingLogo from "@/components/LoadingLogo";
import SiteEditControl, { useInlineSiteEditing } from "@/components/SiteEditControl";
import { usePublishedFeaturedAvailability, useSiteContent } from "@/hooks/useSiteContent";
import type { MenuKey } from "@/types/siteContent";
import { BOOK_INTRO_RETURN_KEY } from "@/components/books/bookSession";
import { uploadSiteAsset } from "@/services/siteContentRepository";
import originalLogo from "@/Portrait/WolfyLight.gif";
import { activeMenuItems, moveActiveMenuItem } from "@/lib/siteMenu";
import { preloadOceanExperience, scheduleOceanPreload } from "@/lib/oceanPreload";
import "@/styles/portfolio.css";
import "@/styles/private-portfolio.css";

const destinations: Record<MenuKey, string> = {
  bio: "/bio", sketches: "/notebooks", artworks: "/artworks", horlogerie: "/horlogerie",
  jewelry: "/fashionandjewelry", fashion: "/fashion", models: "/models", featured: "/featured-in", navigate: "/navigate",
};

export default function PortfolioHome({ autoAccess = false }: { autoAccess?: boolean } = {}) {
  const { loading } = useSiteContent();
  const { editing, settings: saved, draft, update } = useInlineSiteEditing();
  const currentEdit = useRef({ editing, draft, update });
  currentEdit.current = { editing, draft, update };
  const settings = editing ? draft : saved;
  const navigate = useNavigate();
  const [splash, setSplash] = useState(() => sessionStorage.getItem("studierzimmer:splash-seen") !== "true");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedMenu, setSelectedMenu] = useState<MenuKey | "portfolio" | null>(null);
  const menu = useRef<HTMLElement>(null);
  const adminSurface = useRef<HTMLDivElement>(null);
  const unlocked = usePortfolioAccess();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordBlocking, setPasswordBlocking] = useState(false);
  const passwordCycle = useRef({ id: 0, open: false, alive: true });
  const automaticStarted = useRef(false);
  const reduced = useReducedMotion();
  const showPassword = useCallback(() => { passwordCycle.current.id++; passwordCycle.current.open = true; setPasswordBlocking(true); setPasswordOpen(true); }, []);
  const closePassword = useCallback(() => { passwordCycle.current.open = false; setPasswordOpen(false); }, []);
  const { shouldOpen, chargeSurface, returnHome, startAutomatically, ...portfolioHoldHandlers } = usePortfolioHold(showPassword, !editing && !unlocked && !passwordBlocking);
  const finishPasswordExit = useCallback(async () => {
    const cycle = passwordCycle.current.id;
    const completed = await returnHome();
    if (completed && passwordCycle.current.alive && passwordCycle.current.id === cycle && !passwordCycle.current.open) setPasswordBlocking(false);
  }, [returnHome]);
  useEffect(() => {
    const cycle = passwordCycle.current;
    cycle.alive = true;
    return () => { cycle.alive = false; cycle.id++; };
  }, []);
  useLayoutEffect(() => {
    const menuNode = menu.current, adminNode = adminSurface.current;
    if (menuNode) menuNode.inert = passwordBlocking;
    if (adminNode) adminNode.inert = passwordBlocking;
    return () => { if (menuNode) menuNode.inert = false; if (adminNode) adminNode.inert = false; };
  }, [passwordBlocking]);
  const completeSplash = useCallback(() => {
    sessionStorage.setItem("studierzimmer:splash-seen", "true");
    setSplash(false);
  }, []);

  const menuItems = activeMenuItems(settings.menu_items);
  const checkFeatured = !editing && menuItems.some((item) => item.id === "featured" && item.visible);
  const featuredAvailable = usePublishedFeaturedAvailability(checkFeatured);
  const items = menuItems.filter((item) => item.visible && (editing || item.id !== "featured" || featuredAvailable !== false));
  useEffect(() => {
    if (!autoAccess || automaticStarted.current || splash || loading || editing || unlocked || passwordBlocking || (checkFeatured && featuredAvailable === null)) return;
    let frame: number | null = null;
    const cancelFrame = () => { if (frame !== null) window.cancelAnimationFrame(frame); frame = null; };
    const attempt = () => {
      if (automaticStarted.current || document.hidden) return;
      cancelFrame();
      frame = window.requestAnimationFrame(() => {
        frame = null;
        if (menu.current?.isConnected && startAutomatically()) automaticStarted.current = true;
      });
    };
    const userInput = (event: Event) => {
      if ((event.target as Element | null)?.closest?.(".privacy-consent-panel,.privacy-consent-control")) return;
      automaticStarted.current = true; cancelFrame();
    };
    // StrictMode's setup/cleanup replay cancels the first queued frame before
    // it can consume this one-shot. The real DOM/menu must exist at execution.
    attempt();
    document.addEventListener("visibilitychange", attempt);
    window.addEventListener("pointerdown", userInput, true);
    window.addEventListener("keydown", userInput, true);
    return () => { cancelFrame(); document.removeEventListener("visibilitychange", attempt); window.removeEventListener("pointerdown", userInput, true); window.removeEventListener("keydown", userInput, true); };
  }, [autoAccess, splash, loading, editing, unlocked, passwordBlocking, checkFeatured, featuredAvailable, startAutomatically]);
  const oceanAvailable = items.some((item) => item.id === "navigate");
  useEffect(() => {
    if (splash || editing || !oceanAvailable || (checkFeatured && featuredAvailable === null)) return;
    return scheduleOceanPreload(menu.current);
  }, [splash, editing, oceanAvailable, checkFeatured, featuredAvailable]);
  const openSection = (key: MenuKey) => {
    if (editing) return;
    setSelectedMenu(key);
    if (key === "navigate") {
      void preloadOceanExperience({ intent: true }).catch(() => undefined);
      sessionStorage.setItem(BOOK_INTRO_RETURN_KEY, "true");
      sessionStorage.removeItem("revealDone");
    }
    navigate(destinations[key]);
  };

  if (splash) {
    if (loading) return <div className="portfolio-page" aria-label="Caricamento" />;
    return <LoadingLogo logoUrl={settings.splash_logo_url} onComplete={completeSplash} autoCompleteAfter={1900} showProgress={false} />;
  }

  // Resolve initial presence before mounting the menu, without delaying the
  // existing splash animation. Returning visits also avoid a disappearing item.
  if (checkFeatured && featuredAvailable === null) return <div className="portfolio-page" aria-label="Caricamento" />;

  return (
    <main ref={chargeSurface} className="portfolio-page portfolio-home" style={{ "--portfolio-hold-base-ink": settings.menu_color } as CSSProperties}>
      <div className="private-hold-pigments" aria-hidden="true" />
      <nav ref={menu} aria-label="Studier Zimmer" className="portfolio-menu" data-selected-menu={selectedMenu ?? undefined} style={{ fontFamily: settings.menu_font_family, fontSize: `${settings.menu_font_size}px`, letterSpacing: `${settings.menu_letter_spacing}px` }}>
        {items.map((item, index) => (
          <motion.div layout="position" transition={{ layout: reduced ? { duration: 0 } : portfolioSpring }} key={item.id} data-menu-entry={item.id} data-blossom className="portfolio-menu-piece blossom" style={{ animationDelay: `${index * 60}ms` }}>
            {editing ? <input className={`inline-menu-title ${item.id === "navigate" ? "is-ocean-title" : ""}`} aria-label={`Titolo ${item.id}`} value={item.label} onChange={(event) => update({ menu_items: draft.menu_items.map((entry) => entry.id === item.id ? { ...entry, label: event.target.value } : entry) })} /> : <button type="button" className={`portfolio-menu-item ${item.id === "navigate" ? "is-ocean-title" : ""} ${item.id === "bio" ? "private-portfolio-hold" : ""}`} {...(item.id === "bio" ? portfolioHoldHandlers : {})} onClick={() => { if (item.id !== "bio" || shouldOpen()) openSection(item.id); }}>
              <span className="private-hold-anchor" data-portfolio-hold-trigger={item.id === "bio" ? "" : undefined}>{item.image_url ? <img src={item.image_url} alt={item.label} className="portfolio-title-image private-hold-leaf" /> : item.id === "navigate" ? <em className="private-hold-leaf private-hold-text">{item.label}</em> : <span className="private-hold-leaf private-hold-text">{item.label}</span>}</span>
            </button>}
            {editing && <label className="inline-title-upload">{item.image_url ? "sostituisci PNG · solo menu" : "titolo PNG · solo menu"}<input aria-label={`Immagine titolo ${item.id}`} type="file" accept="image/png,image/webp,image/jpeg" onChange={async (event) => {
              const file = event.target.files?.[0]; if (!file) return;
              try {
                const url = await uploadSiteAsset(file);
                const latest = currentEdit.current;
                // Uploading the menu drawing must not overwrite text/order
                // edits made while waiting, or revive a cancelled edit.
                if (!latest.editing) return;
                latest.update({ menu_items: latest.draft.menu_items.map((entry) => entry.id === item.id ? { ...entry, image_url: url } : entry) });
                setUploadError(null);
              }
              catch(error) { setUploadError(error instanceof Error ? error.message : "Upload non riuscito"); }
            }} /></label>}
            {editing && item.image_url && <button className="inline-title-upload" onClick={() => update({ menu_items: draft.menu_items.map((entry) => entry.id === item.id ? { ...entry, image_url: null } : entry) })}>usa testo</button>}
            {editing && <div className="inline-menu-order" aria-label={`Ordine ${item.label}`}><button type="button" aria-label={`Sposta ${item.label} prima`} disabled={menuItems[0]?.id === item.id} onClick={() => update({ menu_items: moveActiveMenuItem(draft.menu_items, item.id, menuItems.findIndex((entry) => entry.id === item.id) - 1) })}>↑</button><button type="button" aria-label={`Sposta ${item.label} dopo`} disabled={menuItems[menuItems.length - 1]?.id === item.id} onClick={() => update({ menu_items: moveActiveMenuItem(draft.menu_items, item.id, menuItems.findIndex((entry) => entry.id === item.id) + 1) })}>↓</button></div>}
          </motion.div>
        ))}
        <AnimatePresence mode="popLayout">{unlocked && !editing && !passwordBlocking && <motion.div layout="position" key="private-portfolio" data-menu-entry="portfolio" data-blossom className="portfolio-menu-piece" initial="hidden" animate="visible" exit="hidden" variants={{ visible: { transition: { staggerChildren: reduced ? 0 : .055 } }, hidden: { transition: { staggerChildren: reduced ? 0 : .035, staggerDirection: -1, when: "afterChildren" } } }} transition={{ layout: reduced ? { duration: 0 } : portfolioSpring }}><button type="button" className="portfolio-menu-item" aria-label="Portfolio" onClick={() => { setSelectedMenu("portfolio"); navigate("/portfolio"); }}>{Array.from("Portfolio").map((letter, index) => <motion.span aria-hidden="true" key={index} className="private-menu-letter" variants={{ hidden: { scale: 0, y: 8 }, visible: { scale: 1, y: 0 } }} transition={reduced ? { duration: 0 } : portfolioSpring}>{letter}</motion.span>)}</button></motion.div>}</AnimatePresence>
      </nav>
      {editing && <div className="inline-logo-edit"><img src={draft.splash_logo_url || originalLogo} alt="Logo splash" /><label>cambia logo<input type="file" accept="image/*" aria-label="Cambia logo splash" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; try { update({ splash_logo_url: await uploadSiteAsset(file) }); setUploadError(null); } catch(error) { setUploadError(error instanceof Error ? error.message : "Upload non riuscito"); } }} /></label><button onClick={() => update({ splash_logo_url: null })}>originale</button></div>}
      {editing && uploadError && <p role="alert" className="inline-field-error">{uploadError}</p>}
      <div ref={adminSurface}><SiteEditControl /></div>
      <PortfolioPassword open={passwordOpen} onClose={closePassword} onExitComplete={finishPasswordExit} />
    </main>
  );
}
