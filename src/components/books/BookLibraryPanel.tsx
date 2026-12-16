import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import { useLayoutEffect, useRef, type ReactNode, type Ref } from "react";

export interface BookLibraryPreviewImage { src: string; fallback?: string }
export interface BookLibraryChoice {
  id: string;
  title: string;
  description?: string | null;
  analyticsId?: string;
  preview?: { cover: BookLibraryPreviewImage | null; lastPage: BookLibraryPreviewImage | null };
}
interface Props {
  id: string;
  open: boolean;
  books: readonly BookLibraryChoice[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
  loading?: boolean;
  scrollRef?: Ref<HTMLDivElement>;
  variant?: "notebook" | "legacy";
  emptyMessage?: ReactNode;
  analytics?: boolean;
}

/** One public/private notebook chooser. Data/auth/preview scheduling stay with
 * the caller; this component never queries, uploads, tracks or rewrites assets. */
export default function BookLibraryPanel({ id, open, books, selectedId, onSelect, onClose, loading = false, scrollRef, variant = "notebook", emptyMessage = "No published books are available yet.", analytics = false }: Props) {
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (panel.current) panel.current.inert = !open; }, [open]);
  const preview = (image: BookLibraryPreviewImage | null | undefined) => image && <img src={image.src} alt="" draggable={false} loading="lazy" decoding="async" onError={(event) => {
    if (event.currentTarget.dataset.fallbackApplied || !image.fallback || image.fallback === image.src) return;
    event.currentTarget.dataset.fallbackApplied = "true";
    event.currentTarget.src = image.fallback;
  }} />;
  return <>
    {open && <button type="button" aria-label="Close book list" className="fixed inset-0 z-[141] cursor-default bg-black/0" onClick={onClose} />}
    <aside ref={panel} id={id} className={`public-library-drawer fixed z-[150] flex flex-col ${variant === "notebook" ? "is-notebook-list " : ""}${open ? "is-open pointer-events-auto" : "pointer-events-none"}`} aria-hidden={!open} aria-label="Elenco notebook">
      {variant === "legacy" && <button type="button" tabIndex={open ? 0 : -1} onClick={onClose} {...(analytics ? { "data-analytics-event": "navigation_click", "data-analytics-type": "interface", "data-analytics-id": "library-close" } : {})} className="absolute right-5 top-4 z-10 border-0 bg-transparent px-2 py-1 text-[16px] transition-transform hover:scale-110 sm:right-8" aria-label="Close book list">×</button>}
      <div ref={scrollRef} className="public-book-scroll min-h-0 flex-1 overflow-y-auto">
        {loading ? <p className="py-6 text-center text-[14px] text-black/50"><QuietLoadingIndicator /></p> : books.length === 0 ? <p className="py-6 text-center text-[14px] leading-relaxed text-black/55">{emptyMessage}</p> : books.map((book) => <button key={book.id} data-preview-book-id={book.id} type="button" tabIndex={open ? 0 : -1} onClick={() => onSelect(book.id)} {...(analytics ? { "data-analytics-event": "navigation_click", "data-analytics-type": "book", "data-analytics-id": book.analyticsId ?? book.id } : {})} className={`public-library-book-row ${book.id === selectedId ? "is-selected" : ""}`} aria-current={book.id === selectedId ? "true" : undefined}>
          <span className="public-library-open-book" aria-hidden="true"><span>{open && preview(book.preview?.lastPage)}</span><span>{open && preview(book.preview?.cover)}</span></span>
          <span className="public-library-book-copy min-w-0"><h2>{book.title}</h2>{book.description && <p>{book.description}</p>}</span>
        </button>)}
      </div>
    </aside>
  </>;
}
