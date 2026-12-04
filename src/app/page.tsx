"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useData } from "@/components/DataProvider";
import { useAuth } from "@/components/AuthProvider";
import { SponsorWall } from "@/components/sponsors/SponsorWall";
import { WeekTimetable } from "@/components/timetable/WeekTimetable";
import { Milestones } from "@/components/milestones/Milestones";
import { useChessCom } from "@/components/chess/ChessComPanel";
import { totals, fmtDate } from "@/lib/analytics";
import { ageOf, useMatches, useProfile } from "@/lib/player";
import { schedule, useAbsences, useChessConfig, useClasses, usePlan } from "@/lib/chess";
import { BUILTIN, activityName, useAchievements, useActivities } from "@/lib/activities";

/** Home: Tintin's profile across every activity, with achievements and accolades */
export default function Home() {
  const { user } = useAuth();
  const { ready, sessions, days, catalog, tests } = useData();
  const profile = useProfile();
  const matches = useMatches() ?? [];
  const plan = usePlan() ?? [];
  const absences = useAbsences() ?? [];
  const classes = useClasses() ?? [];
  const { config, chesscom } = useChessConfig();
  const cc = useChessCom(chesscom.show ? chesscom.username : "", chesscom.months);
  const acts = useActivities() ?? [];
  const achievements = useAchievements(!!user) ?? [];
  const [filter, setFilter] = useState<string>("all");

  const tt = useMemo(() => totals(sessions, days, catalog, tests), [sessions, days, catalog, tests]);
  const chess = useMemo(() => {
    const s = schedule(plan, absences, config);
    const done = s.filter((x) => x.status !== "pending").length;
    return { done, missed: absences.length, next: s.find((x) => x.status === "pending"), classes: classes.filter((c) => c.status === "attended").length };
  }, [plan, absences, config, classes]);

  const age = ageOf();
  const wins = matches.filter((m) => m.scoreFor > m.scoreAgainst).length;
  const rapid = cc.data?.ratings.find((r) => r.key === "chess_rapid")?.rating;
  const shownActs = acts.filter((a) => a.showOnHome || user);
  const visible = achievements.filter((a) => (filter === "all" ? true : a.activity === filter));
  const filters = [["all", "All"], ...BUILTIN.map((b) => [b.id, b.name]), ...shownActs.map((a) => [a.id, a.name])].filter(([k]) => k === "all" || achievements.some((a) => a.activity === k));

  return (
    <div className="space-y-6 pt-6">
      {/* Activities */}
      <section className="grid gap-4 md:grid-cols-2">
        <ActivityCard
          href="/table-tennis"
          name="Table Tennis"
          tagline={profile?.style ? `${profile.style}${profile.hand ? ` · ${profile.hand}-handed` : ""}` : "Training journal, drills, matches"}
          stats={[
            ["Sessions", ready ? String(tt.sessions) : "-"],
            ["Hours", ready ? tt.hours.toFixed(0) : "-"],
            ["Matches won", matches.length ? `${wins}/${matches.length}` : "-"],
          ]}
          count={achievements.filter((a) => a.activity === "tt").length}
        />
        <ActivityCard
          href="/chess"
          name="Chess"
          tagline={chess.next?.slotDate ? `Next practice ${fmtDate(chess.next.slotDate, { weekday: "short", day: "numeric", month: "short" })}` : "Classes, practice, games, tournaments"}
          stats={[
            ["Practice done", String(chess.done)],
            ["Classes", String(chess.classes)],
            [rapid ? "Rapid rating" : "Missed", rapid ? String(rapid) : String(chess.missed)],
          ]}
          count={achievements.filter((a) => a.activity === "chess").length}
        />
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

      <WeekTimetable />

      <Milestones />

      <SponsorWall />
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/5 bg-card/70 px-3 py-2">
      <dt className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#7fe6ee]/80">{k}</dt>
      <dd className="font-display num text-2xl font-bold">{v}</dd>
    </div>
  );
}

function ActivityCard({ href, name, tagline, stats, count }: { href: string; name: string; tagline: string; stats: [string, string][]; count: number }) {
  return (
    <Link href={href} className="card group block p-5 transition hover:border-line-2">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{count} achievement{count === 1 ? "" : "s"}</p>
          <h2 className="font-display text-3xl font-bold uppercase">{name}</h2>
          <p className="truncate text-sm text-ink-2">{tagline}</p>
        </div>
        <span className="rounded-full border border-line-2 px-3 py-1 text-sm font-semibold text-ink-2 transition group-hover:bg-ink group-hover:text-paper">Open →</span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-card-2/60 p-3">
            <p className="font-display num text-2xl font-bold">{v}</p>
            <p className="truncate text-xs text-muted">{k}</p>
          </div>
        ))}
      </div>
    </Link>
  );
}
