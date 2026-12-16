import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";
import React, {
  ChangeEvent,
  FormEvent,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Book,
  BookCategory,
  BookPageFormat,
  BookPage,
} from "@/types/books";
import AdminThreeDModelManager from "@/components/admin/AdminThreeDModelManager";
import AdminCharacterManager from "@/components/admin/AdminCharacterManager";
import AdminArchiveSectionManager from "@/components/admin/AdminArchiveSectionManager";
import AdminAnalyticsInfo from "@/components/admin/AdminAnalyticsInfo";
import BookBackgroundColorPicker from "@/components/admin/BookBackgroundColorPicker";
import {
  createBook,
  deleteBookAndFiles,
  deleteBookPage,
  listAllBooksForAdmin,
  listBookPages,
  moveBookPage,
  setFeaturedBook,
  slugifyBookTitle,
  updateBook,
  uploadBookPages,
} from "@/services/bookRepository";
import { listAllArchiveSectionsForAdmin } from "@/services/archiveSectionRepository";
import {
  DEFAULT_ARCHIVE_SECTIONS,
  type ArchiveSection,
} from "@/types/archiveSections";
import "./AdminWorkspace.css";
import { PORTFOLIO_ENABLED } from "@/services/privatePortfolioRepository";

const AdminSiteSettings = lazy(() => import("./AdminSiteSettings"));
const AdminArtworkManager = lazy(() => import("./AdminArtworkManager"));
const PrivatePortfolioManager = lazy(() => import("./PrivatePortfolioManager"));
const AdminBookCommentsManager = lazy(() => import("./AdminBookCommentsManager"));

interface AdminBookManagerProps {
  userEmail: string;
  onBack: () => void;
  onNavigate: () => void;
  onLibrary: () => void;
  onModels: () => void;
  onSignOut: () => Promise<void>;
  embedded?: boolean;
  accountControlsReady?: boolean;
}

type AccountMotion = "outside" | "entering" | "visible";

