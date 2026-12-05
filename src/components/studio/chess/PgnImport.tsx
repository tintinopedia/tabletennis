"use client";
import { useMemo, useState } from "react";
import { Toast, useToast } from "../../ui";
import { put, saveError } from "@/lib/store";
import { useGames, type ChessGame, type GameResult } from "@/lib/chess";
import { pgnDate, pgnKey, splitPgn } from "@/lib/pgn";

const NAME_KEY = "tt-circlechess-name";
type Parsed = { id: string; game?: Omit<ChessGame, "id">; label: string; problem?: string };

function readName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Studio > Chess > Games: paste or upload PGN from CircleChess (one game or many) */
export function PgnImport() {
  const games = useGames() ?? [];
  const have = new Set(games.map((g) => g.id));
  const [toast, showToast] = useToast();
  const [name, setName] = useState(readName);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const parsed = useMemo<Parsed[]>(() => {
    if (!text.trim()) return [];
    const me = name.trim().toLowerCase();
    return splitPgn(text).map((g) => {
      const h = g.headers;
      const id = `cc-${pgnKey(g)}`;
      const label = `${h.White ?? "?"} vs ${h.Black ?? "?"}${h.Date ? ` · ${h.Date}` : ""}`;
      const w = (h.White ?? "").toLowerCase();
      const b = (h.Black ?? "").toLowerCase();
      const isW = me && w.includes(me);
      const isB = me && b.includes(me);
      if (!me) return { id, label, problem: "Enter Ahaan's CircleChess name above" };
      if (isW === isB) return { id, label, problem: isW ? "Name matches both players" : "Ahaan's name is not in this game" };
      const date = pgnDate(h.Date) || pgnDate(h.UTCDate) || pgnDate(h.EventDate);
      if (!date) return { id, label, problem: "No date in the PGN" };
      const r = h.Result ?? "*";
      if (!["1-0", "0-1", "1/2-1/2"].includes(r)) return { id, label, problem: "Game has no result" };
      const result: GameResult = r === "1/2-1/2" ? "Draw" : (r === "1-0") === !!isW ? "Win" : "Loss";
      const oppElo = Number(isW ? h.BlackElo : h.WhiteElo);
      const round = Number(h.Round);
      const tc = h.TimeControl && h.TimeControl !== "-" ? h.TimeControl.replace(/^(\d+)\+(\d+)$/, (_, a, c) => `${Math.round(+a / 60)}+${c}`) : "";
      const link = /^https?:\/\//.test(h.Link ?? h.Site ?? "") ? (h.Link ?? h.Site) : "";
      return {
        id,
        label,
        game: {
          date,
          opponent: (isW ? h.Black : h.White) || "Unknown",
          oppRating: Number.isFinite(oppElo) && oppElo > 0 ? oppElo : null,
          color: isW ? "White" : "Black",
          result,
          event: [h.Event && h.Event !== "?" ? h.Event : "CircleChess", Number.isFinite(round) && round > 0 ? `R${round}` : ""].filter(Boolean).join(" "),
          timeControl: tc,
          link,
          notes: "",
          source: "circlechess",
          ...(Number.isFinite(round) && round > 0 ? { round } : {}),
          pgn: g.raw.slice(0, 20000),
          createdAt: Date.now(),
        },
      };
    });
  }, [text, name]);

  const ready = parsed.filter((p) => p.game && !have.has(p.id));
  const dupes = parsed.filter((p) => p.game && have.has(p.id)).length;
  const bad = parsed.filter((p) => p.problem);

  const save = async () => {
    setBusy(true);
    try {
      localStorage.setItem(NAME_KEY, name.trim());
    } catch {}
    try {
      for (const p of ready) await put("chessGames", p.id, p.game!);
      showToast(`${ready.length} game${ready.length === 1 ? "" : "s"} imported`);
      setText("");
    } catch (e) {
      showToast(saveError(e));
    }
    setBusy(false);
  };

  const onFile = async (f?: File | null) => {
    if (f) setText(await f.text());
  };

  return (
    <section className="card p-5">
      <Toast text={toast} />
      <h2 className="font-display text-2xl font-bold uppercase">Import from CircleChess</h2>
      <p className="mt-1 text-sm text-muted">Paste the PGN of one or more games, or upload a .pgn file. Games already imported are skipped.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Ahaan&apos;s name on CircleChess</span>
          <input className="field w-full px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="as shown in the PGN" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">PGN file</span>
          <input type="file" accept=".pgn,text/plain" className="field w-full px-3 py-2" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      </div>
      <textarea className="field mt-3 px-3 py-2 min-h-[9rem] w-full font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder={'[Event "CircleChess Weekly Rapid"]\n[White "..."]\n[Black "..."]\n...\n1. d4 d5 2. Bf4 ...'} />
      {parsed.length > 0 && (
        <div className="mt-3 space-y-1 text-sm">
          <p>
            {parsed.length} game{parsed.length === 1 ? "" : "s"} found: <b>{ready.length} new</b>
            {dupes ? `, ${dupes} already imported` : ""}
            {bad.length ? `, ${bad.length} need attention` : ""}
          </p>
          {ready.slice(0, 8).map((p) => (
            <p key={p.id} className="text-xs text-muted">
              {p.game!.date} · {p.game!.color} vs {p.game!.opponent} · {p.game!.result}
            </p>
          ))}
          {bad.slice(0, 5).map((p, i) => (
            <p key={i} className="text-xs text-bad">
              {p.label}: {p.problem}
            </p>
          ))}
        </div>
      )}
      <button className="btn btn-primary mt-4" disabled={busy || !ready.length} onClick={save}>
        {busy ? "Importing…" : `Import ${ready.length || ""} game${ready.length === 1 ? "" : "s"}`}
      </button>
    </section>
  );
}
