"use client";
import { useEffect, useMemo, useState } from "react";
import { put, remove, subscribe } from "./store";
import { toIso, todayIso } from "./analytics";

/* ------------------------------ types ------------------------------ */
export const AREAS = ["Opening", "Middlegame", "Endgame"] as const;
export type Area = (typeof AREAS)[number];

export type Section = { id: string; title: string; session?: string }; // sections sharing a `session` id (in a row) are planned as one session
export type Chapter = { id: string; title: string; sections: Section[] };
export type Course = { id: string; name: string; area: Area; source: string; url: string; chapters: Chapter[]; order: number; createdAt: number };

/** One block of a practice session, linked to a course and optionally a chapter / section */
export type Block = { area: Area; courseId: string; chapterId?: string; sectionId?: string; toChapterId?: string; toSectionId?: string; minutes: number; focus?: string };
export type PlanStatus = "pending" | "covered" | "partial";
export type PlanItem = {
  id: string;
  seq: number;
  blocks: Block[];
  status: PlanStatus;
  date?: string; // date it was done (set when recorded)
  coverage?: boolean[]; // per block
  notes?: string;
  updatedAt?: number;
};
export type Absence = { id: string; date: string; note?: string; createdAt: number };

export type Slot = { dow: number; time: string }; // 0 = Sunday
export type ChessConfig = { startDate: string; slots: Slot[]; openingCourses: string[]; cycle: string[]; openingMinutes: number; mainMinutes: number };
export type ChessComConfig = { username: string; months: number; show: boolean };

export type ClassStatus = "upcoming" | "attended" | "absent";
export type ChessClass = { id: string; number: string; topic: string; date: string; time?: string; coach: string; homework?: string; status: ClassStatus; notes?: string; createdAt: number };
export type GameResult = "Win" | "Loss" | "Draw";
export type ChessGame = { id: string; date: string; opponent: string; oppRating?: number | null; ownRating?: number | null; color: "White" | "Black"; result: GameResult; event?: string; timeControl?: string; link?: string; notes?: string; source?: "chess-results" | "circlechess"; round?: number; pgn?: string; hrFrom?: number; hrTo?: number; createdAt: number };
export type TournamentStatus = "upcoming" | "completed";
export type ChessTournament = { id: string; name: string; startDate: string; endDate?: string; venue?: string; format?: string; rounds?: number | null; points?: number | null; rank?: string; status: TournamentStatus; link?: string; notes?: string; createdAt: number };

export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DEFAULT_CONFIG: ChessConfig = {
  startDate: "2026-12-07",
  slots: [
    { dow: 1, time: "2:30-3:30 PM" },
    { dow: 2, time: "5:45-6:45 PM" },
    { dow: 3, time: "6:15-7:15 PM" },
    { dow: 6, time: "2:30-3:30 PM" },
  ],
  openingCourses: [],
  cycle: [],
  openingMinutes: 15,
  mainMinutes: 45,
};
export const DEFAULT_CHESSCOM: ChessComConfig = { username: "tintinopedia", months: 3, show: true };

/* ------------------------------ hooks ------------------------------ */
function useRows<T>(c: Parameters<typeof subscribe>[0]) {
  const [rows, setRows] = useState<(T & { id: string })[] | null>(null);
  useEffect(() => subscribe<T>(c, setRows), [c]);
  return rows;
}
export function useCourses() {
  const rows = useRows<Course>("chessCourses");
  return useMemo(() => (rows ? [...rows].sort((a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area) || a.order - b.order || a.createdAt - b.createdAt) : null), [rows]);
}
export function usePlan() {
  const rows = useRows<PlanItem>("chessPlan");
  return useMemo(() => (rows ? [...rows].sort((a, b) => a.seq - b.seq) : null), [rows]);
}
export function useAbsences() {
  const rows = useRows<Absence>("chessAbsences");
  return useMemo(() => (rows ? [...rows].sort((a, b) => a.date.localeCompare(b.date)) : null), [rows]);
}
export function useClasses() {
  const rows = useRows<ChessClass>("chessClasses");
  return useMemo(() => (rows ? [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt) : null), [rows]);
}
export function useGames() {
  const rows = useRows<ChessGame>("chessGames");
  return useMemo(() => (rows ? [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt) : null), [rows]);
}
export function useTournaments() {
  const rows = useRows<ChessTournament>("chessTournaments");
  return useMemo(() => (rows ? [...rows].sort((a, b) => b.startDate.localeCompare(a.startDate)) : null), [rows]);
}
export function useChessConfig(): { config: ChessConfig; chesscom: ChessComConfig; ready: boolean } {
  const rows = useRows<ChessConfig | ChessComConfig>("chessConfig");
  return useMemo(() => {
    const main = rows?.find((r) => r.id === "main") as ChessConfig | undefined;
    const cc = rows?.find((r) => r.id === "chesscom") as ChessComConfig | undefined;
    return { config: { ...DEFAULT_CONFIG, ...(main ?? {}) }, chesscom: { ...DEFAULT_CHESSCOM, ...(cc ?? {}) }, ready: !!rows };
  }, [rows]);
}

/* --------------------------- course units -------------------------- */
/** A unit is a section, or a chapter that has no sections */
export type Unit = { key: string; chapterId: string; sectionId?: string; toChapterId?: string; toSectionId?: string; label: string };
export function unitsOf(c: Course): Unit[] {
  const out: Unit[] = [];
  let group = "";
  for (const ch of c.chapters ?? []) {
    if (!ch.sections?.length) {
      out.push({ key: ch.id, chapterId: ch.id, label: ch.title });
      group = "";
      continue;
    }
    for (const s of ch.sections) {
      const last = out[out.length - 1];
      if (s.session && s.session === group && last) {
        last.toChapterId = ch.id;
        last.toSectionId = s.id;
        last.label += ` · ${s.title}`;
        continue;
      }
      group = s.session ?? "";
      out.push({ key: `${ch.id}/${s.id}`, chapterId: ch.id, sectionId: s.id, label: `${ch.title} › ${s.title}` });
    }
  }
  return out;
}
export const blockKey = (b: Block) => (b.sectionId ? `${b.chapterId}/${b.sectionId}` : b.chapterId ?? "");

/** Sections from a block's first section to its last (a block can span several sections, even across chapters) */
function blockSections(c: Course | undefined, b: Block) {
  if (!c || !b.sectionId) return [];
  const flat = (c.chapters ?? []).flatMap((ch) => (ch.sections ?? []).map((s) => ({ ch, s })));
  const i = flat.findIndex((x) => x.ch.id === b.chapterId && x.s.id === b.sectionId);
  if (i < 0) return [];
  const j = b.toSectionId ? flat.findIndex((x) => x.ch.id === b.toChapterId && x.s.id === b.toSectionId) : i;
  return flat.slice(i, Math.max(i, j) + 1);
}

export function describeBlock(b: Block, courses: Course[]) {
  const c = courses.find((x) => x.id === b.courseId);
  const ch = c?.chapters.find((x) => x.id === b.chapterId);
  const secs = blockSections(c, b);
  let detail = "";
  if (secs.length > 1) {
    const parts: string[] = [];
    for (const x of secs) {
      const head = `${x.ch.title} › `;
      const prev = parts.length ? parts[parts.length - 1] : "";
      if (prev.startsWith(head)) parts[parts.length - 1] = `${prev} · ${x.s.title}`;
      else parts.push(head + x.s.title);
    }
    detail = parts.join(" + ");
  } else detail = [ch?.title, secs[0]?.s.title].filter(Boolean).join(" › ");
  return {
    course: c?.name ?? "Course removed",
    url: c?.url ?? "",
    detail: detail || (b.focus ? "" : "Continue where you left off"),
    focus: b.focus ?? "",
  };
}

