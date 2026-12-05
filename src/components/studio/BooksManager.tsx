"use client";
import { useState } from "react";
import { ConfirmButton, Field, Toast, useToast } from "../ui";
import { BookCover } from "../books/BookCover";
import { newId, put, remove, saveError } from "@/lib/store";
import { compressImage } from "@/lib/image";
import { BOOK_STATUSES, useBooks, type Book, type BookStatus } from "@/lib/books";

type Draft = Book & { isNew: boolean; newImage?: string | null };

/** Studio > Books: books Ahaan has read, is reading, or plans to read. Shown in the Library on Home. */
export function BooksManager() {
  const books = useBooks() ?? [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();

  const start = (b?: Book) => {
    setErr(null);
    setDraft(b ? { ...b, link: b.link ?? "", isNew: false } : { id: newId(), title: "", author: "", link: "", status: "reading", createdAt: Date.now(), isNew: true });
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.title.trim()) return setErr("Add the name of the book.");
    if (!draft.author.trim()) return setErr("Add the author.");
    const link = (draft.link ?? "").trim();
    if (link && !/^https?:\/\//i.test(link)) return setErr("The store link should start with https://");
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

  const move = async (b: Book, status: BookStatus) => {
    const { id, ...rest } = b;
    await put("books", id, { ...rest, status, updatedAt: Date.now() });
  };

  const coverSrc = draft ? (draft.newImage === null ? null : draft.newImage) : undefined;

  return (
    <div className="space-y-6">
      <Toast text={toast} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-ink-2">Books appear in the Library on Home, on the shelf for their status.</p>
        {!draft && (
          <button className="btn btn-primary" onClick={() => start()}>
            + Add book
          </button>
        )}
      </div>

      {draft && (
        <section className="card grid gap-5 p-5 sm:grid-cols-[160px_1fr] sm:p-6">
          <div>
            <p className="mb-2 text-sm font-semibold">Front cover</p>
            <label className="group relative block w-[140px] cursor-pointer overflow-hidden rounded-md border border-dashed border-line-2">
              {coverSrc || (draft.imageId && draft.newImage !== null) ? (
                <BookCover imageId={coverSrc ? undefined : draft.imageId} src={coverSrc ?? undefined} title={draft.title || "Book"} author={draft.author} />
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
            <h2 className="font-display text-2xl font-bold uppercase sm:col-span-2">{draft.isNew ? "Add a book" : "Edit book"}</h2>
            <Field label="Name of book">
              <input className="field w-full px-3 py-2" placeholder="e.g. The Hobbit" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Author">
              <input className="field w-full px-3 py-2" placeholder="e.g. J. R. R. Tolkien" value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} />
            </Field>
            <Field label="Store link" hint="optional" className="sm:col-span-2">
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
                    onClick={() => setDraft({ ...draft, status: k })}
                    className={`flex-1 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition sm:flex-none ${draft.status === k ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2 sm:col-span-2">
              {err && <span className="text-sm text-bad">{err}</span>}
              <span className="flex-1" />
              <button className="btn btn-ghost" onClick={() => setDraft(null)} disabled={busy}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={save} disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </section>
      )}

      {BOOK_STATUSES.map(([s, label]) => {
        const list = books.filter((b) => b.status === s);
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
                    <BookCover imageId={b.imageId} title={b.title} author={b.author} className="w-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{b.title}</p>
                      <p className="truncate text-xs text-ink-2">
                        {b.author}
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