const accountMotionStyles = `
.admin-account-item {
  transform-origin: 50% 50%;
  will-change: transform, opacity;
  backface-visibility: hidden;
}

.admin-account-item.is-outside {
  opacity: 0;
}

.admin-account-item.is-entering {
  opacity: 1;
}

.admin-account-item.is-visible {
  transform: scale(1);
  opacity: 1;
}

.admin-account-letter,
.admin-backend-letter {
  display: inline-block;
  transform-origin: 50% 50%;
  white-space: pre;
}

.admin-account-item.is-outside .admin-account-letter,
.admin-backend-panel.is-outside .admin-backend-letter {
  transform: scale(0);
  opacity: 0;
}

.admin-account-item.is-entering .admin-account-letter,
.admin-backend-panel.is-entering .admin-backend-letter {
  animation: elastic-center-scale 760ms cubic-bezier(0.22, 0.88, 0.3, 1) both;
  animation-delay: calc(var(--letter-index, 0) * 24ms + var(--letter-offset, 0ms));
}

.admin-account-item.is-visible .admin-account-letter,
.admin-backend-panel.is-visible .admin-backend-letter {
  transform: scale(1);
  opacity: 1;
}

.admin-backend-panel {
  transform-origin: 50% 50%;
  will-change: transform, opacity;
}

.admin-backend-panel.is-outside {
  transform: scale(0);
  opacity: 0;
}

.admin-backend-panel.is-entering {
  animation: elastic-center-scale 940ms cubic-bezier(0.22, 0.88, 0.3, 1) both;
  animation-delay: var(--panel-delay, 0ms);
}

.admin-backend-panel.is-visible {
  transform: scale(1);
  opacity: 1;
}

.admin-integrated {
  background: rgb(255 255 255);
}

.admin-integrated > header {
  border-color: transparent !important;
  background: rgb(255 255 255 / 0.96) !important;
  backdrop-filter: blur(14px);
}

.admin-section-nav {
  left: max(12px, env(safe-area-inset-left));
  top: max(12px, env(safe-area-inset-top));
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: clamp(34px, 5vw, 48px);
  align-items: start;
  gap: clamp(1px, 0.6vw, 7px);
  max-width: calc(100vw - 24px - env(safe-area-inset-left));
  overflow-x: auto;
  scrollbar-width: none;
}

.admin-page-strip {
  display: flex;
  gap: 16px;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x proximity;
  padding: 8px 2px 16px;
}

.admin-page-card {
  flex: 0 0 160px;
  width: 160px;
  min-width: 0;
  padding: 8px;
  scroll-snap-align: start;
  background: rgb(0 0 0 / 0.025);
}

.admin-page-preview {
  height: clamp(130px, 24dvh, 190px);
  overflow: hidden;
  background: rgb(0 0 0 / 0.03);
}

.admin-section-column {
  position: relative;
  width: 100%;
  height: clamp(96px, 16dvh, 138px);
  border: 0;
  outline: none;
  padding: 0;
  background: transparent;
}

.admin-section-placeholder {
  width: 100%;
  height: 1px;
  pointer-events: none;
}

.admin-section-column > span {
  position: absolute;
  left: auto;
  right: 50%;
  top: 0;
  display: inline-flex;
  white-space: nowrap;
  transform: rotate(-90deg);
  transform-origin: 100% 50%;
  color: rgb(0 0 0 / 0.42);
  font-size: clamp(11px, 1.5vw, 13px);
  font-weight: 400;
  letter-spacing: 0.08em;
  transition:
    color 240ms ease,
    transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.admin-section-column:hover > span,
.admin-section-column:focus-visible > span {
  color: rgb(0 0 0 / 0.72);
  transform: rotate(-90deg) scale(1.08);
}

.admin-section-column.is-active > span {
  color: black;
}

.admin-section-column.admin-section-start {
  margin-left: clamp(9px, 1.5vw, 22px);
}

.admin-manager-content {
  padding-top: clamp(70px, 10dvh, 96px);
}

.admin-section-surface {
  min-height: calc(100dvh - 150px);
  animation: admin-section-arrive 660ms cubic-bezier(0.22, 0.88, 0.3, 1) both;
}

.admin-section-surface aside,
.admin-section-surface section,
.admin-section-surface .admin-backend-panel {
  animation: admin-section-piece-arrive 720ms cubic-bezier(0.22, 0.88, 0.3, 1) both;
}

.admin-section-surface section {
  animation-delay: 70ms;
}

.admin-integrated article[class*="border-"],
.admin-integrated section[class*="border-"],
.admin-integrated aside[class*="border-"],
.admin-integrated div[class*="border-"],
.admin-integrated aside button[class*="border-b"] {
  border-color: transparent !important;
}

@keyframes admin-section-arrive {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes admin-section-piece-arrive {
  0% {
    opacity: 0;
    transform: translate3d(0, 18px, 0) scale(0.97);
  }
  68% {
    opacity: 1;
    transform: translate3d(0, -2px, 0) scale(1.008);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@media (max-width: 380px), (max-height: 700px) {
  .admin-section-nav {
    top: max(8px, env(safe-area-inset-top));
    left: max(7px, env(safe-area-inset-left));
    grid-auto-columns: 31px;
    gap: 0;
  }

  .admin-section-column {
    height: clamp(76px, 20dvh, 104px);
  }

  .admin-manager-content {
    padding-top: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .admin-account-item.is-entering {
    animation-duration: 1ms;
    animation-delay: 0ms;
  }

  .admin-account-letter,
  .admin-backend-letter,
  .admin-backend-panel.is-entering,
  .admin-section-surface,
  .admin-section-surface aside,
  .admin-section-surface section {
    animation-duration: 1ms !important;
    animation-delay: 0ms !important;
  }
}
`;

function AnimatedBackendText({ text }: { text: string }) {
  return (
    <span aria-label={text}>
      {Array.from(text).map((letter, index) => (
        <span
          key={`${letter}-${index}`}
          aria-hidden="true"
          className="admin-backend-letter"
          style={{ "--letter-index": index } as React.CSSProperties}
        >
          {letter === " " ? "\u00A0" : letter}
        </span>
      ))}
    </span>
  );
}

const inputClass =
  "w-full border-0 border-b border-black/30 bg-transparent px-0 py-2 text-[15px] outline-none focus:border-black";

const buttonClass =
  "border-0 bg-transparent px-2 py-2 text-[14px] disabled:cursor-not-allowed disabled:opacity-40";

function messageFrom(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong.";
}

function rgbChannel(value: number | undefined): number {
  return Number.isFinite(value)
    ? Math.min(255, Math.max(0, Math.round(value ?? 255)))
    : 255;
}

