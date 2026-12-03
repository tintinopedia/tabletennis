"use client";
import { useState, type ReactNode } from "react";
import { ConfirmButton, Field, Toast, useToast } from "../ui";
import { newId, put, remove, saveError, type Coll } from "@/lib/store";

export type FieldDef = {
  key: string;
  label: string;
  type?: "text" | "date" | "time" | "number" | "select" | "textarea" | "url";
  options?: readonly string[];
  hint?: string;
  required?: boolean;
  wide?: boolean;
  placeholder?: string;
};

type Row = Record<string, unknown> & { id: string };

/** Small list + form editor for one Firestore collection */
export function RecordEditor<T extends Row>({
  coll,
  title,
  sub,
  rows,
  fields,
  blank,
  summary,
  addLabel = "Add",
}: {
  coll: Coll;
  title: string;
  sub?: string;
  rows: T[];
  fields: FieldDef[];
  blank: () => Omit<T, "id">;
  summary: (r: T) => ReactNode;
  addLabel?: string;
}) {
  const [draft, setDraft] = useState<Row | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();

  const set = (k: string, v: unknown) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const save = async () => {
    if (!draft) return;
    for (const f of fields) {
      const v = draft[f.key];
      if (f.required && (v == null || String(v).trim() === "")) return setErr(`${f.label} is required.`);
      if (f.type === "url" && v && !/^https?:\/\//.test(String(v).trim())) return setErr(`${f.label} must start with https://`);
    }
    setErr(null);
    const clean: Record<string, unknown> = { ...draft };
    for (const f of fields) {
      if (f.type === "number") clean[f.key] = draft[f.key] === "" || draft[f.key] == null ? null : Number(draft[f.key]);
      else if (typeof clean[f.key] === "string") clean[f.key] = (clean[f.key] as string).trim();
    }
    try {
      await put(coll, draft.id, { ...clean, createdAt: (draft.createdAt as number) ?? Date.now() });
      showToast("Saved");
      setDraft(null);
    } catch (e) {
      setErr(saveError(e));
    }
  };

  return (
    <section className="card p-5">
      <Toast text={toast} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h2 className="font-display text-2xl font-bold uppercase">{title}</h2>
          {sub && <p className="text-sm text-muted">{sub}</p>}
        </div>
        {!draft && (
          <button
            className="btn btn-primary"
            onClick={() => {
              setIsNew(true);
              setErr(null);
              setDraft({ ...(blank() as Record<string, unknown>), id: newId(), createdAt: Date.now() });
            }}
          >
            {addLabel}
          </button>
        )}
      </div>

      {draft && (
        <div className="mt-4 grid gap-3 rounded-xl border border-table/40 bg-table/5 p-4 sm:grid-cols-2">
          {fields.map((f) => {
            const v = draft[f.key] == null ? "" : String(draft[f.key]);
            const input =
              f.type === "select" ? (
                <select className="field w-full px-3 py-2" value={v} onChange={(e) => set(f.key, e.target.value)}>
                  {!f.required && <option value="">-</option>}
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea rows={3} className="field w-full px-3 py-2" placeholder={f.placeholder} value={v} onChange={(e) => set(f.key, e.target.value)} />
              ) : (
                <input
                  type={f.type === "url" ? "url" : f.type ?? "text"}
                  inputMode={f.type === "number" ? "decimal" : undefined}
                  className="field w-full px-3 py-2"
                  placeholder={f.placeholder ?? (f.type === "url" ? "https://" : undefined)}
                  value={v}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              );
            return (
              <Field key={f.key} label={f.label} hint={f.hint} className={f.wide || f.type === "textarea" ? "sm:col-span-2" : ""}>
                {input}
              </Field>
            );
          })}
          <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2">
            {err && <span className="mr-auto text-sm text-bad">{err}</span>}
            <button className="btn btn-ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={save}>
              {isNew ? "Add" : "Save"}
            </button>
          </div>
        </div>
      )}

      <ul className="mt-4 divide-y divide-line">
        {rows.length === 0 && <li className="py-6 text-center text-sm text-muted">Nothing here yet.</li>}
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1">{summary(r)}</div>
            <button
              className="btn btn-ghost !px-3 !py-1 text-xs"
              onClick={() => {
                setIsNew(false);
                setErr(null);
                setDraft({ ...r });
              }}
            >
              Edit
            </button>
            <ConfirmButton label="Delete" onConfirm={() => remove(coll, r.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
