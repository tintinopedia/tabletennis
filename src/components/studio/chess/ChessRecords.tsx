"use client";
import { useState } from "react";
import { RecordEditor } from "../RecordEditor";
import { FetchUpcoming } from "@/components/chess/FetchUpcoming";
import { Toast, useToast } from "../../ui";
import { newId, put, saveError } from "@/lib/store";
import { parseSchedule } from "@/lib/parseSchedule";
import { fmtDate, todayIso } from "@/lib/analytics";
import {
  useClasses,
  useGames,
  useTournaments,
  type ChessClass,
  type ChessGame,
  type ChessTournament,
} from "@/lib/chess";

const d = (iso: string) =>
  iso ? fmtDate(iso, { day: "numeric", month: "short", year: "numeric" }) : "";
const pill = (text: string, cls: string) => (
  <span
    className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}
  >
    {text}
  </span>
);
const STATUS_CLS: Record<string, string> = {
  upcoming: "bg-table/15 text-[#8fbcf3]",
  attended: "bg-good-soft text-good",
  absent: "bg-bad-soft text-bad",
  completed: "bg-good-soft text-good",
};

export function ChessClasses() {
  const rows = useClasses() ?? [];
  return (
    <div className="space-y-6">
      <ClassImport existing={rows} />
      <RecordEditor<ChessClass>
        coll="chessClasses"
        title="Chess classes"
        sub="Coach sessions (CircleChess). Ahaan marks each one attended or absent on the Chess page."
        rows={[...rows].reverse()}
        addLabel="Add class"
        blank={() => ({
          number: `S${(rows.length ? Number(rows.at(-1)!.number.replace(/\D/g, "")) || rows.length : 0) + 1}`,
          topic: "",
          date: todayIso(),
          time: "",
          coach: rows.at(-1)?.coach ?? "",
          homework: "",
          status: "upcoming",
          notes: "",
          createdAt: Date.now(),
        })}
        fields={[
          {
            key: "number",
            label: "Session no.",
            hint: "optional",
            placeholder: "S22",
          },
          { key: "topic", label: "Topic", required: true },
          { key: "date", label: "Date", type: "date", required: true },
          {
            key: "time",
            label: "Time",
            hint: "optional",
            placeholder: "5:00-5:45 PM",
          },
          { key: "coach", label: "Coach", wide: true },
          {
            key: "homework",
            label: "Homework / theme puzzles",
            type: "textarea",
          },
          {
            key: "status",
            label: "Status",
            type: "select",
            options: ["upcoming", "attended", "absent"],
            required: true,
          },
          { key: "notes", label: "Notes", type: "textarea" },
        ]}
        summary={(r) => (
          <>
            <p className="font-semibold">
              {r.number ? `${r.number}: ` : ""}
              {r.topic}
              {pill(r.status, STATUS_CLS[r.status])}
            </p>
            <p className="text-xs text-muted">
              {d(r.date)} {r.time} · {r.coach}
            </p>
          </>
        )}
      />
    </div>
  );
}

type ImportRow = {
  number: string;
  topic: string;
  date: string;
  time: string;
  coach: string;
  include: boolean;
  match?: ChessClass;
};

