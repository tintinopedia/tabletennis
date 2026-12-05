"use client";
import { useEffect, useMemo, useState } from "react";
import { put, subscribe } from "./store";

export const BOOK_STATUSES = [
  ["read", "Read"],
  ["reading", "Currently Reading"],
  ["pipeline", "In Pipeline"],
] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number][0];

export type Book = {
  id: string;
  title: string;
  author: string;
  series?: string; // e.g. "Famous Five #3"
  link?: string; // store link (Amazon, Flipkart, ...)
  status: BookStatus;
  imageId?: string; // front cover uploaded in Studio (images/{id}); wins over coverUrl
  coverUrl?: string; // front cover found online (Open Library) or pasted link
  coverChecked?: boolean; // looked online and found nothing
  pages?: number; // page count (from Open Library, or typed in Studio): sets the spine's thickness
  pagesChecked?: boolean;
  order?: number; // position on the In Pipeline shelf, set by dragging on Home // looked online and found no page count
  hidden?: boolean; // kept in Studio but not shown on the Home shelf
  readOn?: string; // "YYYY-MM": month it was read (Read) or started (Currently Reading)
  createdAt: number;
  updatedAt?: number;
};

/** All books, newest first. Public read. */
export function useBooks() {
  const [rows, setRows] = useState<Book[] | null>(null);
  useEffect(() => subscribe<Book>("books", setRows), []);
  return useMemo(() => (rows ? [...rows].sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt)) : null), [rows]);
}

export const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const fmtMonth = (ym?: string) => (ym ? new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "");
/** "Read in Dec 2026" / "Reading since Dec 2026" */
export const whenLabel = (b: Pick<Book, "status" | "readOn">) => (!b.readOn ? "" : b.status === "read" ? `Read in ${fmtMonth(b.readOn)}` : b.status === "reading" ? `Reading since ${fmtMonth(b.readOn)}` : "");
export const needsDate = (s: BookStatus) => s !== "pipeline";
export const dateLabel = (s: BookStatus) => (s === "read" ? "Read in" : "Reading since");

/** Shelf order: Read and Reading newest first; In Pipeline in the order added (keeps sets in sequence) */
export function shelfOrder(list: Book[], s: BookStatus) {
  // dragged order first; books never dragged go at the end, in the order they were added
  const byPos = (a: Book, b: Book) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.createdAt - b.createdAt;
  return s === "pipeline" ? [...list].sort((a, b) => (a.order === undefined && b.order === undefined ? a.createdAt - b.createdAt : byPos(a, b))) : [...list].sort((a, b) => (b.readOn ?? "").localeCompare(a.readOn ?? "") || (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
}

/** Change a book's shelf (and its month, for Read / Currently Reading) */
export async function moveBook(b: Book, status: BookStatus, readOn?: string) {
  const { id, ...rest } = b;
  const next: Record<string, unknown> = { ...rest, status, updatedAt: Date.now() };
  if (needsDate(status) && readOn) next.readOn = readOn;
  else delete next.readOn;
  await put("books", id, next);
}

/** Signed in: look up and save online covers and page counts for books that lack them (once per book) */
export function useCoverBackfill(books: Book[] | null, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !books) return;
    let stop = false;
    (async () => {
      const { lookupBook } = await import("./covers");
      for (const b of books) {
        if (stop) return;
        const needCover = !b.imageId && !b.coverUrl && !b.coverChecked;
        const needPages = !b.pages && !b.pagesChecked;
        if (!needCover && !needPages) continue;
        const info = await lookupBook(b.title, b.author);
        if (stop) return;
        const { id, ...rest } = b;
        const next: Record<string, unknown> = { ...rest };
        if (needCover) Object.assign(next, info.cover ? { coverUrl: info.cover } : { coverChecked: true });
        if (needPages) Object.assign(next, info.pages ? { pages: info.pages } : { pagesChecked: true });
        await put("books", id, next).catch(() => {});
      }
    })();
    return () => {
      stop = true;
    };
  }, [books, enabled]);
}

/** Put a book on the In Pipeline shelf before/after another one (or at the end) and renumber the shelf */
export async function reorderPipeline(pipeline: Book[], book: Book, targetId: string | null, after: boolean) {
  if (book.id === targetId) return;
  const rest = pipeline.filter((x) => x.id !== book.id);
  let i = targetId ? rest.findIndex((x) => x.id === targetId) : rest.length;
  if (i < 0) i = rest.length;
  else if (targetId && after) i++;
  rest.splice(i, 0, book);
  const writes: Promise<void>[] = [];
  rest.forEach((x, k) => {
    const order = (k + 1) * 10;
    const moving = x.id === book.id && book.status !== "pipeline";
    if (x.order === order && !moving) return;
    const { id, ...data } = x;
    const next: Record<string, unknown> = { ...data, order };
    if (moving) {
      next.status = "pipeline";
      next.updatedAt = Date.now();
      delete next.readOn;
    }
    writes.push(put("books", id, next));
  });
  await Promise.all(writes);
}
