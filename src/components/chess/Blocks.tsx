"use client";
import { useState } from "react";
import { describeBlock, type Course, type Scheduled } from "@/lib/chess";
import { put, saveError } from "@/lib/store";
import { fmtDate, todayIso } from "@/lib/analytics";

export const AREA_CLS: Record<string, string> = { Opening: "bg-table/15 text-[#8fbcf3]", Middlegame: "bg-ball/15 text-ball", Endgame: "bg-good/15 text-good" };

export function BlockList({ item, courses, showCoverage }: { item: Scheduled; courses: Course[]; showCoverage?: boolean }) {
  return (
    <ul className="space-y-1.5">
      {item.blocks.map((b, i) => {
        const d = describeBlock(b, courses);
        const cov = item.coverage?.[i];
        return (
          <li key={i} className="flex items-start gap-2 text-sm">
            <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${AREA_CLS[b.area] ?? "bg-card-3"}`}>{b.area}</span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="hover:underline">{d.course}</a> : d.course}</span>
              <span className="text-muted"> · {b.minutes} min</span>
              {d.detail && <span className="block text-ink-2">{d.detail}</span>}
              {d.focus && <span className="block text-xs text-warn">{d.focus}</span>}
            </span>
            {showCoverage && item.status !== "pending" && (
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cov ?? item.status === "covered" ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`}>{cov ?? item.status === "covered" ? "Covered" : "Not covered"}</span>
            )}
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
