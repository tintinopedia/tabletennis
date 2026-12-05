"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BookCover } from "./BookCover";
import { useAuth } from "@/components/AuthProvider";
import { saveError } from "@/lib/store";
import { BOOK_STATUSES, dateLabel, moveBook, needsDate, shelfOrder, thisMonth, useBooks, useCoverBackfill, whenLabel, type Book, type BookStatus } from "@/lib/books";

const ROW = 136; // px per shelf row (book + plank)
const PLANK = 16;
const ROWS_SHOWN = 3; // rows before "Show all"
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
  const drop = (s: BookStatus, id: string) => {
    setOver(null);
    const b = books.find((x) => x.id === id);
    if (!b || b.status === s) return;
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
          {user && <span className="ml-2 hidden text-xs md:inline">· drag a book to move it</span>}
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
              {whenLabel(open) && <p className="mt-1 text-sm text-ink-2">{whenLabel(open)}</p>}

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

/** Wood grain as an SVG noise texture: streaks run along x for "h", along y for "v" */
const grain = (dir: "h" | "v", strength = 1, seed = 3) => {
  const f = dir === "h" ? "0.006 0.22" : "0.22 0.006";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='480' height='480'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='4' seed='${seed}'/><feColorMatrix values='0 0 0 0 0.16 0 0 0 0 0.08 0 0 0 0 0.03 0 0 0 ${1.6 * strength} ${-0.62 * strength}'/></filter><rect width='100%' height='100%' filter='url(%23g)'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/</g, "%3C").replace(/>/g, "%3E").replace(/#/g, "%23").replace(/"/g, "'")}")`;
};
const WOOD = { light: "#a26a3c", mid: "#83512b", dark: "#5c361b", deep: "#3a2110" };
const woodH = (top = WOOD.light, bottom = WOOD.mid) => ({ backgroundImage: `${grain("h")}, linear-gradient(180deg, ${top}, ${bottom})` });
const woodV = (l = WOOD.mid, r = WOOD.dark) => ({ backgroundImage: `${grain("v")}, linear-gradient(90deg, ${l}, ${r})` });

const BOOK_W = 72;
const GAP = 10;
const PAD = 14;

type Col = { s: BookStatus; label: string; list: Book[] };
type Dnd = { over: (s: BookStatus) => void; leave: (s: BookStatus) => void; drop: (s: BookStatus, id: string) => void; end: () => void } | null;

function Cabinet({ cols, expanded, onToggle, over, dnd, onOpen }: { cols: Col[]; expanded: Record<string, boolean>; onToggle: (s: BookStatus) => void; over: BookStatus | null; dnd: Dnd; onOpen: (b: Book) => void }) {
  // books per shelf in each compartment (measured), and whether the compartments sit side by side
  const [perRow, setPerRow] = useState<Record<string, number>>({});
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const rowsOf = (c: Col) => {
    const n = Math.max(1, perRow[c.s] ?? 4);
    const need = Math.max(1, Math.ceil(c.list.length / n));
    return { need, shown: expanded[c.s] ? need : Math.min(need, ROWS_SHOWN) };
  };
  // side by side, every compartment gets the same number of shelves so the planks line up
  const level = wide ? Math.max(...cols.map((c) => rowsOf(c).shown)) : 0;

  return (
    <div className="relative mx-auto select-none" aria-label="Bookshelf">
      {/* crown moulding */}
      <div className="relative -mx-1.5 h-5 rounded-t-md sm:-mx-2.5 sm:h-6" style={{ ...woodH("#b07644", WOOD.mid), boxShadow: "inset 0 2px 0 rgba(255,225,185,.35), inset 0 -3px 4px rgba(0,0,0,.35), 0 3px 6px rgba(0,0,0,.45)" }} />
      <div className="relative -mx-0.5 h-2.5 sm:-mx-1" style={{ ...woodH(WOOD.dark, WOOD.deep), boxShadow: "inset 0 1px 0 rgba(255,220,180,.18), 0 2px 4px rgba(0,0,0,.5)" }} />

      {/* carcass: side posts and dividers are the wood showing between the compartments */}
      <div className="grid gap-3.5 p-3.5 sm:gap-4 sm:p-4 md:grid-cols-[1.4fr_1fr_1.6fr]" style={{ ...woodV(WOOD.mid, "#6e4222"), boxShadow: "inset 2px 0 0 rgba(255,220,180,.12), inset -2px 0 0 rgba(0,0,0,.35)" }}>
        {cols.map((c) => {
          const { need, shown } = rowsOf(c);
          const rows = Math.max(shown, level, 1);
          const n = Math.max(1, perRow[c.s] ?? 4);
          return (
            <div key={c.s} className="flex min-w-0 flex-col">
              {/* brass plaque on the top rail */}
              <div className="mb-2.5 flex items-center justify-center">
                <span
                  className="relative inline-flex items-center gap-2 rounded-[3px] px-3 py-[3px] font-display text-[13px] font-bold uppercase tracking-[0.16em]"
                  style={{ background: "linear-gradient(180deg,#f1d58f,#c89a45 45%,#9c7329)", color: "#3a2412", boxShadow: "inset 0 1px 0 rgba(255,255,255,.6), inset 0 -1px 0 rgba(0,0,0,.35), 0 1px 2px rgba(0,0,0,.6)", textShadow: "0 1px 0 rgba(255,240,200,.5)" }}
                >
                  <Screw />
                  {c.label}
                  <span className="num rounded-sm bg-[#3a2412]/15 px-1 text-[11px]">{c.list.length}</span>
                  <Screw />
                </span>
              </div>

              {/* recessed back panel */}
              <Bay
                s={c.s}
                onCols={(k) => setPerRow((p) => (p[c.s] === k ? p : { ...p, [c.s]: k }))}
                highlight={over === c.s}
                dnd={dnd}
              >
                {Array.from({ length: rows }, (_, r) => (
                  <Row key={r} first={r === 0}>
                    {c.list.slice(r * n, r * n + n).map((b) => (
                      <button
                        key={b.id}
                        draggable={!!dnd}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/book", b.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => dnd?.end()}
                        onClick={() => onOpen(b)}
                        title={[b.title, b.author && `by ${b.author}`, whenLabel(b)].filter(Boolean).join(" · ")}
                        className={`relative shrink-0 transition-transform duration-200 hover:-translate-y-2 focus-visible:-translate-y-2 ${dnd ? "cursor-grab active:cursor-grabbing" : ""}`}
                        style={{ width: BOOK_W }}
                      >
                        <BookCover imageId={b.imageId} coverUrl={b.coverUrl} lookup={!b.coverChecked} title={b.title} author={b.author} series={b.series} className="shadow-[4px_2px_6px_rgba(0,0,0,.65),1px_0_0_rgba(255,255,255,.08)]" />
                      </button>
                    ))}
                    {r === 0 && c.list.length === 0 && <span className="self-center pb-6 text-xs italic text-[#c9a77a]/60">{dnd ? "Drop a book here" : "Empty shelf"}</span>}
                  </Row>
                ))}
              </Bay>

              {need > ROWS_SHOWN && (
                <button
                  onClick={() => onToggle(c.s)}
                  className="mx-auto mt-2.5 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold"
                  style={{ background: "linear-gradient(180deg,#f1d58f,#b8893f)", color: "#3a2412", boxShadow: "inset 0 1px 0 rgba(255,255,255,.55), 0 1px 3px rgba(0,0,0,.6)" }}
                >
                  {expanded[c.s] ? "Show less" : `Show all ${c.list.length}`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* plinth and feet */}
      <div className="relative -mx-0.5 h-3 sm:-mx-1" style={{ ...woodH(WOOD.dark, WOOD.deep), boxShadow: "inset 0 1px 0 rgba(255,220,180,.2)" }} />
      <div className="relative mx-2 h-7 sm:h-8" style={{ ...woodH(WOOD.mid, WOOD.dark), boxShadow: "inset 0 2px 0 rgba(255,225,185,.2), inset 0 -4px 6px rgba(0,0,0,.45)" }}>
        <span className="absolute left-1/2 top-1/2 h-2 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: "linear-gradient(180deg,#f1d58f,#9c7329)", boxShadow: "0 1px 2px rgba(0,0,0,.7)" }} />
      </div>
      <div className="flex justify-between px-4">
        <span className="h-3 w-9 rounded-b-md" style={{ ...woodH(WOOD.dark, WOOD.deep), boxShadow: "0 4px 6px rgba(0,0,0,.6)" }} />
        <span className="h-3 w-9 rounded-b-md" style={{ ...woodH(WOOD.dark, WOOD.deep), boxShadow: "0 4px 6px rgba(0,0,0,.6)" }} />
      </div>
      <div className="mx-6 h-3 rounded-[50%] bg-black/40 blur-md" aria-hidden />
    </div>
  );
}

function Screw() {
  return <span className="h-[7px] w-[7px] rounded-full" style={{ background: "radial-gradient(circle at 35% 35%, #fff3c9, #8a6326 70%)", boxShadow: "inset 0 0 0 .5px rgba(0,0,0,.4)" }} />;
}

/** Recessed back of one compartment: dark vertical boards in shadow, measures how many books fit on a shelf */
function Bay({ s, onCols, highlight, dnd, children }: { s: BookStatus; onCols: (n: number) => void; highlight: boolean; dnd: Dnd; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => onCols(Math.max(1, Math.floor((el.clientWidth - PAD * 2 + GAP) / (BOOK_W + GAP))));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onCols]);
  const style: CSSProperties = {
    backgroundImage: `${grain("v", 0.8, 7)}, repeating-linear-gradient(90deg, transparent 0 46px, rgba(0,0,0,.45) 46px 47px, rgba(255,210,160,.05) 47px 48px), linear-gradient(180deg, #2c190c, #1f1108)`,
    boxShadow: "inset 0 10px 16px rgba(0,0,0,.75), inset 8px 0 12px rgba(0,0,0,.55), inset -8px 0 12px rgba(0,0,0,.55), inset 0 0 0 1px rgba(0,0,0,.6)",
  };
  return (
    <div
      ref={ref}
      onDragOver={dnd ? (e) => (e.preventDefault(), dnd.over(s)) : undefined}
      onDragLeave={dnd ? () => dnd.leave(s) : undefined}
      onDrop={dnd ? (e) => (e.preventDefault(), dnd.drop(s, e.dataTransfer.getData("text/book"))) : undefined}
      className={`flex flex-col rounded-[2px] transition ${highlight ? "outline outline-2 outline-offset-2 outline-[#f1d58f]" : ""}`}
      style={style}
    >
      {children}
    </div>
  );
}

/** One shelf: books standing on a plank with a lit top face, a grained front edge, and a shadow on the board below */
function Row({ first, children }: { first: boolean; children: ReactNode }) {
  return (
    <div className="relative">
      {!first && <span className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-black/60 to-transparent" aria-hidden />}
      <div className="relative flex items-end" style={{ height: ROW - PLANK, gap: GAP, padding: `0 ${PAD}px` }}>
        {children}
      </div>
      {/* plank: top face then front edge */}
      <div className="relative h-[4px]" style={{ background: "linear-gradient(180deg,#6a4123,#8f5c33)" }} />
      <div className="relative" style={{ height: PLANK - 4, ...woodH("#a8703f", "#7a4a27"), boxShadow: "inset 0 1px 0 rgba(255,230,190,.45), 0 3px 4px rgba(0,0,0,.55)" }} />
    </div>
  );
}
