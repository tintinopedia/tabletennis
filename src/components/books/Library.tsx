"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BookCover } from "./BookCover";
import { useAuth } from "@/components/AuthProvider";
import { saveError } from "@/lib/store";
import { BOOK_STATUSES, dateLabel, moveBook, needsDate, reorderPipeline, shelfOrder, thisMonth, useBooks, useCoverBackfill, whenLabel, type Book, type BookStatus } from "@/lib/books";

const ORDER: BookStatus[] = ["read", "reading", "pipeline"];
const label = (s: BookStatus) => BOOK_STATUSES.find(([k]) => k === s)![1];

/** Home: Ahaan's bookshelf, a three-door wardrobe split into Read, Currently Reading and In Pipeline.
 *  Signed in, he can drag a book to another compartment, or tap it and pick a shelf. */
export function Library() {
  const { user } = useAuth();
  const all = useBooks();
  useCoverBackfill(all, !!user);
  const [open, setOpen] = useState<Book | null>(null);
  const [target, setTarget] = useState<BookStatus | null>(null);
  const [month, setMonth] = useState(thisMonth());
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState<BookStatus | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const books = (all ?? []).filter((b) => !b.hidden);
  if (books.length === 0) return null;
  const by = (s: BookStatus) => shelfOrder(books.filter((b) => b.status === s), s);

  const show = (b: Book, to: BookStatus | null = null) => {
    setOpen(b);
    setTarget(to);
    setMonth(to && to === b.status ? (b.readOn ?? thisMonth()) : thisMonth());
    setErr(null);
  };
  const commit = async (b: Book, to: BookStatus, ym?: string) => {
    setBusy(true);
    setErr(null);
    try {
      await moveBook(b, to, ym);
      setOpen(null);
      setTarget(null);
    } catch (e) {
      setErr(saveError(e));
      setOpen(b);
    } finally {
      setBusy(false);
    }
  };
  const pick = (b: Book, to: BookStatus) => {
    if (!needsDate(to)) return commit(b, to);
    setTarget(to);
    setMonth(to === b.status && b.readOn ? b.readOn : thisMonth());
  };
  const reorder = async (id: string, targetId: string | null, after: boolean) => {
    setOver(null);
    const b = books.find((x) => x.id === id);
    if (!b) return;
    try {
      await reorderPipeline(by("pipeline"), b, targetId, after);
    } catch (e) {
      show(b);
      setErr(saveError(e));
    }
  };
  const drop = (s: BookStatus, id: string) => {
    setOver(null);
    const b = books.find((x) => x.id === id);
    if (!b) return;
    if (s === "pipeline") return reorder(id, null, false); // dropped on empty shelf space: to the end
    if (b.status === s) return;
    if (needsDate(s)) show(b, s);
    else commit(b, s);
  };

  return (
    <section aria-labelledby="library-title" id="library" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Books</p>
          <h2 id="library-title" className="font-display text-2xl font-bold uppercase tracking-wide">
            Library
          </h2>
        </div>
        <p className="num text-sm text-muted">
          {by("read").length} read · {by("reading").length} reading · {by("pipeline").length} next
          {user && <span className="ml-2 hidden text-xs md:inline">· drag to move a book or reorder In Pipeline</span>}
        </p>
      </div>

      <Cabinet
        cols={ORDER.map((s) => ({ s, label: label(s), list: by(s) }))}
        expanded={expanded}
        onToggle={(s) => setExpanded((x) => ({ ...x, [s]: !x[s] }))}
        over={over}
        dnd={
          user
            ? {
                over: (s) => setOver(s),
                leave: (s) => setOver((o) => (o === s ? null : o)),
                drop: (s, id) => drop(s, id),
                reorder: (id, targetId, after) => reorder(id, targetId, after),
                end: () => setOver(null),
              }
            : null
        }
        onOpen={(b) => show(b)}
      />

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => !busy && setOpen(null)} role="dialog" aria-modal aria-label={open.title}>
          <div className="card flex w-full max-w-md gap-4 p-5" onClick={(e) => e.stopPropagation()}>
            <BookCover imageId={open.imageId} coverUrl={open.coverUrl} lookup={!open.coverChecked} title={open.title} author={open.author} series={open.series} className="w-28 shrink-0 self-start shadow-xl" />
            <div className="min-w-0 flex-1">
              <p className="eyebrow">{label(open.status)}</p>
              {open.series && <p className="text-xs text-muted">{open.series}</p>}
              <h3 className="font-display text-2xl font-bold uppercase leading-tight">{open.title}</h3>
              {open.author && <p className="mt-1 text-sm text-ink-2">by {open.author}</p>}
              {(whenLabel(open) || open.pages) && <p className="mt-1 text-sm text-ink-2">{[open.pages && `${open.pages} pages`, whenLabel(open)].filter(Boolean).join(" · ")}</p>}

              {user && (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-muted">Move to shelf</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {BOOK_STATUSES.map(([k, l]) => (
                      <button
                        key={k}
                        disabled={busy}
                        onClick={() => pick(open, k)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${(target ?? open.status) === k ? "border-ink bg-ink text-paper" : "border-line-2 text-ink-2 hover:text-ink"}`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                  {target && needsDate(target) && (
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <label className="block">
                        <span className="text-xs font-semibold">{dateLabel(target)}</span>
                        <input type="month" className="field mt-1 block px-2 py-1.5 text-sm" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value)} />
                      </label>
                      <button className="btn btn-primary !py-1.5 text-sm" disabled={busy || !month} onClick={() => commit(open, target, month)}>
                        {busy ? "Saving…" : "Save"}
                      </button>
                    </div>
                  )}
                  {err && <p className="mt-2 text-xs text-bad">{err}</p>}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {open.link && (
                  <a href={open.link} target="_blank" rel="noopener noreferrer" className="btn btn-primary text-sm">
                    View in store ↗
                  </a>
                )}
                <button className="btn btn-ghost text-sm" onClick={() => setOpen(null)} disabled={busy}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ------------------------------ cabinet ------------------------------ */

/** Wood grain: two noise layers (long fibres + fine pores), streaks along x ("h") or y ("v") */
const tex = (dir: "h" | "v", seed: number, coarse: boolean, alpha: number) => {
  const f = coarse ? (dir === "h" ? "0.004 0.09" : "0.09 0.004") : dir === "h" ? "0.02 0.5" : "0.5 0.02";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='520' height='520'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='${coarse ? 3 : 2}' seed='${seed}'/><feColorMatrix values='0 0 0 0 0.13 0 0 0 0 0.06 0 0 0 0 0.02 0 0 0 ${2.2 * alpha} ${-0.9 * alpha}'/></filter><rect width='100%' height='100%' filter='url(%23g)'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/</g, "%3C").replace(/>/g, "%3E").replace(/#/g, "%23").replace(/"/g, "'")}")`;
};
const W = { hi: "#b37a48", light: "#9c6337", mid: "#7e4b27", dark: "#5a331a", deep: "#36200f" };
const wood = (dir: "h" | "v", a = W.light, b = W.mid, seed = 3): CSSProperties => ({
  backgroundImage: `${tex(dir, seed, true, 1)}, ${tex(dir, seed + 5, false, 0.55)}, linear-gradient(${dir === "h" ? "180deg" : "90deg"}, ${a}, ${b})`,
});

/* -------------------------------- spines ------------------------------- */
const hash = (s: string) => [...s].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7);
// cloth colours [spine, text, band]
const CLOTH: [string, string, string][] = [
  ["#7a1f1f", "#f3e2c0", "#d4ad5b"],
  ["#1f3157", "#eae2cc", "#c9a24f"],
  ["#1f4a33", "#efe6cd", "#c9a24f"],
  ["#c79a2e", "#2a1a0a", "#5a3a12"],
  ["#e9dfc8", "#3a2414", "#9c2c22"],
  ["#20262d", "#e6d6b0", "#c9a24f"],
  ["#5b2a52", "#f1e3c8", "#d0aa58"],
  ["#2b5d63", "#eef0e4", "#d8b76a"],
  ["#8a4a1e", "#f6e7c9", "#e1c07a"],
  ["#3c4a1f", "#f0e8cf", "#cfae5f"],
];
// fixed colours for the sets on the shelf, so no two sets look alike
const SET_CLOTH: Record<string, [string, string, string]> = {
  "Hardy Boys Casefiles": CLOTH[1],
  "Secret Seven": CLOTH[2],
  "Famous Five": CLOTH[4],
  "The Adventures of Tintin": CLOTH[7],
  "Harry Potter": CLOTH[5],
};
const seriesName = (b: Book) => (b.series ? b.series.replace(/\s*#\d+\s*$/, "") : "");
const seriesNo = (b: Book) => b.series?.match(/#(\d+)\s*$/)?.[1];
/** Spine thickness from the page count: a 62-page Tintin album is slim, a 600-page Harry Potter is fat */
export const thickness = (pages: number) => Math.round(Math.min(54, Math.max(14, 7 + pages * 0.062)));
function spineOf(b: Book, pages?: number | null) {
  const key = seriesName(b) || b.title;
  const h = hash(key);
  const t = hash(b.title);
  const p = b.pages ?? pages;
  return {
    cloth: SET_CLOTH[seriesName(b)] ?? CLOTH[h % CLOTH.length],
    height: 98 + (h % 20) - (seriesName(b) ? 0 : t % 8), // a set shares its height
    width: p ? thickness(p) : seriesName(b) ? 22 + (h % 3) + (t % 3) : 20 + (t % 10),
  };
}

/** Page counts for books that have none saved yet (looked up once, cached in this browser) */
function usePages(books: Book[]) {
  const [pages, setPages] = useState<Record<string, number>>({});
  const want = books.filter((b) => !b.pages && !b.pagesChecked).map((b) => `${b.id}\u0001${b.title}\u0001${b.author ?? ""}`).join("\u0002");
  useEffect(() => {
    if (!want) return;
    let on = true;
    import("@/lib/covers").then(({ lookupBook }) => {
      for (const row of want.split("\u0002")) {
        const [id, title, author] = row.split("\u0001");
        lookupBook(title, author).then((i) => on && i.pages && setPages((p) => ({ ...p, [id]: i.pages! })));
      }
    });
    return () => {
      on = false;
    };
  }, [want]);
  return pages;
}
/** Spine text: drop a repeated series prefix ("Harry Potter and the Goblet of Fire" -> "Goblet of Fire") */
function spineTitle(b: Book) {
  const sn = seriesName(b);
  if (!sn) return b.title;
  const short = b.title.replace(new RegExp(`^${sn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s+and\\s+the|:)\\s+`, "i"), "");
  return short || b.title;
}

const ROW_H = 132; // space above each plank
const GAP = 2;
const INSET = 12; // inside the door frame
const ROWS_VISIBLE = 5;

const SET_GAP = 10; // extra space between two sets on the same shelf

/** Pack spines left to right, keeping each set (series) together: a set that won't fit in the
 *  space left on a shelf starts on the next one; only a set longer than a whole shelf wraps. */
function pack(list: Book[], inner: number, pages: Record<string, number>) {
  // consecutive runs of the same series (a book with no series is a run of one)
  const runs: Book[][] = [];
  for (const b of list) {
    const last = runs[runs.length - 1];
    if (last && seriesName(b) && seriesName(last[0]) === seriesName(b)) last.push(b);
    else runs.push([b]);
  }
  const bw = (b: Book) => spineOf(b, pages[b.id]).width + GAP;
  const rows: Book[][] = [[]];
  const starts = new Set<string>(); // books that begin a new set mid-shelf (get SET_GAP before them)
  let w = 0;
  for (const run of runs) {
    const runW = run.reduce((n, b) => n + bw(b), 0);
    const gap = w > 0 ? SET_GAP : 0;
    if (w > 0 && w + gap + runW > inner && runW <= inner) {
      rows.push([]);
      w = 0;
    } else if (w > 0) {
      starts.add(run[0].id);
      w += gap;
    }
    for (const b of run) {
      if (w + bw(b) > inner && rows[rows.length - 1].length) {
        rows.push([]);
        w = 0;
      }
      rows[rows.length - 1].push(b);
      w += bw(b);
    }
  }
  return { rows, starts };
}

type Col = { s: BookStatus; label: string; list: Book[] };
type Dnd = { over: (s: BookStatus) => void; leave: (s: BookStatus) => void; drop: (s: BookStatus, id: string) => void; reorder: (id: string, targetId: string | null, after: boolean) => void; end: () => void } | null;
type Mark = { id: string; after: boolean } | null;

function Cabinet({ cols, expanded, onToggle, over, dnd, onOpen }: { cols: Col[]; expanded: Record<string, boolean>; onToggle: (s: BookStatus) => void; over: BookStatus | null; dnd: Dnd; onOpen: (b: Book) => void }) {
  const [inner, setInner] = useState<Record<string, number>>({});
  const [mark, setMark] = useState<Mark>(null); // where a dragged book would land on the In Pipeline shelf
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const pages = usePages(cols.flatMap((c) => c.list));
  const packed = cols.map((c) => {
    const { rows, starts } = pack(c.list, Math.max(60, (inner[c.s] ?? 300) - INSET * 2), pages);
    return { ...c, rows, starts, shown: expanded[c.s] ? rows.length : Math.min(rows.length, ROWS_VISIBLE) };
  });
  const level = wide ? Math.max(...packed.map((c) => c.shown)) : 0;

  return (
    <div className="relative select-none" aria-label="Bookshelf">
      {/* stepped crown moulding */}
      <div className="relative z-10 -mx-2 h-3 rounded-t-[4px] sm:-mx-3" style={{ ...wood("h", W.hi, W.light, 11), boxShadow: "inset 0 1px 0 rgba(255,230,195,.45), 0 2px 3px rgba(0,0,0,.5)" }} />
      <div className="relative -mx-1 h-2.5 sm:-mx-1.5" style={{ ...wood("h", W.mid, W.dark, 12), boxShadow: "inset 0 1px 0 rgba(255,220,180,.2), 0 2px 3px rgba(0,0,0,.5)" }} />
      <div className="relative h-7 px-3" style={{ ...wood("h", W.light, W.mid, 13), boxShadow: "inset 0 1px 0 rgba(255,225,190,.25), inset 0 -2px 3px rgba(0,0,0,.35)" }}>
        <span className="absolute inset-x-3 bottom-1.5 h-px bg-black/30" />
        <span className="absolute inset-x-3 bottom-1 h-px bg-[#ffd9a8]/15" />
      </div>

      {/* carcass */}
      <div
        className="grid gap-3 px-3 pb-3 pt-2 sm:gap-3.5 sm:px-3.5 md:grid-cols-[1.15fr_0.85fr_2fr]"
        style={{ ...wood("v", W.mid, "#6c3f20", 21), boxShadow: "inset 3px 0 0 rgba(255,220,180,.10), inset -3px 0 0 rgba(0,0,0,.35)" }}
      >
        {packed.map((c, ci) => {
          const rows = Math.max(c.shown, level, 1);
          return (
            <div key={c.s} className="flex min-w-0 flex-col">
              {/* brass plaque on the rail above the door */}
              <div className="mb-2 flex h-6 items-center justify-center">
                <span
                  className="relative inline-flex items-center gap-2 rounded-[2px] px-2.5 py-[2px] font-display text-[12px] font-bold uppercase tracking-[0.18em]"
                  style={{ background: "linear-gradient(180deg,#f4dc9c,#cfa24c 45%,#9a7028)", color: "#3a2412", boxShadow: "inset 0 1px 0 rgba(255,255,255,.65), inset 0 -1px 0 rgba(0,0,0,.35), 0 1px 2px rgba(0,0,0,.7)", textShadow: "0 1px 0 rgba(255,240,200,.5)" }}
                >
                  <Screw />
                  {c.label}
                  <span className="num text-[11px] opacity-70">{c.list.length}</span>
                  <Screw />
                </span>
              </div>

              {/* door: wooden frame with a glass pane over the bay */}
              <div
                className={`relative rounded-[3px] p-[9px] transition ${over === c.s ? "ring-2 ring-[#f4dc9c]" : ""}`}
                style={{ ...wood("v", "#8e5730", "#6e4020", 30 + ci), boxShadow: "0 0 0 1px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,225,190,.3), inset 0 -1px 0 rgba(0,0,0,.4), 0 6px 10px -4px rgba(0,0,0,.6)" }}
              >
                <Bay s={c.s} onWidth={(w) => setInner((p) => (p[c.s] === w ? p : { ...p, [c.s]: w }))} dnd={dnd}>
                  {Array.from({ length: rows }, (_, r) => (
                    <Shelf key={r} first={r === 0}>
                      {(c.rows[r] ?? []).map((b, i) => (
                        <Spine
                          key={b.id}
                          gapBefore={i > 0 && c.starts.has(b.id)}
                          b={b}
                          pages={pages[b.id]}
                          draggable={!!dnd}
                          onDragEnd={() => (setMark(null), dnd?.end())}
                          onClick={() => onOpen(b)}
                          mark={mark?.id === b.id ? (mark.after ? "after" : "before") : null}
                          sortable={
                            dnd && c.s === "pipeline"
                              ? {
                                  over: (after) => setMark((m) => (m?.id === b.id && m.after === after ? m : { id: b.id, after })),
                                  drop: (id, after) => (setMark(null), dnd.reorder(id, b.id, after)),
                                }
                              : null
                          }
                        />
                      ))}
                      {r === 0 && c.list.length === 0 && <span className="mb-8 ml-1 self-end text-xs italic text-[#e6c999]/55">{dnd ? "Drop a book here" : "Empty shelf"}</span>}
                    </Shelf>
                  ))}
                  <Glass />
                </Bay>
                {/* brass knob on the closing edge */}
                <span
                  className="absolute right-[2px] top-1/2 h-[11px] w-[11px] -translate-y-1/2 rounded-full"
                  style={{ background: "radial-gradient(circle at 35% 30%, #fff4cc, #d4a64e 45%, #7c5719 100%)", boxShadow: "0 2px 3px rgba(0,0,0,.7)" }}
                />
              </div>

              {c.rows.length > ROWS_VISIBLE && (
                <button
                  onClick={() => onToggle(c.s)}
                  className="mx-auto mt-2 rounded-full px-3 py-0.5 text-[11px] font-semibold"
                  style={{ background: "linear-gradient(180deg,#f4dc9c,#b8893f)", color: "#3a2412", boxShadow: "inset 0 1px 0 rgba(255,255,255,.55), 0 1px 3px rgba(0,0,0,.6)" }}
                >
                  {expanded[c.s] ? "Fewer shelves" : `All ${c.rows.length} shelves`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* base: moulding, plinth with a drawer pull, bun feet, floor shadow */}
      <div className="relative -mx-1 h-2.5 sm:-mx-1.5" style={{ ...wood("h", W.mid, W.dark, 41), boxShadow: "inset 0 1px 0 rgba(255,220,180,.25), 0 2px 3px rgba(0,0,0,.5)" }} />
      <div className="relative mx-1.5 h-8" style={{ ...wood("h", W.light, W.dark, 42), boxShadow: "inset 0 2px 0 rgba(255,225,185,.22), inset 0 -5px 8px rgba(0,0,0,.5)" }}>
        <span className="absolute left-1/2 top-1/2 h-2 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: "linear-gradient(180deg,#f4dc9c,#9a7028)", boxShadow: "0 2px 3px rgba(0,0,0,.7)" }} />
      </div>
      <div className="flex justify-between px-5">
        {[0, 1].map((i) => (
          <span key={i} className="h-3.5 w-10 rounded-b-[10px]" style={{ ...wood("h", W.dark, W.deep, 50 + i), boxShadow: "0 5px 6px rgba(0,0,0,.6)" }} />
        ))}
      </div>
      <div className="mx-8 -mt-1 h-4 rounded-[50%] bg-black/50 blur-md" aria-hidden />
    </div>
  );
}

function Screw() {
  return <span className="h-[6px] w-[6px] rounded-full" style={{ background: "radial-gradient(circle at 35% 35%, #fff3c9, #8a6326 70%)", boxShadow: "inset 0 0 0 .5px rgba(0,0,0,.4)" }} />;
}

/** Inside of the cabinet: dark back boards, warm light from the top, measures its width for packing */
function Bay({ s, onWidth, dnd, children }: { s: BookStatus; onWidth: (w: number) => void; dnd: Dnd; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onWidth);
  cb.current = onWidth;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => cb.current(Math.round(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      onDragOver={dnd ? (e) => (e.preventDefault(), dnd.over(s)) : undefined}
      onDragLeave={dnd ? () => dnd.leave(s) : undefined}
      onDrop={dnd ? (e) => (e.preventDefault(), dnd.drop(s, e.dataTransfer.getData("text/book"))) : undefined}
      className="relative overflow-hidden"
      style={{
        backgroundImage: `radial-gradient(120% 60px at 50% 0, rgba(255,196,120,.22), transparent 70%), ${tex("v", 7, true, 0.9)}, repeating-linear-gradient(90deg, transparent 0 54px, rgba(0,0,0,.5) 54px 55px, rgba(255,210,160,.05) 55px 56px), linear-gradient(180deg, #3a2213, #24140a)`,
        boxShadow: "inset 0 0 0 1px rgba(0,0,0,.7), inset 0 12px 18px rgba(0,0,0,.6), inset 10px 0 14px rgba(0,0,0,.55), inset -10px 0 14px rgba(0,0,0,.55)",
      }}
    >
      {children}
    </div>
  );
}

/** Glass pane: tint, two soft diagonal reflections and a bright bevel; clicks pass through to the books */
function Glass() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          "linear-gradient(112deg, rgba(255,255,255,.16) 0%, rgba(255,255,255,.05) 18%, transparent 19%, transparent 46%, rgba(255,255,255,.07) 47%, rgba(255,255,255,.02) 58%, transparent 59%), linear-gradient(180deg, rgba(190,220,235,.07), rgba(190,220,235,.02))",
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,.14), inset 1px 1px 0 2px rgba(255,255,255,.04)",
      }}
    />
  );
}

/** One shelf: spines standing on a plank with a lit top face and a grained front edge */
function Shelf({ first, children }: { first: boolean; children: ReactNode }) {
  return (
    <div className="relative">
      {!first && <span className="pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-black/65 to-transparent" aria-hidden />}
      <div className="relative flex items-end" style={{ height: ROW_H, gap: GAP, padding: `0 ${INSET}px` }}>
        {children}
      </div>
      <div className="relative h-[5px]" style={{ background: "linear-gradient(180deg,#5d371c,#93603a)" }} />
      <div className="relative h-[11px]" style={{ ...wood("h", "#ad7443", "#7a4a27", 60), boxShadow: "inset 0 1px 0 rgba(255,232,195,.5), 0 4px 5px rgba(0,0,0,.6)" }} />
    </div>
  );
}

/** A book standing up: cloth spine with title, series number and gilt bands; tap to see the cover */
function Spine({
  b,
  pages,
  draggable,
  onClick,
  onDragEnd,
  sortable,
  mark,
  gapBefore,
}: {
  gapBefore?: boolean;
  b: Book;
  pages?: number;
  draggable: boolean;
  onClick: () => void;
  onDragEnd: () => void;
  sortable: { over: (after: boolean) => void; drop: (id: string, after: boolean) => void } | null;
  mark: "before" | "after" | null;
}) {
  const { cloth, height, width } = spineOf(b, pages);
  const thin = width < 20;
  const [bg, fg, band] = cloth;
  const no = seriesNo(b);
  return (
    <button
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/book", b.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={onDragEnd}
      onDragOver={
        sortable
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              sortable.over(e.clientX > r.left + r.width / 2);
            }
          : undefined
      }
      onDrop={
        sortable
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              sortable.drop(e.dataTransfer.getData("text/book"), e.clientX > r.left + r.width / 2);
            }
          : undefined
      }
      onClick={onClick}
      title={[b.title, b.author && `by ${b.author}`, (b.pages ?? pages) && `${b.pages ?? pages} pages`, whenLabel(b)].filter(Boolean).join(" · ")}
      aria-label={b.title}
      className={`group relative shrink-0 rounded-[2px] transition-transform duration-200 hover:-translate-y-2 focus-visible:-translate-y-2 focus-visible:outline-none ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`}
      style={{
        width,
        height,
        marginLeft: gapBefore ? SET_GAP : undefined,
        background: `linear-gradient(90deg, rgba(0,0,0,.45) 0, rgba(0,0,0,.08) 18%, rgba(255,255,255,.16) 42%, rgba(255,255,255,.04) 58%, rgba(0,0,0,.18) 82%, rgba(0,0,0,.5) 100%), ${bg}`,
        boxShadow: "1px 0 0 rgba(0,0,0,.5), -1px 0 0 rgba(0,0,0,.3), 0 -1px 0 rgba(255,255,255,.12) inset",
      }}
    >
      {mark && (
        <span
          aria-hidden
          className={`pointer-events-none absolute -bottom-1 -top-3 z-10 w-[3px] rounded-full ${mark === "before" ? "-left-[3px]" : "-right-[3px]"}`}
          style={{ background: "#f4dc9c", boxShadow: "0 0 8px 2px rgba(244,220,156,.7)" }}
        />
      )}
      {/* gilt bands */}
      <span className="absolute inset-x-[3px] top-[7px] h-[2px] opacity-80" style={{ background: band }} />
      <span className="absolute inset-x-[3px] top-[11px] h-px opacity-60" style={{ background: band }} />
      <span className="absolute inset-x-[3px] bottom-[18px] h-px opacity-60" style={{ background: band }} />
      {/* title, reading top to bottom */}
      <span className="absolute inset-x-[3px] top-[16px] flex justify-center overflow-hidden" style={{ height: height - 40 }}>
        <span
          className={`font-display font-bold uppercase leading-[1.05] tracking-[0.03em] ${thin ? "text-[8.5px]" : "text-[9.5px]"}`}
          style={{ writingMode: "vertical-rl", color: fg, maxWidth: width - 6, maxHeight: height - 40, overflow: "hidden", textShadow: "0 1px 0 rgba(0,0,0,.25)", ...(width < 26 ? { whiteSpace: "nowrap", textOverflow: "ellipsis" } : {}) }}
        >
          {spineTitle(b)}
        </span>
      </span>
      {/* series number at the foot */}
      <span className={`num absolute inset-x-0 bottom-[4px] text-center font-bold leading-none ${thin ? "text-[7.5px]" : "text-[9px]"}`} style={{ color: band }}>
        {no ?? "•"}
      </span>
    </button>
  );
}
