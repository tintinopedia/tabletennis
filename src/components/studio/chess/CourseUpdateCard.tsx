"use client";
import { useState } from "react";
import { Toast, useToast } from "../../ui";
import { saveError } from "@/lib/store";
import { applyCourseUpdates, pendingCourseUpdates, useChessConfig, useCourses, usePlan } from "@/lib/chess";

/** Shown in Studio > Chess (Sessions and Courses) when an agreed course breakdown is not yet in the stored courses */
export function CourseUpdateCard() {
  const courses = useCourses();
  const plan = usePlan();
  const { config, ready } = useChessConfig();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();
  if (!courses || !plan || !ready) return null;
  const updates = pendingCourseUpdates(courses);
  if (!updates.length) return <Toast text={toast} />;
  const apply = async () => {
    setBusy(true);
    setErr(null);
    try {
      await applyCourseUpdates(plan, courses, config);
      showToast("Chapters added and upcoming sessions rebuilt");
    } catch (e) {
      setErr(saveError(e));
    }
    setBusy(false);
  };
  return (
    <section className="card border-ball/40 p-5">
      <Toast text={toast} />
      <h2 className="font-display text-2xl font-bold uppercase">Course breakdown ready</h2>
      <p className="mt-1 text-sm text-ink-2">
        Adds the agreed chapters and topics to {updates.map((u) => u.name).join(" and ")}, then rebuilds the upcoming sessions so each one links to its exact topic. Woodpecker: 8 puzzles per session (Easy, Intermediate, Advanced). Chessly Tactics Masterclass: one study (with its video) per session, then a drills session and a quizzes session per chapter. Sessions already marked are not changed.
      </p>
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
      <button disabled={busy} className="btn btn-primary mt-3" onClick={apply}>
        {busy ? "Applying…" : "Apply course breakdown"}
      </button>
    </section>
  );
}