/** Progress per course: units covered / total, using recorded sessions */
export function courseProgress(courses: Course[], plan: PlanItem[]) {
  return courses.map((c) => {
    const units = unitsOf(c);
    const covered = new Set<string>();
    const planned = new Set<string>();
    let sessions = 0;
    for (const p of plan)
      p.blocks.forEach((b, i) => {
        if (b.courseId !== c.id) return;
        const k = blockKey(b);
        if (k) planned.add(k);
        const done = p.status !== "pending" && (p.coverage?.[i] ?? p.status === "covered");
        if (done) {
          sessions++;
          if (k) covered.add(k);
        }
      });
    const remaining = units.filter((u) => !covered.has(u.key));
    return { course: c, total: units.length, covered: units.filter((u) => covered.has(u.key)).length, planned: planned.size, sessions, remaining };
  });
}

/* ---------------------------- scheduling --------------------------- */
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return toIso(d);
};
const dowOf = (iso: string) => new Date(iso + "T00:00:00").getDay();

export type Scheduled = PlanItem & { slotDate: string; slotTime: string; due: boolean; current: boolean };

/**
 * Sessions are a queue, not fixed to days. Recorded sessions keep their date; every pending
 * session takes the next free practice slot after the latest recorded session or absence.
 * A missed slot (absence) is not skipped: the next slot takes that session and everything shifts.
 */
export function schedule(plan: PlanItem[], absences: Absence[], config: ChessConfig, today = todayIso()): Scheduled[] {
  const slotTime = (iso: string) => config.slots.find((s) => s.dow === dowOf(iso))?.time ?? "";
  const recorded = [...plan.filter((p) => p.status !== "pending" && p.date).map((p) => p.date!), ...absences.map((a) => a.date)];
  const used = new Set(recorded);
  // Only records up to today move the queue forward; a future "not attended" day is simply skipped.
  const last = recorded.filter((d) => d <= today).sort().at(-1);
  let cursor = config.startDate;
  if (last && last >= cursor) cursor = addDays(last, 1);
  const dows = new Set(config.slots.map((s) => s.dow));
  const out: Scheduled[] = [];
  let first = true;
  for (const p of plan) {
    if (p.status !== "pending") {
      out.push({ ...p, slotDate: p.date ?? "", slotTime: p.date ? slotTime(p.date) : "", due: false, current: false });
      continue;
    }
    if (!dows.size) {
      out.push({ ...p, slotDate: "", slotTime: "", due: false, current: first });
      first = false;
      continue;
    }
    let guard = 0;
    while ((!dows.has(dowOf(cursor)) || used.has(cursor)) && guard++ < 400) cursor = addDays(cursor, 1);
    out.push({ ...p, slotDate: cursor, slotTime: slotTime(cursor), due: cursor <= today, current: first });
    first = false;
    cursor = addDays(cursor, 1);
  }
  return out;
}

/** Rebuild keeps every recorded session and any upcoming session with a part already confirmed; only untouched upcoming sessions are replaced */
export function splitForRebuild(plan: PlanItem[]) {
  const touched = (p: PlanItem) => p.status !== "pending" || !!p.coverage?.some(Boolean);
  return { kept: plan.filter(touched), replace: plan.filter((p) => !touched(p)) };
}

/** Build the next n sessions from the opening rotation and the main-block cycle */
export function generateSessions(n: number, plan: PlanItem[], courses: Course[], config: ChessConfig): PlanItem[] {
  const last: Record<string, number> = {};
  const unitIdx = (c: Course) => unitsOf(c);
  for (const p of plan)
    for (const b of p.blocks) {
      const c = courses.find((x) => x.id === b.courseId);
      if (!c) continue;
      const units = unitIdx(c);
      let i = units.findIndex((u) => u.key === blockKey(b));
      // a session from before a chapter was split into studies counts as its first study
      if (i < 0 && b.chapterId && !b.sectionId) i = units.findIndex((u) => u.chapterId === b.chapterId);
      if (i >= 0) last[c.id] = Math.max(last[c.id] ?? -1, i);
    }
  const nextBlock = (courseId: string | undefined, minutes: number): Block | null => {
    const c = courses.find((x) => x.id === courseId);
    if (!c) return null;
    const units = unitIdx(c);
    if (!units.length) return { area: c.area, courseId: c.id, minutes };
    const i = (last[c.id] ?? -1) + 1;
    if (i >= units.length) return { area: c.area, courseId: c.id, minutes, focus: "Course finished: revise or pick the next course" };
    last[c.id] = i;
    const u = units[i];
    return { area: c.area, courseId: c.id, chapterId: u.chapterId, sectionId: u.sectionId, ...(u.toSectionId ? { toChapterId: u.toChapterId, toSectionId: u.toSectionId } : {}), minutes };
  };
  const startSeq = plan.reduce((m, p) => Math.max(m, p.seq), 0);
  const out: PlanItem[] = [];
  for (let k = 1; k <= n; k++) {
    const seq = startSeq + k;
    const blocks: Block[] = [];
    if (config.openingCourses.length) {
      const b = nextBlock(config.openingCourses[(seq - 1) % config.openingCourses.length], config.openingMinutes);
      if (b) blocks.push(b);
    }
    if (config.cycle.length) {
      const b = nextBlock(config.cycle[(seq - 1) % config.cycle.length], config.mainMinutes);
      if (b) blocks.push(b);
    }
    out.push({ id: String(seq).padStart(4, "0"), seq, blocks, status: "pending" });
  }
  return out;
}

/* ------------------------ Chessly Tactics Masterclass ------------------------ */
/**
 * Chessly Tactics Masterclass split into 45-min sessions (agreed 3 Dec 2026):
 * each Study is one session, with the video before it (and the chapter intro on Study 1);
 * a chapter's Drills are one session and its Quizzes are one session.
 */
