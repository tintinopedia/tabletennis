import { NextResponse } from "next/server";
import { CR_BASE, pageInfo, parseCard, parseSearch, parseTournamentInfo, parseTournamentSearch, searchForm, tournamentSearchForm } from "@/lib/chessResults";

/**
 * Chess-results import for Studio > Chess > Games, in two light steps so no request runs long:
 *   GET /api/chessresults?fide=399112125          -> tournaments found for that FIDE ID
 *   GET /api/chessresults?card=<player card url>  -> that tournament's rounds
 *   GET /api/chessresults?upcoming=Pune          -> upcoming tournaments located in that city
 *   GET /api/chessresults?info=123456            -> location and rating type of a tournament
 * Only chess-results.com player-card links are accepted. Results are cached for an hour.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (tintinopedia.com personal import)";
const get = async (url: string, init: RequestInit = {}) => {
  const r = await fetch(url, { ...init, headers: { "User-Agent": UA, "Accept-Language": "en", ...(init.headers ?? {}) }, redirect: "follow", cache: "no-store" });
  if (!r.ok) throw new Error(`chess-results answered ${r.status}`);
  return r;
};

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const cache = { headers: { "Cache-Control": "s-maxage=3600, stale-while-revalidate=86400" } };
  try {
    const fide = q.get("fide");
    if (fide) {
      if (!/^\d{5,10}$/.test(fide)) return NextResponse.json({ error: "Enter a FIDE ID (digits only)." }, { status: 400 });
      const first = await get(`${CR_BASE}SpielerSuche.aspx?lan=1`);
      // chess-results redirects to a server node (e.g. s2.chess-results.com/...?SNode=S0); post back to that exact page
      const pageUrl = first.url;
      const cookie = (first.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
      const { form, action, fideField } = searchForm(await first.text(), fide);
      const postUrl = action ? new URL(action, pageUrl).toString() : pageUrl;
      await new Promise((r) => setTimeout(r, 1200));
      const res = await get(postUrl, { method: "POST", body: new URLSearchParams(form), headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookie, Referer: pageUrl, Origin: new URL(pageUrl).origin } });
      const html = await res.text();
      const tournaments = parseSearch(html).map((t) => ({ ...t, url: new URL(new URL(t.url).pathname + new URL(t.url).search, res.url).toString() }));
      return NextResponse.json({ tournaments, debug: tournaments.length ? undefined : { pageUrl, postUrl, resultUrl: res.url, fideField, fields: Object.keys(form).length, ...pageInfo(html) } }, tournaments.length ? cache : {});
    }
    // Upcoming tournaments in one city (the client asks city by city, so each call stays short)
    const city = q.get("upcoming");
    if (city) {
      if (!/^[A-Za-z .-]{3,30}$/.test(city)) return NextResponse.json({ error: "Bad city" }, { status: 400 });
      const first = await get(`${CR_BASE}TurnierSuche.aspx?lan=1`);
      const pageUrl = first.url;
      const cookie = (first.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
      const { form, action } = tournamentSearchForm(await first.text(), city);
      const postUrl = action ? new URL(action, pageUrl).toString() : pageUrl;
      const res = await get(postUrl, { method: "POST", body: new URLSearchParams(form), headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookie, Referer: pageUrl, Origin: new URL(pageUrl).origin } });
      const html = await res.text();
      const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
      const tournaments = parseTournamentSearch(html, today, city);
      return NextResponse.json({ tournaments, debug: tournaments.length ? undefined : { postUrl, ...pageInfo(html) } }, cache);
    }
    const tinfo = q.get("info");
    if (tinfo) {
      if (!/^\d{3,9}$/.test(tinfo)) return NextResponse.json({ error: "Bad tournament number" }, { status: 400 });
      const res = await get(`${CR_BASE}tnr${tinfo}.aspx?lan=1&turdet=YES`);
      return NextResponse.json(parseTournamentInfo(await res.text()), cache);
    }
    const card = q.get("card");
    if (card) {
      const u = new URL(card);
      if (!/(^|\.)chess-results\.com$/.test(u.hostname) || !/^\/tnr\d+\.aspx$/i.test(u.pathname) || u.searchParams.get("art") !== "9") return NextResponse.json({ error: "Not a chess-results player card link." }, { status: 400 });
      u.protocol = "https:";
      u.searchParams.set("lan", "1");
      u.searchParams.set("turdet", "YES");
      const res = await get(u.toString());
      return NextResponse.json(parseCard(await res.text()), cache);
    }
    return NextResponse.json({ error: "Pass ?fide= or ?card=" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
