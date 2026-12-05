"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmButton, Field, Toast, Toggle, useToast } from "../ui";
import { BookCover } from "../books/BookCover";
import { newId, put, remove, saveError } from "@/lib/store";
import { compressImage } from "@/lib/image";
import { BOOK_STATUSES, dateLabel, moveBook, needsDate, shelfOrder, thisMonth, useBooks, useCoverBackfill, whenLabel, type Book, type BookStatus } from "@/lib/books";
import { BOOK_SETS, presetBooks } from "@/lib/bookSets";
import { lookupBook } from "@/lib/covers";

type Draft = Book & { isNew: boolean; newImage?: string | null };

/** Studio > Books: books Ahaan has read, is reading, or plans to read. Shown in the Library on Home. */
export function BooksManager() {
  const all = useBooks();
  const books = all ?? [];
  useCoverBackfill(all, true);
  const [finding, setFinding] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();

  const start = (b?: Book, status?: BookStatus) => {
    setErr(null);
    if (!b) return setDraft({ id: newId(), title: "", author: "", series: "", link: "", status: "reading", readOn: thisMonth(), coverUrl: "", createdAt: Date.now(), isNew: true });
    const st = status ?? b.status;
    setDraft({ ...b, series: b.series ?? "", link: b.link ?? "", coverUrl: b.coverUrl ?? "", status: st, readOn: st === b.status ? b.readOn ?? "" : thisMonth(), isNew: false });
  };

  // Book sets not yet on the shelves (fixed ids, so nothing is added twice)
  const missing = presetBooks(thisMonth()).filter((p) => !books.some((b) => b.id === p.id));
  const addSets = async () => {
    setBusy(true);
    try {
      for (const p of missing) await put("books", p.id, { ...p, updatedAt: Date.now() });
      showToast(`Added ${missing.length} book${missing.length === 1 ? "" : "s"}`);
    } catch (e) {
      setErr(saveError(e));
    } finally {
      setBusy(false);
    }
  };
  const setHidden = async (b: Book, hidden: boolean) => {
    const { id, ...rest } = b;
    try {
      await put("books", id, { ...rest, hidden, updatedAt: b.updatedAt ?? b.createdAt });
    } catch (e) {
      setErr(saveError(e));
    }
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.title.trim()) return setErr("Add the name of the book.");
    if (!draft.author.trim()) return setErr("Add the author.");
    const link = (draft.link ?? "").trim();
    if (link && !/^https?:\/\//i.test(link)) return setErr("The store link should start with https://");
    if ((draft.coverUrl ?? "").trim() && !/^https?:\/\//i.test((draft.coverUrl ?? "").trim())) return setErr("The cover link should start with https://");
    if (needsDate(draft.status) && !draft.readOn) return setErr(draft.status === "read" ? "Add the month it was read." : "Add the month he started reading it.");
    setErr(null);
    setBusy(true);
    try {
      let imageId = draft.imageId;
      if (draft.newImage) {
        imageId = newId();
        await put("images", imageId, { data: draft.newImage, createdAt: Date.now() });
      }
      const doc: Omit<Book, "id"> = { title: draft.title.trim(), author: draft.author.trim(), status: draft.status, createdAt: draft.createdAt, updatedAt: Date.now() };
      if (link) doc.link = link;
      if (draft.series?.trim()) doc.series = draft.series.trim();
      const cover = (draft.coverUrl ?? "").trim();
      if (cover) doc.coverUrl = cover;
      else if (books.find((x) => x.id === draft.id)?.coverUrl || draft.coverChecked) doc.coverChecked = true; // cleared on purpose: don't look one up again
      if (needsDate(draft.status) && draft.readOn) doc.readOn = draft.readOn;
      if (draft.hidden) doc.hidden = true;
      if (draft.pages) doc.pages = draft.pages;
      else if (books.find((x) => x.id === draft.id)?.pages || draft.pagesChecked) doc.pagesChecked = true;
      if (imageId && draft.newImage !== null) doc.imageId = imageId;
      await put("books", draft.id, doc);
      const old = books.find((b) => b.id === draft.id)?.imageId;
      if (old && old !== doc.imageId) remove("images", old).catch(() => {});
      setDraft(null);
      showToast(draft.isNew ? "Book added" : "Book saved");
    } catch (e) {
      setErr(saveError(e));
    } finally {
      setBusy(false);
    }
  };

  const del = async (b: Book) => {
    await remove("books", b.id);
    if (b.imageId) remove("images", b.imageId).catch(() => {});
    if (draft?.id === b.id) setDraft(null);
  };

  // Moving to Read / Currently Reading asks for the month, so it opens the form
  const move = async (b: Book, status: BookStatus) => {
    if (needsDate(status)) return start(b, status);
    try {
      await moveBook(b, status);
    } catch (e) {
      setErr(saveError(e));
    }
  };

  const coverSrc = draft ? (draft.newImage === null ? null : draft.newImage) : undefined;

  return (
    <div className="space-y-6">
      <Toast text={toast} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-ink-2">Books appear in the Library on Home, on the shelf for their status. Turn off &quot;On Home shelf&quot; to keep a book here only.</p>
        <button className="btn btn-primary" onClick={() => start()}>
          + Add book
        </button>
      </div>

      {missing.length > 0 && (
        <section className="card flex flex-wrap items-center gap-3 border-ball/40 p-5">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Book sets</p>
            <p className="text-sm text-ink-2">
              {[...new Set(missing.map((m) => BOOK_SETS.find((x) => m.id.startsWith(`set-${x.key}-`))?.name))].join(", ")}. {missing.length} book{missing.length === 1 ? "" : "s"} to add{missing.some((m) => m.status === "reading") ? ": Edge of Destruction to Currently Reading, the rest to In Pipeline" : " to In Pipeline"}.
            </p>
          </div>
          <button className="btn btn-primary" onClick={addSets} disabled={busy}>
            {busy ? "Adding…" : `Add ${missing.length} book${missing.length === 1 ? "" : "s"}`}
          </button>
        </section>
      )}
      {err && !draft && <p className="text-sm text-bad">{err}</p>}

      {draft && (
        <Drawer
          title={draft.isNew ? "Add a book" : "Edit book"}
          subtitle={draft.isNew ? undefined : draft.title}
          onClose={() => !busy && setDraft(null)}
          footer={
            <>
              {err && <span className="min-w-0 flex-1 text-sm text-bad">{err}</span>}
              <span className="flex-1" />
              <button className="btn btn-ghost" onClick={() => setDraft(null)} disabled={busy}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={save} disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
            </>
          }
        >
        <section className="grid gap-5">
          <div>
            <p className="mb-2 text-sm font-semibold">Front cover</p>
            <label className="group relative block w-[120px] cursor-pointer overflow-hidden rounded-md border border-dashed border-line-2">
              {coverSrc || (draft.imageId && draft.newImage !== null) ? (
                <BookCover imageId={coverSrc ? undefined : draft.imageId} src={coverSrc ?? undefined} title={draft.title || "Book"} author={draft.author} />
              ) : draft.coverUrl ? (
                <BookCover coverUrl={draft.coverUrl} lookup={false} title={draft.title || "Book"} author={draft.author} />
              ) : (
                <span className="grid aspect-[2/3] place-items-center bg-card-2 p-2 text-center text-sm text-muted">
                  Tap to upload
                  <br />
                  PNG or JPG
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-paper/80 py-1.5 text-center text-xs font-medium">{coverSrc || (draft.imageId && draft.newImage !== null) ? "Change image" : "Upload image"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    const data = await compressImage(f);
                    setDraft((d) => (d ? { ...d, newImage: data } : d));
                    setErr(null);
                  } catch (er) {
                    setErr((er as Error).message);
                  }
                }}
              />
            </label>
            {(coverSrc || (draft.imageId && draft.newImage !== null)) && (
              <button className="mt-2 text-xs text-bad hover:underline" onClick={() => setDraft({ ...draft, newImage: null })}>
                Remove image
              </button>
            )}
          </div>

          <div className="grid content-start gap-3 sm:grid-cols-2">
            <Field label="Name of book">
              <input className="field w-full px-3 py-2" placeholder="e.g. The Hobbit" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Author">
              <input className="field w-full px-3 py-2" placeholder="e.g. J. R. R. Tolkien" value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} />
            </Field>
            <Field label="Series" hint="optional, e.g. Famous Five #3">
              <input className="field w-full px-3 py-2" value={draft.series ?? ""} onChange={(e) => setDraft({ ...draft, series: e.target.value })} />
            </Field>
            <Field label="Store link" hint="optional">
              <input type="url" className="field w-full px-3 py-2" placeholder="https://www.amazon.in/..." value={draft.link ?? ""} onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <p className="text-sm font-semibold">Status</p>
              <div className="mt-1 flex flex-wrap gap-1 rounded-full border border-line bg-card p-1 sm:w-fit" role="radiogroup" aria-label="Status">
                {BOOK_STATUSES.map(([k, label]) => (
                  <button
                    key={k}
                    role="radio"
                    aria-checked={draft.status === k}
                    onClick={() => setDraft({ ...draft, status: k, readOn: draft.readOn || (needsDate(k) ? thisMonth() : "") })}
                    className={`flex-1 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition sm:flex-none ${draft.status === k ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <p className="text-sm font-semibold">
                Cover from the internet <span className="text-xs font-normal text-muted">used when no image is uploaded</span>
              </p>
              <div className="mt-1 flex gap-2">
                <input className="field min-w-0 flex-1 px-3 py-2" placeholder="https://covers.openlibrary.org/..." value={draft.coverUrl ?? ""} onChange={(e) => setDraft({ ...draft, coverUrl: e.target.value })} />
                <button
                  type="button"
                  className="btn btn-ghost shrink-0"
                  disabled={finding || !draft.title.trim()}
                  onClick={async () => {
                    setFinding(true);
                    const info = await lookupBook(draft.title.trim(), draft.author.trim());
                    setFinding(false);
                    setDraft((d) => (d ? { ...d, coverUrl: info.cover ?? d.coverUrl, pages: d.pages || info.pages || undefined } : d));
                    if (!info.cover) setErr("No cover found online. Upload a photo or paste an image link.");
                  }}
                >
                  {finding ? "Finding…" : "Find online"}
                </button>
              </div>
            </div>
            <Field label="Pages" hint="sets the spine's thickness on the shelf">
              <input
                type="number"
                min={1}
                className="field w-full px-3 py-2"
                placeholder="found online if left empty"
                value={draft.pages ?? ""}
                onChange={(e) => setDraft({ ...draft, pages: e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : undefined })}
              />
            </Field>
            {needsDate(draft.status) && (
              <Field label={dateLabel(draft.status)} hint="month and year">
                <input type="month" className="field w-full px-3 py-2" max={thisMonth()} value={draft.readOn ?? ""} onChange={(e) => setDraft({ ...draft, readOn: e.target.value })} />
              </Field>
            )}
            <div className="flex items-end sm:col-span-2">
              <Toggle checked={!draft.hidden} onChange={(v) => setDraft({ ...draft, hidden: !v })} label="Show on the Home library shelf" />
            </div>
          </div>
        </section>
        </Drawer>
      )}

      {BOOK_STATUSES.map(([s, label]) => {
        const list = shelfOrder(books.filter((b) => b.status === s), s);
        return (
          <section key={s} className="card p-5">
            <h2 className="font-display text-xl font-bold uppercase">
              {label} <span className="num text-sm font-semibold text-muted">{list.length}</span>
            </h2>
            {list.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No books here yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {list.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 py-3">
                    <BookCover imageId={b.imageId} coverUrl={b.coverUrl} lookup={!b.coverChecked} title={b.title} author={b.author} series={b.series} className={`w-12 shrink-0 ${b.hidden ? "opacity-40" : ""}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{b.title}</p>
                      <p className="truncate text-xs text-ink-2">
                        {[b.series, b.author, b.pages && `${b.pages} pages`, whenLabel(b)].filter(Boolean).join(" · ")}
                        {needsDate(b.status) && !b.readOn && <span className="text-warn"> · month missing</span>}
                        {b.link && (
                          <>
                            {" · "}
                            <a href={b.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
                              Store
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                    <select aria-label="Move to" className="field hidden px-2 py-1 text-xs sm:block" value={b.status} onChange={(e) => move(b, e.target.value as BookStatus)}>
                      {BOOK_STATUSES.map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <span className="hidden sm:inline-flex">
                      <Toggle checked={!b.hidden} onChange={(v) => setHidden(b, !v)} label={<span className="text-xs">On Home shelf</span>} />
                    </span>
                    <button className="btn btn-ghost !px-3 !py-1 text-xs" onClick={() => start(b)}>
                      Edit
                    </button>
                    <ConfirmButton label="Delete" confirm="Delete?" onConfirm={() => del(b)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Side drawer for the book form: slides in from the right, header and Save stay in view, Esc or the backdrop closes it */
function Drawer({ title, subtitle, onClose, footer, children }: { title: string; subtitle?: string; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-line-2 bg-card shadow-2xl [animation:drawer-in_.25s_ease-out]">
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-bold uppercase">{title}</h2>
            {subtitle && <p className="truncate text-sm text-ink-2">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 transition hover:bg-card-2 hover:text-ink">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        <footer className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3">{footer}</footer>
      </aside>
    </div>
  );
}
