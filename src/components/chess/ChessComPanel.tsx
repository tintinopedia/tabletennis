"use client";
import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { demoChessCom, type ChessComSummary, type WLD } from "@/lib/chess";
import { DEMO_MODE } from "@/lib/firebase";

export function useChessCom(username: string, months: number) {
  const [state, setState] = useState<{ data: ChessComSummary | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: !!username });
  useEffect(() => {
    if (!username) return setState({ data: null, error: null, loading: false });
    if (DEMO_MODE) return setState({ data: demoChessCom(username), error: null, loading: false });
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetch(`/api/chesscom?u=${encodeURIComponent(username)}&months=${months}`)
      .then(async (r) => {
        const j = await r.json();
        if (!live) return;
        if (!r.ok) setState({ data: null, error: j.error ?? "Could not load Chess.com data.", loading: false });
        else setState({ data: j, error: null, loading: false });
      })
      .catch(() => live && setState({ data: null, error: "Could not reach the site's Chess.com connection.", loading: false }));
    return () => {
      live = false;
    };
  }, [username, months]);
  return state;
}

const pct = (r: WLD) => {
  const n = r.w + r.l + r.d;
  return n ? Math.round(((r.w + r.d / 2) / n) * 100) : null;
};
const fmtDay = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const CLS_COLOR: Record<string, string> = { rapid: "#3987e5", blitz: "#d95926", bullet: "#c84fd8", daily: "#199e70" };
const HOW: Record<string, string> = {
  checkmated: "Checkmate",
  resigned: "Resignation",
  timeout: "Time out",
  abandoned: "Abandoned",
  agreed: "Agreed",
  repetition: "Repetition",
  stalemate: "Stalemate",
  insufficient: "Insufficient material",
  "50move": "50-move rule",
  timevsinsufficient: "Time vs insufficient",
};

function Bar({ r }: { r: WLD }) {
  const n = r.w + r.l + r.d || 1;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-card-3">
      <span className="bg-good" style={{ width: `${(r.w / n) * 100}%` }} />
      <span className="bg-muted" style={{ width: `${(r.d / n) * 100}%` }} />
      <span className="bg-bad" style={{ width: `${(r.l / n) * 100}%` }} />
    </div>
  );
}
const WLDText = ({ r }: { r: WLD }) => (
  <span className="num text-xs text-muted">
    {r.w}W · {r.d}D · {r.l}L
  </span>
);

