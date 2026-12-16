import { builtInNotebook, listBookPages, listPublishedBooks } from "@/services/bookRepository";
import type { PrivateCatalogEntry } from "./privateCatalog";

// Warm up only page metadata. Individual previews share the bounded texture
// queue with private sheets; no complete public book is downloaded here.
async function readPublishedPages(): Promise<PrivateCatalogEntry[]> {
  const books = (await listPublishedBooks().catch(() => [builtInNotebook()])).filter(book => book.is_published);
  const results: PrivateCatalogEntry[][] = [];
  let next = 0;
  async function worker() {
    while (next < books.length) {
      const index = next++, book = books[index];
      const pages = await listBookPages(book.id).catch(() => []);
      const publicBook = { book, pages };
      results[index] = pages.flatMap((page, pageIndex) => {
        if (!page.public_url || page.book_id !== book.id) return [];
        return [{
          key: JSON.stringify(["published", book.id, page.id]), kind: "notebook" as const,
          sectionId: "published", title: book.title, pageIndex, publicBook,
          coverPath: "published:" + page.storage_path,
        }];
      });
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return results.flat();
}

let warm: { time: number; pages: Promise<PrivateCatalogEntry[]> } | undefined;
export function publishedOceanPages() {
  if (!warm || Date.now() - warm.time > 60000) {
    warm = { time: Date.now(), pages: readPublishedPages().catch(() => []) };
  }
  return warm.pages;
}
