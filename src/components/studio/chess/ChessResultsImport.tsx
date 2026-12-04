"use client";
import { useState } from "react";
import { Toast, useToast } from "../../ui";
import { put, saveError } from "@/lib/store";
import { useGames, useTournaments, type ChessGame, type ChessTournament } from "@/lib/chess";
import type { CrRound, CrTournament } from "@/lib/chessResults";

const DEFAULT_FIDE = "399112125";
type Found = CrTournament & {
  title?: string;
  cardDate?: string;
  endDate?: string;
  rounds?: CrRound[];
  error?: string;
  pick: boolean;
};
const gameId = (t: CrTournament, r: CrRound) =>
  `cr-${t.tnr}-${t.snr || "x"}-r${r.round}`;

/** Studio > Chess > Games: pull Ahaan's tournament rounds from chess-results.com by FIDE ID */
export function ChessResultsImport() {
  const games = useGames() ?? [];
  const tournaments = useTournaments() ?? [];
  const have = new Set(games.map((g) => g.id));
  const [fide, setFide] = useState(DEFAULT_FIDE);
  const [list, setList] = useState<Found[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [step, setStep] = useState<"idle" | "search" | "rounds" | "save">(
    "idle",
  );
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();

  const search = async () => {
    setErr(null);
    setStep("search");
    setList(null);
    try {
      const r = await fetch(
        `/api/chessresults?fide=${encodeURIComponent(fide.trim())}`,
      );
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "chess-results did not answer");
      setList(
        (j.tournaments as CrTournament[]).map((t) => ({ ...t, pick: true })),
      );
      if (!j.tournaments.length)
        setErr("No tournaments found for this FIDE ID on chess-results.");
    } catch (e) {
      setErr((e as Error).message);
    }
    setStep("idle");
  };

  const loadRounds = async () => {
    if (!list) return;
    setStep("rounds");
    const next = [...list];
    const newPicks = new Set(picked);
    for (let i = 0; i < next.length; i++) {
      if (!next[i].pick || next[i].rounds) continue;
      try {
        const r = await fetch(
          `/api/chessresults?card=${encodeURIComponent(next[i].url)}`,
        );
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Could not read this tournament");
        next[i] = {
          ...next[i],
          title: j.title || next[i].name,
          cardDate: j.date,
          endDate: j.endDate,
          rounds: j.rounds,
        };
        for (const rd of j.rounds as CrRound[])
          if (!have.has(gameId(next[i], rd)) && rd.result)
            newPicks.add(gameId(next[i], rd));
      } catch (e) {
        next[i] = { ...next[i], error: (e as Error).message };
      }
      setList([...next]);
      await new Promise((r) => setTimeout(r, 1500)); // be polite to chess-results
    }
    setPicked(newPicks);
    setStep("idle");
  };

  const save = async () => {
    if (!list) return;
    setStep("save");
    let n = 0;
    try {
      for (const t of list)
        for (const rd of t.rounds ?? []) {
          const id = gameId(t, rd);
          if (!picked.has(id) || !rd.result) continue;
          const g: Omit<ChessGame, "id"> = {
            date: t.cardDate || t.date || new Date().toISOString().slice(0, 10),
            opponent: rd.opponent,
            oppRating: rd.oppRating,
            color: rd.color || "White",
            result: rd.result,
            event: `${t.title || t.name} · Round ${rd.round}`,
            timeControl: "",
            link: t.url,
            notes: games.find((x) => x.id === id)?.notes ?? "",
            source: "chess-results",
            round: rd.round,
            createdAt: Date.now(),
          };
          await put("chessGames", id, g);
          n++;
        }
      // Each tournament read from chess-results also goes into the Tournaments tab (kept up to date on re-import)
      let tn = 0;
      for (const t of list) {
        if (!t.rounds?.length) continue;
        const id = `cr-${t.tnr}`;
        const old = tournaments.find((x) => x.id === id);
        const played = t.rounds.filter((r) => r.result);
        const points = played.reduce((sum, r) => sum + (r.result === "Win" ? 1 : r.result === "Draw" ? 0.5 : 0), 0);
        const start = t.cardDate || t.date || new Date().toISOString().slice(0, 10);
        const end = t.endDate && t.endDate >= start ? t.endDate : t.date && t.date >= start ? t.date : start;
        const doc: Omit<ChessTournament, "id"> = {
          name: t.title || t.name,
          startDate: start,
          endDate: end,
          venue: old?.venue ?? "",
          format: old?.format ?? "",
          rounds: t.rounds.length,
          points,
          rank: old?.rank ?? "",
          status: end <= new Date().toISOString().slice(0, 10) ? "completed" : "upcoming",
          link: t.url,
          notes: old?.notes ?? "",
          createdAt: old?.createdAt ?? Date.now(),
        };
        await put("chessTournaments", id, doc);
        tn++;
      }
      showToast(`${n} game${n === 1 ? "" : "s"} and ${tn} tournament${tn === 1 ? "" : "s"} imported`);
      setPicked(new Set());
    } catch (e) {
      setErr(saveError(e));
    }
    setStep("idle");
  };

  const busy = step !== "idle";
  const allRounds = (list ?? []).flatMap((t) =>
    (t.rounds ?? []).map((r) => ({ t, r, id: gameId(t, r) })),
  );

  return (
    <section className="card p-5">
      <Toast text={toast} />
      <h2 className="font-display text-2xl font-bold uppercase">
        Import from chess-results
      </h2>
      <p className="text-sm text-muted">
        Finds Ahaan&apos;s rated tournaments on chess-results.com by FIDE ID and
        brings in each round (opponent, rating, colour, result). Re-running adds
        only new rounds; notes are kept.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          className="field w-40 px-3 py-2"
          inputMode="numeric"
          value={fide}
          onChange={(e) => setFide(e.target.value)}
          aria-label="FIDE ID"
        />
        <button
          disabled={busy || !fide.trim()}
          className="btn btn-primary"
          onClick={search}
        >
          {step === "search" ? "Searching…" : "Find tournaments"}
        </button>
        {err && <span className="break-all text-sm text-bad">{err}</span>}
      </div>

      {list && list.length > 0 && (
        <div className="mt-4 space-y-3">
          <ul className="space-y-1.5">
            {list.map((t, i) => (
              <li
                key={t.url}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={t.pick}
                  onChange={(e) =>
                    setList(
                      list.map((x, j) =>
                        j === i ? { ...x, pick: e.target.checked } : x,
                      ),
                    )
                  }
                />
                <span className="font-semibold">{t.title || t.name}</span>
                <span className="text-muted">{t.cardDate || t.date}</span>
                {t.rounds && (
                  <span className="text-xs text-good">
                    {t.rounds.length} rounds
                  </span>
                )}
                {t.error && <span className="text-xs text-bad">{t.error}</span>}
              </li>
            ))}
          </ul>
          <button
            disabled={busy || !list.some((t) => t.pick)}
            className="btn btn-ghost"
            onClick={loadRounds}
          >
            {step === "rounds"
              ? "Reading rounds…"
              : "Read rounds of ticked tournaments"}
          </button>
        </div>
      )}

      {allRounds.length > 0 && (
        <div className="mt-4">
          <ul className="divide-y divide-line">
            {allRounds.map(({ t, r, id }) => (
              <li
                key={id}
                className="flex flex-wrap items-center gap-2 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  disabled={!r.result}
                  checked={picked.has(id)}
                  onChange={(e) =>
                    setPicked((p) => {
                      const s = new Set(p);
                      if (e.target.checked) s.add(id);
                      else s.delete(id);
                      return s;
                    })
                  }
                />
                <span className="w-44 truncate text-muted">
                  {t.title || t.name}
                </span>
                <span className="w-10 text-muted">R{r.round}</span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  vs {r.opponent}{" "}
                  {r.oppRating ? (
                    <span className="text-muted">({r.oppRating})</span>
                  ) : null}
                </span>
                <span className="text-xs text-muted">
                  {r.color || "colour ?"}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.result === "Win" ? "bg-good-soft text-good" : r.result === "Loss" ? "bg-bad-soft text-bad" : "bg-card-3 text-ink-2"}`}
                >
                  {r.result || r.raw || "?"}
                </span>
                {have.has(id) && (
                  <span className="text-xs text-muted">already in</span>
                )}
              </li>
            ))}
          </ul>
          <button
            disabled={busy}
            className="btn btn-primary mt-3"
            onClick={save}
          >
            {step === "save"
              ? "Importing…"
              : `Import ${picked.size} game${picked.size === 1 ? "" : "s"} and the tournaments`}
          </button>
        </div>
      )}
    </section>
  );
}
