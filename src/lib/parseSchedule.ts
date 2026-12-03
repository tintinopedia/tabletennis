/**
 * Reads a class schedule pasted from WhatsApp (e.g. a CircleChess message) into class rows.
 * Works line by line: a session marker ("S22", "Session 22", "Class #22") starts a class;
 * the date, time and topic can sit on the same line or the lines after it.
 * If the message has no session markers, every line with a date becomes a class.
 */
export type ParsedClass = { number: string; topic: string; date: string; time: string; coach?: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY = "(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|rsday|urday)?";

const SESSION = /\b(?:s(?:ession)?|class|lesson)\s*[-#:.]?\s*(\d{1,3})\b/i;
const DATE_PATTERNS: [RegExp, (m: RegExpMatchArray) => [number, number, number | null]][] = [
  [/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, (m) => [+m[3], +m[2], +m[1]]],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?[\\s.\\-/]*${MON}[,.]?(?:[\\s.\\-/']+(\\d{2,4}))?\\b`, "i"), (m) => [+m[1], monthNo(m[2]), m[3] ? yr(m[3]) : null]],
  [new RegExp(`\\b${MON}[\\s.\\-]+(\\d{1,2})(?:st|nd|rd|th)?(?:[,\\s]+(\\d{4}))?\\b`, "i"), (m) => [+m[2], monthNo(m[1]), m[3] ? +m[3] : null]],
  [/\b(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2,4}))?\b/, (m) => [+m[1], +m[2], m[3] ? yr(m[3]) : null]], // Indian order: day/month
];
const TIME = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?:\s*(?:-|–|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?)?/i;

const monthNo = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
const yr = (s: string) => (s.length === 2 ? 2000 + +s : +s);
const pad = (n: number) => String(n).padStart(2, "0");

/** Picks the year that puts the date closest to today when the message leaves it out */
function iso(d: number, m: number, y: number | null, today: Date): string | null {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  if (y == null) {
    const t = today.getFullYear();
    const cands = [t - 1, t, t + 1].map((yy) => ({ yy, diff: Math.abs(new Date(yy, m - 1, d).getTime() - today.getTime()) }));
    y = cands.sort((a, b) => a.diff - b.diff)[0].yy;
  }
  const dt = new Date(y, m - 1, d);
  if (dt.getMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function findDate(line: string, today: Date): { date: string; raw: string } | null {
  for (const [re, f] of DATE_PATTERNS) {
    const m = line.match(re);
    if (!m) continue;
    const [d, mo, y] = f(m);
    const out = iso(d, mo, y, today);
    if (out) return { date: out, raw: m[0] };
  }
  return null;
}

function findTime(line: string): { time: string; raw: string } | null {
  // only accept something that clearly is a time: has am/pm or hh:mm
  const re = new RegExp(TIME.source, "gi");
  for (const m of line.matchAll(re)) {
    const hasMer = !!(m[3] || m[6]);
    const hasColon = m[2] != null;
    if (!hasMer && !hasColon) continue;
    const fmt = (h: string, mm: string | undefined, mer: string | undefined) => `${+h}:${mm ?? "00"}${mer ? ` ${mer.replace(/\./g, "").toUpperCase()}` : ""}`;
    const start = fmt(m[1], m[2], m[3]);
    const time = m[4] ? `${start}-${fmt(m[4], m[5], m[6])}` : start;
    return { time, raw: m[0] };
  }
  return null;
}

/** Removes dates, times, weekday names, labels and decoration, leaving the topic */
function cleanTopic(s: string) {
  return s
    .replace(/[*_~]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(new RegExp(`\\b${DAY}\\b,?`, "gi"), "")
    .replace(/\b(?:topic|date|time|day|at|on|from|session|class|lesson|coach|upcoming|schedule|ist)\b\s*[:\-]?/gi, " ")
    .replace(/^[\s\-:–|•.,]+|[\s\-:–|•.,]+$/g, "")
    .replace(/^\(\s*|\s*\)$/g, (m, off, str: string) => ((str.match(/\(/g)?.length ?? 0) === (str.match(/\)/g)?.length ?? 0) ? m : ""))
    .replace(/\s{2,}/g, " ")
    .trim();
}

const LABEL = /^\s*[*_]*\s*(topic|subject|session|class|lesson|time|date|when|schedule|coach|trainer)\s*[*_]*\s*[:\-–]\s*(.*)$/i;
const tidy = (v: string) => v.replace(/[*_~]/g, "").replace(/\p{Extended_Pictographic}/gu, "").replace(/\s{2,}/g, " ").trim();

/** CircleChess reminder style: "Topic: ...", "Time: 03 Dec 2026, 06:00 PM (IST)", "Coach: ..." */
function parseLabelled(lines: string[], today: Date): ParsedClass[] {
  const out: ParsedClass[] = [];
  let cur = null as ParsedClass | null;
  const fresh = (): ParsedClass => ({ number: "", topic: "", date: "", time: "", coach: "" });
  for (const line of lines) {
    const m = line.match(LABEL);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = tidy(m[2]);
    if (!val) continue;
    if (key === "topic" || key === "subject") {
      if (!cur || cur.topic) out.push((cur = fresh()));
      cur.topic = val;
    } else if (key === "session" || key === "class" || key === "lesson") {
      if (!cur || cur.number) out.push((cur = fresh()));
      const n = val.match(/\d{1,3}/);
      if (n) cur.number = `S${+n[0]}`;
      const rest = cleanTopic(val.replace(/^\s*(?:s(?:ession)?)?\s*[-#:.]?\s*\d{1,3}\b/i, ""));
      if (rest && !cur.topic) cur.topic = rest;
    } else if (key === "coach" || key === "trainer") {
      if (!cur) out.push((cur = fresh()));
      cur.coach = val;
    } else {
      if (!cur || (cur.date && key !== "time")) out.push((cur = fresh()));
      const d = findDate(val, today);
      const t = findTime(d ? val.replace(d.raw, " ") : val);
      if (d && !cur.date) cur.date = d.date;
      if (t && !cur.time) cur.time = t.time;
    }
  }
  return out.filter((c) => c.date || c.topic);
}

export function parseSchedule(text: string, today = new Date()): ParsedClass[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\[[^\]]*\]\s*[^:]+:\s*/, "").trim()) // strip "[03/12, 10:15] CircleChess:" from exported chats
    .filter(Boolean);
  if (lines.some((l) => /^\s*[*_]*\s*(topic|subject)\s*[*_]*\s*[:\-–]/i.test(l))) return parseLabelled(lines, today);
  const hasMarkers = lines.some((l) => SESSION.test(l));
  const out: ParsedClass[] = [];
  let cur: (ParsedClass & { topicParts: string[] }) | null = null;
  const flush = () => {
    if (cur && (cur.date || cur.topicParts.length)) out.push({ number: cur.number, date: cur.date, time: cur.time, topic: cur.topicParts.join(" ").trim() });
    cur = null;
  };

  for (const line of lines) {
    let rest = line;
    const sm = hasMarkers ? rest.match(SESSION) : null;
    if (hasMarkers && !sm && !cur) continue; // greeting lines before the first class
    if (sm) {
      flush();
      cur = { number: `S${+sm[1]}`, topic: "", date: "", time: "", topicParts: [] };
      rest = rest.replace(sm[0], " ");
    }
    const d = findDate(rest, today);
    if (!hasMarkers) {
      if (!d) continue;
      flush();
      cur = { number: "", topic: "", date: "", time: "", topicParts: [] };
    }
    if (!cur) continue;
    const c: ParsedClass & { topicParts: string[] } = cur;
    if (d) {
      if (!c.date) c.date = d.date;
      rest = rest.replace(d.raw, " ");
    }
    const t = findTime(rest);
    if (t) {
      if (!c.time) c.time = t.time;
      rest = rest.replace(t.raw, " ");
    }
    const topic = cleanTopic(rest);
    // extra lines after the topic (e.g. "Please join on time") are ignored
    if (topic && !c.topicParts.length && !/^(hi|hello|dear|regards|thanks|thank you|please)\b/i.test(topic)) c.topicParts.push(topic);
  }
  flush();
  return out;
}
