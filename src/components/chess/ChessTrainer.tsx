"use client";
import { ChessHrRecorder } from "./ChessHrRecorder";
import { holidayOn } from "@/lib/holidays";
import Link from "next/link";
import { useMemo } from "react";
import { Toast, useToast } from "../ui";
import {
  BlockList,
  NotAttended,
  PracticeUpdate,
  RecentLog,
  fmtSlot,
  useBlockConfirm,
} from "./Blocks";
import {
  schedule,
  useAbsences,
  useChessConfig,
  useCourses,
  usePlan,
} from "@/lib/chess";

/** Training > Chess: the session due now (mark covered / partial / absent) and the next few sessions */
export function ChessTrainer() {
  const courses = useCourses();
  const plan = usePlan();
  const absences = useAbsences();
  const { config, ready } = useChessConfig();
  const [toast, showToast] = useToast();
  const confirm = useBlockConfirm(showToast);
  const sched = useMemo(
    () => schedule(plan ?? [], absences ?? [], config),
    [plan, absences, config],
  );
  if (!courses || !plan || !absences || !ready)
    return (
      <p className="py-10 text-center text-muted">Loading the chess plan…</p>
    );
  const pending = sched.filter((s) => s.status === "pending");
  const current = pending[0];
  const doneList = sched.filter((s) => s.status !== "pending");
  const done = doneList.length;

  return (
    <div className="space-y-6">
      <Toast text={toast} />
      <section className="card p-5">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="font-display flex-1 text-2xl font-bold uppercase">
            {current?.due ? "Due now" : "Next practice"}
          </h2>
          <Link
            href="/chess"
            className="text-sm font-medium text-[#8fbcf3] hover:underline"
          >
            Chess journal
          </Link>
        </div>
        {current ? (
          <>
            <p className="text-sm text-muted">
              Session #{current.seq} ·{" "}
              {current.slotDate
                ? fmtSlot(current.slotDate)
                : "Add practice slots in Studio"}{" "}
              {current.slotTime && `· ${current.slotTime}`} · {done} done so far
            </p>
            <div className="mt-3">
              <BlockList
                item={current}
                courses={courses}
                busy={confirm.busy}
                onToggle={(i, v) => confirm.toggle(current, i, v)}
              />
            </div>
            <div className="mt-2 flex justify-end">
              <NotAttended item={current} onDone={showToast} />
            </div>
            <PracticeUpdate
              key={current.id + current.slotDate}
              item={current}
              courses={courses}
              onDone={showToast}
            />
          </>
        ) : (
          <p className="py-6 text-center text-sm text-muted">
            No chess practice planned yet. Set it up in{" "}
            <Link
              href="/studio?section=chess&tab=sessions"
              className="text-[#8fbcf3] hover:underline"
            >
              Studio
            </Link>
            .
          </p>
        )}
      </section>

      <ChessHrRecorder onDone={showToast} />

      {pending.length > 1 && (
        <section className="card p-5">
          <h2 className="font-display text-2xl font-bold uppercase">
            Coming up
          </h2>
          <p className="text-sm text-muted">
            A missed session moves to the next slot, so these dates can shift.
          </p>
          <ol className="mt-3 divide-y divide-line">
            {pending.slice(1, 7).map((s) => (
              <li key={s.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:gap-3">
                <span className="flex shrink-0 flex-wrap items-baseline gap-x-2 text-sm sm:block sm:w-24">
                  <span className="font-semibold sm:block">
                    {fmtSlot(s.slotDate)}
                  </span>
                  <span className="text-xs text-muted">#{s.seq}</span>
                  {holidayOn(s.slotDate) && (
                    <span
                      className="text-[10px] font-semibold text-warn sm:mt-0.5 sm:block"
                      title={holidayOn(s.slotDate)}
                    >
                      Bank holiday
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <BlockList
                    item={s}
                    courses={courses}
                    busy={confirm.busy}
                    onToggle={(i, v) => confirm.toggle(s, i, v)}
                  />
                  <div className="mt-2 flex justify-end">
                    <NotAttended item={s} onDone={showToast} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="card p-5">
        <h2 className="font-display text-2xl font-bold uppercase">
          Recently recorded
        </h2>
        <p className="text-sm text-muted">
          Fix a wrong update: edit a completed session or undo a &quot;not
          attended&quot; day.
        </p>
        <div className="mt-3">
          <RecentLog
            done={doneList}
            absences={absences}
            courses={courses}
            onDone={showToast}
          />
        </div>
      </section>
    </div>
  );
}
