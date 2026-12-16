import { NextResponse } from "next/server";

/**
 * Chess.com Published-Data API (read-only, public, no API key).
 * GET /api/chesscom?u=<username>&months=3 -> compact summary used by the Chess page.
 * Responses are cached for 30 minutes so the site stays well within Chess.com's rate limits.
 * Optional: set CHESSCOM_CONTACT in Vercel (e.g. a contact address) so Chess.com can reach you about traffic.
 */
const API = "https://api.chess.com/pub";
const HEADERS = { "User-Agent": `tintinopedia-chess-journal${process.env.CHESSCOM_CONTACT ? ` (${process.env.CHESSCOM_CONTACT})` : ""}`, Accept: "application/json" };
const DRAW = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);
const LABELS: Record<string, string> = { chess_rapid: "Rapid", chess_blitz: "Blitz", chess_bullet: "Bullet", chess_daily: "Daily" };

type WLD = { w: number; l: number; d: number };
type Side = { username: string; rating?: number; result: string };
type Game = { url: string; end_time: number; pgn?: string; time_class: string; rules: string; eco?: string; white: Side; black: Side; accuracies?: { white?: number; black?: number } };
type StatBlock = { last?: { rating: number }; best?: { rating: number; score?: number }; record?: { win: number; loss: number; draw: number }; highest?: { rating: number }; lowest?: { rating: number } };

async function get<T>(url: string): Promise<T | null> {
  const r = await fetch(url, { headers: HEADERS, next: { revalidate: 300 } });
  if (r.status === 404 || r.status === 410) return null;
  if (!r.ok) throw new Error(`Chess.com answered ${r.status} for ${url.replace(API, "")}`);
  return (await r.json()) as T;
}

const add = (m: WLD, res: "Win" | "Loss" | "Draw") => (res === "Win" ? m.w++ : res === "Loss" ? m.l++ : m.d++);
const blank = (): WLD => ({ w: 0, l: 0, d: 0 });

