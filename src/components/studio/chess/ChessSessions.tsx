"use client";
import { useMemo, useState } from "react";
import { ConfirmButton, Field, Toast, useToast } from "../../ui";
import { BlockList, fmtSlot } from "../../chess/Blocks";
import { put, remove, saveError } from "@/lib/store";
import {
  AREAS,
  DOW,
  applyCourseUpdates,
  pendingCourseUpdates,
  generateSessions,
  loadStarter,
  schedule,
  useAbsences,
  useChessConfig,
  useCourses,
  usePlan,
  type Block,
  type ChessConfig,
  type Course,
  type PlanItem,
} from "@/lib/chess";

/** Studio > Chess > Sessions: practice slots, opening rotation, main-block cycle and the session queue */
export function ChessSessions() {
  const courses = useCourses() ?? [];
  const plan = usePlan();
  const absences = useAbsences() ?? [];
  const { config, ready } = useChessConfig();
  const [cfg, setCfg] = useState<ChessConfig | null>(null);
  const [edit, setEdit] = useState<PlanItem | null>(null);
  const [n, setN] = useState(8);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();
  const c = cfg ?? config;
  const sched = useMemo(() => schedule(plan ?? [], absences, config), [plan, absences, config]);
  const pending = sched.filter((s) => s.status === "pending");
  const recorded = [...sched.filter((s) => s.status !== "pending"), ...absences.map((a) => ({ absence: a }))];
  const courseName = (id: string) => courses.find((x) => x.id === id)?.name ?? "Removed course";

  if (!plan || !ready) return <p className="py-10 text-center text-muted">Loading…</p>;

  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      showToast(msg);
    } catch (e) {
      setErr(saveError(e));
    }
    setBusy(false);
  };
  const saveCfg = () => {
    if (!c.startDate) return setErr("Pick the date of the first session.");
    return run(async () => {
      await put("chessConfig", "main", c);
      setCfg(null);
    }, "Settings saved");
  };
  const addSessions = () => run(async () => {
    for (const p of generateSessions(n, plan, courses, config)) await put("chessPlan", p.id, p);
  }, `${n} sessions added`);
  const rebuild = () => run(async () => {
    const count = pending.length;
    const kept = plan.filter((p) => p.status !== "pending");
    for (const p of plan.filter((p) => p.status === "pending")) await remove("chessPlan", p.id);
    for (const p of generateSessions(count, kept, courses, config)) await put("chessPlan", p.id, p);
  }, "Upcoming sessions rebuilt");

  const first = plan.length === 0 && courses.length === 0;
  const updates = pendingCourseUpdates(courses);

  return (
    <div className="space-y-6">
      <Toast text={toast} />
      {first && (
        <section className="card border-ball/40 p-5">
          <h2 className="font-display text-2xl font-bold uppercase">Start with the agreed plan</h2>
          <p className="mt-1 text-sm text-ink-2">
            Loads the plan from the Chess Plan chat: Mon, Tue, Wed and Sat practice from 7 Dec; 15 min openings (London, Caro-Kann, King&apos;s Indian) and a 45 min block cycling Woodpecker (8 puzzles a session), Chessly Tactics Masterclass (study by study), Chessly, Silman endgame (E1 to E26); 24 sessions; and CircleChess classes S18 to S21. Everything stays editable.
          </p>
          <button disabled={busy} className="btn btn-primary mt-3" onClick={() => run(loadStarter, "Starter plan loaded")}>
            Load starter plan
          </button>
        </section>
      )}

      {updates.length > 0 && (
        <section className="card border-ball/40 p-5">
          <h2 className="font-display text-2xl font-bold uppercase">Course breakdown ready</h2>
          <p className="mt-1 text-sm text-ink-2">
            Adds the agreed session-by-session chapters to {updates.map((u) => u.name).join(" and ")}, then rebuilds the upcoming sessions so each one links to its exact section. Woodpecker: 8 puzzles per session (Easy, Intermediate, Advanced). Chessly Tactics Masterclass: one study (with its video) per session, then a drills session and a quizzes session per chapter. Recorded sessions are not changed.
          </p>
          <button disabled={busy} className="btn btn-primary mt-3" onClick={() => run(() => applyCourseUpdates(plan, courses, config), "Courses updated and sessions rebuilt")}>
            Apply course breakdown
          </button>
        </section>
      )}

      {/* Settings */}
      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <h2 className="font-display text-2xl font-bold uppercase">Practice settings</h2>
            <p className="text-sm text-muted">Sessions are a queue. A missed slot is not skipped: the next slot takes that session and everything moves forward.</p>
          </div>
          {cfg && (
            <>
              <button className="btn btn-ghost" onClick={() => setCfg(null)}>
                Discard
              </button>
              <button disabled={busy} className="btn btn-primary" onClick={saveCfg}>
                Save settings
              </button>
            </>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="First session on">
            <input type="date" className="field w-full px-3 py-2" value={c.startDate} onChange={(e) => setCfg({ ...c, startDate: e.target.value })} />
          </Field>
          <Field label="Opening minutes">
            <input type="number" min={0} className="field w-full px-3 py-2" value={c.openingMinutes} onChange={(e) => setCfg({ ...c, openingMinutes: Number(e.target.value) || 0 })} />
          </Field>
          <Field label="Main block minutes">
            <input type="number" min={0} className="field w-full px-3 py-2" value={c.mainMinutes} onChange={(e) => setCfg({ ...c, mainMinutes: Number(e.target.value) || 0 })} />
          </Field>
        </div>
        <div>
          <p className="text-sm font-semibold">Weekly slots</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {c.slots.map((s, i) => (
              <span key={i} className="flex items-center gap-1 rounded-xl border border-line bg-card-2/50 p-1.5">
                <select className="field px-2 py-1 text-sm" value={s.dow} onChange={(e) => setCfg({ ...c, slots: c.slots.map((x, j) => (j === i ? { ...x, dow: Number(e.target.value) } : x)) })}>
                  {DOW.map((d, k) => (
                    <option key={d} value={k}>
                      {d}
                    </option>
                  ))}
                </select>
                <input className="field w-32 px-2 py-1 text-sm" value={s.time} onChange={(e) => setCfg({ ...c, slots: c.slots.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)) })} />
                <button className="px-1.5 text-muted hover:text-bad" aria-label="Remove slot" onClick={() => setCfg({ ...c, slots: c.slots.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </span>
            ))}
            <button className="btn btn-ghost !py-1 text-xs" onClick={() => setCfg({ ...c, slots: [...c.slots, { dow: 0, time: "" }] })}>
              + Slot
            </button>
          </div>
        </div>
        <CourseOrder label="Opening rotation (first block)" ids={c.openingCourses} courses={courses.filter((x) => x.area === "Opening")} name={courseName} onChange={(ids) => setCfg({ ...c, openingCourses: ids })} />
        <CourseOrder label="Main block cycle (second block)" hint="repeats in this order" ids={c.cycle} courses={courses} name={courseName} onChange={(ids) => setCfg({ ...c, cycle: ids })} />
      </section>

      {/* Queue */}
      <section className="card p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <h2 className="font-display text-2xl font-bold uppercase">Upcoming sessions</h2>
            <p className="text-sm text-muted">Each new session takes the next chapter or section of its course. Edit any session to change what it covers.</p>
          </div>
          <span className="flex items-center gap-2">
            <input type="number" min={1} max={52} className="field w-16 px-2 py-1.5 text-sm" value={n} onChange={(e) => setN(Math.max(1, Math.min(52, Number(e.target.value) || 1)))} />
            <button disabled={busy || !courses.length} className="btn btn-primary" onClick={addSessions}>
              Add sessions
            </button>
          </span>
          {pending.length > 0 && <ConfirmButton label="Rebuild upcoming" confirm="Replace all upcoming sessions using the settings?" onConfirm={rebuild} />}
        </div>
        {err && <p className="mt-2 text-sm text-bad">{err}</p>}
        <ol className="mt-4 divide-y divide-line">
          {pending.length === 0 && <li className="py-6 text-center text-sm text-muted">No upcoming sessions. Add some above.</li>}
          {pending.map((s) => (
            <li key={s.id} className="py-3">
              {edit?.id === s.id ? (
                <SessionEditor item={edit} courses={courses} onChange={setEdit} onCancel={() => setEdit(null)} onSave={() => run(async () => { await put("chessPlan", edit.id, edit); setEdit(null); }, "Session saved")} />
              ) : (
                <div className="flex flex-wrap items-start gap-3">
                  <div className="w-32 shrink-0">
                    <p className="num text-sm font-semibold">#{s.seq}</p>
                    <p className="text-xs text-muted">{fmtSlot(s.slotDate)}</p>
                    {s.current && <p className="text-[11px] font-semibold text-ball">{s.due ? "Due now" : "Next"}</p>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <BlockList item={s} courses={courses} />
                  </div>
                  <button className="btn btn-ghost !px-3 !py-1 text-xs" onClick={() => setEdit(JSON.parse(JSON.stringify({ id: s.id, seq: s.seq, blocks: s.blocks, status: s.status })))}>
                    Edit
                  </button>
                  <ConfirmButton label="Delete" onConfirm={() => remove("chessPlan", s.id)} />
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      {/* Recorded */}
      <section className="card p-5">
        <h2 className="font-display text-2xl font-bold uppercase">Recorded</h2>
        <p className="text-sm text-muted">What Ahaan has marked. Undo puts a session back in the queue or removes an absence.</p>
        <ul className="mt-3 divide-y divide-line">
          {recorded.length === 0 && <li className="py-6 text-center text-sm text-muted">Nothing recorded yet.</li>}
          {recorded
            .sort((a, b) => ("absence" in b ? b.absence.date : b.slotDate).localeCompare("absence" in a ? a.absence.date : a.slotDate))
            .map((r) =>
              "absence" in r ? (
                <li key={`a-${r.absence.id}`} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="w-32 text-muted">{fmtSlot(r.absence.date)}</span>
                  <span className="rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad">Absent</span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">{r.absence.note}</span>
                  <ConfirmButton label="Undo" confirm="Remove this absence?" onConfirm={() => remove("chessAbsences", r.absence.id)} />
                </li>
              ) : (
                <li key={r.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
                  <span className="w-32 shrink-0">
                    <span className="num block font-semibold">#{r.seq}</span>
                    <span className="text-muted">{fmtSlot(r.slotDate)}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <BlockList item={r} courses={courses} showCoverage />
                    {r.notes && <p className="mt-1 text-xs text-ink-2">“{r.notes}”</p>}
                  </div>
                  <ConfirmButton label="Undo" confirm="Put back in the queue?" onConfirm={() => put("chessPlan", r.id, { seq: r.seq, blocks: r.blocks, status: "pending" })} />
                </li>
              )
            )}
        </ul>
      </section>
    </div>
  );
}

function CourseOrder({ label, hint, ids, courses, name, onChange }: { label: string; hint?: string; ids: string[]; courses: Course[]; name: (id: string) => string; onChange: (ids: string[]) => void }) {
  return (
    <div>
      <p className="text-sm font-semibold">
        {label} {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {ids.map((id, i) => (
          <span key={i} className="flex items-center gap-1 rounded-full bg-card-2 py-1 pl-3 pr-1 text-sm">
            <span className="num text-xs text-muted">{i + 1}</span> {name(id)}
            <button className="px-1 text-muted hover:text-ink" aria-label="Move left" onClick={() => i > 0 && onChange(ids.map((x, j) => (j === i - 1 ? ids[i] : j === i ? ids[i - 1] : x)))}>
              ‹
            </button>
            <button className="px-1 text-muted hover:text-bad" aria-label="Remove" onClick={() => onChange(ids.filter((_, j) => j !== i))}>
              ✕
            </button>
          </span>
        ))}
        <select className="field px-2 py-1 text-sm" value="" onChange={(e) => e.target.value && onChange([...ids, e.target.value])}>
          <option value="">+ Add course</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function SessionEditor({ item, courses, onChange, onCancel, onSave }: { item: PlanItem; courses: Course[]; onChange: (p: PlanItem) => void; onCancel: () => void; onSave: () => void }) {
  const setB = (i: number, b: Block) => onChange({ ...item, blocks: item.blocks.map((x, j) => (j === i ? b : x)) });
  return (
    <div className="space-y-3 rounded-xl border border-table/40 bg-table/5 p-3">
      <p className="num text-sm font-semibold">Session #{item.seq}</p>
      {item.blocks.map((b, i) => {
        const c = courses.find((x) => x.id === b.courseId);
        const ch = c?.chapters.find((x) => x.id === b.chapterId);
        return (
          <div key={i} className="grid gap-2 rounded-lg bg-card-2/50 p-2 md:grid-cols-[130px_1fr_1fr_1fr_80px_auto]">
            <select aria-label="Area" className="field px-2 py-1.5 text-sm" value={b.area} onChange={(e) => setB(i, { ...b, area: e.target.value as Block["area"] })}>
              {AREAS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <select aria-label="Course" className="field px-2 py-1.5 text-sm" value={b.courseId} onChange={(e) => { const nc = courses.find((x) => x.id === e.target.value); setB(i, { area: nc?.area ?? b.area, courseId: e.target.value, minutes: b.minutes, focus: b.focus }); }}>
              {courses.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <select aria-label="Chapter" className="field px-2 py-1.5 text-sm" value={b.chapterId ?? ""} onChange={(e) => setB(i, { ...b, chapterId: e.target.value || undefined, sectionId: undefined })}>
              <option value="">Continue where left off</option>
              {c?.chapters.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
            <select aria-label="Section" disabled={!ch?.sections.length} className="field px-2 py-1.5 text-sm" value={b.sectionId ?? ""} onChange={(e) => setB(i, { ...b, sectionId: e.target.value || undefined })}>
              <option value="">{ch?.sections.length ? "Whole chapter" : "No sections"}</option>
              {ch?.sections.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
            <input aria-label="Minutes" type="number" min={5} className="field px-2 py-1.5 text-sm" value={b.minutes} onChange={(e) => setB(i, { ...b, minutes: Number(e.target.value) || 0 })} />
            <button className="btn btn-ghost !px-2 !py-1 text-xs" onClick={() => onChange({ ...item, blocks: item.blocks.filter((_, j) => j !== i) })}>
              Remove
            </button>
            <input aria-label="Focus" className="field px-2 py-1.5 text-sm md:col-span-6" placeholder="What to focus on (optional)" value={b.focus ?? ""} onChange={(e) => setB(i, { ...b, focus: e.target.value || undefined })} />
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <button disabled={!courses.length} className="btn btn-ghost !py-1 text-xs" onClick={() => onChange({ ...item, blocks: [...item.blocks, { area: courses[0].area, courseId: courses[0].id, minutes: 15 }] })}>
          + Block
        </button>
        <span className="flex-1" />
        <button className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={onSave}>
          Save session
        </button>
      </div>
    </div>
  );
}
