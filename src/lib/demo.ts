import { BUILTIN_CATALOG, PLAN_DAYS, type Level } from "./plan";
import type { SessionEntry } from "./store";
import { starterData } from "./chess";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Sample data for preview mode only (NEXT_PUBLIC_DEMO=1). */
export function demoSessions(completeUpTo = 140): Record<string, SessionEntry> {
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: Record<string, SessionEntry> = {};
  const lastPlanned = new Date(PLAN_DAYS[completeUpTo - 1].plannedDate + "T00:00:00");
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const shift = Math.round((yesterday.getTime() - lastPlanned.getTime()) / 86400000);
  for (const d of PLAN_DAYS.slice(0, completeUpTo)) {
    const p = d.day / completeUpTo;
    const dt = new Date(d.plannedDate + "T00:00:00");
    dt.setDate(dt.getDate() + shift);
    const e: SessionEntry = {
      day: d.day,
      status: "complete",
      trainingDate: iso(dt),
      items: {},
      tests: {},
      hr: {},
      matches: /Match|Sparring|TOURNAMENT|Tune/i.test(d.sessionType) ? 2 + Math.floor(rnd() * 3) : 0,
      notes: "",
    };
    d.items.forEach((it, i) => {
      e.items[String(i)] = rnd() < 0.05 ? "skipped" : "done";
      if (e.items[String(i)] !== "done") return;
      const def = BUILTIN_CATALOG[it.code];
      for (const t of def?.tests ?? []) {
        const level: Level = p > 0.65 && !t.code.startsWith("D8") ? "Competitor" : "Foundation";
        let score: number;
        if (t.code === "D7") score = Math.max(0, Math.round(7 - 5 * p + rnd() * 2.5));
        else if (t.code === "P-505") score = +(3.4 - 0.35 * p + rnd() * 0.1).toFixed(2);
        else if (t.code === "P-HEX") score = +(14.8 - 1.6 * p + rnd() * 0.4).toFixed(2);
        else if (t.code === "P-SLIDE") score = Math.round(15 + 4 * p + rnd() * 2);
        else if (t.code === "P-SLJ") score = Math.round(128 + 14 * p + rnd() * 4);
        else if (t.code === "P-CMJ") score = Math.round(21 + 4 * p + rnd() * 2);
        else {
          const max = t.max ?? 10;
          const base = (0.5 + 0.4 * p) * max + (rnd() - 0.5) * 0.25 * max;
          score = Math.max(0, Math.min(max, Math.round(base)));
        }
        e.tests[t.code] = { level, score };
      }
      if (def?.hr && rnd() < 0.85) {
        let hr = Math.round(178 - 16 * p + (rnd() - 0.5) * 8);
        if (rnd() < 0.05) hr += 22; // occasional spike
        e.hr[it.code] = hr;
      }
    });
    out[String(d.day)] = e;
  }
  return out;
}

/** Preview-mode chess and achievements sample (stored in the browser only) */
export function demoChess() {
  const s = starterData();
  const start = new Date();
  start.setDate(start.getDate() - 14);
  while (start.getDay() !== 1) start.setDate(start.getDate() - 1);
  s.config.startDate = iso(start);
  const slots = [1, 2, 3, 6];
  const dates: string[] = [];
  const d = new Date(start);
  while (dates.length < 6) {
    if (slots.includes(d.getDay())) dates.push(iso(d));
    d.setDate(d.getDate() + 1);
  }
  const plan = Object.fromEntries(s.plan.map((p) => [p.id, p])) as Record<string, (typeof s.plan)[number]>;
  const rec = (i: number, date: string, extra: object) => Object.assign(plan[s.plan[i].id], { date, ...extra });
  rec(0, dates[0], { status: "covered", coverage: [true, true], notes: "Woodpecker easy puzzles went well" });
  rec(1, dates[1], { status: "covered", coverage: [true, true], notes: "" });
  rec(2, dates[2], { status: "partial", coverage: [true, false], notes: "Ran out of time on Chessly" });
  rec(3, dates[4], { status: "covered", coverage: [true, true], notes: "Staircase mate done on the Chessnut board" });
  const t = Date.now();
  return {
    chessCourses: Object.fromEntries(s.courses.map((c) => [c.id, c])),
    chessConfig: { main: s.config, chesscom: { username: "sample_player", months: 3, show: true } },
    chessPlan: plan,
    chessAbsences: { [dates[3]]: { date: dates[3], note: "School event", createdAt: t } },
    chessClasses: Object.fromEntries(s.classes.map((c, i) => [c.id, i < 2 ? { ...c, status: "attended", notes: i ? "Good tactics" : "" } : c])),
    chessGames: { g1: { date: dates[2], opponent: "Sample club player", color: "White", result: "Win", oppRating: 900, event: "Club practice", createdAt: t } },
    chessTournaments: { t1: { name: "Sample U-9 Rapid", startDate: "2027-01-17", venue: "Sample venue", format: "Swiss 7 rounds", status: "upcoming", createdAt: t } },
    activities: { abacus: { name: "Sample activity", description: "Preview only", order: 1, showOnHome: true, createdAt: t } },
    achievements: {
      a1: { activity: "tt", title: "Sample: Under-9 singles", result: "Winner", date: dates[1], level: "District", published: true, createdAt: t },
      a2: { activity: "chess", title: "Sample: First rated rapid game", date: dates[0], published: true, createdAt: t },
      a3: { activity: "abacus", title: "Sample: Level 2 passed", result: "Distinction", date: dates[2], published: true, createdAt: t },
    },
  } as Record<string, Record<string, unknown>>;
}