export function ChessComPanel({ data }: { data: ChessComSummary }) {
  const g = data.games;
  const series = g.series.filter((s) => s.points.length > 1);
  const [cls, setCls] = useState(series[0]?.cls ?? "");
  const active = series.find((s) => s.cls === cls) ?? series[0];
  const top = (m: Record<string, number>) =>
    Object.entries(m)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

  return (
    <div className="space-y-4">
      {/* ratings */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {data.ratings.map((r) => (
          <div key={r.key} className="card p-4">
            <p className="eyebrow">{r.label}</p>
            <p className="font-display num mt-1 text-3xl font-bold">{r.rating ?? "-"}</p>
            <p className="text-xs text-muted">{r.best ? `Best ${r.best}` : "No games yet"}</p>
          </div>
        ))}
        <div className="card p-4">
          <p className="eyebrow">Puzzles</p>
          <p className="font-display num mt-1 text-3xl font-bold">{data.puzzles.highest ?? "-"}</p>
          <p className="text-xs text-muted">Highest puzzle rating</p>
        </div>
        <div className="card p-4">
          <p className="eyebrow">Puzzle Rush</p>
          <p className="font-display num mt-1 text-3xl font-bold">{data.puzzles.rushBest ?? "-"}</p>
          <p className="text-xs text-muted">Best score</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* rating trend */}
        <section className="card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display flex-1 text-xl font-bold uppercase">Rating trend</h3>
            {series.map((s) => (
              <button key={s.cls} onClick={() => setCls(s.cls)} className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${active?.cls === s.cls ? "bg-ink text-paper" : "bg-card-2 text-ink-2"}`}>
                {s.cls}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">Rating after each game, last {g.months.length} months</p>
          {active ? (
            <div className="mt-3 h-56">
              <ResponsiveContainer>
                <LineChart data={active.points} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#222e47" vertical={false} />
                  <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={fmtDay} stroke="#7b879b" fontSize={11} tickLine={false} />
                  <YAxis domain={["auto", "auto"]} stroke="#7b879b" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ background: "#161f33", border: "1px solid #2d3b58", borderRadius: 10 }} labelFormatter={(t) => fmtDay(Number(t))} formatter={(v) => [v, "Rating"]} />
                  <Line type="monotone" dataKey="rating" stroke={CLS_COLOR[active.cls] ?? "#3987e5"} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted">Not enough rated games yet.</p>
          )}
        </section>

        {/* results */}
        <section className="card space-y-3 p-5">
          <h3 className="font-display text-xl font-bold uppercase">Results</h3>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">{g.total} games</span>
              <span className="font-display num text-2xl font-bold">{pct(g.record) ?? "-"}%</span>
            </div>
            <Bar r={g.record} />
            <WLDText r={g.record} />
          </div>
          {(["white", "black"] as const).map((c) => (
            <div key={c}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="capitalize">As {c}</span>
                <span className="num font-semibold">{pct(g.byColor[c]) ?? "-"}%</span>
              </div>
              <Bar r={g.byColor[c]} />
            </div>
          ))}
          {g.byClass.map((b) => (
            <div key={b.cls}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="capitalize">{b.cls}</span>
                <WLDText r={b.record} />
              </div>
              <Bar r={b.record} />
            </div>
          ))}
          <p className="text-xs text-muted">Score % counts a draw as half a win. Accuracy {g.accuracy.avg != null ? `${g.accuracy.avg}% average over ${g.accuracy.games} reviewed games` : "appears after games are reviewed on Chess.com"}.</p>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h3 className="font-display text-xl font-bold uppercase">Openings played</h3>
          <ul className="mt-3 space-y-2.5">
            {g.openings.length === 0 && <li className="text-sm text-muted">No games in this period.</li>}
            {g.openings.map((o) => (
              <li key={o.name}>
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
                  <WLDText r={o.record} />
                </div>
                <Bar r={o.record} />
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-5">
          <h3 className="font-display text-xl font-bold uppercase">How games ended</h3>
          <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
            {(
              [
                ["Won by", g.endings.won, "text-good"],
                ["Lost by", g.endings.lost, "text-bad"],
                ["Drawn by", g.endings.drawn, "text-ink-2"],
              ] as const
            ).map(([label, m, cls]) => (
              <div key={label}>
                <p className={`text-xs font-semibold uppercase tracking-wide ${cls}`}>{label}</p>
                <ul className="mt-1 space-y-1">
                  {top(m).length === 0 && <li className="text-muted">-</li>}
                  {top(m).map(([k, v]) => (
                    <li key={k} className="flex justify-between gap-2">
                      <span className="truncate">{HOW[k] ?? k}</span>
                      <span className="num font-semibold">{v}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card p-5">
        <h3 className="font-display text-xl font-bold uppercase">Recent games</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1.5 font-medium">Date</th>
                <th className="font-medium">Opponent</th>
                <th className="font-medium">Colour</th>
                <th className="font-medium">Result</th>
                <th className="font-medium">Opening</th>
                <th className="text-right font-medium">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {g.recent.map((r) => (
                <tr key={r.url + r.t}>
                  <td className="num py-2 text-muted">{fmtDay(r.t)}</td>
                  <td>
                    <a href={r.url} target="_blank" rel="noreferrer" className="hover:underline">
                      {r.opponent}
                    </a>
                    {r.oppRating && <span className="text-muted"> ({r.oppRating})</span>}
                  </td>
                  <td>{r.color}</td>
                  <td>
                    <span className={r.result === "Win" ? "text-good" : r.result === "Loss" ? "text-bad" : "text-ink-2"}>{r.result}</span>
                    <span className="text-xs text-muted"> · {HOW[r.how] ?? r.how}</span>
                  </td>
                  <td className="max-w-[220px] truncate">{r.opening}</td>
                  <td className="num text-right">{r.accuracy ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          Data from the{" "}
          <a href={data.profile.url} target="_blank" rel="noreferrer" className="hover:underline">
            Chess.com profile {data.username}
          </a>
          , refreshed about every 30 minutes. Last fetched {new Date(data.fetchedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.
        </p>
      </section>
    </div>
  );
}
