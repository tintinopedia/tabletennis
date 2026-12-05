"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { blockKey, describeBlock, schedule, unitsOf, useAbsences, useChessConfig, useClasses, useCourses, usePlan, useTournaments } from "@/lib/chess";
import { FX_HOLIDAYS } from "@/lib/holidays";
import { todayIso } from "@/lib/analytics";

type Note = { id: string; when: string; tone: "info" | "warn"; title: string; body?: string; href?: string };

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dayLabel = (iso: string, today: string) =>
  iso === today ? "Today" : iso === addDays(today, 1) ? "Tomorrow" : new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Bell in the header (logged in): what is on today or tomorrow, forex bank holidays, and courses about to run out. Nothing is moved automatically. */
export function Notifications() {
  const courses = useCourses();
  const plan = usePlan();
  const absences = useAbsences();
  const classes = useClasses();
  const tournaments = useTournaments();
  const { config, ready } = useChessConfig();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  const [cleared, setCleared] = useState<string[]>([]);
  const [lastCleared, setLastCleared] = useState<string[]>([]);
  const [seenAtOpen, setSeenAtOpen] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const today = todayIso();
  const tomorrow = addDays(today, 1);

  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem("tt-notes-seen") ?? "[]"));
      setCleared(JSON.parse(localStorage.getItem("tt-notes-cleared") ?? "[]"));
    } catch {}
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const allNotes = useMemo<Note[]>(() => {
    if (!courses || !plan || !absences || !ready) return [];
    const out: Note[] = [];
    const sched = schedule(plan, absences, config, today);
    const pending = sched.filter((s) => s.status === "pending" && s.slotDate);

    // Holidays today / tomorrow, and holidays that fall on a planned practice day this week
    for (const d of [today, tomorrow])
      if (FX_HOLIDAYS[d]) out.push({ id: `hol-${d}`, when: d, tone: "warn", title: `${dayLabel(d, today)}: forex bank holiday`, body: FX_HOLIDAYS[d] });
    for (const s of pending)
      if (s.slotDate >= today && s.slotDate <= addDays(today, 7) && FX_HOLIDAYS[s.slotDate])
        out.push({ id: `holpr-${s.slotDate}`, when: s.slotDate, tone: "warn", title: `Chess practice #${s.seq} is on a holiday (${dayLabel(s.slotDate, today)})`, body: `${FX_HOLIDAYS[s.slotDate]}. Nothing has been moved; mark it Not attended if he skips it.`, href: "/chess" });

    // Practice sessions today / tomorrow
    for (const s of pending)
      if (s.slotDate === today || s.slotDate === tomorrow)
        out.push({
          id: `pr-${s.id}-${s.slotDate}`,
          when: s.slotDate,
          tone: "info",
          title: `${dayLabel(s.slotDate, today)}${s.slotTime ? ` ${s.slotTime}` : ""}: chess practice #${s.seq}`,
          body: s.blocks.map((b) => describeBlock(b, courses).course).join(" + "),
          href: "/train?tab=chess",
        });
    // Classes and tournaments today / tomorrow
    for (const c of classes ?? [])
      if (c.status === "upcoming" && (c.date === today || c.date === tomorrow))
        out.push({ id: `cl-${c.id}-${c.date}`, when: c.date, tone: "info", title: `${dayLabel(c.date, today)}${c.time ? ` ${c.time}` : ""}: chess class ${c.number}`, body: `${c.topic} · ${c.coach}`, href: "/chess" });
    for (const t of tournaments ?? [])
      if (t.status === "upcoming" && (t.startDate === today || t.startDate === tomorrow))
        out.push({ id: `tn-${t.id}`, when: t.startDate, tone: "info", title: `${dayLabel(t.startDate, today)}: ${t.name}`, body: t.venue, href: "/chess" });

    // Courses running out: from a week before the last planned topic until that day; and empty sessions after it
    const inPlan = new Set([...config.openingCourses, ...config.cycle]);
    for (const c of courses) {
      if (!inPlan.has(c.id)) continue;
      const units = unitsOf(c);
      if (!units.length) continue;
      const lastKey = units[units.length - 1].key;
      const lastSession = sched.find((s) => s.blocks.some((b) => b.courseId === c.id && blockKey(b) === lastKey));
      const empty = pending.filter((s) => s.blocks.some((b) => b.courseId === c.id && !b.chapterId && !b.sectionId && units.length));
      if (lastSession && lastSession.status === "pending" && lastSession.slotDate && today >= addDays(lastSession.slotDate, -7) && today <= lastSession.slotDate)
        out.push({
          id: `end-${c.id}-${lastSession.slotDate}`,
          when: lastSession.slotDate,
          tone: "warn",
          title: `${c.name} finishes ${dayLabel(lastSession.slotDate, today)}`,
          body: `Session #${lastSession.seq} has its last topic.${empty.length ? ` ${empty.length} later session(s) have no topic yet.` : ""} Add the next course or topics in Studio.`,
          href: "/studio?section=chess&tab=sessions",
        });
      else if (empty.length)
        out.push({ id: `empty-${c.id}-${empty.length}`, when: empty[0].slotDate, tone: "warn", title: `${c.name}: ${empty.length} upcoming session(s) have no topic`, body: `From ${dayLabel(empty[0].slotDate, today)}. Add the next course or topics in Studio.`, href: "/studio?section=chess&tab=sessions" });
    }
    return out.sort((a, b) => a.when.localeCompare(b.when));
  }, [courses, plan, absences, classes, tournaments, config, ready, today, tomorrow]);

  const notes = allNotes.filter((n) => !cleared.includes(n.id));
  const unseen = notes.filter((n) => !seen.includes(n.id)).length;
  // "Older" = already seen before this time the panel was opened (or dated before today)
  const isOlder = (n: Note) => seenAtOpen.includes(n.id) || n.when < today;
  const older = notes.filter(isOlder);

  const saveCleared = (ids: string[]) => {
    const next = [...new Set(ids)].slice(-300);
    setCleared(next);
    try {
      localStorage.setItem("tt-notes-cleared", JSON.stringify(next));
    } catch {}
  };
  const clear = (ids: string[]) => {
    if (!ids.length) return;
    setLastCleared(ids);
    saveCleared([...cleared, ...ids]);
  };
  const undo = () => {
    saveCleared(cleared.filter((id) => !lastCleared.includes(id)));
    setLastCleared([]);
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setSeenAtOpen(seen);
      setLastCleared([]);
    }
    if (next && unseen) {
      const ids = [...new Set([...seen, ...notes.map((n) => n.id)])].slice(-200);
      setSeen(ids);
      try {
        localStorage.setItem("tt-notes-seen", JSON.stringify(ids));
      } catch {}
    }
  };

  return (
    <div ref={box} className="relative">
      <button onClick={toggle} aria-label={`Notifications${unseen ? `, ${unseen} new` : ""}`} className="relative grid h-9 w-9 place-items-center rounded-full border border-line-2 text-ink-2 transition hover:text-ink">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unseen > 0 && <span className="num absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-ball px-1 text-[10px] font-bold text-paper">{unseen}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-[min(92vw,360px)] overflow-hidden rounded-2xl border border-line-2 bg-card shadow-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <p className="text-sm font-semibold">Notifications</p>
            {notes.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  onClick={() => clear(older.map((n) => n.id))}
                  disabled={!older.length}
                  className="rounded-full border border-line-2 px-2.5 py-1 font-semibold text-ink-2 transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear older{older.length ? ` (${older.length})` : ""}
                </button>
                <button onClick={() => clear(notes.map((n) => n.id))} className="rounded-full border border-line-2 px-2.5 py-1 font-semibold text-ink-2 transition hover:text-ink">
                  Clear all
                </button>
              </div>
            )}
          </div>
          {lastCleared.length > 0 && (
            <div className="flex items-center justify-between border-b border-line bg-card-2/50 px-4 py-2 text-xs text-ink-2">
              <span>
                Cleared {lastCleared.length} notification{lastCleared.length > 1 ? "s" : ""}.
              </span>
              <button onClick={undo} className="font-semibold text-ink underline underline-offset-2">
                Undo
              </button>
            </div>
          )}
          <ul className="max-h-[70vh] divide-y divide-line overflow-y-auto">
            {notes.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">{allNotes.length ? "All caught up." : "Nothing for today or tomorrow."}</li>}
            {notes.map((n) => {
              const inner = (
                <>
                  <p className={`text-sm font-semibold ${n.tone === "warn" ? "text-warn" : ""}`}>{n.title}</p>
                  {n.body && <p className="mt-0.5 text-xs text-ink-2">{n.body}</p>}
                </>
              );
              return (
                <li key={n.id} className={`group flex items-start gap-2 px-4 py-3 ${seenAtOpen.includes(n.id) ? "" : "bg-card-2/50"}`}>
                  <div className="min-w-0 flex-1">
                    {n.href ? (
                      <Link href={n.href} onClick={() => setOpen(false)} className="block hover:opacity-90">
                        {inner}
                      </Link>
                    ) : (
                      inner
                    )}
                  </div>
                  <button onClick={() => clear([n.id])} aria-label="Clear this notification" title="Clear" className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted transition hover:bg-card-2 hover:text-ink">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
