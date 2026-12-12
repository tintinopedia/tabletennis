"use client";
import { useState, type ReactNode } from "react";
import { describeBlock, type Course, type Scheduled } from "@/lib/chess";
import { put, remove, saveError } from "@/lib/store";
import { Toggle } from "../ui";
import { fmtDate, todayIso } from "@/lib/analytics";

export const AREA_CLS: Record<string, string> = { Opening: "bg-table/15 text-[#8fbcf3]", Middlegame: "bg-ball/15 text-ball", Endgame: "bg-good/15 text-good" };

/** Save which blocks of a session are done. All done -> covered (moves to Completed); some -> partial when recorded, else stays pending; none -> back to the queue. */
export async function saveCoverage(item: Scheduled, coverage: boolean[], opts: { record?: boolean; notes?: string; date?: string } = {}) {
  const all = coverage.length > 0 && coverage.every(Boolean);
  const some = coverage.some(Boolean);
  const status = all ? "covered" : opts.record && some ? "partial" : "pending";
  const date = status === "pending" ? "" : opts.date || item.date || (item.slotDate && item.slotDate <= todayIso() ? item.slotDate : todayIso());
  await put("chessPlan", item.id, { seq: item.seq, blocks: item.blocks, status, coverage, notes: opts.notes ?? item.notes ?? "", date, updatedAt: Date.now() });
  return status;
}

/** Per-block "Done" switches for Ahaan (logged in). The session moves to Completed once every block is confirmed. */
export function useBlockConfirm(onDone?: (msg: string) => void) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    toggle: async (item: Scheduled, i: number, v: boolean) => {
      setBusy(true);
      try {
        const cov = item.blocks.map((_, j) => (j === i ? v : !!item.coverage?.[j]));
        const st = await saveCoverage(item, cov);
        onDone?.(st === "covered" ? "All parts confirmed. Session moved to Completed." : v ? "Part confirmed" : "Confirmation removed");
      } catch (e) {
        onDone?.(saveError(e));
      }
      setBusy(false);
    },
  };
}

/** A switch that asks "Sure?" before changing anything */
export function ConfirmToggle({ checked, disabled, onConfirm, label, ask }: { checked: boolean; disabled?: boolean; onConfirm: (v: boolean) => void; label: ReactNode; ask: (v: boolean) => string }) {
  const [want, setWant] = useState<boolean | null>(null);
  if (want !== null)
    return (
      <span className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-warn/40 bg-warn-soft px-2 py-1 text-xs">
        <span className="font-semibold text-warn">{ask(want)}</span>
        <button
          className="rounded-md bg-ink px-2 py-0.5 font-semibold text-paper"
          onClick={() => {
            onConfirm(want);
            setWant(null);
          }}
        >
          Yes
        </button>
        <button className="rounded-md border border-line-2 px-2 py-0.5 font-semibold text-ink-2" onClick={() => setWant(null)}>
          No
        </button>
      </span>
    );
  return <Toggle checked={checked} disabled={disabled} onChange={(v) => setWant(v)} label={label} />;
}