/** ".../openings/Queens-Pawn-Opening-Accelerated-London-System-2...c5" -> "Queens Pawn Opening Accelerated London System" */
function openingName(eco?: string) {
  if (!eco) return "Unknown";
  const slug = decodeURIComponent(eco.split("/").pop() ?? "");
  const words: string[] = [];
  for (const w of slug.split("-")) {
    if (/\d/.test(w) || w.includes(".")) break;
    words.push(w);
  }
  return words.join(" ") || "Unknown";
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const u = (searchParams.get("u") ?? "").trim().toLowerCase();
  const months = Math.min(6, Math.max(1, Number(searchParams.get("months")) || 3));
  if (!/^[a-z0-9_-]{3,25}$/.test(u)) return NextResponse.json({ error: "Enter a valid Chess.com username." }, { status: 400 });

  try {
    const profile = await get<{ name?: string; avatar?: string; url: string; joined?: number; last_online?: number; league?: string }>(`${API}/player/${u}`);
    if (!profile) return NextResponse.json({ error: `No Chess.com player called "${u}".` }, { status: 404 });
    const [stats, archives] = await Promise.all([get<Record<string, StatBlock>>(`${API}/player/${u}/stats`), get<{ archives: string[] }>(`${API}/player/${u}/games/archives`)]);
    const s = stats ?? {};
    const ratings = Object.entries(LABELS).map(([key, label]) => ({
      key,
      label,
      rating: s[key]?.last?.rating ?? null,
      best: s[key]?.best?.rating ?? null,
      record: { w: s[key]?.record?.win ?? 0, l: s[key]?.record?.loss ?? 0, d: s[key]?.record?.draw ?? 0 },
    }));

    // Monthly archives, one after another (Chess.com asks for serial requests)
    const urls = (archives?.archives ?? []).slice(-months);
    const games: Game[] = [];
    for (const url of urls) {
      const a = await get<{ games: Game[] }>(url);
      games.push(...(a?.games ?? []).filter((g) => g.rules === "chess"));
    }
    games.sort((a, b) => a.end_time - b.end_time);

    const record = blank();
    const byColor = { white: blank(), black: blank() };
    const byClass: Record<string, WLD> = {};
    const series: Record<string, { t: number; rating: number }[]> = {};
    const openings: Record<string, { played: number; record: WLD }> = {};
    const endings = { won: {} as Record<string, number>, lost: {} as Record<string, number>, drawn: {} as Record<string, number> };
    let accSum = 0,
      accN = 0;
    const rows = games.map((g) => {
      const white = g.white.username.toLowerCase() === u;
      const me = white ? g.white : g.black;
      const opp = white ? g.black : g.white;
      const res = me.result === "win" ? "Win" : DRAW.has(me.result) ? "Draw" : "Loss";
      const how = res === "Win" ? opp.result : me.result;
      add(record, res);
      add(white ? byColor.white : byColor.black, res);
      add((byClass[g.time_class] ??= blank()), res);
      if (me.rating) (series[g.time_class] ??= []).push({ t: g.end_time * 1000, rating: me.rating });
      const op = openingName(g.eco);
      const o = (openings[op] ??= { played: 0, record: blank() });
      o.played++;
      add(o.record, res);
      const bucket = res === "Win" ? endings.won : res === "Loss" ? endings.lost : endings.drawn;
      bucket[how] = (bucket[how] ?? 0) + 1;
      const acc = white ? g.accuracies?.white : g.accuracies?.black;
      if (typeof acc === "number") {
        accSum += acc;
        accN++;
      }
      // PGN header: [UTCDate "2026.12.15"] [UTCTime "10:20:30"] is when the game started
      // (older PGNs only have Date + StartTime, also in UTC)
      const d = g.pgn?.match(/\[UTCDate "(\d{4})\.(\d{2})\.(\d{2})"\]/) ?? g.pgn?.match(/\[Date "(\d{4})\.(\d{2})\.(\d{2})"\]/);
      const tm = g.pgn?.match(/\[UTCTime "(\d{2}):(\d{2}):(\d{2})"\]/) ?? g.pgn?.match(/\[StartTime "(\d{2}):(\d{2}):(\d{2})"\]/);
      const start = d && tm ? Date.UTC(+d[1], +d[2] - 1, +d[3], +tm[1], +tm[2], +tm[3]) : null;
      return {
        t: g.end_time * 1000,
        start: start && start <= g.end_time * 1000 ? start : null,
        url: g.url,
        opponent: opp.username,
        oppRating: opp.rating ?? null,
        color: white ? "White" : "Black",
        result: res,
        how,
        cls: g.time_class,
        opening: op,
        accuracy: typeof acc === "number" ? +acc.toFixed(1) : null,
        rating: me.rating ?? null,
      };
    });

    const body = {
      username: u,
      profile: { name: profile.name, avatar: profile.avatar, url: profile.url, joined: profile.joined, lastOnline: profile.last_online, league: profile.league },
      ratings,
      puzzles: { highest: s.tactics?.highest?.rating ?? null, lowest: s.tactics?.lowest?.rating ?? null, rushBest: s.puzzle_rush?.best?.score ?? null },
      games: {
        months: urls.map((x) => x.split("/").slice(-2).join("/")),
        total: games.length,
        record,
        byColor,
        byClass: Object.entries(byClass).map(([cls, r]) => ({ cls, record: r })),
        series: Object.entries(series).map(([cls, points]) => ({ cls, points })),
        openings: Object.entries(openings)
          .map(([name, v]) => ({ name, ...v }))
          .sort((a, b) => b.played - a.played)
          .slice(0, 8),
        endings,
        accuracy: { avg: accN ? +(accSum / accN).toFixed(1) : null, games: accN },
        recent: rows.slice(-100).reverse(),
      },
      fetchedAt: Date.now(),
    };
    return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Could not reach Chess.com." }, { status: 502 });
  }
}