export function chesslyChapters(): Chapter[] {
  type Raw = { title: string; intro: boolean; studies: string[]; drills: number; quizzes: number };
  const raw: Raw[] = [
    { title: "Forks and Double Attacks", intro: true, studies: ["Forks 101 - Winning Material", "A Knight Fork - Setup and Execution", "Trade into Double Attack", "A Fork Made Possible By A Pin"], drills: 15, quizzes: 10 },
    { title: "The Absolute and Relative Pins", intro: true, studies: ["The Relative and Absolute Pin", "Exploiting Absolute and Relative Pins", "Applying Pressure on an Absolute Pin", "Back and Forth Pins"], drills: 15, quizzes: 11 },
    { title: "Discovered Attacks, Discovered Checks and Double Checks", intro: true, studies: ["The Discovered Check", "Mixing Discovered Attacks and Checks", "Discovered Checkmate", "The Windmill"], drills: 20, quizzes: 10 },
    { title: "Decoy/Deflection/Attraction", intro: true, studies: ["Attraction", "Amazing Tal Deflections", "A Masterpiece of Distractions"], drills: 15, quizzes: 5 },
    { title: "Remove the Defender: Capture or Overload", intro: true, studies: ["Removing the Defender", "An Overloaded Piece", "Kramnik Removes The Defenders"], drills: 15, quizzes: 5 },
    { title: "Skewers and X-Rays", intro: true, studies: ["The Skewer", "The X-Ray", "A Skewer to Remove the Defender"], drills: 10, quizzes: 5 },
    { title: "Trapping Pieces", intro: true, studies: ["Alekhine Traps A Queen", "Holding A Rook Hostage", "Ian Nepomniachtchi vs Magnus Carlsen, 2021"], drills: 10, quizzes: 10 },
    { title: "Checkmate Tactics", intro: false, studies: ["H-File Attacks", "Surrounding The Enemy King", "Sacrificing Material for an Attack"], drills: 21, quizzes: 10 },
    { title: "Forced Draws", intro: false, studies: ["Perpetual check", "A Tactical Stalemate", "When to Repeat Moves"], drills: 15, quizzes: 15 },
    { title: "In-Between Moves", intro: false, studies: ["An In-Between Check", "Many Zwischenzugs One After The Other", "Kasparov's Zwischenzugs", "An In-Between Move To Attack"], drills: 15, quizzes: 5 },
    { title: "Sacrifices", intro: false, studies: ["Greek Gift Sacrifice", "Sacrifices on h3/h6", "How to Avoid Overlooking Sacrifices", "An Unusual Greek Gift"], drills: 15, quizzes: 5 },
    { title: "Subscriber Tactics", intro: false, studies: ["Tactics in Beginner Games", "Tactics Found at the 800 Level", "Two 1000s Battle It Out"], drills: 5, quizzes: 15 },
    { title: "Hybrid Tactics", intro: false, studies: ["Combining Tactical Patterns to Win", "A Multi-purpose Fork", "Hybrid Tactics From One of My Classical Games"], drills: 21, quizzes: 5 },
    { title: "Bonus Mixed Tactics", intro: false, studies: [], drills: 50, quizzes: 50 },
  ];
  return raw.map((r, ci) => {
    const n = ci + 1;
    const sections: Section[] = r.studies.map((st, si) =>
      sec(`s${si + 1}`, `${si === 0 && r.intro ? "Intro + " : ""}Video ${si + 1} + Study ${si + 1}: ${st}`),
    );
    if (r.drills) sections.push(sec("drills", `Drills 1-${r.drills}`));
    if (r.quizzes) sections.push(sec("quizzes", `Quizzes 1-${r.quizzes}`));
    return { id: `c${n}`, title: `Chapter ${n}: ${r.title}`, sections };
  });
}

/* ---------------------------- Woodpecker Method ---------------------------- */
/** Woodpecker Method, one level after the other (agreed 12 Dec 2026): Easy 1-222 at 15 per session, Intermediate 223-984 at 10, Advanced 985-1128 at 5 */
export function woodpeckerChapters(): Chapter[] {
  const parts: [string, string, number, number, number][] = [
    ["easy", "Easy exercises (1-222)", 1, 222, 15],
    ["intermediate", "Intermediate exercises (223-984)", 223, 984, 10],
    ["advanced", "Advanced exercises (985-1128)", 985, 1128, 5],
  ];
  return parts.map(([id, title, from, to, per]) => {
    const sections: Section[] = [];
    for (let a = from; a <= to; a += per) {
      const b = Math.min(a + per - 1, to);
      sections.push(sec(`${a}`, `Puzzles ${a}-${b}`));
    }
    return { id, title, sections };
  });
}

/* ------------------------- King's Indian Defence ------------------------- */
/** Builds Chessly opening chapters with one section per Study; each section is one daily opening session (agreed 12 Dec 2026) */
function studyChapters(prefix: string, rows: [string, string[]][]): Chapter[] {
  return rows.map(([title, studies], i) => ({
    id: `${prefix}${i + 1}`,
    title: `Chapter ${i + 1}: ${title}`,
    sections: studies.map((t, j) => sec(`s${j + 1}`, `Study ${j + 1}: ${t}`)),
  }));
}

/** Chessly King's Indian Defense course: chapters and studies (shared 12 Dec 2026) */
export function kidChapters(): Chapter[] {
  return studyChapters("k", [
    ["Main Line Be2 Part 1", ["White plays 7.O-O", "White plays 7.d5"]],
    ["Main Line Be2 Part 2", ["White Plays 7.dxe5", "Other 6th Moves"]],
    ["The Four Pawns Attack (5.f4)", ["White Plays 7.fxe5", "White Plays 7.dxe5 or 7.d5"]],
    ["Samisch (5.f3)", ["White Plays 7.d5", "White Plays 7.Nge2 or 7.dxc5"]],
    ["Nc3 Without e4", ["All Lines"]],
    ["Setups Without Nc3", ["All Lines"]],
    ["Anti-English, Anti-Reti", ["All Lines"]],
  ]);
}

/* ----------------------------- London System ----------------------------- */
/** Chessly The London System course: chapters and studies (shared 12 Dec 2026) */
export function londonChapters(): Chapter[] {
  return studyChapters("l", [
    ["Black's Best Setup (d5, e6, Nf6)", ["Black Plays Be7", "Black Plays Bd6", "Black Plays Bd6 Earlier", "Black's Other Options"]],
    ["Black's c5 Setup (without e6)", ["Black Plays d5, c5, Nf6, Nc6"]],
    ["Bonus Weapon vs ...c5", ["The Reverse Albin (e4!?)", "We Play 4.dxc5", "The Stonewall Setup (6. Bd3)"]],
    ["Black Plays Bf5 or Bg4", ["Black Plays 3...c5 and 5...Bf5 or 5...Bg4", "Black Plays 3...Bg4", "Black Plays 3...Bf5", "The Copycat London"]],
    ["Black Plays Nc6 Early", ["The Noob Setup", "Reverse Jobava London", "Black Plays 3...f6"]],
    ["Black's Weird 2nd Moves", ["Random Moves after 1...d5 (2...c6/g6/f6)"]],
    ["The Nimzo & Queen's Indian Setups", ["Black Plays 4...b6", "Black Plays 4...Nc6 or 4...Qb6", "Black Plays 3...b6"]],
    ["The Pirc & Grunfeld Setups", ["London -> Pirc Defense", "The Grunfeld Setup"]],
    ["Other Nf6 Lines", ["Black Plays 1...Nf6 and 2...c5", "Random Moves After 1...Nf6"]],
    ["The London Anti-Dutch", ["Black Plays 3...e6", "Black Plays 3...g6"]],
  ]);
}

/* ------------------------------- Caro-Kann ------------------------------- */
/** Chessly The Caro-Kann Defense course chapters (shared 3 Dec 2026) */
export function caroChapters(): Chapter[] {
  return [
    "Advance Caro (3.e5) Move 4 Sidelines",
    "Advance Caro (3.e5) Weapon 1",
    "The Exchange Caro (3.exd5) Weapon 1",
    "The Panov (3.exd5, 4.c4)",
    "The Classical Caro (3.Nc3/Nd2) Weapon 1",
    "The Two Knights (Nf3+Nc3)",
    "The Fantasy (3.f3) Weapon 2",
    "Everything Else!",
  ].map((t, i) => ({ id: `ck${i + 1}`, title: `Chapter ${i + 1}: ${t}`, sections: [] }));
}

