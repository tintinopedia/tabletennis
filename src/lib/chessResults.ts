/** Parsing chess-results.com pages (used by /api/chessresults). Kept separate so it can be tested on saved HTML. */
import * as cheerio from "cheerio";

export const CR_BASE = "https://chess-results.com/";
export type CrTournament = { name: string; url: string; tnr: string; snr: string; date: string };
export type CrRound = { round: number; opponent: string; oppRating: number | null; oppFed: string; color: "White" | "Black" | ""; result: "Win" | "Loss" | "Draw" | ""; raw: string };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Form fields for the player search, with the FIDE ID filled in */
export function searchForm(html: string, fideId: string) {
  const $ = cheerio.load(html);
  const form: Record<string, string> = {};
  $("input").each((_, el) => {
    const name = $(el).attr("name");
    const type = ($(el).attr("type") ?? "text").toLowerCase();
    if (!name || type === "submit" || type === "image" || type === "button" || type === "checkbox" || type === "radio") return;
    form[name] = $(el).attr("value") ?? "";
  });
  $("select").each((_, el) => {
    const name = $(el).attr("name");
    if (name) form[name] = $(el).find("option[selected]").attr("value") ?? $(el).find("option").first().attr("value") ?? "";
  });
  const fideField = Object.keys(form).find((k) => /fide/i.test(k));
  if (!fideField) throw new Error("chess-results changed its search form (no FIDE ID field found)");
  form[fideField] = fideId;
  const button = $("input[type=submit]")
    .toArray()
    .find((el) => /search|such/i.test(`${$(el).attr("value")} ${$(el).attr("name")}`));
  if (button) form[$(button).attr("name")!] = $(button).attr("value") ?? "Search";
  return { form, action: $("form").first().attr("action") ?? "", fideField };
}

export function pageInfo(html: string) {
  const $ = cheerio.load(html);
  return { title: clean($("title").text()), links: $("a[href*='art=9']").length, text: clean($("body").text()).slice(0, 300) };
}

/** Tournaments in the search result: links to the player's card (art=9) */
export function parseSearch(html: string): CrTournament[] {
  const $ = cheerio.load(html);
  const out: CrTournament[] = [];
  const seen = new Set<string>();
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    const m = href.match(/tnr(\d+)\.aspx[^"']*art=9[^"']*/i);
    if (!m) return;
    const url = new URL(href, CR_BASE);
    url.searchParams.set("lan", "1");
    const snr = url.searchParams.get("snr") ?? "";
    const key = `${m[1]}-${snr}`;
    if (seen.has(key)) return;
    seen.add(key);
    const row = $(a).closest("tr");
    const cells = row.find("td").toArray().map((td) => clean($(td).text()));
    const date = cells.map((c) => c.match(/(\d{4})\/(\d{2})\/(\d{2})/)).find(Boolean);
    const linkText = clean($(a).text());
    const name = cells.filter((c) => c !== linkText && !/^\d{4}\/\d{2}\/\d{2}$/.test(c) && !/^\d+$/.test(c)).sort((x, y) => y.length - x.length)[0] || `Tournament ${m[1]}`;
    out.push({ name, url: url.toString(), tnr: m[1], snr, date: date ? `${date[1]}-${date[2]}-${date[3]}` : "" });
  });
  return out;
}

