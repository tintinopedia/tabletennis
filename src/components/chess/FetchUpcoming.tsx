"use client";
import { useState } from "react";
import { put, saveError } from "@/lib/store";
import { MH_CITIES, type CrUpcoming } from "@/lib/chessCities";
import type { ChessTournament } from "@/lib/chess";

/** Chess page > Tournaments (logged in): find upcoming tournaments in Maharashtra on chess-results and add the new ones */
export function FetchUpcoming({ existing, onDone }: { existing: ChessTournament[]; onDone: (m: string) => void }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const known = (tnr: string) => existing.some((t) => t.id === `crup-${tnr}` || t.id === `cr-${tnr}` || (t.link ?? "").includes(`tnr${tnr}.aspx`));

  const run = async () => {
    setBusy(true);
    const found = new Map<string, CrUpcoming>();
    let failed = 0;
    for (let i = 0; i < MH_CITIES.length; i++) {
      setStatus(`Searching ${MH_CITIES[i]} (${i + 1}/${MH_CITIES.length})…`);
      try {
        const r = await fetch(`/api/chessresults?upcoming=${encodeURIComponent(MH_CITIES[i])}`);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        for (const t of j.tournaments as CrUpcoming[]) if (!found.has(t.tnr)) found.set(t.tnr, t);
      } catch {
        failed++;
      }
      await new Promise((r) => setTimeout(r, 800));
    }
    const fresh = [...found.values()].filter((t) => !known(t.tnr)).slice(0, 40);
    let added = 0;
    try {
      for (let i = 0; i < fresh.length; i++) {
        const t = fresh[i];
        setStatus(`Reading details ${i + 1}/${fresh.length}: ${t.name}`);
        let info: { title?: string; location?: string; rating?: string; fide?: boolean } = {};
        try {
          const r = await fetch(`/api/chessresults?info=${t.tnr}`);
          if (r.ok) info = await r.json();
        } catch {}
        const loc = info.location ?? "";
        const city = MH_CITIES.find((c) => c !== "Maharashtra" && new RegExp(`\\b${c}\\b`, "i").test(`${loc} ${t.name}`)) ?? (t.city !== "Maharashtra" ? t.city : loc.split(",")[0] || "");
        const doc: Omit<ChessTournament, "id"> = {
          name: info.title || t.name,
          startDate: t.start,
          endDate: t.end,
          venue: [city, "Maharashtra"].filter(Boolean).join(", "),
          format: info.rating ? (info.fide ? "FIDE rated" : "Not FIDE rated") : "",
          rounds: null,
          points: null,
          rank: "",
          status: "upcoming",
          link: t.url,
          notes: "",
          createdAt: Date.now(),
        };
        await put("chessTournaments", `crup-${t.tnr}`, doc);
        added++;
        await new Promise((r) => setTimeout(r, 600));
      }
      onDone(added ? `${added} new tournament${added === 1 ? "" : "s"} added` : found.size ? "No new tournaments: all are already listed" : `No upcoming tournaments found in Maharashtra${failed ? ` (${failed} searches failed)` : ""}`);
    } catch (e) {
      onDone(saveError(e));
    }
    setStatus("");
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button disabled={busy} className="btn btn-primary" onClick={run}>
        {busy ? "Fetching…" : "Fetch new tournaments"}
      </button>
      <span className="text-sm text-muted">{status || "Upcoming FIDE and non-FIDE rated tournaments in Maharashtra, from chess-results."}</span>
    </div>
  );
}