/* -------------------------------- Vienna -------------------------------- */
/** Chessly 1.e4 Gotham Style Part 1: The Vienna (added 3 Dec 2026) */
export function viennaChapters(): Chapter[] {
  return [
    "Vienna Gambit (Accepted & Declined)",
    "Vienna Gambit Best Line (3...d5)",
    "Vienna Game (Copycat Variation)",
    "Vienna Game (3 Knights Variation)",
  ].map((t, i) => ({ id: `v${i + 1}`, title: `Chapter ${i + 1}: ${t}`, sections: [] }));
}

/* ------------------------------ Seal the Deal ----------------------------- */
/**
 * Seal the Deal: How to Gain and Convert Middlegame Advantages (Chessable, FM Dalton Perrine).
 * One section per lesson, in the course's own order (from Avishek's screenshots, 4 Dec 2026).
 * Lessons that repeat a game are numbered (2), (3) as on Chessable. Reference Games: one section per full game.
 */
export function sealChapters(): Chapter[] {
  const g = (name: string, n = 1) => (n === 1 ? [name] : Array.from({ length: n }, (_, i) => `${name} (${i + 1})`));
  const num = (label: string, xs: string[]) => xs.map((x) => (x.startsWith("#") ? `${label} ${x}` : x));
  const raw: [string, string, string[]][] = [
    ["intro", "Introduction", ["Welcome to Seal the Deal", "Static vs. Dynamic Advantages", "No Need to Rush!"]],
    [
      "c1",
      "1) Tools to Convert Advantages",
      [
        "Tools to Convert Advantages",
        ...g("Beksultan Moldagali - Amirreza Pourramezanali", 2),
        "Gata Kamsky - Andreas Kessler",
        ...g("Benjamin Haldorsen - Ad Hendrikse", 2),
        ...g("Siem van Dael - Thai Dai Van Nguyen", 2),
        "Sugar Gan-Erdene - Daniele Vocaturo",
        "Carissa Yip - Sharmin Shirin Sultana",
        "Alisher Karimov - Jorge Cori",
        "Stop Your Opponent's Idea",
        ...g("Amin Tabatabaei - Serni Ribera Vega", 2),
        "Joran Aulin-Jansson - Jaime Santos Latasa",
        "Jan-Willem de Jong - Alexis Cahen",
        ...g("Magnus Carlsen - Ortik Nigmatov", 2),
        ...g("Sargis A. Manukyan - Magnus Carlsen", 2),
        "Gata Kamsky - Andreas Kessler (2)",
        "Velimir Ivic - Robin de Vogel",
        "Sofiia Markina - Tomas Pisar",
        ...g("Vladimir Kramnik - Jose Fernando Cuenca", 2),
      ],
    ],
    [
      "c2",
      "2) King Safety",
      [
        "King Safety - Definition #1",
        "King Safety - Definition #2",
        "King Safety - How to Gain This Advantage",
        "King Safety - Blueprint to Convert",
        ...g("Baadur Jobava - Vladyslav Fishchuk", 3),
        ...g("Evdokia Izbekova - Daria Voit", 3),
        ...g("Susanto Megaranto - Orash Shonazarov", 2),
        ...g("Norman Rogers - Dalton Perrine", 3),
        ...g("Valery Kazakouski - Ilmars Krums", 3),
        ...g("Joao Carlos T. C. Soares - Alexandr Fier", 3),
        ...g("LMST De Silva - Magnus Carlsen", 3),
        "Magnus Carlsen - Ortik Nigmatov",
        "Two Advantages with One Move",
        "An Exposed King",
      ],
    ],
    [
      "c3",
      "3) Material Advantage",
      [
        "Material - Definition",
        "Material - How to Gain this Advantage",
        "Material - Blueprint to Convert",
        ...g("Alireza Firouzja - Ilan Schnaider", 2),
        ...g("Wesley So - Benedikt Huber", 5),
        ...g("Jeremie Devallee - Maxime Lagarde", 3),
        ...g("Arthur Kruckenhauser - Wesley So", 2),
        ...g("Cem Kaan Gokerkan - Andri Freyr Bjornsson", 4),
        ...g("Dalton Perrine - Alejandro Ramirez", 3),
        ...g("Francisco Vallejo Pons - Jonathan Tissir", 3),
        ...g("Dalton Perrine - Megan Paragua", 2),
        "Magnus Carlsen - Jose Fernando Cuenca",
        "Creating a Passed Pawn",
        "Using a Discovered Attack",
        "An Overworked Piece",
        "Ivan Shepel - Danila Sutormin",
        "Srinath Narayanan - Jan-Krzysztof Duda",
        "Another Discovered Attack",
        "Clearing the Way",
        "Bishops Bring Pressure",
        "A Powerful Rook",
      ],
    ],
    [
      "c4",
      "4) Bishop Pair",
      [
        "Bishop Pair - Definition",
        "Bishop Pair - How to Gain This Advantage",
        "Bishop Pair - Blueprint to Convert",
        ...g("Illya Nyzhnyk - Dalton Perrine", 4),
        ...g("Gergely Aczel - Zoltan Gunyecz", 3),
        ...g("Artem S. Lebedev - David Zakaryan", 2),
        "Singh Sahib - Le Quang Liem",
        ...g("Liviu-Dieter Nisipeanu - Orel Ribstein", 2),
        "Ruy Lopez Inaccuracy",
        "Using an In-Between Move",
        "A Dominant Knight",
        "Anand Pranav - Arjun Erigaisi",
        "Victor Mikhalevski - Spyridon Naoumis",
      ],
    ],
    [
      "c5",
      "5) Space Advantage",
      [
        "Space - Definition",
        "Space - How to Gain This Advantage",
        "Space - Blueprint to Convert",
        ...g("Magnus Carlsen - Khazar Babazada", 2),
        ...g("Yu Yangyi - Laurence Webb", 4),
        ...g("Raunak Sadhwani - Niccolo Casadio", 2),
        ...g("M.R. Venkatesh - Maheshwari Arnav", 4),
        ...g("Wesley So - Mikhail Ekdyshman", 4),
        ...g("Dalton Perrine - Pedro Rodriguez Rivero", 4),
        "Esteban Alb Valderrama Quiceno",
        "Dalton Perrine - Jeffrey Serna",
        "How to Recapture?",
        "To Trade or Not to Trade?",
        "Using Kingside Space",
        "Owning the Center",
        "Beksultan Moldagali - Amirreza Pourramezanali",
        "Michael Mulyar - Adhvaith Rajanish",
        "Advancing Forward",
        "Say Das - Vignesh Advaith Vemula",
        "Amir Hosein Kashefi - Sarin Nihal",
        "Grunfeld Space Advantage",
      ],
    ],
    [
      "c6",
      "6) Pawn Weakness",
      [
        "Pawn Weakness - Definition",
        "Pawn Weakness - Example #1",
        "Pawn Weakness - Example #2",
        "Pawn Weakness - How to Gain This Advantage",
        "Pawn Weakness - Blueprint to Convert",
        ...g("Allen Li - Felix Xie", 3),
        ...g("Magnus Carlsen - Jose Fernando Cuenca", 2),
        ...g("Vetle Bjorge - Matthias Bluebaum", 3),
        ...g("Zhongyi Tan - Ulviyya Fataliyeva", 3),
        "Hjorvar Steinn Gretarsson - Kirill Stupak",
        "Gulnar Mammadova - Mai Narva",
        "Pouya Idani - Ziaur Rahman",
        "Creating Doubled Pawns",
        "Play Against an Isolated Pawn",
        "Per Kallerholm - Tom Wedberg",
        "Martyn Kravtsiv - Tomasz Mika",
        "Chris Duncan - Sergey Fedorchuk",
      ],
    ],
    [
      "c7",
      "7) Putting It All Together",
      [
        "Putting It All Together - Introduction",
        "Putting It All Together - Gaining Advantages",
        "Putting It All Together - If... Then...",
        "Training Position - Space Transforms (1)",
        ...g("Leonardo Valdes Romero - Olga Leticia", 2),
        "Training Position - Space Transforms (2)",
        ...g("Andre Soares - Sergio Duran Vega", 2),
        ...g("Yu Yangyi - Shamsiddin Vokhidov", 2),
        "Magnus Carlsen - Jose Fernando Cuenca",
        "Dalton Perrine - Shelev Oberoi",
        "Axel Bachmann - Pavel Eljanov",
        "David Navara - Miguel Santos Ruiz",
        "Gaining Space with Tempo",
        "Multiple Threats",
        "White Can't Hold It Together",
      ],
    ],
    ["c8", "8) Test: Gain the Advantage", ["Test: Gain the Advantage - Introduction", ...num("Gaining an Advantage", ["Spencer Lehmann - Dalton Perrine", "#2", "Dalton Perrine - Neeraj Harish", "#4", "#5", "Raunak Sadhwani - Niccolo Casadio (1)", "Raunak Sadhwani - Niccolo Casadio (2)", "#8", "Samuel Shankland - Varuzhan Akobian", "Dalton Perrine - Aakaash Meduri", "Hikaru Nakamura - Hovhannes Gabuzyan", "#12", "Roberto Junio Brito Molina - Hector", "Alireza Firouzja - Ilan Schnaider (1)", "Alireza Firouzja - Ilan Schnaider (2)", "Augustin Droin - Mathieu Barbaras", "Leonardo Valdes Romero - Olga Leticia", "#18", "#19", "Mikhail Antipov - Alexandr Predke", "Fernando Peralta - Ricardo Lopez", "Magnus Carlsen - Noki102", "Alexander Rustemov - Jonas Buhl Bjerre", "#24", "Cyprian Mulawa - Jan Przybylski", "Chloe Gaw - Dalton Perrine", "Lennert Lenaerts - Vincent Keymer", "#28", "Sargis Manukyan - Magnus Carlsen", "Pauline Guichard - Lela Javakhishvili", "Dalton Perrine - Jonathan Kogen", "Dmitry Andreikin - Aryan Tari", "Osman Saraci - Matej Sebenik", "Dalton Perrine - Megan Paragua", "#35", "Ivan Schitco - Dalton Perrine", "#37", "Jaime Santos Latasa - Martyn Kravtsiv", "#39", "#40", "Grigoriy Oparin - Mykola Korchynskyi", "Chris Baker - Guenter Hoebarth", "Alonso Zapata - Paulina Adriana", "#44", "Magnus Carlsen - Rudik Makarian", "Mukhammadzokhid Suyarov - Valentin", "Teimour Radjabov - Neuris Delgado", "Gil Barak - Kirill Shevchenko", "#49", "Armend Budima - Ivan Saric", "#51", "Arjun Erigaisi - Tuna Ozates", "Magnus Carlsen - Ravi Haria", "Dalton Perrine - Tigran Harutyunian", "#55", "Maxime Vachier-Lagrave - Rameshbabu", "Ivano Sundac - Gabriel Katic", "#58", "Paul Richter - Magnus Carlsen", "Jorden van Foreest - Robert Hovhannisyan", "Dennis Wagner - Dave Ledger", "#62", "Chloe Gaw - Dalton Perrine (2)", "Arjun Erigaisi - Igor Vakhlamov", "#65", "#66", "#67", "Marin Bosiocic - Luca Jr Moroni", "#69", "Dalton Perrine - Vishva Nanugonda", "#71", "#72", "Susanto Megaranto - Orash Shonazarov", "#74", "Hikaru Nakamura - Artem Koval"])]],
    ["c9", "9) Test: Convert the Advantage", ["Test: Convert the Advantage - Introduction", ...num("Converting an Advantage", ["Vugar Asadli - Nodirbek Abdusattorov", "#2", "Fernando Peralta - Ricardo Lopez (1)", "Fernando Peralta - Ricardo Lopez (2)", "#5", "#6", "Runar Sigurpalsson - Vahap Sanal (1)", "Runar Sigurpalsson - Vahap Sanal (2)", "Dmitry Gurevich - Magnus Carlsen", "Denis Shmeliov - Dalton Perrine (1)", "Denis Shmeliov - Dalton Perrine (2)", "Alexander Donchenko - Teodor-Mihai", "Gil Barak - Kirill Shevchenko (1)", "Gil Barak - Kirill Shevchenko (2)", "Ivano Sundac - Gabriel Katic", "Augustin Droin - Mathieu Barbaras", "#17", "DominguezOnYoutube - MagnusCarlsen", "#19", "#20", "Wesley So - Irina Krush (1)", "Wesley So - Irina Krush (2)", "Pauline Guichard - Lela Javakhishvili", "Yu Yangyi - Shamsiddin Vokhidov (1)", "Yu Yangyi - Shamsiddin Vokhidov (2)", "#26", "Manuel Petrosyan - Andrey Esipenko", "Jaloliddin Ilkhomi - Magnus Carlsen (1)", "Jaloliddin Ilkhomi - Magnus Carlsen (2)", "Jaloliddin Ilkhomi - Magnus Carlsen (3)", "#31", "#32", "Antoine Kassis - Yuriy Kuzubov", "Leonardo Tristan - Juan Manuel Sosa", "Hikaru Nakamura - Hovhannes Gabuzyan", "Johan-Sebastian Christiansen - Maxi", "Raunak Sadhwani - Niccolo Casadio", "Ivan Shepel - Danila Sutormin (1)", "Ivan Shepel - Danila Sutormin (2)", "Ivan Shepel - Danila Sutormin (3)", "#41", "Paul Richter - Magnus Carlsen (1)", "Paul Richter - Magnus Carlsen (2)", "Dalton Perrine - Aakaash Meduri", "Samuel Shankland - Ian Nepomniachtchi (1)", "Samuel Shankland - Ian Nepomniachtchi (2)", "#47", "Vladimir Fedoseev - Nati Ribshtein", "Dalton Perrine - Jayaram Ashwin", "Nils Grandelius - Aleksandar Indjic", "Amin Tabatabaei - Serni Ribera Vega (1)", "Amin Tabatabaei - Serni Ribera Vega (2)", "#53", "#54", "Borna Derakhshani - Venkatesh Pranav (1)", "Borna Derakhshani - Venkatesh Pranav (2)", "Magnus Carlsen - Eric Rosen (1)", "Magnus Carlsen - Eric Rosen (2)", "#59", "#60", "Matthieu Cornette - Andres Luque (1)", "Matthieu Cornette - Andres Luque (2)", "#63", "#64", "Michael Mulyar - Adhvaith Rajanish", "#66", "Axel Bachmann - Mikhail Pesotskiy", "Laurin Perkampus - Markus Ragger", "#69", "Magnus Carlsen - Ravi Haria", "Magnus Carlsen - Sri J. Ramya", "#72", "Samuel Shankland - Varuzhan Akobian", "#74", "Anand Pranav - Maroun Tomb"])]],
    [
      "ref",
      "Reference Games",
      [
        "Beksultan Moldagali - Amirreza Pourramezanali",
        "Benjamin Haldorsen - Ad Hendrikse",
        "Siem van Dael - Thai Dai Van Nguyen",
        "Amin Tabatabaei - Serni Ribera Vega",
        "Magnus Carlsen - Ortik Nigmatov",
        "Sargis Manukyan - Magnus Carlsen",
        "Vladimir Kramnik - Jose Fernando Cuenca",
        "Baadur Jobava - Vladyslav Fishchuk",
        "Evdokia Izbekova - Daria Voit",
        "Susanto Megaranto - Orash Shonazarov",
        "Norman Rogers - Dalton Perrine",
        "Valery Kazakouski - Ilmars Krums",
        "Joao Carlos Soares - Alexandr Fier",
        "LMST De Silva - Magnus Carlsen",
        "Alireza Firouzja - Ilan Schnaider",
        "Wesley So - Benedikt Huber",
        "Jeremie Devallee - Maxime Lagarde",
        "Arthur Kruckenhauser - Wesley So",
        "Cem Kaan Gokerkan - Andri Freyr Bjornsson",
        "Dalton Perrine - Alejandro Ramirez",
        "Francisco Vallejo Pons - Jonathan Tissir",
        "Dalton Perrine - Megan Paragua",
        "Ivan Shepel - Danila Sutormin",
        "Srinath Narayanan - Jan-Krzysztof Duda",
        "Illya Nyzhnyk - Dalton Perrine",
        "Gergely Aczel - Zoltan Gunyecz",
        "Artem Lebedev - David Zakaryan",
        "Liviu-Dieter Nisipeanu - Orel Ribstein",
        "Anand Pranav - Arjun Erigaisi",
        "Victor Mikhalevski - Spyridon Naoumis",
        "Magnus Carlsen - Khazar Babazada",
        "Yu Yangyi - Laurence Webb",
        "Raunak Sadhwani - Niccolo Casadio",
        "Marani Rajendran Venkatesh - Maheshwari Arnav",
        "Wesley So - Mikhail Ekdyshman",
        "Dalton Perrine - Pedro Rodriguez Rivero",
        "Michael Mulyar - Adhvaith Rajanish",
        "Sayantan Das - Advaith Vemula Vignesh",
        "Amir Hosein Kashefi - Sarin Nihal",
        "Magnus Carlsen - Jose Fernando Cuenca",
        "Vetle Bjorge Strand - Matthias Bluebaum",
        "Tan Zhongyi - Ulviyya Fataliyeva",
        "Per Kallerholm - Tom Wedberg",
        "Martyn Kravtsiv - Tomasz Mika",
        "Chris Duncan - Sergey Fedorchuk",
        "Leonardo Valdes Romero - Olga Leticia",
        "Yu Yangyi - Shamsiddin Vokhidov",
        "Axel Bachmann - Pavel Eljanov",
        "David Navara - Miguel Santos Ruiz",
        "Dalton Perrine - Neeraj Harish",
        "Samuel Shankland - Varuzhan Akobian",
        "Dalton Perrine - Aakaash Meduri",
        "Hikaru Nakamura - Hovhannes Gabuzyan",
        "Roberto Junio Brito Molina - Hector",
        "Augustin Droin - Mathieu Barbaras",
        "Fernando Peralta - Ricardo Lopez",
        "Chloe Gaw - Dalton Perrine",
        "Lennert Lenaerts - Vincent Keymer",
        "Dalton Perrine - Jonathan Kogen",
        "Osman Saraci - Matej Sebenik",
        "Jaime Santos Latasa - Martyn Kravtsiv",
        "Chris Baker - Guenter Hoebarth",
        "Alonso Zapata - Paulina Adriana",
        "Magnus Carlsen - Rudik Makarian",
        "Gil Barak - Kirill Shevchenko",
        "Armend Budima - Ivan Saric",
        "Magnus Carlsen - Ravi Haria",
        "Paul Richter - Magnus Carlsen",
        "Dennis Wagner - Dave Ledger",
        "Arjun Erigaisi - Igor Vakhlamov",
        "Dalton Perrine - Vishva Nanugonda",
        "Runar Sigurpalsson - Vahap Sanal",
        "Dmitry Gurevich - Magnus Carlsen",
        "Denis Shmeliov - Dalton Perrine",
        "Wesley So - Irina Krush",
        "Jaloliddin Ilkhomi - Magnus Carlsen",
        "Samuel Shankland - Ian Nepomniachtchi",
        "Vladimir Fedoseev - Nati Ribshtein",
        "Borna Derakhshani - Venkatesh Pranav",
        "Magnus Carlsen - Eric Rosen",
        "Matthieu Cornette - Andres Luque",
        "Magnus Carlsen - Sri J. Ramya",
      ],
    ],
  ];
  const chapters: Chapter[] = raw.map(([id, title, lessons]) => ({ id, title, sections: lessons.map((t, i) => sec(`l${i + 1}`, t)) }));

  /* Session grouping agreed 3-4 Dec 2026:
     1) Introduction + Chapter 1 up to "Moldagali - Pourramezanali (2)" = session 1
     2) Then 4 lessons a session, chapter by chapter, through Pawn Weakness
     3) Putting It All Together: 2 lessons a session
     4) Tests: the game(s) and the "Advantage #" positions that follow them = one session
     5) Reference Games: 2 games a session */
  let n = 0;
  const tag = (secs: Section[], size: number) => secs.forEach((x, i) => (x.session = `s${n + Math.floor(i / size) + 1}`)) ;
  const byId = (id: string) => chapters.find((c) => c.id === id)!;
  n = 0;
  byId("intro").sections.forEach((x) => (x.session = "s1"));
  byId("c1").sections.slice(0, 3).forEach((x) => (x.session = "s1"));
  n = 1;
  const chunk = (secs: Section[], size: number) => {
    tag(secs, size);
    n += Math.ceil(secs.length / size);
  };
  chunk(byId("c1").sections.slice(3), 4);
  for (const id of ["c2", "c3", "c4", "c5", "c6"]) chunk(byId(id).sections, 4);
  chunk(byId("c7").sections, 2);
  for (const id of ["c8", "c9"]) {
    const isPos = (t: string) => / #\d+$/.test(t);
    let prevPos = false;
    let first = true;
    for (const x of byId(id).sections) {
      const intro = / - Introduction$/.test(x.title);
      if (first || (!intro && !isPos(x.title) && prevPos)) n++;
      first = false;
      x.session = `s${n}`;
      prevPos = isPos(x.title);
    }
  }
  chunk(byId("ref").sections, 2);
  return chapters;
}

