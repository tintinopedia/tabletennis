"use client";
/** Front covers from Open Library (openlibrary.org), looked up by title and author.
 *  Results are cached in this browser; Ahaan's account also saves them on the book. */

const KEY = "tt-book-v2:";
const MISS_TTL = 7 * 24 * 3600 * 1000;
const coverOf = (id: number) => `https://covers.openlibrary.org/b/id/${id}-M.jpg?default=false`;

type Doc = { cover_i?: number; title?: string; language?: string[]; number_of_pages_median?: number };
export type BookInfo = { cover: string | null; pages: number | null };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

async function search(params: Record<string, string>): Promise<Doc[]> {
  const u = new URL("https://openlibrary.org/search.json");
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("fields", "cover_i,title,language,number_of_pages_median");
  u.searchParams.set("limit", "10");
  const r = await fetch(u.toString());
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()).docs ?? []) as Doc[];
}

function pick(docs: Doc[], title: string): BookInfo {
  const t = norm(title);
  const exact = docs.filter((d) => d.title && norm(d.title) === t);
  const pool = exact.length ? exact : docs;
  const eng = (l: Doc[]) => l.find((d) => d.language?.includes("eng")) ?? l[0];
  const cover = eng(pool.filter((d) => d.cover_i))?.cover_i ?? eng(docs.filter((d) => d.cover_i))?.cover_i;
  const pages = (eng(pool.filter((d) => d.number_of_pages_median)) ?? eng(docs.filter((d) => d.number_of_pages_median)))?.number_of_pages_median;
  return { cover: cover ? coverOf(cover) : null, pages: pages && pages > 8 && pages < 2000 ? pages : null };
}

// a small queue, so a full shelf doesn't fire dozens of requests at once
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 3) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

const inflight = new Map<string, Promise<BookInfo>>();
/** Cover image URL and page count for a book from Open Library (either may be null) */
export function lookupBook(title: string, author?: string): Promise<BookInfo> {
  const k = KEY + norm(`${title}|${author ?? ""}`);
  try {
    const hit = localStorage.getItem(k);
    if (hit) {
      const v = JSON.parse(hit) as BookInfo & { at: number };
      if ((v.cover && v.pages) || Date.now() - v.at < MISS_TTL) return Promise.resolve({ cover: v.cover, pages: v.pages });
    }
  } catch {}
  if (!inflight.has(k)) {
    const p = slot(async () => {
      let info = pick(await search(author ? { title, author } : { title }), title);
      if (!info.cover || !info.pages) {
        const more = pick(await search({ q: `${title} ${author ?? ""}`.trim() }), title);
        info = { cover: info.cover ?? more.cover, pages: info.pages ?? more.pages };
      }
      return info;
    })
      .then((info) => {
        try {
          localStorage.setItem(k, JSON.stringify({ ...info, at: Date.now() }));
        } catch {}
        return info;
      })
      .catch(() => ({ cover: null, pages: null }));
    inflight.set(k, p);
  }
  return inflight.get(k)!;
}

/** Cover image URL for a book, or null if Open Library has none */
export const findCover = (title: string, author?: string) => lookupBook(title, author).then((i) => i.cover);
