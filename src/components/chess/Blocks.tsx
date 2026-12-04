"use client";
import { useState } from "react";
import { describeBlock, type Course, type Scheduled } from "@/lib/chess";
import { put, saveError } from "@/lib/store";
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
  return <Toggle checked={false} disabled={busy} onChange={mark} label={<span className="text-xs font-semibold text-bad">Not attended</span>} />;
}

export function BlockList({ item, courses, showCoverage, onToggle, busy }: { item: Scheduled; courses: Course[]; showCoverage?: boolean; onToggle?: (i: number, v: boolean) => void; busy?: boolean }) {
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
            {onToggle && (
              <span className="shrink-0 pt-0.5">
                <Toggle checked={!!cov} disabled={busy} onChange={(v) => onToggle(i, v)} label={<span className={`text-xs font-semibold ${cov ? "text-good" : "text-muted"}`}>{cov ? "Done" : "Confirm"}</span>} />
              </span>
            )}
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
