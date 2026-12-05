"use client";
import { useState } from "react";
import { Toast, useToast } from "../../ui";
import { put, saveError } from "@/lib/store";
import { useGames, type ChessGame, type GameResult } from "@/lib/chess";
import { pgnDate, splitPgn, type PgnGame } from "@/lib/pgn";
import { todayIso } from "@/lib/analytics";

const AHAAN = "tintinopedia";
type Card = { file?: string; pgn: string; date: string; color: "" | "White" | "Black"; opponent: string; oppRating: string; ownRating: string; result: "" | GameResult; event: string; round: string; timeControl: string; link: string };
const blank = (date: string, event: string): Card => ({ pgn: "", date, color: "", opponent: "", oppRating: "", ownRating: "", result: "", event, round: "", timeControl: "", link: "" });

const tcOf = (raw?: string) => {
  const m = (raw ?? "").replace(/\s+/g, "").match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return raw && raw !== "-" ? raw : "";
  const base = +m[1] >= 60 ? `${+m[1] / 60}` : `${m[1]}s`;
  return `${base}+${m[2] ?? 0}`;
};
const scoreOf = (g: PgnGame) => {
  const r = g.headers.Result ?? g.moves.match(/(1-0|0-1|1\/2-1\/2)\s*$/)?.[1];
  return r === "1-0" || r === "0-1" || r === "1/2-1/2" ? r : "";
};
const resultFor = (score: string, color: string): "" | GameResult => (!score || !color ? "" : score === "1/2-1/2" ? "Draw" : (score === "1-0") === (color === "White") ? "Win" : "Loss");

