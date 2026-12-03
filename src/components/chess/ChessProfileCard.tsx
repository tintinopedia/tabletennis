"use client";
import { ageOf } from "@/lib/player";
import { useChessConfig, useClasses, useCourses, type ChessComSummary } from "@/lib/chess";
import { useChessCom } from "./ChessComPanel";

const fmtSince = (t?: number) => (t ? new Date(t * (t < 1e12 ? 1000 : 1)).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "-");

/** Chess page: player profile, styled like the Table Tennis profile card, with live Chess.com numbers */
export function ChessProfileCard() {
  const { config, chesscom, ready } = useChessConfig();
  const courses = useCourses();
  const classes = useClasses();
  const username = chesscom.username || "tintinopedia";
  const cc = useChessCom(ready ? username : "", 1);
  const d: ChessComSummary | null = cc.data;
  const age = ageOf();
  const rating = (k: string) => d?.ratings.find((r) => r.key === k);
  const name = (id: string) => courses?.find((c) => c.id === id)?.name;
  const openings = config.openingCourses.map(name).filter(Boolean).join(" · ") || "-";
  const coach = classes?.find((c) => c.coach)?.coach ?? "Yuvraj Singh (CircleChess)";
  const show = (n: number | null | undefined) => (cc.loading ? "…" : n == null ? "-" : String(n));
  const facts: [string, string, string?][] = [
    ["Age", `${age.years} yrs ${age.months} mos`],
    ["Chess.com", `@${username}`, d?.profile.url ?? `https://www.chess.com/member/${username}`],
    ["Rapid", show(rating("chess_rapid")?.rating)],
    ["Blitz", show(rating("chess_blitz")?.rating)],
    ["Puzzles (best)", show(d?.puzzles.highest)],
    ["Puzzle Rush (best)", show(d?.puzzles.rushBest)],
    ["Current coach", coach],
    ["On Chess.com since", cc.loading ? "…" : fmtSince(d?.profile.joined)],
    ["Openings", openings],
  ];
  const rates = (d?.ratings ?? []).filter((r) => r.record.w + r.record.l + r.record.d > 0).slice(0, 3);

  return (
    <section className="court-bg relative overflow-hidden rounded-3xl">
      <span aria-hidden className="pointer-events-none absolute -right-24 top-0 h-[140%] w-px rotate-[35deg] bg-gradient-to-b from-transparent via-[#3ddbe6]/60 to-transparent" />
      <span aria-hidden className="pointer-events-none absolute right-24 top-0 h-[140%] w-px rotate-[35deg] bg-gradient-to-b from-transparent via-[#3ddbe6]/30 to-transparent" />
      <div className="relative grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="relative h-[300px] sm:h-[400px] lg:h-auto lg:min-h-[480px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/tintin-chess.jpg"
            alt="Tintin thinking over a position on his chess board"
            className="absolute inset-0 h-full w-full object-cover object-[62%_45%] [mask-image:linear-gradient(to_bottom,black_70%,transparent)] lg:[mask-image:linear-gradient(to_right,black_72%,transparent)]"
          />
        </div>

        <div className="relative -mt-16 p-4 sm:p-6 lg:mt-0 lg:py-8 lg:pl-0 lg:pr-8">
          <div className="rounded-2xl border border-[#3ddbe6]/45 bg-paper/55 p-4 shadow-[0_0_24px_rgba(61,219,230,0.18),inset_0_0_24px_rgba(61,219,230,0.06)] backdrop-blur-sm sm:p-5">
            <div className="border-b border-[#3ddbe6]/25 pb-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7fe6ee]">Chess profile</p>
              <h1 className="font-display text-4xl font-bold uppercase leading-none sm:text-5xl">Tintin</h1>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {facts.map(([k, v, href]) => (
                <div key={k} className={`min-w-0 rounded-xl border border-white/5 bg-card/70 px-3 py-2 ${k === "Current coach" ? "sm:col-span-2" : ""} ${k === "Openings" ? "col-span-2 sm:col-span-3" : ""}`}>
                  <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#7fe6ee]/80">{k}</dt>
                  <dd className="num break-words text-sm font-semibold leading-snug sm:text-base" title={v}>
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {v}
                      </a>
                    ) : (
                      v
                    )}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7fe6ee]">Win rate on Chess.com</p>
            {cc.error ? (
              <p className="mt-2 text-sm text-muted">Chess.com is not answering right now.</p>
            ) : (
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {(rates.length ? rates : [{ key: "x", label: cc.loading ? "Loading…" : "No rated games yet", rating: null, best: null, record: { w: 0, l: 0, d: 0 } }]).map((r) => {
                  const n = r.record.w + r.record.l + r.record.d;
                  const rate = n ? r.record.w / n : null;
                  return (
                    <div key={r.key} className="rounded-xl border border-white/5 bg-card/70 px-3 py-2.5">
                      <div className="flex items-baseline gap-2">
                        <span className="flex-1 text-sm font-semibold">{r.label}</span>
                        <span className="font-display num text-2xl font-bold">{rate == null ? "-" : `${Math.round(rate * 100)}%`}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-card-3">
                        <div className="h-full rounded-full bg-good" style={{ width: `${(rate ?? 0) * 100}%` }} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted">{n ? `${r.record.w} won · ${r.record.l} lost · ${r.record.d} drawn` : "No games yet"}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
