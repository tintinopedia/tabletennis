"use client";
import { useState } from "react";
import { ConfirmButton, Field, Toast, Toggle, useToast } from "../ui";
import { newId, put, remove, saveError } from "@/lib/store";
import { fmtDate, todayIso } from "@/lib/analytics";
import { ACH_LEVELS, MILESTONE_KINDS, useAchievements, type Achievement } from "@/lib/activities";
import { compressImage } from "@/lib/image";

type Draft = Omit<Achievement, "id" | "createdAt"> & { id: string; createdAt?: number };

/** Achievements and accolades for one activity ("tt", "chess" or a Miscellaneous activity id). Published ones show on Home. */
export function AchievementsEditor({ activity, name }: { activity: string; name: string }) {
  const rows = (useAchievements(true) ?? []).filter((a) => a.activity === activity);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();

  const blank = (): Draft => ({ id: newId(), activity, title: "", date: todayIso(), event: "", result: "", level: "", link: "", notes: "", kind: activity === "general" ? "Event" : "Achievement", video: "", image: "", published: true });
  const pickImage = async (f?: File) => {
    if (!f || !draft) return;
    try {
      const image = await compressImage(f);
      setDraft((d) => (d ? { ...d, image } : d));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not read the image");
    }
  };
  const save = async () => {
    if (!draft) return;
    if (!draft.title.trim()) return setErr("Give the milestone a name.");
    if (!draft.date) return setErr("Pick the date.");
    if (draft.link && !/^https?:\/\//.test(draft.link.trim())) return setErr("The link must start with http:// or https://");
    if (draft.video && !/^https?:\/\//.test(draft.video.trim())) return setErr("The video link must start with http:// or https://");
    setErr(null);
    try {
      await put("achievements", draft.id, { ...draft, title: draft.title.trim(), link: draft.link?.trim() ?? "", video: draft.video?.trim() ?? "", createdAt: draft.createdAt ?? Date.now() });
      showToast("Milestone saved");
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
          <h2 className="font-display text-2xl font-bold uppercase">{name}: milestones</h2>
          <p className="text-sm text-muted">Achievements, accolades and events. Published ones appear in Milestones on the Home page.</p>
        </div>
        {!draft && (
          <button className="btn btn-primary" onClick={() => setDraft(blank())}>
            Add milestone
          </button>
        )}
      </div>

      {draft && (
        <div className="mt-4 grid gap-3 rounded-xl border border-table/40 bg-table/5 p-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2">
            <input className="field w-full px-3 py-2" placeholder="e.g. Under-9 Boys Singles, Winner or Annual Day" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </Field>
          <Field label="Date">
            <input type="date" className="field w-full px-3 py-2" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
          </Field>
          <Field label="Type">
            <select className="field w-full px-3 py-2" value={draft.kind ?? "Achievement"} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Draft["kind"] })}>
              {MILESTONE_KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </Field>
          <Field label="Event or exam" hint="optional">
            <input className="field w-full px-3 py-2" value={draft.event} onChange={(e) => setDraft({ ...draft, event: e.target.value })} />
          </Field>
          <Field label="Result" hint="e.g. Gold, 2nd place, Grade 3 passed">
            <input className="field w-full px-3 py-2" value={draft.result} onChange={(e) => setDraft({ ...draft, result: e.target.value })} />
          </Field>
          <Field label="Level" hint="optional">
            <select className="field w-full px-3 py-2" value={draft.level} onChange={(e) => setDraft({ ...draft, level: e.target.value as Draft["level"] })}>
              <option value="">-</option>
              {ACH_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Field>
          <Field label="Link" hint="certificate, photo, video or result page (optional)" className="sm:col-span-2">
            <input className="field w-full px-3 py-2" placeholder="https://" value={draft.link} onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
          </Field>
          <Field label="Video link" hint="YouTube or any video page (optional)">
            <input className="field w-full px-3 py-2" placeholder="https://" value={draft.video ?? ""} onChange={(e) => setDraft({ ...draft, video: e.target.value })} />
          </Field>
          <Field label="Image" hint="PNG or JPG (optional)">
            <div className="flex items-center gap-2">
              {draft.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.image} alt="" className="h-10 w-14 rounded object-cover" />
              )}
              <input type="file" accept="image/png,image/jpeg" className="min-w-0 flex-1 text-sm" onChange={(e) => pickImage(e.target.files?.[0])} />
              {draft.image && (
                <button className="btn btn-ghost !px-2 !py-1 text-xs" onClick={() => setDraft({ ...draft, image: "" })}>
                  Remove
                </button>
              )}
            </div>
          </Field>
          <Field label="Description" hint="optional" className="sm:col-span-2">
            <textarea rows={3} className="field w-full px-3 py-2" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          </Field>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Toggle checked={draft.published} onChange={(v) => setDraft({ ...draft, published: v })} label="Show on Home" />
            <span className="flex-1" />
            {err && <span className="text-sm text-bad">{err}</span>}
            <button className="btn btn-ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={save}>
              Save
            </button>
          </div>
        </div>
      )}

      <ul className="mt-4 divide-y divide-line">
        {rows.length === 0 && <li className="py-6 text-center text-sm text-muted">No milestones yet.</li>}
        {rows.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="num w-24 shrink-0 text-sm text-muted">{fmtDate(a.date, { day: "numeric", month: "short", year: "numeric" })}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {a.title} {a.result && <span className="ml-1 rounded-full bg-ball/15 px-2 py-0.5 text-xs text-ball">{a.result}</span>}
              </p>
              <p className="truncate text-xs text-muted">{[a.kind ?? "Achievement", a.event, a.level, a.image && "image", a.video && "video"].filter(Boolean).join(" · ")}</p>
            </div>
            {!a.published && <span className="rounded-full bg-card-3 px-2 py-0.5 text-xs text-muted">Hidden</span>}
            <button className="btn btn-ghost !px-3 !py-1 text-xs" onClick={() => setDraft({ ...a, event: a.event ?? "", result: a.result ?? "", level: a.level ?? "", link: a.link ?? "", notes: a.notes ?? "", kind: a.kind ?? "Achievement", video: a.video ?? "", image: a.image ?? "" })}>
              Edit
            </button>
            <ConfirmButton label="Delete" onConfirm={() => remove("achievements", a.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
