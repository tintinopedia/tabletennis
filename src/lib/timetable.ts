/** Weekly timetable shared by the Home section and /api/timetable */
export type TTEvent = { title: string; day: number; start: string; end: string; date?: string }; // day: 0 = Monday … 6 = Sunday; times "HH:MM" (IST)

export const TT_CATS: { key: string; label: string; re: RegExp; cls: string; dot: string }[] = [
  { key: "chess", label: "Chess", re: /chess/i, cls: "bg-[#0b8043]/25 border-[#0b8043]/60 text-[#a7e3bf]", dot: "bg-[#0b8043]" },
  { key: "tt", label: "Table Tennis", re: /table\s*tennis|\btt\b/i, cls: "bg-ball/20 border-ball/50 text-ball", dot: "bg-ball" },
  { key: "abacus", label: "Abacus", re: /abacus/i, cls: "bg-[#8e24aa]/25 border-[#8e24aa]/60 text-[#e1b3f0]", dot: "bg-[#8e24aa]" },
  { key: "piano", label: "Piano", re: /piano/i, cls: "bg-[#d81b60]/20 border-[#d81b60]/55 text-[#f6a8c6]", dot: "bg-[#d81b60]" },
  { key: "prog", label: "Programming", re: /program|coding/i, cls: "bg-table/20 border-table/55 text-[#8fbcf3]", dot: "bg-table" },
  { key: "study", label: "Home-study", re: /study|homework/i, cls: "bg-[#f6bf26]/15 border-[#f6bf26]/45 text-[#f6d97a]", dot: "bg-[#f6bf26]" },
  { key: "school", label: "School", re: /school/i, cls: "bg-card-3 border-line-2 text-ink-2", dot: "bg-muted" },
  { key: "art", label: "Drawing / Games", re: /draw|games|art/i, cls: "bg-[#039be5]/20 border-[#039be5]/50 text-[#8fd3f5]", dot: "bg-[#039be5]" },
  { key: "meal", label: "Meals", re: /breakfast|lunch|dinner|meal|snack/i, cls: "bg-card-2 border-line text-muted", dot: "bg-line-2" },
];
export const catOf = (title: string) => TT_CATS.find((c) => c.re.test(title)) ?? { key: "other", label: "Other", re: /./, cls: "bg-card-2 border-line-2 text-ink", dot: "bg-ink-2" };

/** Ahaan's Time Table sheet (weekly), used until the Google Calendar feed is connected */
const W = (day: number, title: string, start: string, end: string): TTEvent => ({ day, title, start, end });
const weekdays = [0, 1, 2, 3, 4];
export const SHEET_WEEK: TTEvent[] = [
  ...weekdays.flatMap((d) => [W(d, "Breakfast", "06:00", "06:30"), W(d, "School", "06:30", "13:30"), W(d, "Lunch", "13:30", "14:15")]),
  W(0, "Chess Practice", "14:30", "15:30"),
  W(0, "Piano Class", "16:00", "17:00"),
  W(0, "Chess Class", "17:00", "17:45"),
  W(0, "Home-study", "19:00", "20:00"),
  W(0, "Dinner", "20:00", "21:00"),
  W(1, "Chess Homework", "14:30", "14:45"),
  W(1, "Table Tennis Class", "15:00", "16:45"),
  W(1, "Abacus Homework", "17:15", "17:45"),
  W(1, "Chess Practice", "17:45", "18:45"),
  W(1, "Home-study", "19:00", "20:00"),
  W(1, "Dinner", "20:00", "21:00"),
  W(2, "Chess Homework", "14:30", "14:45"),
  W(2, "Table Tennis Class", "15:00", "16:45"),
  W(2, "Piano Practice", "17:15", "17:45"),
  W(2, "Chess Practice", "18:15", "19:15"),
  W(2, "Programming", "19:30", "20:00"),
  W(2, "Dinner", "20:00", "21:00"),
  W(3, "Table Tennis Class", "15:00", "16:45"),
  W(3, "Chess Class", "18:00", "18:45"),
  W(3, "Home-study", "19:00", "20:00"),
  W(3, "Dinner", "20:00", "21:00"),
  W(4, "Chess Homework", "14:30", "14:45"),
  W(4, "Table Tennis Class", "15:00", "16:45"),
  W(4, "Programming", "17:15", "17:45"),
  W(4, "Abacus Class", "18:00", "21:00"),
  W(4, "Dinner", "21:00", "21:45"),
  W(5, "Breakfast", "09:00", "09:45"),
  W(5, "Table Tennis Class", "11:00", "13:00"),
  W(5, "Lunch", "13:30", "14:15"),
  W(5, "Chess Practice", "14:30", "15:30"),
  W(5, "Piano Practice", "15:30", "16:00"),
  W(5, "Programming", "16:00", "17:00"),
  W(5, "Home-study", "18:15", "19:15"),
  W(5, "Chess Tournament", "19:15", "20:30"),
  W(5, "Dinner", "20:30", "21:15"),
  W(6, "Table Tennis Class", "07:30", "10:00"),
  W(6, "Breakfast", "10:00", "10:45"),
  W(6, "Table Tennis Class", "10:45", "13:00"),
  W(6, "Lunch", "13:30", "14:15"),
  W(6, "Home-study", "14:30", "15:30"),
  W(6, "Chess Games", "16:00", "17:45"),
  W(6, "Drawing / Games", "18:00", "19:00"),
  W(6, "Home-study", "19:00", "20:00"),
  W(6, "Dinner", "20:00", "21:00"),
];

export const IST_OFFSET_MIN = 330;
/** Monday (YYYY-MM-DD, IST) of the week containing the given instant */
export function weekStartIst(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MIN * 60000);
  const dow = (ist.getUTCDay() + 6) % 7;
  ist.setUTCDate(ist.getUTCDate() - dow);
  return ist.toISOString().slice(0, 10);
}
export const addDaysIso = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
