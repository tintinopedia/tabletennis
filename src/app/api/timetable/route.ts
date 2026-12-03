import { NextResponse } from "next/server";
import ical, { type VEvent } from "node-ical";
import { IST_OFFSET_MIN, addDaysIso, weekStartIst, type TTEvent } from "@/lib/timetable";

/**
 * GET /api/timetable?week=YYYY-MM-DD (a Monday, IST; defaults to this week)
 * Reads Ahaan's Google Calendar through its secret iCal address (Vercel env GOOGLE_CALENDAR_ICS_URL),
 * expands repeating events for that week and returns only titles and times (no locations, notes or guests).
 * Cached for 5 minutes, so a change in Google Calendar shows here within about 5 minutes.
 */
export const dynamic = "force-dynamic";

const istParts = (d: Date) => {
  const x = new Date(d.getTime() + IST_OFFSET_MIN * 60000).toISOString();
  return { date: x.slice(0, 10), time: x.slice(11, 16) };
};

export async function GET(req: Request) {
  const url = process.env.GOOGLE_CALENDAR_ICS_URL;
  if (!url) return NextResponse.json({ configured: false });
  const q = new URL(req.url).searchParams.get("week");
  const week = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : weekStartIst();
  const from = new Date(new Date(week + "T00:00:00Z").getTime() - IST_OFFSET_MIN * 60000);
  const to = new Date(from.getTime() + 7 * 86400000 - 1);
  try {
    const r = await fetch(url, { next: { revalidate: 300 } });
    if (!r.ok) throw new Error(`Google Calendar answered ${r.status}`);
    const data = ical.sync.parseICS(await r.text());
    const out: TTEvent[] = [];
    for (const v of Object.values(data)) {
      if (!v || v.type !== "VEVENT") continue;
      const e = v as VEvent;
      if (e.status === "CANCELLED") continue;
      const instances = e.rrule
        ? ical.expandRecurringEvent(e, { from, to })
        : e.start && e.start <= to && (e.end ?? e.start) >= from
          ? [{ summary: e.summary, start: e.start, end: e.end ?? e.start, isFullDay: e.datetype === "date" }]
          : [];
      for (const inst of instances) {
        if (inst.isFullDay) continue;
        const s = istParts(new Date(inst.start));
        const en = istParts(new Date(inst.end));
        if (s.date < week || s.date > addDaysIso(week, 6)) continue;
        const title = typeof inst.summary === "string" ? inst.summary : String((inst.summary as { val?: string })?.val ?? "Busy");
        const day = Math.round((Date.parse(s.date) - Date.parse(week)) / 86400000);
        out.push({ title: title.trim() || "Busy", day, date: s.date, start: s.time, end: en.date === s.date ? en.time : "23:59" });
      }
    }
    out.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    return NextResponse.json({ configured: true, week, events: out }, { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" } });
  } catch (e) {
    return NextResponse.json({ configured: true, week, error: (e as Error).message }, { status: 502 });
  }
}
