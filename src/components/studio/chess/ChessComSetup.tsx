"use client";
import { useState } from "react";
import { Field, Toast, Toggle, useToast } from "../../ui";
import { ChessComPanel, useChessCom } from "../../chess/ChessComPanel";
import { put, saveError } from "@/lib/store";
import { useChessConfig, type ChessComConfig } from "@/lib/chess";

const STEPS: [string, string][] = [
  ["Find Ahaan's username", "Open Chess.com, tap his avatar, and copy the name under it (the profile link looks like chess.com/member/USERNAME). No password or API key is needed: Chess.com publishes ratings and finished games for every public profile."],
  ["Enter it below and test", "Type the username, choose how many months of games to analyse (1 to 6), and press Test connection. The site's own server calls api.chess.com and shows exactly what the Chess page will show."],
  ["Save", "Press Save. The username is stored in Firestore (chessConfig/chesscom), so the Chess page reads it for every visitor."],
  ["Nothing to install", "The connection runs inside the website at /api/chesscom on Vercel. Results are cached for 30 minutes, which keeps the site well inside Chess.com's rate limits."],
  ["Optional: contact", "Chess.com asks apps to identify themselves. In Vercel > Project > Settings > Environment Variables you can add CHESSCOM_CONTACT with a contact address, then redeploy."],
];

/** Studio > Chess > Chess.com: guided setup of the public Chess.com API connection */
export function ChessComSetup() {
  const { chesscom, ready } = useChessConfig();
  const [draft, setDraft] = useState<ChessComConfig | null>(null);
  const [test, setTest] = useState<{ u: string; m: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, showToast] = useToast();
  const c = draft ?? chesscom;
  const result = useChessCom(test?.u ?? "", test?.m ?? 3);

  const save = async () => {
    const u = c.username.trim().toLowerCase();
    if (u && !/^[a-z0-9_-]{3,25}$/.test(u)) return setErr("That doesn't look like a Chess.com username (letters, numbers, - and _ only).");
    setErr(null);
    try {
      await put("chessConfig", "chesscom", { ...c, username: u });
      setDraft(null);
      showToast("Chess.com connection saved");
    } catch (e) {
      setErr(saveError(e));
    }
  };

  if (!ready) return <p className="py-10 text-center text-muted">Loading…</p>;
  return (
    <div className="space-y-6">
      <Toast text={toast} />
      <section className="card p-5">
        <h2 className="font-display text-2xl font-bold uppercase">Connect Chess.com</h2>
        <p className="text-sm text-muted">Chess.com&apos;s Published-Data API is public and read-only. Five steps, about two minutes.</p>
        <ol className="mt-4 grid gap-3 md:grid-cols-2">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-xl border border-line bg-card-2/40 p-3">
              <span className="font-display num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ball text-lg font-bold text-white">{i + 1}</span>
              <span>
                <span className="block text-sm font-semibold">{t}</span>
                <span className="block text-xs leading-relaxed text-ink-2">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card grid gap-4 p-5 md:grid-cols-[1fr_160px_auto] md:items-end">
        <Field label="Chess.com username">
          <input className="field w-full px-3 py-2" placeholder="e.g. tintin_chess" value={c.username} onChange={(e) => setDraft({ ...c, username: e.target.value })} />
        </Field>
        <Field label="Months of games">
          <select className="field w-full px-3 py-2" value={c.months} onChange={(e) => setDraft({ ...c, months: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5, 6].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={!c.username.trim()} className="btn btn-ghost" onClick={() => setTest({ u: c.username.trim().toLowerCase(), m: c.months })}>
            Test connection
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 md:col-span-3">
          <Toggle checked={c.show} onChange={(v) => setDraft({ ...c, show: v })} label="Show Chess.com analysis on the public Chess page" />
          {chesscom.username && <span className="text-xs text-muted">Saved: {chesscom.username}</span>}
          {err && <span className="text-sm text-bad">{err}</span>}
        </div>
      </section>

      {test && (
        <section className="space-y-3">
          {result.loading && <p className="card p-5 text-sm text-muted">Calling Chess.com…</p>}
          {result.error && (
            <div className="card border-bad/40 p-5 text-sm">
              <p className="font-semibold text-bad">Connection failed</p>
              <p className="mt-1 text-ink-2">{result.error}</p>
              <p className="mt-2 text-xs text-muted">Check the spelling of the username. If it says the site&apos;s connection could not be reached, the latest code is not deployed yet.</p>
            </div>
          )}
          {result.data && (
            <>
              <p className="rounded-xl bg-good-soft px-4 py-2 text-sm font-semibold text-good">Connected to {result.data.username}. This is what the Chess page will show.</p>
              <ChessComPanel data={result.data} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