export default function AdminBookManager({
  userEmail,
  onBack,
  onNavigate,
  onLibrary,
  onModels,
  onSignOut,
  embedded = false,
  accountControlsReady = true,
}: AdminBookManagerProps) {
  const [accountMotion, setAccountMotion] = useState<AccountMotion>(
    embedded ? "outside" : "visible"
  );
  const [books, setBooks] = useState<Book[]>([]);
  const [managerSection, setManagerSection] = useState<
    "books" | "models" | "characters" | "sections" | "info" | "sito" | "artworks" | "portfolio"
  >(() => {
    const section = new URLSearchParams(window.location.search).get("section");
    return section === "sito" || section === "artworks" || (PORTFOLIO_ENABLED && section === "portfolio") ? section : "books";
  });
  const [archiveSections, setArchiveSections] = useState<ArchiveSection[]>(
    DEFAULT_ARCHIVE_SECTIONS
  );

  const [selectedBookId, setSelectedBookId] =
    useState<string | null>(null);
  const [bookEditorPanel, setBookEditorPanel] = useState<"pages" | "settings" | "comments">("pages");
  const [commentsOpened, setCommentsOpened] = useState(false);

  useEffect(() => { setBookEditorPanel("pages"); }, [selectedBookId]);

  const [pages, setPages] = useState<BookPage[]>([]);

  const [loadingBooks, setLoadingBooks] =
    useState(true);

  const [loadingPages, setLoadingPages] =
    useState(false);

  const [busy, setBusy] = useState(false);

  const [notice, setNotice] =
    useState<string | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");

  const [newCategory, setNewCategory] =
    useState<BookCategory>("objects");

  const [slugWasEdited, setSlugWasEdited] =
    useState(false);

  const [editTitle, setEditTitle] = useState("");

  const [editCategory, setEditCategory] =
    useState<BookCategory>("objects");

  const [editDescription, setEditDescription] =
    useState("");

  const [editPublished, setEditPublished] =
    useState(false);

  const [editFeatured, setEditFeatured] =
    useState(false);

  const [editSortOrder, setEditSortOrder] =
    useState(0);

  const [editPageFormat, setEditPageFormat] =
    useState<BookPageFormat>("a4_long_edge");

  const [editBackgroundR, setEditBackgroundR] =
    useState(255);

  const [editBackgroundG, setEditBackgroundG] =
    useState(255);

  const [editBackgroundB, setEditBackgroundB] =
    useState(255);

  const [selectedFiles, setSelectedFiles] =
    useState<File[]>([]);

  const [uploadProgress, setUploadProgress] =
    useState<string | null>(null);

  const fileInputRef =
    useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!embedded) {
      setAccountMotion("visible");
      return;
    }

    if (!accountControlsReady) {
      setAccountMotion("outside");
      return;
    }

    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        setAccountMotion("entering");
      });
    });
    const finishTimer = window.setTimeout(() => {
      setAccountMotion("visible");
    }, 1850);

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.clearTimeout(finishTimer);
    };
  }, [accountControlsReady, embedded]);

  const selectedBook = useMemo(
    () =>
      books.find(
        (book) => book.id === selectedBookId
      ) ?? null,
    [books, selectedBookId]
  );

  const renderAccountLetters = (text: string, offset = 0) =>
    Array.from(text).map((letter, index) => (
      <span
        key={`${letter}-${index}`}
        aria-hidden="true"
        className="admin-account-letter"
        style={
          {
            "--letter-index": index,
            "--letter-offset": `${offset}ms`,
          } as React.CSSProperties
        }
      >
        {letter === " " ? "\u00A0" : letter}
      </span>
    ));

  const clearMessages = () => {
    setNotice(null);
    setError(null);
  };

  const reloadBooks = useCallback(
    async (preferredBookId?: string | null) => {
      const nextBooks =
        await listAllBooksForAdmin();

      setBooks(nextBooks);

      setSelectedBookId((current) => {
        const candidate =
          preferredBookId ?? current;

        if (
          candidate &&
          nextBooks.some(
            (book) => book.id === candidate
          )
        ) {
          return candidate;
        }

        return nextBooks[0]?.id ?? null;
      });

      return nextBooks;
    },
    []
  );

  const reloadPages = useCallback(
    async (bookId: string) => {
      setLoadingPages(true);

      try {
        const nextPages =
          await listBookPages(bookId);

        setPages(nextPages);
      } finally {
        setLoadingPages(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoadingBooks(true);

      try {
        const nextBooks =
          await listAllBooksForAdmin();

        if (!active) return;

        setBooks(nextBooks);

        setSelectedBookId(
          nextBooks[0]?.id ?? null
        );
      } catch (loadError) {
        if (active) {
          setError(messageFrom(loadError));
        }
      } finally {
        if (active) {
          setLoadingBooks(false);
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      archiveSections.length > 0 &&
      !archiveSections.some((section) => section.slug === newCategory)
    ) {
      setNewCategory(archiveSections[0].slug);
    }
  }, [archiveSections, newCategory]);

  useEffect(() => {
    let active = true;
    void listAllArchiveSectionsForAdmin()
      .then((sections) => {
        if (active && sections.length > 0) setArchiveSections(sections);
      })
      .catch(() => {
        if (active) setArchiveSections(DEFAULT_ARCHIVE_SECTIONS);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedBook) {
      setPages([]);
      return;
    }

    setEditTitle(selectedBook.title);
    setEditCategory(selectedBook.category);
    setEditDescription(
      selectedBook.description
    );
    setEditPublished(
      selectedBook.is_published
    );
    setEditFeatured(
      selectedBook.is_featured
    );
    setEditSortOrder(
      selectedBook.sort_order
    );
    setEditPageFormat(
      selectedBook.page_format ?? "a4_long_edge"
    );
    setEditBackgroundR(
      rgbChannel(selectedBook.background_r)
    );
    setEditBackgroundG(
      rgbChannel(selectedBook.background_g)
    );
    setEditBackgroundB(
      rgbChannel(selectedBook.background_b)
    );

    setSelectedFiles([]);
    setUploadProgress(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    void reloadPages(
      selectedBook.id
    ).catch((loadError) => {
      setError(messageFrom(loadError));
    });
  }, [selectedBook, reloadPages]);

  const handleNewTitleChange = (
    value: string
  ) => {
    setNewTitle(value);

    if (!slugWasEdited) {
      setNewSlug(
        slugifyBookTitle(value)
      );
    }
  };

  const handleCreateBook = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    clearMessages();
    setBusy(true);

    try {
      const created = await createBook({
        title: newTitle,
        slug: newSlug,
        category: newCategory,
        sort_order: books.length,
      });

      await reloadBooks(created.id);

      setNewTitle("");
      setNewSlug("");
      setNewCategory("objects");
      setSlugWasEdited(false);

      setNotice(
        `Created “${created.title}”. Its Storage folder is ${created.storage_folder}/.`
      );
    } catch (createError) {
      setError(messageFrom(createError));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBook = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!selectedBook) return;

    clearMessages();
    setBusy(true);

    try {
      await updateBook(
        selectedBook.id,
        {
          title: editTitle.trim(),
          category: editCategory,
          description:
            editDescription.trim(),
          is_published:
            editPublished,
          sort_order:
            Number.isFinite(
              editSortOrder
            )
              ? editSortOrder
              : 0,
          page_format: editPageFormat,
          background_r:
            rgbChannel(editBackgroundR),
          background_g:
            rgbChannel(editBackgroundG),
          background_b:
            rgbChannel(editBackgroundB),

          ...(selectedBook.is_featured &&
          !editFeatured
            ? {
                is_featured: false,
              }
            : {}),
        }
      );

      if (
        editFeatured &&
        !selectedBook.is_featured
      ) {
        await setFeaturedBook(
          selectedBook.id
        );
      }

      await reloadBooks(
        selectedBook.id
      );

      setNotice(
        "Book settings saved."
      );
    } catch (saveError) {
      setError(messageFrom(saveError));
    } finally {
      setBusy(false);
    }
  };

  const handleFiles = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    setSelectedFiles(
      Array.from(
        event.target.files ?? []
      )
    );

    setUploadProgress(null);
  };

  const handleUpload = async () => {
    if (!selectedBook) return;

    clearMessages();
    setBusy(true);
    setUploadProgress(null);

    try {
      const nextPages =
        await uploadBookPages(
          selectedBook,
          selectedFiles,
          (finished, total) =>
            setUploadProgress(
              `${finished} / ${total}`
            )
        );

      setPages(nextPages);
      setSelectedFiles([]);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setNotice(
        "Images uploaded. Their order follows the natural filename order."
      );
    } catch (uploadError) {
      setError(messageFrom(uploadError));
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePage = async (
    page: BookPage
  ) => {
    if (!selectedBook) return;

    const confirmed =
      window.confirm(
        `Delete page ${page.page_number}: ${page.file_name}?`
      );

    if (!confirmed) return;

    clearMessages();
    setBusy(true);

    try {
      await deleteBookPage(page);

      await reloadPages(
        selectedBook.id
      );

      setNotice("Page deleted.");
    } catch (deleteError) {
      setError(messageFrom(deleteError));
    } finally {
      setBusy(false);
    }
  };

  const handleMovePage = async (
    index: number,
    direction: -1 | 1
  ) => {
    clearMessages();
    setBusy(true);

    try {
      const nextPages =
        await moveBookPage(
          pages,
          index,
          direction
        );

      setPages(nextPages);
    } catch (moveError) {
      setError(messageFrom(moveError));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBook =
    async () => {
      if (!selectedBook) return;

      const confirmed =
        window.confirm(
          `Delete “${selectedBook.title}” and every JPG in ${selectedBook.storage_folder}/? This cannot be undone.`
        );

      if (!confirmed) return;

      clearMessages();
      setBusy(true);

      try {
        await deleteBookAndFiles(
          selectedBook
        );

        await reloadBooks(null);

        setNotice(
          "Book and image folder deleted."
        );
      } catch (deleteError) {
        setError(
          messageFrom(deleteError)
        );
      } finally {
        setBusy(false);
      }
    };

  return (
    <div className="admin-integrated fixed inset-0 z-[100] overflow-y-auto text-black">
      <style>{accountMotionStyles}</style>

      <header
        className="admin-topbar sticky top-0 z-40 flex items-center justify-between bg-white"
      >
        <div className="admin-workspace-brand"><span>studier zimmer</span><span aria-hidden="true">•</span><button type="button" onClick={onBack}>index</button></div>
        <div className="admin-account-controls flex items-center gap-4 text-[12px]">
          <span
            aria-label={userEmail}
            className={`${
              embedded ? `admin-account-item item-email is-${accountMotion}` : ""
            } max-w-[min(48vw,280px)] truncate text-black/60`}
          >
            {embedded ? renderAccountLetters(userEmail) : userEmail}
          </span>

          <button
            type="button"
            onClick={() =>
              void onSignOut()
            }
            aria-label="Logout"
            className={`${
              embedded ? `admin-account-item item-logout is-${accountMotion}` : ""
            }`}
          >
            {embedded ? renderAccountLetters("LOGOUT", 120) : "LOGOUT"}
          </button>
        </div>
      </header>

      <nav
        className={`admin-section-nav z-30 ${
          embedded ? "is-embedded" : ""
        }`}
        aria-label="Admin sections"
      >
        <button
          type="button"
          onClick={() => setManagerSection("books")}
          aria-current={managerSection === "books" ? "page" : undefined}
          className={`admin-section-column admin-section-start ${
            managerSection === "books" ? "is-active" : ""
          }`}
        >
          <span>Libri</span>
        </button>
        <button
          type="button"
          onClick={() => setManagerSection("models")}
          aria-current={managerSection === "models" ? "page" : undefined}
          className={`admin-section-column ${
            managerSection === "models" ? "is-active" : ""
          }`}
        >
          <span>Modelli 3D</span>
        </button>
        <button
          type="button"
          onClick={() => setManagerSection("characters")}
          aria-current={managerSection === "characters" ? "page" : undefined}
          className={`admin-section-column ${
            managerSection === "characters" ? "is-active" : ""
          }`}
        >
          <span>Personaggi</span>
        </button>
        <button
          type="button"
          onClick={() => setManagerSection("sections")}
          aria-current={managerSection === "sections" ? "page" : undefined}
          className={`admin-section-column ${
            managerSection === "sections" ? "is-active" : ""
          }`}
        >
          <span>Categorie libri</span>
        </button>
        <button
          type="button"
          onClick={() => setManagerSection("sito")}
          aria-current={managerSection === "sito" ? "page" : undefined}
          className={`admin-section-column ${managerSection === "sito" ? "is-active" : ""}`}
        >
          <span>Sito</span>
        </button>
        <button
          type="button"
          onClick={() => setManagerSection("artworks")}
          aria-current={managerSection === "artworks" ? "page" : undefined}
          className={`admin-section-column ${managerSection === "artworks" ? "is-active" : ""}`}
        >
          <span>Opere & Featured In</span>
        </button>
        {PORTFOLIO_ENABLED && <button type="button" onClick={() => setManagerSection("portfolio")} aria-current={managerSection === "portfolio" ? "page" : undefined} className={`admin-section-column ${managerSection === "portfolio" ? "is-active" : ""}`}><span>Portfolio</span></button>}
        <button
          type="button"
          onClick={() => setManagerSection("info")}
          aria-current={managerSection === "info" ? "page" : undefined}
          className={`admin-section-column ${
            managerSection === "info" ? "is-active" : ""
          }`}
        >
          <span>Statistiche</span>
        </button>
      </nav>

      <div
        key={managerSection}
        className="admin-manager-content admin-section-surface"
      >
      {managerSection === "portfolio" ? (
        <main className="mx-auto w-full max-w-[1300px] px-5 pb-12 sm:px-8"><Suspense fallback={<p role="status"><QuietLoadingIndicator /></p>}><PrivatePortfolioManager /></Suspense></main>
      ) : managerSection === "sito" || managerSection === "artworks" ? (
        <main className="mx-auto w-full max-w-[1300px] px-5 pb-12 sm:px-8">
          <Suspense fallback={<p role="status"><QuietLoadingIndicator /></p>}>
            {managerSection === "sito" ? <AdminSiteSettings /> : <AdminArtworkManager />}
          </Suspense>
        </main>
      ) : managerSection === "models" ? (
        <main className="mx-auto flex min-h-[calc(100vh-121px)] w-full max-w-[1500px]">
          <AdminThreeDModelManager />
        </main>
      ) : managerSection === "characters" ? (
        <AdminCharacterManager />
      ) : managerSection === "sections" ? (
        <main className="mx-auto flex min-h-[calc(100vh-121px)] w-full max-w-[1500px]">
          <AdminArchiveSectionManager onSectionsChanged={setArchiveSections} />
        </main>
      ) : managerSection === "info" ? (
        <AdminAnalyticsInfo />
      ) : (
      <main className="mx-auto grid w-full max-w-[1500px] gap-0 md:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="border-b border-black/20 p-5 md:min-h-[calc(100vh-65px)] md:border-b-0 md:border-r md:p-6">
          <details className="admin-create-disclosure">
          <summary>Nuovo libro <span aria-hidden="true">＋</span></summary>
          <form
            onSubmit={
              handleCreateBook
            }
            className={`mb-8 flex flex-col gap-3 ${
              embedded ? `admin-backend-panel is-${accountMotion}` : ""
            }`}
            style={
              embedded
                ? ({ "--panel-delay": "0ms" } as React.CSSProperties)
                : undefined
            }
          >
            <h2 className="text-[18px]">
              Titolo e raccolta
            </h2>

            <label className="text-[12px]">
              TITLE

              <input
                value={newTitle}
                onChange={(event) =>
                  handleNewTitleChange(
                    event.target.value
                  )
                }
                required
                className={`${inputClass} mt-1`}
              />
            </label>

            <label className="text-[12px]">
              FOLDER / URL SLUG

              <input
                value={newSlug}
                onChange={(event) => {
                  setSlugWasEdited(
                    true
                  );

                  setNewSlug(
                    slugifyBookTitle(
                      event.target
                        .value
                    )
                  );
                }}
                required
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                className={`${inputClass} mt-1 font-mono text-[13px]`}
              />
            </label>

            <label className="text-[12px]">
              CATEGORY

              <select
                value={newCategory}
                onChange={(event) =>
                  setNewCategory(
                    event.target
                      .value as BookCategory
                  )
                }
                className={`${inputClass} mt-1`}
              >
                {archiveSections.map((section) => (
                  <option key={section.id} value={section.slug}>
                    {section.name.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              disabled={busy}
              className={buttonClass}
            >
              Crea libro
            </button>
          </form>
          </details>

          <div
            className={embedded ? `admin-backend-panel is-${accountMotion}` : ""}
            style={
              embedded
                ? ({ "--panel-delay": "90ms" } as React.CSSProperties)
                : undefined
            }
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[18px]">
                Libri
              </h2>

              <span className="text-[12px] text-black/50">
                {books.length}
              </span>
            </div>

            {loadingBooks ? (
              <p className="text-[14px]"><QuietLoadingIndicator /></p>
            ) : books.length === 0 ? (
              <p className="text-[14px] leading-relaxed text-black/60">
                No books yet. Create
                the first folder above.
              </p>
            ) : (
              <div className="admin-book-catalog flex flex-col border-t border-black/15">
                {books.map(
                  (book) => (
                    <button
                      key={book.id}
                      type="button"
                      aria-pressed={book.id === selectedBookId}
                      onClick={() =>
                        setSelectedBookId(
                          book.id
                        )
                      }
                      className={`border-b border-black/15 px-2 py-3 text-left transition-colors ${
                        book.id ===
                        selectedBookId
                          ? "bg-black text-white"
                          : "bg-transparent"
                      }`}
                    >
                      <span className="block truncate text-[14px]">
                        {book.title}
                      </span>

                      <span
                        className={`mt-1 block truncate font-mono text-[11px] ${
                          book.id ===
                          selectedBookId
                            ? "text-white/70"
                            : "text-black/50"
                        }`}
                      >
                        {
                          book.storage_folder
                        }
                        / ·{" "}
                        {book.is_published
                          ? "PUBLIC"
                          : "DRAFT"}
                      </span>
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        </aside>

        <section
          className={`min-w-0 p-5 md:p-8 ${
            embedded ? `admin-backend-panel is-${accountMotion}` : ""
          }`}
          style={
            embedded
              ? ({ "--panel-delay": "180ms" } as React.CSSProperties)
              : undefined
          }
        >
          {(notice || error) && (
            <div
              className={`mb-6 border p-3 text-[14px] ${
                error
                  ? "border-red-700 text-red-700"
                  : "border-black/30 text-black"
              }`}
              role={
                error
                  ? "alert"
                  : "status"
              }
            >
              {error ?? notice}
            </div>
          )}

          {!selectedBook ? (
            <div className="flex min-h-[50vh] items-center justify-center text-black/50">
              CREATE OR SELECT A BOOK
            </div>
          ) : (
            <div className="admin-book-editor flex flex-col gap-4">
              <header className="admin-editor-context">
                <div><p className="admin-editor-eyebrow">Libro selezionato</p><h1>{selectedBook.title}</h1></div>
                <span className="admin-editor-state">{selectedBook.is_published ? "Pubblico" : "Bozza"} · {pages.length} pagine</span>
              </header>
              <details className="admin-editor-reference">
                <summary>Link e cartella</summary>
                <p>/notebooks/{selectedBook.slug}</p>
                <p>book-pages/{selectedBook.storage_folder}/</p>
              </details>
              <div className="admin-editor-tabs has-comments" role="tablist" aria-label="Gestione del libro">
                <button type="button" role="tab" aria-selected={bookEditorPanel === "pages"} aria-controls="admin-book-pages" id="admin-book-pages-tab" onClick={() => setBookEditorPanel("pages")}>Pagine <span>{pages.length}</span></button>
                <button type="button" role="tab" aria-selected={bookEditorPanel === "settings"} aria-controls="admin-book-settings" id="admin-book-settings-tab" onClick={() => setBookEditorPanel("settings")}>Impostazioni</button>
                <button type="button" role="tab" aria-selected={bookEditorPanel === "comments"} aria-controls="admin-book-comments" id="admin-book-comments-tab" onClick={() => { setCommentsOpened(true); setBookEditorPanel("comments"); }}>Commenti</button>
              </div>
              <div id="admin-book-comments" role="tabpanel" aria-labelledby="admin-book-comments-tab" hidden={bookEditorPanel !== "comments"}>
                {commentsOpened && <Suspense fallback={<p role="status"><QuietLoadingIndicator /></p>}><AdminBookCommentsManager books={books} selectedBookId={selectedBookId} selectedPages={pages} /></Suspense>}
              </div>
              <form hidden={bookEditorPanel !== "settings"} onSubmit={handleSaveBook} id="admin-book-settings" role="tabpanel" aria-labelledby="admin-book-settings-tab" className="admin-editor-form">
                <details className="admin-editor-group" open>
                  <summary><span>Testi e categoria<small>Titolo, descrizione e raccolta</small></span><span aria-hidden="true">＋</span></summary>
                  <div className="admin-editor-fields">
                    <label>Titolo<input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} required className={inputClass} /></label>
                    <label>Categoria<select value={editCategory} onChange={(event) => setEditCategory(event.target.value as BookCategory)} className={inputClass}>
                      {!archiveSections.some((section) => section.slug === editCategory) && <option value={editCategory}>{editCategory.toUpperCase()}</option>}
                      {archiveSections.map((section) => <option key={section.id} value={section.slug}>{section.name}</option>)}
                    </select></label>
                    <label>Descrizione<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={4} className={`${inputClass} resize-y`} /></label>
                  </div>
                </details>
                <details className="admin-editor-group">
                  <summary><span>Pubblicazione<small>Visibilità, libro iniziale e ordine</small></span><span aria-hidden="true">＋</span></summary>
                  <div className="admin-editor-fields">
                    <label className="admin-editor-toggle"><input type="checkbox" checked={editPublished} onChange={(event) => setEditPublished(event.target.checked)} /><span>Pubblico<small>Visibile ai visitatori del sito</small></span></label>
                    <label className="admin-editor-toggle"><input type="checkbox" checked={editFeatured} onChange={(event) => setEditFeatured(event.target.checked)} /><span>Libro iniziale<small>Si apre per primo negli Sketches</small></span></label>
                    <label>Ordine nella lista<input type="number" value={editSortOrder} onChange={(event) => setEditSortOrder(Number(event.target.value))} className={inputClass} /></label>
                  </div>
                </details>
                <details className="admin-editor-group">
                  <summary><span>Formato e sfondo<small>Rilegatura e colore del libro</small></span><span aria-hidden="true">＋</span></summary>
                  <div className="admin-editor-fields">
                    <label>Formato e rilegatura<select value={editPageFormat} onChange={(event) => setEditPageFormat(event.target.value as BookPageFormat)} className={inputClass}>
                      <option value="a4_long_edge">A4 · apertura dal lato lungo</option>
                      <option value="a4_short_edge">A4 · apertura dal lato corto</option>
                      <option value="square">Quadrato</option>
                    </select></label>
                    <BookBackgroundColorPicker key={selectedBook.id} value={{ r: editBackgroundR, g: editBackgroundG, b: editBackgroundB }} onChange={(color) => { setEditBackgroundR(color.r); setEditBackgroundG(color.g); setEditBackgroundB(color.b); }} />
                  </div>
                </details>
                <details className="admin-editor-group admin-editor-danger">
                  <summary><span>Elimina libro<small>Operazione definitiva, richiede conferma</small></span><span aria-hidden="true">＋</span></summary>
                  <div className="admin-editor-fields"><p>Rimuove il libro e tutti i JPG della sua cartella.</p><button type="button" disabled={busy} onClick={() => void handleDeleteBook()} className={`${buttonClass} text-red-700`}>Elimina libro e cartella</button></div>
                </details>
                <div className="admin-editor-savebar">
                  <span>{busy ? "Operazione in corso…" : "Le modifiche si applicano al salvataggio."}</span>
                  <button type="submit" disabled={busy} className="admin-primary-action">{busy ? "Attendi…" : "Salva libro"}</button>
                </div>
              </form>

              <div id="admin-book-pages" role="tabpanel" aria-labelledby="admin-book-pages-tab" hidden={bookEditorPanel !== "pages"} className="admin-book-pages">
                <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-[20px]">
                      Pagine del libro
                    </h2>

                    <p className="mt-1 text-[13px] text-black/55">
                      Scorri per riordinare o rimuovere le pagine.
                    </p>
                  </div>

                  <span className="font-mono text-[12px] text-black/50">
                    {pages.length} {pages.length === 1 ? "pagina" : "pagine"}
                  </span>
                </div>

                <details className="admin-editor-group admin-page-upload">
                <summary><span>Aggiungi pagine<small>JPG multipli, ordinati per nome del file</small></span><span aria-hidden="true">＋</span></summary>
                <div className="admin-editor-fields">
                  <input
                    ref={fileInputRef}
                    type="file"
                    aria-label="Aggiungi pagine JPG al libro"
                    accept=".jpg,.jpeg,image/jpeg"
                    multiple
                    onChange={
                      handleFiles
                    }
                    className="min-w-0 flex-1 text-[13px]"
                  />

                  <button
                    type="button"
                    disabled={
                      busy ||
                      selectedFiles.length ===
                        0
                    }
                    onClick={() =>
                      void handleUpload()
                    }
                    className={
                      buttonClass
                    }
                  >
                    {uploadProgress
                      ? <QuietLoadingIndicator label={`Loading ${uploadProgress}`} />
                      : `Carica ${
                          selectedFiles.length ||
                          ""
                        } JPG${
                          selectedFiles.length ===
                          1
                            ? ""
                            : "S"
                        }`}
                  </button>
                </div>
                </details>

                {loadingPages ? (
                  <p><QuietLoadingIndicator /></p>
                ) : pages.length === 0 ? (
                  <div className="border border-black/15 p-8 text-center text-black/50">
                    THIS FOLDER IS EMPTY
                  </div>
                ) : (
                  <div
                    className="admin-page-strip"
                    role="region"
                    aria-label="Pagine del libro: scorri orizzontalmente per gestirle"
                    tabIndex={0}
                  >
                    {pages.map(
                      (
                        page,
                        index
                      ) => (
                        <article
                          key={
                            page.id
                          }
                          className="admin-page-card"
                        >
                          <div className="admin-page-preview">
                            <img
                              src={
                                page.public_url
                              }
                              alt={`Page ${page.page_number}: ${page.file_name}`}
                              loading="lazy"
                              className="h-full w-full object-contain"
                            />
                          </div>

                          <div className="mt-2">
                            <div className="flex items-center justify-between gap-2 text-[12px]">
                              <span>
                                PAGE{" "}
                                {
                                  page.page_number
                                }
                              </span>

                              <span className="truncate font-mono text-[10px] text-black/45">
                                {
                                  page.file_name
                                }
                              </span>
                            </div>

                            <div className="mt-2 grid grid-cols-3 gap-1">
                              <button
                                type="button"
                                aria-label={`Sposta pagina ${page.page_number} prima`}
                                disabled={
                                  busy ||
                                  index ===
                                    0
                                }
                                onClick={() =>
                                  void handleMovePage(
                                    index,
                                    -1
                                  )
                                }
                                className={
                                  buttonClass
                                }
                              >
                                ←
                              </button>

                              <button
                                type="button"
                                aria-label={`Sposta pagina ${page.page_number} dopo`}
                                disabled={
                                  busy ||
                                  index ===
                                    pages.length -
                                      1
                                }
                                onClick={() =>
                                  void handleMovePage(
                                    index,
                                    1
                                  )
                                }
                                className={
                                  buttonClass
                                }
                              >
                                →
                              </button>

                              <button
                                type="button"
                                aria-label={`Elimina pagina ${page.page_number}`}
                                disabled={
                                  busy
                                }
                                onClick={() =>
                                  void handleDeletePage(
                                    page
                                  )
                                }
                                className={`${buttonClass} border-red-700 text-red-700`}
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        </article>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
      )}
      </div>
    </div>
  );
}
