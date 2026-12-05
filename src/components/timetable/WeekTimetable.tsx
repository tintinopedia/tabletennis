"use client";
import { useEffect, useMemo, useState } from "react";
import { SHEET_WEEK, TT_CATS, addDaysIso, catOf, weekStartIst, type TTEvent } from "@/lib/timetable";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const START_H = 6;
const END_H = 22;
const PX_PER_H = 44;
const mins = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const fmt = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

type Feed = { configured: boolean; events?: TTEvent[]; error?: string };

/** Home: this week's timetable, calendar style. Synced from Google Calendar when the feed is set, else the timetable sheet. */
export function WeekTimetable() {
  const thisWeek = useMemo(() => weekStartIst(), []);
  const [week, setWeek] = useState(thisWeek);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let live = true;
    setFeed(null);
    fetch(`/api/timetable?week=${week}`)
      .then((r) => r.json())
      .then((j: Feed) => live && setFeed(j))
      .catch(() => live && setFeed({ configured: false }))
      .finally(() => window.dispatchEvent(new Event("tt:timetable-ready")));
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [week]);

  const synced = !!feed?.configured && !feed.error && !!feed.events;
  const events = synced ? feed!.events! : SHEET_WEEK;
  const todayIso = weekStartIst(now) === week ? addDaysIso(week, (new Date(now.getTime() + 330 * 60000).getUTCDay() + 6) % 7) : "";
  const nowMin = (() => {
    const x = new Date(now.getTime() + 330 * 60000);
    return x.getUTCHours() * 60 + x.getUTCMinutes();
  })();
  const used = new Set(events.map((e) => catOf(e.title).key));
  const hours = Array.from({ length: END_H - START_H }, (_, i) => START_H + i);
  const height = (END_H - START_H) * PX_PER_H;
  const dayLabel = (i: number) => {
    const d = new Date(addDaysIso(week, i) + "T00:00:00Z");
    return { name: DAYS[i], num: d.getUTCDate(), iso: addDaysIso(week, i) };
  };
  const range = `${new Date(week + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} to ${new Date(addDaysIso(week, 6) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;

  return (
    <section aria-labelledby="timetable-title" id="timetable" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="timetable-title" className="font-display text-2xl font-bold uppercase tracking-wide">
            Time table
          </h2>
          <p className="text-sm text-ink-2">
            {week === thisWeek ? "This week" : week < thisWeek ? "Past week" : "Upcoming week"}, {range}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1">
            <button className="btn btn-ghost !px-3 !py-1 text-sm" aria-label="Previous week" onClick={() => setWeek(addDaysIso(week, -7))}>
              ‹
            </button>
            <button className="btn btn-ghost !px-3 !py-1 text-xs" disabled={week === thisWeek} onClick={() => setWeek(thisWeek)}>
              This week
            </button>
            <button className="btn btn-ghost !px-3 !py-1 text-sm" aria-label="Next week" onClick={() => setWeek(addDaysIso(week, 7))}>
              ›
            </button>
          </div>
          <p className="text-xs text-muted">{feed === null ? "Loading…" : synced ? "Synced with Google Calendar" : "From my weekly timetable"}</p>
        </div>
      </div>
      <div className="card p-3 sm:p-4">
        <div className="no-scrollbar overflow-x-auto">
          <div className="min-w-[760px]">
            {/* day header */}
            <div className="grid grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-1 pb-2">
              <span />
              {DAYS.map((_, i) => {
                const d = dayLabel(i);
                const today = d.iso === todayIso;
                return (
                  <div key={i} className={`rounded-lg py-1 text-center ${today ? "bg-ball/15 text-ball" : "text-ink-2"}`}>
                    <span className="text-[11px] font-semibold uppercase tracking-wide">{d.name}</span> <span className="num text-sm font-bold">{d.num}</span>
                  </div>
                );
              })}
            </div>
            {/* grid */}
            <div className="relative grid grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-1" style={{ height }}>
              <div className="relative">
                {hours.map((h) => (
                  <span key={h} className="num absolute right-1 -translate-y-1/2 text-[10px] text-muted" style={{ top: (h - START_H) * PX_PER_H }}>
                    {fmt(`${h}:00`)}
                  </span>
                ))}
              </div>
              {DAYS.map((_, di) => {
                const iso = addDaysIso(week, di);
                const today = iso === todayIso;
                return (
                  <div key={di} className={`relative rounded-lg ${today ? "bg-ball/[0.04]" : "bg-card-2/30"}`}>
                    {hours.map((h) => (
                      <span key={h} className="absolute inset-x-0 border-t border-line/60" style={{ top: (h - START_H) * PX_PER_H }} />
                    ))}
                    {events
                      .filter((e) => e.day === di)
                      .map((e, k) => {
                        const s = Math.max(mins(e.start), START_H * 60);
                        const en = Math.min(Math.max(mins(e.end), s + 15), END_H * 60);
                        if (en <= START_H * 60 || s >= END_H * 60) return null;
                        const top = ((s - START_H * 60) / 60) * PX_PER_H;
                        const h = Math.max(((en - s) / 60) * PX_PER_H - 2, 12);
                        const c = catOf(e.title);
                        return (
                          <div key={k} title={`${e.title} · ${fmt(e.start)} to ${fmt(e.end)}`} className="absolute inset-x-0.5 overflow-hidden rounded-md bg-card" style={{ top: top + 1, height: h }}>
                            <div className={`h-full w-full rounded-md border px-1.5 py-0.5 leading-tight ${c.cls}`}>
                            <p className="truncate text-[11px] font-semibold">{e.title}</p>
                            {h >= 28 && <p className="num truncate text-[10px] opacity-80">{fmt(e.start)} to {fmt(e.end)}</p>}
                            </div>
                          </div>
                        );
                      })}
                    {today && nowMin >= START_H * 60 && nowMin <= END_H * 60 && (
                      <span className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-bad" style={{ top: ((nowMin - START_H * 60) / 60) * PX_PER_H }}>
                        <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-bad" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {TT_CATS.filter((c) => used.has(c.key)).map((c) => (
            <li key={c.key} className="flex items-center gap-1.5 text-xs text-ink-2">
              <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
              {c.label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
