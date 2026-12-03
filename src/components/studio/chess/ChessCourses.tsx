"use client";
import { useState } from "react";
import { ConfirmButton, Field, Toast, useToast } from "../../ui";
import { newId, put, remove, saveError } from "@/lib/store";
import { CourseUpdateCard } from "./CourseUpdateCard";
import { AREAS, unitsOf, useCourses, usePlan, type Area, type Chapter, type Course } from "@/lib/chess";

/** Studio > Chess > Courses: course names (Opening / Middlegame / Endgame) with chapters and sections */
export function ChessCourses() {
  const courses = useCoursesSafe();
  const plan = usePlan() ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Course | null>(null);
  const [paste, setPaste] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();

  const open = (c: Course) => {
    setSel(c.id);
    setDraft(JSON.parse(JSON.stringify({ ...c, chapters: c.chapters ?? [] })));
    setErr(null);
    setPaste("");
  };
  const create = (area: Area) => {
    const c: Course = { id: newId(), name: "", area, source: "", url: "", chapters: [], order: courses.filter((x) => x.area === area).length + 1, createdAt: Date.now() };
    setSel(c.id);
    setDraft(c);
    setErr(null);
  };
  const usedBy = (id: string) => plan.filter((p) => p.blocks.some((b) => b.courseId === id)).length;

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return setErr("Give the course a name.");
    if (draft.url && !/^https?:\/\//.test(draft.url.trim())) return setErr("The course link must start with https://");
    const chapters = draft.chapters
      .filter((c) => c.title.trim())
      .map((c) => ({ ...c, title: c.title.trim(), sections: c.sections.filter((s) => s.title.trim()).map((s) => ({ ...s, title: s.title.trim() })) }));
    setErr(null);
    try {
      await put("chessCourses", draft.id, { ...draft, name: draft.name.trim(), url: draft.url.trim(), chapters });
      showToast("Course saved");
    } catch (e) {
      setErr(saveError(e));
    }
  };

  /** "Chapter" lines, "- Section" lines under it */
  const applyPaste = () => {
    if (!draft || !paste.trim()) return;
    const chs: Chapter[] = [...draft.chapters];
    for (const raw of paste.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (/^[-*•]/.test(line)) {
        if (!chs.length) chs.push({ id: newId(), title: "Chapter 1", sections: [] });
        chs[chs.length - 1] = { ...chs[chs.length - 1], sections: [...chs[chs.length - 1].sections, { id: newId(), title: line.replace(/^[-*•]\s*/, "") }] };
      } else chs.push({ id: newId(), title: line, sections: [] });
    }
    setDraft({ ...draft, chapters: chs });
    setPaste("");
  };

  const setCh = (i: number, ch: Chapter) => draft && setDraft({ ...draft, chapters: draft.chapters.map((c, j) => (j === i ? ch : c)) });
  const move = <T,>(arr: T[], i: number, d: number) => {
    const a = [...arr];
    const j = i + d;
    if (j < 0 || j >= a.length) return a;
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Toast text={toast} />
      <div className="empty:hidden lg:col-span-2">
        <CourseUpdateCard />
      </div>
      <aside className="card h-fit space-y-4 p-4">
        {AREAS.map((area) => (
          <div key={area}>
            <div className="flex items-center justify-between">
              <p className="eyebrow">{area}</p>
              <button className="text-xs font-semibold text-[#8fbcf3] hover:underline" onClick={() => create(area)}>
                + Add course
              </button>
            </div>
            <ul className="mt-1 space-y-1">
              {courses
                .filter((c) => c.area === area)
                .map((c) => (
                  <li key={c.id}>
                    <button onClick={() => open(c)} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${sel === c.id ? "bg-ink text-paper" : "hover:bg-card-2"}`}>
                      <span className="flex-1 truncate font-medium">{c.name}</span>
                      <span className="num text-xs opacity-70">{unitsOf(c).length || "-"}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </aside>

      {!draft ? (
        <section className="card p-8 text-center text-sm text-muted">Pick a course to edit its chapters and sections, or add a new one. Sessions link to these chapters and sections.</section>
      ) : (
        <section className="card space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Course name">
              <input className="field w-full px-3 py-2" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Area">
              <select className="field w-full px-3 py-2" value={draft.area} onChange={(e) => setDraft({ ...draft, area: e.target.value as Area })}>
                {AREAS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
            <Field label="Source" hint="e.g. Chessable, Chessly, book">
              <input className="field w-full px-3 py-2" value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} />
            </Field>
            <Field label="Course link" hint="optional">
              <input className="field w-full px-3 py-2" placeholder="https://" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
            </Field>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold uppercase">Chapters and sections</h3>
              <button className="btn btn-ghost !px-3 !py-1 text-xs" onClick={() => setDraft({ ...draft, chapters: [...draft.chapters, { id: newId(), title: "", sections: [] }] })}>
                + Chapter
              </button>
            </div>
            <p className="text-xs text-muted">With no chapters, a session simply says “continue where you left off”. A chapter with sections is planned section by section.</p>
            <ol className="mt-3 space-y-3">
              {draft.chapters.map((ch, i) => (
                <li key={ch.id} className="rounded-xl border border-line bg-card-2/40 p-3">
                  <div className="flex gap-2">
                    <span className="num mt-2 w-6 text-sm text-muted">{i + 1}.</span>
                    <input className="field flex-1 px-3 py-1.5 text-sm font-semibold" placeholder="Chapter title" value={ch.title} onChange={(e) => setCh(i, { ...ch, title: e.target.value })} />
                    <button className="btn btn-ghost !px-2 !py-1 text-xs" aria-label="Move up" onClick={() => setDraft({ ...draft, chapters: move(draft.chapters, i, -1) })}>
                      ↑
                    </button>
                    <button className="btn btn-ghost !px-2 !py-1 text-xs" aria-label="Move down" onClick={() => setDraft({ ...draft, chapters: move(draft.chapters, i, 1) })}>
                      ↓
                    </button>
                    <ConfirmButton label="✕" confirm="Remove?" onConfirm={() => setDraft({ ...draft, chapters: draft.chapters.filter((_, j) => j !== i) })} />
                  </div>
                  <ul className="ml-8 mt-2 space-y-1.5">
                    {ch.sections.map((s, k) => (
                      <li key={s.id} className="flex gap-2">
                        <input
                          className="field flex-1 px-3 py-1 text-sm"
                          placeholder="Section title"
                          value={s.title}
                          onChange={(e) => setCh(i, { ...ch, sections: ch.sections.map((x, j) => (j === k ? { ...x, title: e.target.value } : x)) })}
                        />
                        <button className="btn btn-ghost !px-2 !py-0.5 text-xs" aria-label="Move up" onClick={() => setCh(i, { ...ch, sections: move(ch.sections, k, -1) })}>
                          ↑
                        </button>
                        <button className="btn btn-ghost !px-2 !py-0.5 text-xs" aria-label="Remove section" onClick={() => setCh(i, { ...ch, sections: ch.sections.filter((_, j) => j !== k) })}>
                          ✕
                        </button>
                      </li>
                    ))}
                    <li>
                      <button className="text-xs font-semibold text-[#8fbcf3] hover:underline" onClick={() => setCh(i, { ...ch, sections: [...ch.sections, { id: newId(), title: "" }] })}>
                        + Section
                      </button>
                    </li>
                  </ul>
                </li>
              ))}
            </ol>
          </div>

          <details className="rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-sm font-semibold">Paste an outline</summary>
            <p className="mt-2 text-xs text-muted">One chapter per line. Start a line with “-” to make it a section of the chapter above. It is added after the existing chapters.</p>
            <textarea rows={6} className="field mt-2 w-full px-3 py-2 font-mono text-xs" placeholder={"Chapter 1: Basic checkmates\n- Queen mate\n- Rook mate\nChapter 2: Pawn endings"} value={paste} onChange={(e) => setPaste(e.target.value)} />
            <button className="btn btn-ghost mt-2 !py-1 text-xs" onClick={applyPaste}>
              Add to chapters
            </button>
          </details>

          <div className="flex flex-wrap items-center gap-3">
            {usedBy(draft.id) > 0 ? (
              <span className="text-xs text-muted">Used in {usedBy(draft.id)} sessions</span>
            ) : (
              courses.some((c) => c.id === draft.id) && (
                <ConfirmButton
                  label="Delete course"
                  onConfirm={async () => {
                    await remove("chessCourses", draft.id);
                    setDraft(null);
                    setSel(null);
                  }}
                />
              )
            )}
            <span className="flex-1" />
            {err && <span className="text-sm text-bad">{err}</span>}
            <button className="btn btn-primary" onClick={save}>
              Save course
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function useCoursesSafe() {
  return useCourses() ?? [];
}
