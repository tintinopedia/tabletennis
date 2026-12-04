"use client";
import { useState } from "react";
import { ConfirmButton, Field, Toast, Toggle, useToast } from "../ui";
import { AchievementsEditor } from "./AchievementsEditor";
import { newId, put, remove, saveError } from "@/lib/store";
import { useAchievements, useActivities, type Activity } from "@/lib/activities";

/** Studio > Miscellaneous: create any other activity (abacus, piano, coding, ...) and log achievements against it */
export function MiscManager() {
  const acts = useActivities() ?? [];
  const ach = useAchievements(true) ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Activity | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();
  const active = acts.find((a) => a.id === (sel ?? acts[0]?.id));

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return setErr("Name the activity.");
    if (["table tennis", "chess"].includes(draft.name.trim().toLowerCase())) return setErr("Table Tennis and Chess already have their own sections.");
    setErr(null);
    try {
      await put("activities", draft.id, { ...draft, name: draft.name.trim() });
      setSel(draft.id);
      setDraft(null);
      showToast("Activity saved");
    } catch (e) {
      setErr(saveError(e));
    }
  };
  const del = async (a: Activity) => {
    for (const x of ach.filter((x) => x.activity === a.id)) await remove("achievements", x.id);
    await remove("activities", a.id);
    setSel(null);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Toast text={toast} />
      <aside className="card h-fit p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold uppercase">Activities</h2>
          <button className="btn btn-primary !px-3 !py-1 text-xs" onClick={() => setDraft({ id: newId(), name: "", description: "", since: "", order: acts.length + 1, showOnHome: true, createdAt: Date.now() })}>
            New
          </button>
        </div>
        <ul className="mt-3 space-y-1">
          {acts.length === 0 && <li className="py-4 text-sm text-muted">No activities yet. Add one, e.g. Abacus, Piano or Coding.</li>}
          {acts.map((a) => (
            <li key={a.id}>
              <button
                onClick={() => setSel(a.id)}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${active?.id === a.id ? "bg-ink text-paper" : "hover:bg-card-2"}`}
              >
                <span className="flex-1 truncate font-medium">{a.name}</span>
                <span className="num text-xs opacity-70">{ach.filter((x) => x.activity === a.id).length}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="space-y-6">
        {draft && (
          <section className="card grid gap-3 p-5 sm:grid-cols-2">
            <h2 className="font-display text-2xl font-bold uppercase sm:col-span-2">{acts.some((a) => a.id === draft.id) ? "Edit activity" : "New activity"}</h2>
            <Field label="Name">
              <input className="field w-full px-3 py-2" placeholder="e.g. Abacus" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Doing it since" hint="optional">
              <input type="month" className="field w-full px-3 py-2" value={draft.since} onChange={(e) => setDraft({ ...draft, since: e.target.value })} />
            </Field>
            <Field label="Short description" hint="shown on Home" className="sm:col-span-2">
              <textarea rows={2} className="field w-full px-3 py-2" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </Field>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Toggle checked={draft.showOnHome} onChange={(v) => setDraft({ ...draft, showOnHome: v })} label="Show on Home" />
              <span className="flex-1" />
              {err && <span className="text-sm text-bad">{err}</span>}
              <button className="btn btn-ghost" onClick={() => setDraft(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={save}>
                Save
              </button>
            </div>
          </section>
        )}

        {active && !draft && (
          <>
            <section className="card flex flex-wrap items-center gap-3 p-5">
              <div className="min-w-0 flex-1">
                <p className="eyebrow">Activity</p>
                <h2 className="font-display text-3xl font-bold uppercase">{active.name}</h2>
                {active.description && <p className="mt-1 text-sm text-ink-2">{active.description}</p>}
                {!active.showOnHome && <p className="mt-1 text-xs text-warn">Hidden from Home</p>}
              </div>
              <button className="btn btn-ghost" onClick={() => setDraft({ ...active, description: active.description ?? "", since: active.since ?? "" })}>
                Edit
              </button>
              <ConfirmButton label="Delete" confirm="Delete it and its achievements?" onConfirm={() => del(active)} />
            </section>
            <AchievementsEditor activity={active.id} name={active.name} />
          </>
        )}
        {!draft && <AchievementsEditor activity="general" name="Events (school, family)" />}
      </div>
    </div>
  );
}