/** "Not attended" switch for Ahaan: that day becomes an absence and the same session moves to the next practice day, so no topic is skipped */
export function NotAttended({ item, onDone }: { item: Scheduled; onDone?: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  if (!item.slotDate) return null;
  const mark = async (v: boolean) => {
    if (!v) return;
    setBusy(true);
    try {
      await put("chessAbsences", item.slotDate, { date: item.slotDate, note: "", createdAt: Date.now() });
      onDone?.(`Not attended on ${fmtSlot(item.slotDate)}. Session #${item.seq} moves to the next practice day.`);
    } catch (e) {
      onDone?.(saveError(e));
    }
    setBusy(false);
  };
  return <ConfirmToggle checked={false} disabled={busy} onConfirm={mark} ask={() => `Mark ${fmtSlot(item.slotDate)} as not attended?`} label={<span className="text-xs font-semibold text-bad">Not attended</span>} />;
}

export function BlockList({ item, courses, showCoverage, onToggle, busy }: { item: Scheduled; courses: Course[]; showCoverage?: boolean; onToggle?: (i: number, v: boolean) => void; busy?: boolean }) {
  return (
    <ul className="space-y-2">
      {item.blocks.map((b, i) => {
        const d = describeBlock(b, courses);
        const cov = item.coverage?.[i];
        return (
          <li key={i} className="rounded-xl border border-line bg-card-2/50 px-3 py-2.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${AREA_CLS[b.area] ?? "bg-card-3"}`}>{b.area}</span>
                <span className="num shrink-0 text-xs text-muted">{b.minutes} min</span>
              </span>
              {onToggle && (
                <span className="shrink-0">
                  <ConfirmToggle checked={!!cov} disabled={busy} onConfirm={(v) => onToggle(i, v)} ask={(v) => (v ? `${b.area} done?` : `Undo ${b.area.toLowerCase()} done?`)} label={<span className={`text-xs font-semibold ${cov ? "text-good" : "text-muted"}`}>{cov ? "Done" : "Confirm"}</span>} />
                </span>
              )}
              {showCoverage && item.status !== "pending" && (
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cov ?? item.status === "covered" ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`}>{cov ?? item.status === "covered" ? "Covered" : "Not covered"}</span>
              )}
            </div>
            <p className="mt-1.5 font-semibold leading-snug">{d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="hover:underline">{d.course}</a> : d.course}</p>
            {d.detail && <p className="mt-0.5 leading-snug text-ink-2">{d.detail}</p>}
            {d.focus && <p className="mt-0.5 text-xs text-warn">{d.focus}</p>}
          </li>
        );
      })}
    </ul>
  );
}

export const fmtSlot = (iso: string) => (iso ? fmtDate(iso, { weekday: "short", day: "numeric", month: "short" }) : "Not scheduled");

/** Ahaan records the current session: covered (per block) with notes, or absent. Only the session that is due can be updated. */
export function PracticeUpdate({ item, courses, onDone }: { item: Scheduled; courses: Course[]; onDone?: (msg: string) => void }) {
  const [cov, setCov] = useState<boolean[]>(item.blocks.map(() => true));
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(item.slotDate && item.slotDate <= todayIso() ? item.slotDate : todayIso());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canUpdate = !item.slotDate || item.slotDate <= todayIso();

  const recordCovered = async () => {
    setBusy(true);
    setErr(null);
    const all = cov.every(Boolean);
    try {
      await put("chessPlan", item.id, { seq: item.seq, blocks: item.blocks, status: all ? "covered" : "partial", coverage: cov, notes: notes.trim(), date, updatedAt: Date.now() });
      onDone?.(all ? "Session marked as covered" : "Session saved, some parts not covered");
    } catch (e) {
      setErr(saveError(e));
    }
    setBusy(false);
  };
  const recordAbsent = async () => {
    if (!item.slotDate) return;
    setBusy(true);
    setErr(null);
    try {
      await put("chessAbsences", item.slotDate, { date: item.slotDate, note: notes.trim(), createdAt: Date.now() });
      onDone?.("Marked absent. This session moves to the next slot.");
    } catch (e) {
      setErr(saveError(e));
    }
    setBusy(false);
  };

  if (!canUpdate) return <p className="mt-3 rounded-xl bg-card-2/60 p-3 text-sm text-muted">You can update this session from {fmtSlot(item.slotDate)}.</p>;
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-ball/40 bg-ball/5 p-4">
      <p className="text-sm font-semibold">Update this session</p>
      <ul className="space-y-1.5">
        {item.blocks.map((b, i) => {
          const d = describeBlock(b, courses);
          return (
            <li key={i}>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[#2fbf4a]" checked={cov[i]} onChange={(e) => setCov(cov.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span>
                  Covered: <span className="font-semibold">{d.course}</span> {d.detail && <span className="text-ink-2">({d.detail})</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Done on</span>
        <input type="date" max={todayIso()} className="field px-2 py-1 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <textarea rows={2} className="field w-full px-3 py-2 text-sm" placeholder="Notes (optional): what went well, what was hard" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} className="btn btn-primary" onClick={recordCovered}>
          Save as done
        </button>
        <button disabled={busy || !item.slotDate} className="btn btn-ghost" onClick={recordAbsent}>
          I was absent
        </button>
        {err && <span className="text-sm text-bad">{err}</span>}
      </div>
    </div>
  );
}

/** Completed session editor (logged in): fix which parts were done, the date and notes, or send it back to Upcoming */
export function CompletedEdit({ item, courses, onClose, onDone }: { item: Scheduled; courses: Course[]; onClose: () => void; onDone?: (msg: string) => void }) {
  const [cov, setCov] = useState<boolean[]>(item.blocks.map((_, i) => item.coverage?.[i] ?? item.status === "covered"));
  const [notes, setNotes] = useState(item.notes ?? "");
  const [date, setDate] = useState(item.date || item.slotDate || todayIso());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async (back = false) => {
    setBusy(true);
    setErr(null);
    try {
      const st = await saveCoverage(item, back ? item.blocks.map(() => false) : cov, { record: !back, notes: notes.trim(), date });
      onDone?.(st === "pending" ? "Moved back to Upcoming" : st === "covered" ? "Session updated" : "Saved: some parts not done");
      onClose();
    } catch (e) {
      setErr(saveError(e));
    }
    setBusy(false);
  };
  return (
    <div className="mt-2 space-y-3 rounded-xl border border-ball/40 bg-ball/5 p-3">
      <ul className="space-y-2">
        {item.blocks.map((b, i) => {
          const d = describeBlock(b, courses);
          return (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{d.course}</span> {d.detail && <span className="text-ink-2">({d.detail})</span>}
              </span>
              <Toggle checked={cov[i]} onChange={(v) => setCov(cov.map((x, j) => (j === i ? v : x)))} label={<span className={`text-xs font-semibold ${cov[i] ? "text-good" : "text-muted"}`}>{cov[i] ? "Done" : "Not done"}</span>} />
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Done on</span>
        <input type="date" max={todayIso()} className="field px-2 py-1 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <textarea rows={2} className="field w-full px-3 py-2 text-sm" placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} className="btn btn-primary !py-1.5" onClick={() => save()}>
          Save
        </button>
        <button disabled={busy} className="btn btn-ghost !py-1.5" onClick={() => save(true)}>
          Move back to Upcoming
        </button>
        <button disabled={busy} className="btn btn-ghost !py-1.5" onClick={onClose}>
          Cancel
        </button>
        {err && <span className="text-sm text-bad">{err}</span>}
      </div>
    </div>
  );
}

/** Recent history with fixes (logged in): edit a completed session or undo a "not attended" day */
export function RecentLog({ done, absences, courses, onDone, limit = 6 }: { done: Scheduled[]; absences: { id: string; date: string; note?: string }[]; courses: Course[]; onDone?: (msg: string) => void; limit?: number }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  const log = [...done.map((s) => ({ date: s.slotDate, s, a: null })), ...absences.map((a) => ({ date: a.date, a, s: null }))].sort((x, y) => y.date.localeCompare(x.date)).slice(0, limit);
  if (!log.length) return <p className="py-6 text-center text-sm text-muted">Nothing recorded yet.</p>;
  return (
    <ol className="divide-y divide-line">
      {log.map((r) =>
        r.a ? (
          <li key={`a${r.a.id}`} className="flex flex-wrap items-center gap-3 py-3 text-sm">
            <span className="w-24 shrink-0 font-semibold">{fmtSlot(r.a.date)}</span>
            <span className="rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad">Not attended</span>
            <span className="flex-1" />
            {undoing === r.a.id ? (
              <span className="inline-flex items-center gap-2 rounded-lg border border-warn/40 bg-warn-soft px-2 py-1 text-xs">
                <span className="font-semibold text-warn">Undo not attended?</span>
                <button
                  className="rounded-md bg-ink px-2 py-0.5 font-semibold text-paper"
                  onClick={() => {
                    const id = r.a!.id;
                    setUndoing(null);
                    remove("chessAbsences", id).then(
                      () => onDone?.("Undone. The session is back on that day."),
                      (e) => onDone?.(saveError(e)),
                    );
                  }}
                >
                  Yes
                </button>
                <button className="rounded-md border border-line-2 px-2 py-0.5 font-semibold text-ink-2" onClick={() => setUndoing(null)}>
                  No
                </button>
              </span>
            ) : (
              <button className="text-xs font-semibold text-[#8fbcf3] hover:underline" onClick={() => setUndoing(r.a!.id)}>
                Undo
              </button>
            )}
          </li>
        ) : (
          r.s && (
            <li key={r.s.id} className="flex gap-3 py-3">
              <span className="w-24 shrink-0 text-sm">
                <span className="block font-semibold">{fmtSlot(r.s.slotDate)}</span>
                <span className="text-xs text-muted">#{r.s.seq}</span>
              </span>
              <div className="min-w-0 flex-1">
                {editing === r.s.id ? (
                  <CompletedEdit item={r.s} courses={courses} onClose={() => setEditing(null)} onDone={onDone} />
                ) : (
                  <>
                    <BlockList item={r.s} courses={courses} showCoverage />
                    {r.s.notes && <p className="mt-1.5 text-sm text-ink-2">“{r.s.notes}”</p>}
                    <button className="mt-1.5 text-xs font-semibold text-[#8fbcf3] hover:underline" onClick={() => setEditing(r.s!.id)}>
                      Edit
                    </button>
                  </>
                )}
              </div>
            </li>
          )
        ),
      )}
    </ol>
  );
}
