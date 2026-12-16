"use client";
import { useEffect, useMemo, useState } from "react";
import { put, saveError, subscribe } from "@/lib/store";
import { fmtDate } from "@/lib/analytics";
import type { ChessComSummary, ChessGame, GameResult } from "@/lib/chess";
import { fmtClock, summarizeHr, type HrSession, type HrSummary } from "@/lib/heartRate";

type Row = { key: string; source: "Chess.com" | "Manual" | "Chess-results" | "CircleChess"; date: string; t: number; opponent: string; oppRating?: number | null; color: string; result: GameResult; meta: string; link?: string; notes: string; manual?: ChessGame; noteId?: string; hrFrom?: number; hrTo?: number };
type GameNote = { id: string; url: string; notes: string; updatedAt: number };

/** Chess.com links look like https://www.chess.com/game/live/123: the note's doc id is "live-123" */
const noteIdOf = (url: string) => url.replace(/^https?:\/\/[^/]+\//, "").replace(/^game\//, "").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 120) || "game";
const toIso = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Chess page > Games: manual games and Chess.com games in one list, newest first. Ahaan (logged in) can add a note to any game. */
export function GamesTab({ games, cc, canEdit, onDone }: { games: ChessGame[]; cc: { data: ChessComSummary | null; loading: boolean; error: string | null }; canEdit: boolean; onDone: (m: string) => void }) {
  const [notes, setNotes] = useState<GameNote[]>([]);
  const [src, setSrc] = useState<"all" | Row["source"]>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [hrs, setHrs] = useState<HrSession[]>([]);
  const [linking, setLinking] = useState<string | null>(null);
  useEffect(() => subscribe<GameNote>("chessGameNotes", setNotes), []);
  useEffect(() => subscribe<HrSession>("hrSessions", setHrs), []);

  const rows = useMemo<Row[]>(() => {
    const byId = new Map(notes.map((n) => [n.id, n.notes]));
    const manual: Row[] = games.map((g) => ({
      key: `m-${g.id}`,
      source: g.source === "chess-results" ? "Chess-results" : g.source === "circlechess" ? "CircleChess" : "Manual",
      date: g.date,
      t: new Date(g.date + "T12:00:00").getTime(),
      opponent: g.opponent,
      oppRating: g.oppRating,
      color: g.color,
      result: g.result,
      meta: [g.ownRating ? `Ahaan ${g.ownRating}` : "", g.timeControl, g.event].filter(Boolean).join(" · "),
      link: g.link,
      notes: g.notes ?? "",
      manual: g,
      hrFrom: g.hrFrom,
      hrTo: g.hrTo,
    }));
    const online: Row[] = (cc.data?.games.recent ?? []).map((g) => {
      const id = noteIdOf(g.url);
      const t = g.t < 1e12 ? g.t * 1000 : g.t;
      return { key: `c-${id}`, source: "Chess.com", date: toIso(t), t, opponent: g.opponent, oppRating: g.oppRating, color: g.color, result: g.result, meta: [g.cls, g.opening, g.how].filter(Boolean).join(" · "), link: g.url, notes: byId.get(id) ?? "", noteId: id, hrFrom: g.start ?? undefined, hrTo: g.start ? t : undefined };
    });
    return [...manual, ...online].sort((a, b) => b.t - a.t);
  }, [games, cc.data, notes]);

  const shown = rows.filter((r) => src === "all" || r.source === src);
  const hrOf = useMemo(() => {
    const m = new Map<string, HrSummary>();
    if (!hrs.length) return m;
    for (const r of rows) {
      if (!r.hrFrom || !r.hrTo) continue;
      const sum = summarizeHr(hrs, r.hrFrom, r.hrTo);
      if (sum) m.set(r.key, sum);
    }
    return m;
  }, [rows, hrs]);
  const recentHr = useMemo(() => [...hrs].sort((a, b) => b.startedAt - a.startedAt).slice(0, 12), [hrs]);
  const linkHr = async (r: Row, sessionId: string) => {
    if (!r.manual) return;
    const { id, ...rest } = r.manual;
    const s = hrs.find((x) => x.id === sessionId);
    setBusy(true);
    try {
      if (s) await put("chessGames", id, { ...rest, hrFrom: s.startedAt, hrTo: s.endedAt });
      else {
        const { hrFrom: _a, hrTo: _b, ...plain } = rest;
        void _a;
        void _b;
        await put("chessGames", id, plain);
      }
      onDone(s ? "Heart rate linked" : "Heart rate removed");
      setLinking(null);
    } catch (e) {
      onDone(saveError(e));
    }
    setBusy(false);
  };
  const count = (r: GameResult) => shown.filter((x) => x.result === r).length;

  const save = async (r: Row) => {
    setBusy(true);
    try {
      if (r.manual) {
        const { id, ...rest } = r.manual;
        await put("chessGames", id, { ...rest, notes: text.trim() });
      } else if (r.noteId && r.link) await put("chessGameNotes", r.noteId, { url: r.link, notes: text.trim(), updatedAt: Date.now() });
      onDone(text.trim() ? "Note saved" : "Note removed");
      setEditing(null);
    } catch (e) {
      onDone(saveError(e));
    }
    setBusy(false);
  };

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h2 className="font-display text-2xl font-bold uppercase">Games</h2>
          <p className="text-sm text-muted">Chess.com games, tournament games from chess-results, CircleChess games and games added by hand, newest first.{cc.loading ? " Loading Chess.com…" : cc.error ? " Chess.com is not answering right now." : ""}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {(["all", "Chess.com", "Chess-results", "CircleChess", "Manual"] as const).map((k) => (
            <button key={k} onClick={() => setSrc(k)} className={`rounded-full border px-3 py-1 text-xs font-medium ${src === k ? "border-ink bg-ink text-paper" : "border-line-2 text-ink-2 hover:text-ink"}`}>
              {k === "all" ? "All" : k === "Manual" ? "Added by hand" : k}
            </button>
          ))}
        </div>
      </div>
      {shown.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-3 text-center">
          {(["Win", "Draw", "Loss"] as const).map((r) => (
            <div key={r} className="rounded-xl bg-card-2/60 p-3">
              <p className={`font-display num text-3xl font-bold ${r === "Win" ? "text-good" : r === "Loss" ? "text-bad" : ""}`}>{count(r)}</p>
              <p className="text-xs text-muted">{r === "Win" ? "Wins" : r === "Draw" ? "Draws" : "Losses"}</p>
            </div>
          ))}
        </div>
      )}
      <ul className="mt-3 divide-y divide-line">
        {shown.length === 0 && <li className="py-6 text-center text-sm text-muted">No games yet.</li>}
        {shown.map((g) => (
          <li key={g.key} className="py-3 text-sm">
            <div className="flex items-start gap-3">
              <span className="num hidden w-28 shrink-0 pt-0.5 text-muted sm:block">{fmtDate(g.date, { day: "numeric", month: "short", year: "numeric" })}</span>
              <div className="min-w-0 flex-1">
                <p className="num text-xs text-muted sm:hidden">{fmtDate(g.date, { day: "numeric", month: "short", year: "numeric" })}</p>
                <p className="flex min-w-0 items-baseline gap-1">
                  <span className="truncate font-semibold">vs {g.opponent}</span>
                  {g.oppRating ? <span className="num shrink-0 text-muted">({g.oppRating})</span> : null}
                </p>
                <p className="mt-1 flex min-w-0 items-center gap-2">
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${g.source === "Chess.com" ? "bg-[#0b8043]/25 text-[#a7e3bf]" : g.source === "Chess-results" ? "bg-table/20 text-[#8fbcf3]" : g.source === "CircleChess" ? "bg-[#7c3aed]/25 text-[#c4b5fd]" : "bg-card-3 text-ink-2"}`}>{g.source === "Manual" ? "By hand" : g.source}</span>
                  <span className="truncate text-xs text-muted">{[g.color, g.meta].filter(Boolean).join(" · ")}</span>
                </p>
                {hrOf.get(g.key) ? (
                  <HrLine s={hrOf.get(g.key)!} />
                ) : g.source === "Chess.com" ? (
                  <p className="mt-1 text-xs text-muted">♥ {g.hrFrom ? "No heart rate recorded" : "Heart rate: game start time not available"}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-3">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${g.result === "Win" ? "bg-good-soft text-good" : g.result === "Loss" ? "bg-bad-soft text-bad" : "bg-card-3 text-ink-2"}`}>{g.result}</span>
                {(g.link || (canEdit && editing !== g.key)) && (
                  <span className="flex items-center gap-3">
                    {g.link && (
                      <a href={g.link} target="_blank" rel="noreferrer" className="text-xs font-medium text-[#8fbcf3] hover:underline">
                        View
                      </a>
                    )}
                    {canEdit && g.manual && hrs.length > 0 && linking !== g.key && (
                      <button className="text-xs font-semibold text-[#8fbcf3] hover:underline" onClick={() => setLinking(g.key)}>
                        {g.hrFrom ? "♥ Change" : "♥ Link"}
                      </button>
                    )}
                    {canEdit && editing !== g.key && (
                      <button
                        className="text-xs font-semibold text-[#8fbcf3] hover:underline"
                        onClick={() => {
                          setEditing(g.key);
                          setText(g.notes);
                        }}
                      >
                        {g.notes ? "Edit note" : "Add note"}
                      </button>
                    )}
                  </span>
                )}
              </div>
            </div>
            {linking === g.key && (
              <div className="mt-2 flex flex-wrap items-center gap-2 sm:ml-[7.75rem]">
                <select className="field min-w-0 flex-1 px-3 py-2 text-sm" defaultValue="" disabled={busy} onChange={(e) => e.target.value && linkHr(g, e.target.value === "none" ? "" : e.target.value)}>
                  <option value="">Pick the heart rate recording of this game</option>
                  {recentHr.map((h) => (
                    <option key={h.id} value={h.id}>
                      {new Date(h.startedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {fmtClock(h.startedAt)} to {fmtClock(h.endedAt)}
                    </option>
                  ))}
                  {g.hrFrom && <option value="none">Remove heart rate</option>}
                </select>
                <button className="btn btn-ghost !py-1.5" onClick={() => setLinking(null)}>
                  Cancel
                </button>
              </div>
            )}
            {editing === g.key ? (
              <div className="mt-2 flex flex-wrap items-start gap-2 sm:ml-[7.75rem]">
                <textarea rows={2} autoFocus className="field min-w-0 flex-1 px-3 py-2 text-sm" placeholder="What did you learn from this game? (optional)" value={text} onChange={(e) => setText(e.target.value)} />
                <button disabled={busy} className="btn btn-primary !py-1.5" onClick={() => save(g)}>
                  Save
                </button>
                <button disabled={busy} className="btn btn-ghost !py-1.5" onClick={() => setEditing(null)}>
                  Cancel
                </button>
              </div>
            ) : (
              g.notes && <p className="mt-1 text-sm text-ink-2 sm:ml-[7.75rem]">“{g.notes}”</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "♥ 112 avg (98-131) · 5 min: 108 · 115 · 3 min: 118" */
function HrLine({ s }: { s: HrSummary }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span className="font-semibold text-brand">
        ♥ <span className="num">{s.avg}</span> bpm avg
      </span>
      <span className="num text-muted">
        ({s.min}-{s.max})
      </span>
      {s.buckets.length > 1 &&
        s.buckets.map((b, i) => (
          <span key={i} className="num rounded-md bg-card-2 px-1.5 py-0.5 text-ink-2" title={`Block ${i + 1}: ${b.mins} min`}>
            {b.mins}m: {b.avg}
          </span>
        ))}
    </p>
  );
}
