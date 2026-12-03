"use client";
import { useState } from "react";
import { Toast, useToast } from "../../ui";
import { saveError } from "@/lib/store";
import { applyCourseUpdates, loadStarter, loadStarterCourses, missingCourses, openingsUpdateNeeded, pendingCourseUpdates, useChessConfig, useCourses, usePlan } from "@/lib/chess";

/** Shown in Studio > Chess (Sessions and Courses) when an agreed course breakdown is not yet in the stored courses */
export function CourseUpdateCard() {
  const courses = useCourses();
  const plan = usePlan();
  const { config, ready } = useChessConfig();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();
  if (!courses || !plan || !ready) return null;
  if (!courses.length) {
    const loadAll = plan.length === 0;
    const load = async () => {
      setBusy(true);
      setErr(null);
      try {
        await (loadAll ? loadStarter() : loadStarterCourses());
        showToast(loadAll ? "Agreed plan loaded" : "Courses loaded");
      } catch (e) {
        setErr(saveError(e));
      }
      setBusy(false);
    };
    return (
      <section className="card border-ball/40 p-5">
        <Toast text={toast} />
        <h2 className="font-display text-2xl font-bold uppercase">No courses yet: load the agreed plan</h2>
        <p className="mt-1 text-sm text-ink-2">
          Adds the 7 courses with all their chapters and topics: London System (10 chapters), Caro-Kann (8), King&apos;s Indian Defence (7), The Vienna (4); The Woodpecker Method (8 puzzles a session); Chessly Tactics Masterclass (14 chapters, one study per session); Silman&apos;s Complete Endgame Course (E1 to E26).
          {loadAll ? " Also sets the Mon, Tue, Wed, Sat practice slots from 7 Dec, the session queue and CircleChess classes S18 to S21." : ""} Everything stays editable.
        </p>
        {err && <p className="mt-2 text-sm text-bad">{err}</p>}
        <button disabled={busy} className="btn btn-primary mt-3" onClick={load}>
          {busy ? "Loading…" : loadAll ? "Load agreed plan" : "Load courses"}
        </button>
      </section>
    );
  }
  const updates = [...pendingCourseUpdates(courses), ...missingCourses(courses)];
  const rotation = openingsUpdateNeeded([...courses, ...missingCourses(courses)], config);
  if (!updates.length && !rotation) return <Toast text={toast} />;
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
      <h2 className="font-display text-2xl font-bold uppercase">Plan update ready</h2>
      <p className="mt-1 text-sm text-ink-2">
        {updates.length > 0 && <>Adds the agreed chapters and topics to {updates.map((u) => u.name).join(", ")}. </>}
        {rotation && <>Sets the opening rotation to London System and King&apos;s Indian Defence on alternate sessions. </>}
        Then rebuilds the upcoming sessions so each one links to its exact topic. Openings: one chapter per opening session. Woodpecker: 8 puzzles per session. Chessly Tactics Masterclass: one study (with its video) per session, then a drills session and a quizzes session per chapter. Sessions already marked are not changed.
      </p>
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
      <button disabled={busy} className="btn btn-primary mt-3" onClick={apply}>
        {busy ? "Applying…" : "Apply plan update"}
      </button>
    </section>
  );
}