/* --------------------------- plan updates -------------------------- */
/** Course chapters agreed after the starter plan; applied once to the stored courses */
const COURSE_UPDATES: { match: (c: Course) => boolean; chapters: () => Chapter[]; source?: string }[] = [
  { match: (c) => c.id === "london" || /london/i.test(c.name), chapters: londonChapters, source: "Chessly" },
  { match: (c) => c.id === "caro-kann" || /caro/i.test(c.name), chapters: caroChapters, source: "Chessly" },
  { match: (c) => c.id === "vienna" || /vienna/i.test(c.name), chapters: viennaChapters, source: "Chessly" },
  { match: (c) => c.id === "seal-the-deal" || /seal the deal/i.test(c.name), chapters: sealChapters, source: "Chessable" },
  { match: (c) => c.id === "kid" || /king'?s indian/i.test(c.name), chapters: kidChapters, source: "Chessly" },
  { match: (c) => c.id === "woodpecker" || /woodpecker/i.test(c.name), chapters: woodpeckerChapters },
  { match: (c) => c.id === "chessly-tactics" || (/tactics masterclass/i.test(c.name) && /chessly/i.test(`${c.source} ${c.name}`)) || /tactics masterclass/i.test(c.name), chapters: chesslyChapters },
];
const updateFor = (c: Course) => COURSE_UPDATES.find((u) => u.match(c));
/** Stored courses whose chapters differ from the agreed breakdown */
export const pendingCourseUpdates = (courses: Course[]) =>
  courses.filter((c) => {
    const u = updateFor(c);
    if (!u) return false;
    const want = u.chapters();
    const have = c.chapters ?? [];
    const sig = (chs: Chapter[]) => JSON.stringify(chs.map((ch) => [ch.id, ch.title, (ch.sections ?? []).map((x) => [x.id, x.title, x.session ?? ""])]));
    return sig(have) !== sig(want);
  });

/** Agreed courses not yet in the stored list (matched by id or name) */
export const missingCourses = (courses: Course[]) => {
  if (!courses.length) return [];
  const later: [string, RegExp][] = [
    ["vienna", /vienna/i],
    ["seal-the-deal", /seal the deal/i],
  ];
  return starterData().courses.filter((s) => later.some(([id, re]) => s.id === id && !courses.some((c) => c.id === id || re.test(c.name))));
};

/** Agreed opening rotation (3 Dec 2026): London System and King's Indian Defence alternate */
export function agreedOpenings(courses: Course[]) {
  const find = (id: string, re: RegExp) => courses.find((c) => c.id === id) ?? courses.find((c) => c.area === "Opening" && re.test(c.name));
  return [find("london", /london/i), find("kid", /king'?s indian/i)].filter(Boolean).map((c) => c!.id);
}
export const openingsUpdateNeeded = (courses: Course[], config: ChessConfig) => {
  const want = agreedOpenings(courses);
  return want.length === 2 && want.join() !== config.openingCourses.join();
};

/** Add the agreed chapters to the stored courses, then rebuild the pending sessions so they link to them */
export async function applyCourseUpdates(plan: PlanItem[], courses: Course[], config: ChessConfig) {
  const todo = pendingCourseUpdates(courses);
  const add = missingCourses(courses);
  for (const c of add) await put("chessCourses", c.id, c);
  let next = [...courses, ...add];
  if (openingsUpdateNeeded(next, config)) {
    config = { ...config, openingCourses: agreedOpenings(next) };
    await put("chessConfig", "main", config);
  } else if (!todo.length) return;
  for (const old of todo) {
    const u = updateFor(old)!;
    const updated: Course = { ...old, chapters: u.chapters(), source: old.source || u.source || "" };
    const { id, ...doc } = updated;
    await put("chessCourses", id, doc);
    next = next.map((c) => (c.id === id ? updated : c));
  }
  const { kept, replace } = splitForRebuild(plan);
  for (const p of replace) await remove("chessPlan", p.id);
  for (const p of generateSessions(replace.length, kept, next, config)) await put("chessPlan", p.id, p);
}

/* ---------------------------- starter plan ------------------------- */
const sec = (id: string, title: string): Section => ({ id, title });
/** The plan agreed in the Chess Plan chat (2 Dec 2026). */
export function starterData() {
  const t = Date.now();
  const course = (id: string, name: string, area: Area, source: string, url: string, order: number, chapters: Chapter[] = []): Course => ({ id, name, area, source, url, order, chapters, createdAt: t + order });
  const silman: Chapter[] = [
    {
      id: "p1",
      title: "Part 1: Beginners (pp 1-30)",
      sections: [
        sec("E1", "E1: The Staircase: K+2Q, K+Q+R, K+2R vs lone King (pp 3-9)"),
        sec("E2", "E2: The Box: K+Q vs lone King (pp 10-13)"),
        sec("E3", "E3: K+R vs lone King (pp 14-19)"),
        sec("E4", "E4: Stalemate Alert + Summing Up (pp 20-24)"),
        sec("E5", "E5: Tests and Solutions + Final Thoughts (pp 25-30)"),
      ],
    },
    {
      id: "p2",
      title: "Part 2: Class E (pp 31-54)",
      sections: [
        sec("E6", "E6: What can (or cannot) mate; Bishop vs Queen; Knight vs Queen (pp 33-39)"),
        sec("E7", "E7: Use Your King; Opposition (pp 40-44)"),
        sec("E8", "E8: Rook-Pawns + Summing Up (pp 45-48)"),
        sec("E9", "E9: Tests and Solutions + Final Thoughts (pp 49-54)"),
      ],
    },
    {
      id: "p3",
      title: "Part 3: Class D (pp 55-88)",
      sections: [
        sec("E10", "E10: Beyond Basic Opposition (pp 57-60)"),
        sec("E11", "E11: K+P vs K: king in front; rook-pawn draw; one square in front (pp 61-64)"),
        sec("E12", "E12: Two squares in front; Fox in the Chicken Coop; The Deep Freeze (pp 65-69)"),
        sec("E13", "E13: Bishop vs lone pawn; Knight vs lone pawn (pp 70-76)"),
        sec("E14", "E14: Rook vs lone pawn + Summing Up (pp 77-80)"),
        sec("E15", "E15: Tests and Solutions + Final Thoughts (pp 81-88)"),
      ],
    },
    {
      id: "p4",
      title: "Part 4: Class C (pp 89-158)",
      sections: [
        sec("E16", "E16: K+P vs K, the quick tussle for opposition (pp 91-96)"),
        sec("E17", "E17: Sneaking into a winning K+P vs K; doubled pawns (pp 97-102)"),
        sec("E18", "E18: Rook-pawn stalemating; square of the pawn; outside passed pawns (pp 103-111)"),
        sec("E19", "E19: Bishop and wrong-coloured rook-pawn (pp 112-115)"),
        sec("E20", "E20: Knight and rook-pawn on 6th/7th; opposite-coloured bishops (pp 116-120)"),
        sec("E21", "E21: The Lucena Position (pp 121-125)"),
        sec("E22", "E22: The Philidor Position: passive rook, pure Philidor (pp 126-130)"),
        sec("E23", "E23: Trap the enemy King; Queen vs pawn on 6th (pp 131-134)"),
        sec("E24", "E24: Queen vs pawn on 7th (pp 135-138)"),
        sec("E25", "E25: Summing Up + Tests part 1 (pp 139-150)"),
        sec("E26", "E26: Tests part 2 + Final Thoughts (pp 151-158)"),
      ],
    },
    { id: "p5", title: "Part 5: Class B (pp 159-212)", sections: [] },
    { id: "p6", title: "Part 6: Class A (pp 213-270)", sections: [] },
    { id: "p7", title: "Part 7: Experts (pp 271-346)", sections: [] },
    { id: "p8", title: "Part 8: Masters (pp 347-428)", sections: [] },
    { id: "p9", title: "Part 9: Endgames for Pure Pleasure (pp 429-524)", sections: [] },
  ];
  const courses: Course[] = [
    course("london", "London System", "Opening", "Chessly", "", 1, londonChapters()),
    course("caro-kann", "Caro-Kann", "Opening", "Chessly", "", 2, caroChapters()),
    course("kid", "King's Indian Defence", "Opening", "Chessly", "", 3, kidChapters()),
    course("vienna", "1.e4 Gotham Style Part 1: The Vienna", "Opening", "Chessly", "", 3.5, viennaChapters()),
    course("woodpecker", "The Woodpecker Method", "Middlegame", "Chessable", "https://www.chessable.com/course/10582", 4, woodpeckerChapters()),
    course("chessly-tactics", "Tactics Masterclass", "Middlegame", "Chessly", "", 5, chesslyChapters()),
    course("seal-the-deal", "Seal the Deal: How to Gain and Convert Middlegame Advantages", "Middlegame", "Chessable", "https://www.chessable.com/course/263577", 5.5, sealChapters()),
    course("silman", "Silman's Complete Endgame Course", "Endgame", "Chessable", "", 6, silman),
  ];
  const config: ChessConfig = { ...DEFAULT_CONFIG, openingCourses: ["london", "kid"], cycle: ["woodpecker", "chessly-tactics", "chessly-tactics", "silman"] };
  const plan = generateSessions(24, [], courses, config);
  const cls = (n: string, topic: string, date: string, homework: string): ChessClass => ({ id: n, number: n, topic, date, coach: "Yuvraj Singh (CircleChess)", homework, status: "upcoming", createdAt: t });
  const classes = [
    cls("S18", "Attacking on f7 ideas", "2026-11-30", "Chess.com: Scholar's Mate + Mate in 1. Chessnut: Attacking f2 or f7, Opening"),
    cls("S19", "Mixed tactics, 3 moves", "2026-12-03", "Chess.com: Fork, Pin, Skewer, Discovery, Hanging Piece. Chessnut: Mate in 3, Long puzzle"),
    cls("S20", "Drawing tactics", "2026-12-07", "Chess.com: Mate in 2. Chessnut: Equality, Defensive move"),
    cls("S21", "King and Pawn vs King", "2026-12-10", "Chess.com: Opposition + Pawn Endgame. Chessnut: Pawn endgame, Promotion. Play K+P vs K on the board"),
  ];
  return { courses, config, plan, classes };
}

/** Load only the agreed courses (used when sessions already exist but the course list is empty) */
export async function loadStarterCourses() {
  for (const c of starterData().courses) await put("chessCourses", c.id, c);
}

export async function loadStarter() {
  const s = starterData();
  await put("chessConfig", "main", s.config);
  for (const c of s.courses) await put("chessCourses", c.id, c);
  for (const p of s.plan) await put("chessPlan", p.id, p);
  for (const c of s.classes) await put("chessClasses", c.id, c);
}

/* ------------------------------ Chess.com -------------------------- */
export type WLD = { w: number; l: number; d: number };
export type ChessComSummary = {
  username: string;
  profile: { name?: string; avatar?: string; url: string; joined?: number; lastOnline?: number; league?: string };
  ratings: { key: string; label: string; rating: number | null; best: number | null; record: WLD }[];
  puzzles: { highest: number | null; lowest: number | null; rushBest: number | null };
  games: {
    months: string[];
    total: number;
    record: WLD;
    byColor: { white: WLD; black: WLD };
    byClass: { cls: string; record: WLD }[];
    series: { cls: string; points: { t: number; rating: number }[] }[];
    openings: { name: string; played: number; record: WLD }[];
    endings: { won: Record<string, number>; lost: Record<string, number>; drawn: Record<string, number> };
    accuracy: { avg: number | null; games: number };
    recent: { t: number; start?: number | null; url: string; opponent: string; oppRating: number | null; color: "White" | "Black"; result: GameResult; how: string; cls: string; opening: string; accuracy: number | null; rating: number | null }[];
  };
  fetchedAt: number;
};

/** Sample summary for preview mode only */
export function demoChessCom(username = "sample_player"): ChessComSummary {
  const now = Date.now();
  const pts = (base: number) => Array.from({ length: 30 }, (_, i) => ({ t: now - (30 - i) * 2 * 86400000, rating: Math.round(base + i * 4 + Math.sin(i) * 18) }));
  return {
    username,
    profile: { name: "Preview player", url: "https://www.chess.com", joined: now - 400 * 86400000, lastOnline: now - 3600000 },
    ratings: [
      { key: "chess_rapid", label: "Rapid", rating: 812, best: 840, record: { w: 54, l: 41, d: 5 } },
      { key: "chess_blitz", label: "Blitz", rating: 640, best: 702, record: { w: 20, l: 25, d: 2 } },
      { key: "chess_bullet", label: "Bullet", rating: null, best: null, record: { w: 0, l: 0, d: 0 } },
      { key: "chess_daily", label: "Daily", rating: 900, best: 950, record: { w: 6, l: 3, d: 0 } },
    ],
    puzzles: { highest: 1450, lowest: 400, rushBest: 22 },
    games: {
      months: ["2026/10", "2026/11", "2026/12"],
      total: 48,
      record: { w: 26, l: 19, d: 3 },
      byColor: { white: { w: 15, l: 8, d: 1 }, black: { w: 11, l: 11, d: 2 } },
      byClass: [
        { cls: "rapid", record: { w: 20, l: 12, d: 2 } },
        { cls: "blitz", record: { w: 6, l: 7, d: 1 } },
      ],
      series: [
        { cls: "rapid", points: pts(700) },
        { cls: "blitz", points: pts(560) },
      ],
      openings: [
        { name: "London System", played: 12, record: { w: 8, l: 3, d: 1 } },
        { name: "Caro Kann Defense", played: 9, record: { w: 4, l: 5, d: 0 } },
        { name: "Kings Indian Defense", played: 6, record: { w: 3, l: 2, d: 1 } },
        { name: "Italian Game", played: 5, record: { w: 2, l: 3, d: 0 } },
      ],
      endings: { won: { resigned: 12, checkmated: 9, timeout: 5 }, lost: { resigned: 8, checkmated: 7, timeout: 4 }, drawn: { stalemate: 2, repetition: 1 } },
      accuracy: { avg: 71.4, games: 14 },
      recent: Array.from({ length: 8 }, (_, i) => ({
        t: now - i * 86400000,
        url: "https://www.chess.com",
        opponent: `opponent_${i + 1}`,
        oppRating: 780 + i * 7,
        color: i % 2 ? "Black" : "White",
        result: (["Win", "Loss", "Win", "Draw"] as GameResult[])[i % 4],
        how: ["checkmated", "resigned", "timeout", "repetition"][i % 4],
        cls: "rapid",
        opening: ["London System", "Caro Kann Defense", "Kings Indian Defense"][i % 3],
        accuracy: i % 3 ? 68 + i : null,
        rating: 812 - i * 5,
      })),
    },
    fetchedAt: now,
  };
}