/** Round-by-round table on a player card */
export function parseCard(html: string): { title: string; date: string; endDate: string; rounds: CrRound[] } {
  const $ = cheerio.load(html);
  const title = clean($("h2").first().text());
  const dates = [...clean($("body").text()).matchAll(/(\d{4})\/(\d{2})\/(\d{2})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`).sort();
  const rounds: CrRound[] = [];
  $("table.CRs1").each((_, t) => {
    const rows = $(t).find("tr").toArray();
    if (!rows.length) return;
    const head = $(rows[0])
      .find("th,td")
      .toArray()
      .map((c) => clean($(c).text()).toLowerCase());
    const iRd = head.findIndex((h) => /^rd\.?$|^round$/.test(h));
    const iName = head.findIndex((h) => h === "name");
    const iRes = head.findIndex((h) => /^res\.?$|^result$/.test(h));
    if (iRd < 0 || iName < 0 || iRes < 0) return;
    const iRtg = head.findIndex((h) => /^rtg|^elo|^rating/.test(h));
    const iFed = head.findIndex((h) => /^fed/.test(h));
    for (const r of rows.slice(1)) {
      const tds = $(r).find("td").toArray();
      const cell = (i: number) => (i >= 0 && tds[i] ? clean($(tds[i]).text()) : "");
      const rd = Number(cell(iRd));
      const opp = cell(iName);
      if (!rd || !opp || /bye|not paired|spielfrei|kampflos/i.test(opp)) continue;
      const html = $(r).html() ?? "";
      const color: CrRound["color"] = /Farbew/i.test(html) ? "White" : /Farbes/i.test(html) ? "Black" : "";
      const res = cell(iRes).replace(/\s/g, "");
      const result: CrRound["result"] = /^(1|\+)$/.test(res) ? "Win" : /^(0|-)$/.test(res) ? "Loss" : /^(½|1\/2|0\.5|0,5)$/.test(res) ? "Draw" : "";
      const rtg = Number(cell(iRtg).replace(/\D/g, ""));
      rounds.push({ round: rd, opponent: opp, oppRating: rtg > 0 ? rtg : null, oppFed: cell(iFed), color, result, raw: res });
    }
  });
  return { title, date: dates[0] ?? "", endDate: dates[dates.length - 1] ?? "", rounds };
}

/* ---------------------------- upcoming tournaments ---------------------------- */
import { MH_CITIES, type CrUpcoming } from "./chessCities";
export { MH_CITIES, type CrUpcoming };

/** Fill a chess-results search form by the visible label of each row */
function formByLabels(html: string, values: { label: RegExp; value?: string; pick?: (opts: { v: string; t: string }[]) => string }[]) {
  const $ = cheerio.load(html);
  const form: Record<string, string> = {};
  $("input").each((_, el) => {
    const name = $(el).attr("name");
    const type = ($(el).attr("type") ?? "text").toLowerCase();
    if (!name || ["submit", "image", "button", "checkbox", "radio"].includes(type)) return;
    form[name] = $(el).attr("value") ?? "";
  });
  $("select").each((_, el) => {
    const name = $(el).attr("name");
    if (name) form[name] = $(el).find("option[selected]").attr("value") ?? $(el).find("option").first().attr("value") ?? "";
  });
  for (const want of values) {
    const row = $("tr")
      .toArray()
      .find((tr) => want.label.test(clean($(tr).children("td,th").first().text())));
    if (!row) continue;
    const input = $(row).find("input[type=text],input:not([type])").first();
    const select = $(row).find("select").first();
    if (select.length && want.pick) {
      const opts = select.find("option").toArray().map((o) => ({ v: $(o).attr("value") ?? "", t: clean($(o).text()) }));
      form[select.attr("name")!] = want.pick(opts);
    } else if (input.length && want.value != null) form[input.attr("name")!] = want.value;
  }
  const button = $("input[type=submit]")
    .toArray()
    .find((el) => /search|such/i.test(`${$(el).attr("value")} ${$(el).attr("name")}`));
  if (button) form[$(button).attr("name")!] = $(button).attr("value") ?? "Search";
  return { form, action: $("form").first().attr("action") ?? "" };
}

export function tournamentSearchForm(html: string, location: string) {
  return formByLabels(html, [
    { label: /^location/i, value: location },
    { label: /^country/i, pick: (o) => (o.find((x) => x.v === "IND" || /^india\b|\(IND\)|^IND\b/i.test(x.t)) ?? o[0]).v },
    { label: /maximum number of lines/i, pick: (o) => o.reduce((a, b) => (Number(b.v) > Number(a.v) ? b : a), o[0]).v },
    { label: /^sort/i, pick: (o) => (o.find((x) => /end.*desc|desc.*end/i.test(x.t)) ?? o.find((x) => /date/i.test(x.t)) ?? o[0]).v },
  ]);
}

/** Tournaments in a search result whose end date is today or later */
export function parseTournamentSearch(html: string, today: string, city: string): CrUpcoming[] {
  const $ = cheerio.load(html);
  const out = new Map<string, CrUpcoming>();
  $("tr").each((_, tr) => {
    const a = $(tr).find("a[href*='tnr']").first();
    const m = (a.attr("href") ?? "").match(/tnr(\d+)\.aspx/i);
    if (!m || out.has(m[1])) return;
    const dates = [...clean($(tr).text()).matchAll(/(\d{4})\/(\d{2})\/(\d{2})/g)].map((d) => `${d[1]}-${d[2]}-${d[3]}`);
    if (!dates.length) return;
    const start = dates[0];
    const end = dates[1] ?? dates[0];
    if (end < today) return;
    out.set(m[1], { tnr: m[1], name: clean(a.text()), start, end, url: `https://chess-results.com/tnr${m[1]}.aspx?lan=1`, city });
  });
  return [...out.values()];
}

/** Tournament info page: label/value rows (Location, Rating calculation, Date, ...) */
export function parseTournamentInfo(html: string) {
  const $ = cheerio.load(html);
  const info: Record<string, string> = {};
  $("tr").each((_, tr) => {
    const tds = $(tr).children("td");
    if (tds.length !== 2) return;
    const k = clean($(tds[0]).text()).replace(/:$/, "");
    const v = clean($(tds[1]).text());
    if (k && v && k.length < 40 && !info[k]) info[k] = v;
  });
  const title = clean($("h2").first().text());
  const pick = (re: RegExp) => Object.entries(info).find(([k]) => re.test(k))?.[1] ?? "";
  const rating = pick(/rating calculation|elo calculation/i);
  return { title, location: pick(/^location|^place|^venue|^ort/i), rating, fide: /international|fide/i.test(rating), date: pick(/^date/i) };
}