/** Paste the CircleChess WhatsApp message; check the preview; add or update the classes */
function ClassImport({ existing }: { existing: ChessClass[] }) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();

  const read = () => {
    setErr(null);
    const parsed = parseSchedule(text);
    if (!parsed.length)
      return setErr(
        'Couldn\'t find any classes. Each class needs at least a date, e.g. "S22 Rook endgames 14 Dec 5 PM".',
      );
    const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
    setRows(
      parsed.map((p) => {
        const match =
          (p.number &&
            existing.find(
              (c) => c.number.toUpperCase() === p.number.toUpperCase(),
            )) ||
          (!p.number &&
            p.topic &&
            existing.find((c) => norm(c.topic) === norm(p.topic))) ||
          (!p.number && existing.find((c) => c.date === p.date)) ||
          undefined;
        return {
          ...p,
          number: p.number || match?.number || "",
          topic: p.topic || match?.topic || "",
          coach: p.coach || match?.coach || "",
          include: true,
          match,
        };
      }),
    );
  };
  const set = (i: number, patch: Partial<ImportRow>) =>
    setRows((r) => r && r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const save = async () => {
    if (!rows) return;
    const pick = rows.filter((r) => r.include);
    if (pick.some((r) => !r.date || !r.topic.trim()))
      return setErr("Each ticked class needs a topic and a date.");
    setBusy(true);
    setErr(null);
    const coach = existing.at(-1)?.coach ?? "";
    try {
      for (const r of pick) {
        const base = r.match ?? {
          id: newId(),
          coach,
          homework: "",
          status: "upcoming" as const,
          notes: "",
          createdAt: Date.now(),
        };
        await put("chessClasses", base.id, {
          ...base,
          number: r.number.trim(),
          topic: r.topic.trim(),
          date: r.date,
          time: r.time.trim(),
          coach: r.coach.trim() || base.coach,
        });
      }
      const upd = pick.filter((r) => r.match).length;
      showToast(`${pick.length - upd} added, ${upd} updated`);
      setRows(null);
      setText("");
    } catch (e) {
      setErr(saveError(e));
    }
    setBusy(false);
  };

  return (
    <section className="card p-5">
      <Toast text={toast} />
      <h2 className="font-display text-2xl font-bold uppercase">
        Paste from WhatsApp
      </h2>
      <p className="text-sm text-muted">
        Copy the CircleChess schedule message in WhatsApp (long-press, Copy) and
        paste it here. You can check every class before it is saved.
      </p>
      {!rows ? (
        <>
          <textarea
            rows={5}
            className="field mt-3 w-full px-3 py-2 text-sm"
            placeholder={
              "e.g.\nS22 - Rook endgames - Mon 14 Dec, 5:00 PM to 5:45 PM\nS23 - Mate in 2 patterns - Thu 17 Dec, 5:00 PM"
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button
              disabled={!text.trim()}
              className="btn btn-primary"
              onClick={read}
            >
              Read message
            </button>
            {err && <span className="text-sm text-bad">{err}</span>}
          </div>
        </>
      ) : (
        <>
          <div className="mt-3 space-y-2">
            {rows.map((r, i) => (
              <div
                key={i}
                className={`grid items-center gap-2 rounded-xl border p-2 md:grid-cols-[auto_80px_minmax(0,1fr)_150px_150px_auto] ${r.include ? "border-table/40 bg-table/5" : "border-line opacity-60"}`}
              >
                <input
                  type="checkbox"
                  aria-label="Include"
                  className="h-4 w-4 accent-[#2fbf4a]"
                  checked={r.include}
                  onChange={(e) => set(i, { include: e.target.checked })}
                />
                <input
                  aria-label="Session no."
                  className="field px-2 py-1.5 text-sm"
                  placeholder="S no."
                  value={r.number}
                  onChange={(e) => set(i, { number: e.target.value })}
                />
                <input
                  aria-label="Topic"
                  className="field px-2 py-1.5 text-sm"
                  placeholder="Topic"
                  value={r.topic}
                  onChange={(e) => set(i, { topic: e.target.value })}
                />
                <input
                  aria-label="Date"
                  type="date"
                  className="field px-2 py-1.5 text-sm"
                  value={r.date}
                  onChange={(e) => set(i, { date: e.target.value })}
                />
                <input
                  aria-label="Time"
                  className="field px-2 py-1.5 text-sm"
                  placeholder="Time"
                  value={r.time}
                  onChange={(e) => set(i, { time: e.target.value })}
                />
                <span
                  className={`rounded-full px-2 py-0.5 text-center text-[11px] font-semibold ${r.match ? "bg-warn-soft text-warn" : "bg-good-soft text-good"}`}
                >
                  {r.match ? "Updates" : "New"}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {err && <span className="mr-auto text-sm text-bad">{err}</span>}
            <button className="btn btn-ghost" onClick={() => setRows(null)}>
              Back
            </button>
            <button
              disabled={busy || !rows.some((r) => r.include)}
              className="btn btn-primary"
              onClick={save}
            >
              Save {rows.filter((r) => r.include).length} classes
            </button>
          </div>
        </>
      )}
    </section>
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
      blank={() => ({
        date: todayIso(),
        opponent: "",
        oppRating: null,
        color: "White",
        result: "Win",
        event: "",
        timeControl: "",
        link: "",
        notes: "",
        createdAt: Date.now(),
      })}
      fields={[
        { key: "date", label: "Date", type: "date", required: true },
        { key: "opponent", label: "Opponent", required: true },
        {
          key: "color",
          label: "Ahaan played",
          type: "select",
          options: ["White", "Black"],
          required: true,
        },
        {
          key: "result",
          label: "Result",
          type: "select",
          options: ["Win", "Loss", "Draw"],
          required: true,
        },
        {
          key: "oppRating",
          label: "Opponent rating",
          type: "number",
          hint: "optional",
        },
        { key: "timeControl", label: "Time control", hint: "e.g. 15+10" },
        { key: "event", label: "Event", hint: "optional", wide: true },
        {
          key: "link",
          label: "Game link (Lichess, Chess.com, video)",
          type: "url",
          wide: true,
        },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
      summary={(r) => (
        <>
          <p className="font-semibold">
            vs {r.opponent}
            {r.oppRating ? (
              <span className="text-muted"> ({r.oppRating})</span>
            ) : null}
            {pill(
              r.result,
              r.result === "Win"
                ? "bg-good-soft text-good"
                : r.result === "Loss"
                  ? "bg-bad-soft text-bad"
                  : "bg-card-3 text-ink-2",
            )}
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
  const [toast, showToast] = useToast();
  return (
    <div className="grid gap-4">
      <Toast text={toast} />
      <section className="card p-4">
        <FetchUpcoming existing={rows} onDone={showToast} />
      </section>
      <RecordEditor<ChessTournament>
        coll="chessTournaments"
        title="Tournaments"
        sub="Upcoming and completed tournaments. Add a medal or rank in Achievements to show it on Home."
        rows={rows}
        addLabel="Add tournament"
        blank={() => ({
          name: "",
          startDate: todayIso(),
          endDate: "",
          venue: "",
          format: "",
          rounds: null,
          points: null,
          rank: "",
          status: "upcoming",
          link: "",
          notes: "",
          createdAt: Date.now(),
        })}
        fields={[
          { key: "name", label: "Name", required: true, wide: true },
          { key: "startDate", label: "Starts", type: "date", required: true },
          { key: "endDate", label: "Ends", type: "date", hint: "optional" },
          { key: "venue", label: "Venue", hint: "or Online" },
          {
            key: "format",
            label: "Format",
            hint: "e.g. U-9 Rapid, Swiss 7 rounds",
          },
          {
            key: "status",
            label: "Status",
            type: "select",
            options: ["upcoming", "completed"],
            required: true,
          },
          { key: "rounds", label: "Rounds", type: "number" },
          { key: "points", label: "Points scored", type: "number" },
          { key: "rank", label: "Final rank", placeholder: "e.g. 4th of 60" },
          {
            key: "link",
            label: "Results / registration link",
            type: "url",
            wide: true,
          },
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
              {r.format ? ` · ${r.format}` : ""}
              {r.link ? (
                <>
                  {" · "}
                  <a
                    href={r.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#8fbcf3] hover:underline"
                  >
                    View
                  </a>
                </>
              ) : null}
            </p>
          </>
        )}
      />
    </div>
  );
}
