"use client";
import { useEffect, useRef, useState } from "react";
import { HrBar, fmtDur, useHeartRate } from "@/components/LiveHR";
import { put, saveError } from "@/lib/store";
import { fmtClock } from "@/lib/heartRate";
import { useWakeLock } from "@/lib/useWakeLock";

const SAVE_EVERY = 30;
const MAX_SECONDS = 4 * 3600;

/** Train > Chess: record Ahaan's heart rate while he plays. Every game played between Start and Stop gets its 5-minute averages on the Chess page. */
export function ChessHrRecorder({ onDone }: { onDone: (m: string) => void }) {
  const hr = useHeartRate();
  const [rec, setRec] = useState<{ id: string; startedAt: number } | null>(null);
  const [secs, setSecs] = useState(0);
  const [avg, setAvg] = useState<number | null>(null);
  const data = useRef<{ t: number[]; bpm: number[] }>({ t: [], bpm: [] });
  useWakeLock(!!rec);

  const save = async (r: { id: string; startedAt: number }, ended: number) => {
    const { t, bpm } = data.current;
    await put("hrSessions", r.id, { startedAt: r.startedAt, endedAt: ended, device: hr.name || "Heart rate strap", t, bpm, updatedAt: Date.now() });
  };

  useEffect(() => {
    if (!rec) return;
    const timer = setInterval(() => {
      const s = Math.round((Date.now() - rec.startedAt) / 1000);
      setSecs(s);
      const b = hr.latest.current;
      if (b) {
        data.current.t.push(s);
        data.current.bpm.push(b);
        const all = data.current.bpm;
        setAvg(Math.round(all.reduce((x, y) => x + y, 0) / all.length));
      }
      if (s % SAVE_EVERY === 0) save(rec, Date.now()).catch(() => {});
      if (s >= MAX_SECONDS) stop();
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec]);

  const start = () => {
    data.current = { t: [], bpm: [] };
    setSecs(0);
    setAvg(null);
    const startedAt = Date.now();
    setRec({ id: `hr-${startedAt}`, startedAt });
  };
  const stop = async () => {
    if (!rec) return;
    const r = rec;
    setRec(null);
    try {
      await save(r, Date.now());
      onDone(`Heart rate saved: ${fmtDur(Math.round((Date.now() - r.startedAt) / 1000))}, ${data.current.bpm.length} readings`);
    } catch (e) {
      onDone(saveError(e));
    }
  };

  return (
    <section className="card p-5">
      <h2 className="font-display text-2xl font-bold uppercase">Heart rate while playing</h2>
      <p className="text-sm text-muted">Connect the strap, press Start, then play on Chess.com or the Chessnut board. Press Stop when done. Each game played in between shows its heart rate under Chess › Games.</p>
      <HrBar hr={hr} hint="Press Start recording before the first game." />
      {hr.supported && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {rec ? (
            <button className="btn bg-brand text-white" onClick={stop}>
              Stop recording
            </button>
          ) : (
            <button className="btn btn-primary" disabled={hr.status !== "live"} onClick={start}>
              Start recording
            </button>
          )}
          {rec && (
            <span className="text-sm">
              <b className="num">{fmtDur(secs)}</b>
              <span className="text-muted"> recording since {fmtClock(rec.startedAt)}{avg ? ` · average ${avg} bpm` : ""}</span>
            </span>
          )}
          {!rec && hr.status !== "live" && <span className="text-xs text-muted">Connect the strap first.</span>}
        </div>
      )}
    </section>
  );
}