/** Fill the blanks of a card from what the PGN does contain; never overwrite what was typed */
function fromPgn(c: Card, text: string): Card {
  const g = splitPgn(text)[0];
  if (!g) return { ...c, pgn: text };
  const h = g.headers;
  const w = (h.White ?? "").toLowerCase();
  const b = (h.Black ?? "").toLowerCase();
  const color = c.color || (w.includes(AHAAN) ? "White" : b.includes(AHAAN) ? "Black" : "");
  const opp = color === "White" ? h.Black : color === "Black" ? h.White : "";
  const oppElo = color === "White" ? h.BlackElo : color === "Black" ? h.WhiteElo : "";
  const ownElo = color === "White" ? h.WhiteElo : color === "Black" ? h.BlackElo : "";
  const link = h.Link ?? h.Site ?? "";
  return {
    ...c,
    pgn: text,
    date: pgnDate(h.Date) || pgnDate(h.UTCDate) || c.date,
    color,
    opponent: c.opponent || (opp && opp !== "?" ? opp : ""),
    oppRating: c.oppRating || (Number(oppElo) > 0 ? oppElo! : ""),
    ownRating: c.ownRating || (Number(ownElo) > 0 ? ownElo! : ""),
    result: c.result || resultFor(scoreOf(g), color),
    event: h.Event && h.Event !== "?" ? h.Event : c.event,
    round: c.round || (Number(h.Round) > 0 ? h.Round! : ""),
    timeControl: c.timeControl || tcOf(h.TimeControl),
    link: c.link || (/^https?:\/\//.test(link) ? link : ""),
  };
}

const missing = (c: Card) => [!c.pgn.trim() && "PGN", !c.date && "date", !c.color && "Ahaan's colour", !c.opponent.trim() && "opponent", !c.result && "result"].filter(Boolean) as string[];

function keyOf(c: Card) {
  const s = [c.date, c.opponent.trim().toLowerCase(), c.color, c.round, c.pgn.replace(/\[[^\]]*\]|\{[^}]*\}|\s+/g, "").slice(0, 500)].join("|");
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) {
    a = (a * 33) ^ s.charCodeAt(i);
    b = (b * 31) ^ s.charCodeAt(i);
  }
  return `cc-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** Studio > Chess > Games: import CircleChess games (always played by Ahaan, tintinopedia) from PGN, one card per game */
export function PgnImport() {
  const games = useGames() ?? [];
  const have = new Set(games.map((g) => g.id));
  const [toast, showToast] = useToast();
  const [count, setCount] = useState("4");
  const [date, setDate] = useState(todayIso());
  const [event, setEvent] = useState("CircleChess weekly tournament");
  const [cards, setCards] = useState<Card[]>([]);
  const [bulk, setBulk] = useState("");
  const [busy, setBusy] = useState(false);

  const open = () => {
    const n = Math.max(1, Math.min(20, Number(count) || 1));
    setCards((cur) => Array.from({ length: n }, (_, i) => cur[i] ?? blank(date, event)));
  };
  const setCard = (i: number, patch: Partial<Card>) => setCards((cur) => cur.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const setPgn = (i: number, text: string) => setCards((cur) => cur.map((c, j) => (j === i ? fromPgn(c, text) : c)));
  const applyAll = () => setCards((cur) => cur.map((c) => ({ ...c, date, event })));
  const splitBulk = () => {
    const list = splitPgn(bulk);
    if (!list.length) return showToast("No games found in the pasted text");
    setCards(list.map((g) => fromPgn(blank(date, event), g.raw)));
    setCount(String(list.length));
    setBulk("");
  };

  const ready = cards.filter((c) => !missing(c).length);
  const dupes = ready.filter((c) => have.has(keyOf(c))).length;

  const save = async () => {
    setBusy(true);
    let added = 0;
    try {
      for (const c of ready) {
        const id = keyOf(c);
        if (have.has(id)) continue;
        const round = Number(c.round);
        const doc: Omit<ChessGame, "id"> = {
          date: c.date,
          opponent: c.opponent.trim(),
          oppRating: Number(c.oppRating) > 0 ? Number(c.oppRating) : null,
          ownRating: Number(c.ownRating) > 0 ? Number(c.ownRating) : null,
          color: c.color as "White" | "Black",
          result: c.result as GameResult,
          event: [c.event.trim() || "CircleChess", round > 0 ? `R${round}` : ""].filter(Boolean).join(" "),
          timeControl: c.timeControl.trim(),
          link: c.link.trim(),
          notes: "",
          source: "circlechess",
          ...(round > 0 ? { round } : {}),
          pgn: c.pgn.slice(0, 20000),
          createdAt: Date.now(),
        };
        await put("chessGames", id, doc);
        added++;
      }
      showToast(`${added} game${added === 1 ? "" : "s"} imported${dupes ? `, ${dupes} already there` : ""}`);
      setCards((cur) => cur.filter((c) => missing(c).length));
    } catch (e) {
      showToast(saveError(e));
    }
    setBusy(false);
  };

  const inp = "field w-full px-3 py-2";
  return (
    <section className="card p-5">
      <Toast text={toast} />
      <h2 className="font-display text-2xl font-bold uppercase">Import from CircleChess</h2>
      <p className="mt-1 text-sm text-muted">Games played by Ahaan ({AHAAN}). Whatever the PGN does not contain (opponent, date, colour, result) is filled in on each game card.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-[7rem_10rem_minmax(0,1fr)_auto] sm:items-end">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Games</span>
          <input type="number" min={1} max={20} className={inp} value={count} onChange={(e) => setCount(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Date</span>
          <input type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">Tournament / event</span>
          <input className={inp} value={event} onChange={(e) => setEvent(e.target.value)} />
        </label>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={open}>
            Open {Math.max(1, Math.min(20, Number(count) || 1))} game card{Number(count) === 1 ? "" : "s"}
          </button>
          {cards.length > 0 && (
            <button className="btn" onClick={applyAll} title="Copy date and event to every card">
              Apply to all
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <label className="btn cursor-pointer">
          Upload PGN files (one card per game)
          <input
            type="file"
            multiple
            accept=".pgn,.txt,text/plain"
            className="hidden"
            onChange={async (e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              const out: Card[] = [];
              for (const f of files) for (const g of splitPgn(await f.text())) out.push({ ...fromPgn(blank(date, event), g.raw), file: f.name });
              if (!out.length) return showToast("No games found in those files");
              setCards((cur) => [...cur.filter((c) => c.pgn.trim()), ...out]);
              setCount(String(out.length));
            }}
          />
        </label>
        <span className="text-muted">Select several files at once; each game gets its own card.</span>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted">Or paste several PGNs at once (one card per game)</summary>
        <textarea className={`${inp} mt-2 min-h-[6rem] font-mono text-xs`} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="Paste all games one after another, each starting with its [Variant ...] or [Event ...] line" />
        <button className="btn mt-2" disabled={!bulk.trim()} onClick={splitBulk}>
          Split into game cards
        </button>
      </details>

      {cards.length > 0 && (
        <div className="mt-5 grid gap-4">
          {cards.map((c, i) => {
            const miss = missing(c);
            const dup = !miss.length && have.has(keyOf(c));
            return (
              <div key={i} className={`rounded-xl border p-4 ${miss.length ? "border-line-2" : dup ? "border-line" : "border-good/60"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">Game {i + 1}</p>
                  <p className={`text-xs ${miss.length ? "text-muted" : dup ? "text-muted" : "text-good"}`}>{miss.length ? `Needs: ${miss.join(", ")}` : dup ? "Already imported" : "Ready"}</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <label className="btn cursor-pointer">
                    Choose PGN file
                    <input
                      type="file"
                      accept=".pgn,.txt,text/plain"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (!f) return;
                        setPgn(i, await f.text());
                        setCard(i, { file: f.name });
                      }}
                    />
                  </label>
                  <span className="text-muted">{c.file ? c.file : "or paste below"}</span>
                </div>
                <textarea className={`${inp} mt-2 min-h-[5rem] font-mono text-xs`} value={c.pgn} onChange={(e) => setPgn(i, e.target.value)} placeholder="Paste this game's PGN" />
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Opponent *</span>
                    <input className={inp} value={c.opponent} onChange={(e) => setCard(i, { opponent: e.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Ahaan played *</span>
                    <select
                      className={inp}
                      value={c.color}
                      onChange={(e) => {
                        const color = e.target.value as Card["color"];
                        const g = splitPgn(c.pgn)[0];
                        setCard(i, { color, result: g ? resultFor(scoreOf(g), color) || c.result : c.result });
                      }}
                    >
                      <option value="">Choose</option>
                      <option>White</option>
                      <option>Black</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Result for Ahaan *</span>
                    <select className={inp} value={c.result} onChange={(e) => setCard(i, { result: e.target.value as Card["result"] })}>
                      <option value="">Choose</option>
                      <option>Win</option>
                      <option>Loss</option>
                      <option>Draw</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Date *</span>
                    <input type="date" className={inp} value={c.date} onChange={(e) => setCard(i, { date: e.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Opponent rating (CircleChess)</span>
                    <input type="number" className={inp} value={c.oppRating} onChange={(e) => setCard(i, { oppRating: e.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Ahaan&apos;s rating (CircleChess)</span>
                    <input type="number" className={inp} value={c.ownRating} onChange={(e) => setCard(i, { ownRating: e.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Round</span>
                    <input type="number" className={inp} value={c.round} onChange={(e) => setCard(i, { round: e.target.value })} />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Time control</span>
                    <input className={inp} value={c.timeControl} onChange={(e) => setCard(i, { timeControl: e.target.value })} placeholder="10+0" />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-muted">Event</span>
                    <input className={inp} value={c.event} onChange={(e) => setCard(i, { event: e.target.value })} />
                  </label>
                </div>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" disabled={busy || !ready.length || ready.length === dupes} onClick={save}>
              {busy ? "Importing…" : `Import ${ready.length - dupes} game${ready.length - dupes === 1 ? "" : "s"}`}
            </button>
            <span className="text-sm text-muted">
              {ready.length} of {cards.length} ready{cards.length > ready.length ? "; cards with missing details stay here" : ""}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
