"use client";
import { RecordEditor } from "../RecordEditor";
import { fmtDate, todayIso } from "@/lib/analytics";
import { useClasses, useGames, useTournaments, type ChessClass, type ChessGame, type ChessTournament } from "@/lib/chess";

const d = (iso: string) => (iso ? fmtDate(iso, { day: "numeric", month: "short", year: "numeric" }) : "");
const pill = (text: string, cls: string) => <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{text}</span>;
const STATUS_CLS: Record<string, string> = { upcoming: "bg-table/15 text-[#8fbcf3]", attended: "bg-good-soft text-good", absent: "bg-bad-soft text-bad", completed: "bg-good-soft text-good" };

export function ChessClasses() {
  const rows = useClasses() ?? [];
  return (
    <RecordEditor<ChessClass>
      coll="chessClasses"
      title="Chess classes"
      sub="Coach sessions (CircleChess). Ahaan marks each one attended or absent on the Chess page."
      rows={[...rows].reverse()}
      addLabel="Add class"
      blank={() => ({ number: `S${(rows.length ? Number(rows.at(-1)!.number.replace(/\D/g, "")) || rows.length : 0) + 1}`, topic: "", date: todayIso(), time: "", coach: rows.at(-1)?.coach ?? "", homework: "", status: "upcoming", notes: "", createdAt: Date.now() })}
      fields={[
        { key: "number", label: "Session no.", required: true, placeholder: "S22" },
        { key: "topic", label: "Topic", required: true },
        { key: "date", label: "Date", type: "date", required: true },
        { key: "time", label: "Time", hint: "optional", placeholder: "5:00-5:45 PM" },
        { key: "coach", label: "Coach", wide: true },
        { key: "homework", label: "Homework / theme puzzles", type: "textarea" },
        { key: "status", label: "Status", type: "select", options: ["upcoming", "attended", "absent"], required: true },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
      summary={(r) => (
        <>
          <p className="font-semibold">
            {r.number}: {r.topic}
            {pill(r.status, STATUS_CLS[r.status])}
          </p>
          <p className="text-xs text-muted">
            {d(r.date)} {r.time} · {r.coach}
          </p>
        </>
      )}
    />
  );
}

export function ChessGames() {
  const rows = useGames() ?? [];
  return (
    <RecordEditor<ChessGame>
      coll="chessGames"
      title="Over-the-board games"
      sub="Games outside Chess.com (club, school, practice with family). Chess.com games come in automatically."
      rows={rows}
      addLabel="Add game"
      blank={() => ({ date: todayIso(), opponent: "", oppRating: null, color: "White", result: "Win", event: "", timeControl: "", link: "", notes: "", createdAt: Date.now() })}
      fields={[
        { key: "date", label: "Date", type: "date", required: true },
        { key: "opponent", label: "Opponent", required: true },
        { key: "color", label: "Ahaan played", type: "select", options: ["White", "Black"], required: true },
        { key: "result", label: "Result", type: "select", options: ["Win", "Loss", "Draw"], required: true },
        { key: "oppRating", label: "Opponent rating", type: "number", hint: "optional" },
        { key: "timeControl", label: "Time control", hint: "e.g. 15+10" },
        { key: "event", label: "Event", hint: "optional", wide: true },
        { key: "link", label: "Game link (Lichess, Chess.com, video)", type: "url", wide: true },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
      summary={(r) => (
        <>
          <p className="font-semibold">
            vs {r.opponent}
            {r.oppRating ? <span className="text-muted"> ({r.oppRating})</span> : null}
            {pill(r.result, r.result === "Win" ? "bg-good-soft text-good" : r.result === "Loss" ? "bg-bad-soft text-bad" : "bg-card-3 text-ink-2")}
          </p>
          <p className="text-xs text-muted">
            {d(r.date)} · {r.color}
            {r.event ? ` · ${r.event}` : ""}
          </p>
        </>
      )}
    />
  );
}

export function ChessTournaments() {
  const rows = useTournaments() ?? [];
  return (
    <RecordEditor<ChessTournament>
      coll="chessTournaments"
      title="Tournaments"
      sub="Upcoming and completed tournaments. Add a medal or rank in Achievements to show it on Home."
      rows={rows}
      addLabel="Add tournament"
      blank={() => ({ name: "", startDate: todayIso(), endDate: "", venue: "", format: "", rounds: null, points: null, rank: "", status: "upcoming", link: "", notes: "", createdAt: Date.now() })}
      fields={[
        { key: "name", label: "Name", required: true, wide: true },
        { key: "startDate", label: "Starts", type: "date", required: true },
        { key: "endDate", label: "Ends", type: "date", hint: "optional" },
        { key: "venue", label: "Venue", hint: "or Online" },
        { key: "format", label: "Format", hint: "e.g. U-9 Rapid, Swiss 7 rounds" },
        { key: "status", label: "Status", type: "select", options: ["upcoming", "completed"], required: true },
        { key: "rounds", label: "Rounds", type: "number" },
        { key: "points", label: "Points scored", type: "number" },
        { key: "rank", label: "Final rank", placeholder: "e.g. 4th of 60" },
        { key: "link", label: "Results / registration link", type: "url", wide: true },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
      summary={(r) => (
        <>
          <p className="font-semibold">
            {r.name}
            {pill(r.status, STATUS_CLS[r.status])}
          </p>
          <p className="text-xs text-muted">
            {d(r.startDate)}
            {r.venue ? ` · ${r.venue}` : ""}
            {r.points != null && r.rounds ? ` · ${r.points}/${r.rounds}` : ""}
            {r.rank ? ` · ${r.rank}` : ""}
          </p>
        </>
      )}
    />
  );
}
