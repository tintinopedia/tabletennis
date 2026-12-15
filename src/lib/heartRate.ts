/** Heart rate recordings (Bluetooth chest strap) and per-game summaries */
export type HrSession = { id: string; startedAt: number; endedAt: number; device: string; t: number[]; bpm: number[]; updatedAt: number };
export type HrBucket = { mins: number; avg: number };
export type HrSummary = { avg: number; min: number; max: number; buckets: HrBucket[]; samples: number };

const BUCKET_MS = 5 * 60_000;

/** Average heart rate in 5-minute blocks between from and to (ms), plus the overall average */
export function summarizeHr(sessions: HrSession[], from: number, to: number): HrSummary | null {
  if (!(to > from)) return null;
  const pts: [number, number][] = [];
  for (const s of sessions) {
    if (s.endedAt < from || s.startedAt > to) continue;
    for (let i = 0; i < s.t.length; i++) {
      const at = s.startedAt + s.t[i] * 1000;
      if (at >= from && at <= to && s.bpm[i] > 0) pts.push([at, s.bpm[i]]);
    }
  }
  if (pts.length < 10) return null;
  const n = Math.ceil((to - from) / BUCKET_MS);
  const sums = Array.from({ length: n }, () => [0, 0]);
  let total = 0,
    min = Infinity,
    max = 0;
  for (const [at, b] of pts) {
    const k = Math.min(n - 1, Math.floor((at - from) / BUCKET_MS));
    sums[k][0] += b;
    sums[k][1]++;
    total += b;
    if (b < min) min = b;
    if (b > max) max = b;
  }
  const buckets: HrBucket[] = [];
  sums.forEach(([s, c], k) => {
    const mins = k === n - 1 ? Math.max(1, Math.round((to - from - k * BUCKET_MS) / 60_000)) : 5;
    if (c) buckets.push({ mins, avg: Math.round(s / c) });
  });
  return { avg: Math.round(total / pts.length), min, max, buckets, samples: pts.length };
}

export const fmtClock = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
