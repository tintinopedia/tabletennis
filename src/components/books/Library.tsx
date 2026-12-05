"use client";
import { useState } from "react";
import { BookCover } from "./BookCover";
import { BOOK_STATUSES, useBooks, type Book, type BookStatus } from "@/lib/books";

const ROW = 128; // px per shelf row (book + plank)
const PLANK = 12;

/** Home: Ahaan's bookshelf, a three-door wardrobe split into Read, Currently Reading and In Pipeline */
export function Library() {
  const books = useBooks();
  const [open, setOpen] = useState<Book | null>(null);
  if (!books || books.length === 0) return null;
  const by = (s: BookStatus) => books.filter((b) => b.status === s);
  const order: BookStatus[] = ["read", "reading", "pipeline"];

  return (
    <section aria-labelledby="library-title" id="library" className="scroll-mt-24">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Books</p>
          <h2 id="library-title" className="font-display text-2xl font-bold uppercase tracking-wide">
            Library
          </h2>
        </div>
        <p className="num text-sm text-muted">
          {by("read").length} read · {by("reading").length} reading · {by("pipeline").length} next
        </p>
      </div>

      {/* Wardrobe frame */}
      <div
        className="rounded-2xl p-2.5 shadow-2xl sm:p-3"
        style={{ background: "linear-gradient(180deg,#6b4428,#4a2c18 60%,#3a2212)", boxShadow: "inset 0 1px 0 rgba(255,220,180,.25), 0 20px 40px -20px rgba(0,0,0,.8)" }}
      >
        <div className="grid gap-2.5 sm:gap-3 md:grid-cols-[1.6fr_1fr_1.2fr]">
          {order.map((s) => {
            const list = by(s);
            const label = BOOK_STATUSES.find(([k]) => k === s)![1];
            return (
              <div key={s} className="flex min-w-0 flex-col overflow-hidden rounded-lg" style={{ boxShadow: "inset 0 0 0 1px rgba(0,0,0,.5), inset 0 8px 18px rgba(0,0,0,.6)" }}>
                {/* name plate */}
                <div className="flex items-center justify-between px-3 py-2" style={{ background: "linear-gradient(180deg,#2a180c,#1f1209)" }}>
                  <span className="rounded-sm px-2 py-0.5 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#f3d9a4]" style={{ background: "linear-gradient(180deg,#b8893f,#8a6326)", color: "#2a180c" }}>
                    {label}
                  </span>
                  <span className="num text-xs font-semibold text-[#d8b98a]">{list.length}</span>
                </div>
                {/* shelves */}
                <div
                  className="grid flex-1 content-start gap-x-2.5 px-3"
                  style={{
                    gridTemplateColumns: "repeat(auto-fill, minmax(62px, 1fr))",
                    gridAutoRows: `${ROW}px`,
                    minHeight: ROW,
                    backgroundColor: "#24150b",
                    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${ROW - PLANK}px, #8a5a33 ${ROW - PLANK}px ${ROW - PLANK + 2}px, #6b4226 ${ROW - PLANK + 2}px ${ROW - 3}px, #2b190d ${ROW - 3}px ${ROW}px), linear-gradient(90deg, rgba(0,0,0,.35), transparent 15%, transparent 85%, rgba(0,0,0,.35))`,
                  }}
                >
                  {list.length === 0 && <p className="col-span-full self-center text-center text-xs text-[#c9a77a]/70">Empty shelf</p>}
                  {list.map((b) => (
                    <button
                      key={b.id}
                      onClick={() => setOpen(b)}
                      title={`${b.title}${b.author ? ` by ${b.author}` : ""}`}
                      className="group relative self-end justify-self-center pb-[12px] transition-transform hover:-translate-y-1.5 focus-visible:-translate-y-1.5"
                      style={{ width: 72 }}
                    >
                      <BookCover imageId={b.imageId} title={b.title} author={b.author} className="shadow-[3px_4px_8px_rgba(0,0,0,.7)]" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => setOpen(null)} role="dialog" aria-modal aria-label={open.title}>
          <div className="card flex w-full max-w-md gap-4 p-5" onClick={(e) => e.stopPropagation()}>
            <BookCover imageId={open.imageId} title={open.title} author={open.author} className="w-28 shrink-0 shadow-xl" />
            <div className="min-w-0 flex-1">
              <p className="eyebrow">{BOOK_STATUSES.find(([k]) => k === open.status)?.[1]}</p>
              <h3 className="font-display text-2xl font-bold uppercase leading-tight">{open.title}</h3>
              {open.author && <p className="mt-1 text-sm text-ink-2">by {open.author}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {open.link && (
                  <a href={open.link} target="_blank" rel="noopener noreferrer" className="btn btn-primary text-sm">
                    View in store ↗
                  </a>
                )}
                <button className="btn btn-ghost text-sm" onClick={() => setOpen(null)}>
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
