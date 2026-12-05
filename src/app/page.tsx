"use client";
import { useAuth } from "@/components/AuthProvider";
import { SponsorWall } from "@/components/sponsors/SponsorWall";
import { WeekTimetable } from "@/components/timetable/WeekTimetable";
import { Library } from "@/components/books/Library";
import { Milestones } from "@/components/milestones/Milestones";
import { fmtDate } from "@/lib/analytics";
import { useAchievements, useActivities } from "@/lib/activities";
import { useEffect, useState } from "react";
import { signalHomeReady } from "@/components/HomeLoader";
import { useBooks } from "@/lib/books";
import { useSponsors } from "@/components/sponsors/useSponsors";

/** Home: Tintin's profile across every activity, with achievements and accolades */
export default function Home() {
  const { user, loading } = useAuth();
  const rawActs = useActivities();
  const rawAch = useAchievements(!!user);
  const books = useBooks();
  const sponsors = useSponsors();
  const [timetable, setTimetable] = useState(false);
  useEffect(() => {
    const on = () => setTimetable(true);
    window.addEventListener("tt:timetable-ready", on);
    return () => window.removeEventListener("tt:timetable-ready", on);
  }, []);
  const ready = !loading && !!rawActs && !!rawAch && !!books && !!sponsors && timetable;
  useEffect(() => {
    if (ready) signalHomeReady();
  }, [ready]);
  const acts = rawActs ?? [];
  const achievements = rawAch ?? [];
  const shownActs = acts.filter((a) => a.showOnHome || user);

  return (
    <div className="space-y-6 pt-6">
      <Milestones />

      {/* Other activities (Table Tennis and Chess have their own pages) */}
      {shownActs.length > 0 && (
      <section className="grid gap-4 md:grid-cols-2">
        {shownActs.map((a) => {
          const mine = achievements.filter((x) => x.activity === a.id);
          return (
            <div key={a.id} className="card p-5">
              <p className="eyebrow">Activity</p>
              <h2 className="font-display text-3xl font-bold uppercase">{a.name}</h2>
              {a.description && <p className="mt-1 text-sm text-ink-2">{a.description}</p>}
              <p className="mt-3 text-xs text-muted">
                {a.since ? `Since ${fmtDate(a.since + "-01", { month: "short", year: "numeric" })} · ` : ""}
                {mine.length} achievement{mine.length === 1 ? "" : "s"}
              </p>
              {mine[0] && <p className="mt-1 text-sm">Latest: {mine[0].title}</p>}
            </div>
          );
        })}
      </section>
      )}

      <WeekTimetable />

      <Library />

      <SponsorWall />
    </div>
  );
}
