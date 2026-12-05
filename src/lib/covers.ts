"use client";
/** Front covers from Open Library (openlibrary.org), looked up by title and author.
 *  Results are cached in this browser; Ahaan's account also saves them on the book. */

const KEY = "tt-cover-v1:";
const MISS_TTL = 7 * 24 * 3600 * 1000;
const coverOf = (id: number) => `https://covers.openlibrary.org/b/id/${id}-M.jpg?default=false`;

type Doc = { cover_i?: number; title?: string; language?: string[] };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

async function search(params: Record<string, string>): Promise<Doc[]> {
  const u = new URL("https://openlibrary.org/search.json");
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("fields", "cover_i,title,language");
  u.searchParams.set("limit", "10");
  const r = await fetch(u.toString());
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()).docs ?? []) as Doc[];
}

function pick(docs: Doc[], title: string): number | null {
  const t = norm(title);
  const withCover = docs.filter((d) => d.cover_i);
  const exact = withCover.filter((d) => d.title && norm(d.title) === t);
  const eng = (l: Doc[]) => l.find((d) => d.language?.includes("eng")) ?? l[0];
  return (eng(exact) ?? eng(withCover))?.cover_i ?? null;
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

const inflight = new Map<string, Promise<string | null>>();
/** Cover image URL for a book, or null if Open Library has none */
export function findCover(title: string, author?: string): Promise<string | null> {
  const k = KEY + norm(`${title}|${author ?? ""}`);
  try {
    const hit = localStorage.getItem(k);
    if (hit) {
      const v = JSON.parse(hit) as { url: string | null; at: number };
      if (v.url || Date.now() - v.at < MISS_TTL) return Promise.resolve(v.url);
    }
  } catch {}
  if (!inflight.has(k)) {
    const p = slot(async () => {
      let id = pick(await search(author ? { title, author } : { title }), title);
      if (!id) id = pick(await search({ q: `${title} ${author ?? ""}`.trim() }), title);
      return id ? coverOf(id) : null;
    })
      .then((url) => {
        try {
          localStorage.setItem(k, JSON.stringify({ url, at: Date.now() }));
        } catch {}
        return url;
      })
      .catch(() => null);
    inflight.set(k, p);
  }
  return inflight.get(k)!;
}
