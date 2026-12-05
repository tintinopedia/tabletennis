/** Minimal PGN reader for game imports (headers + movetext; no move validation) */
export type PgnGame = { headers: Record<string, string>; moves: string; raw: string };

export function splitPgn(text: string): PgnGame[] {
  const src = text.replace(/\r\n?/g, "\n").replace(/^﻿/, "");
  const out: PgnGame[] = [];
  // a new game starts at a header block that follows movetext (or the start)
  const parts = src.split(/\n\s*\n(?=\s*\[)/);
  let cur = "";
  const flush = () => {
    const raw = cur.trim();
    cur = "";
    if (!raw) return;
    const headers: Record<string, string> = {};
    for (const m of raw.matchAll(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/gm)) headers[m[1]] = m[2].replace(/\\"/g, '"');
    const moves = raw.replace(/^\s*\[.*\]\s*$/gm, "").trim();
    if (Object.keys(headers).length || moves) out.push({ headers, moves, raw });
  };
  for (const p of parts) {
    const hasMoves = p.replace(/^\s*\[.*\]\s*$/gm, "").trim().length > 0;
    cur += (cur ? "\n\n" : "") + p;
    if (hasMoves) flush();
  }
  flush();
  return out;
}

export const pgnDate = (d?: string) => {
  const m = (d ?? "").match(/(\d{4})[.\-/](\d{2}|\?\?)[.\-/](\d{2}|\?\?)/);
  if (!m || m[2] === "??") return "";
  return `${m[1]}-${m[2]}-${m[3] === "??" ? "01" : m[3]}`;
};

/** Short stable id from the parts that identify a game */
export function pgnKey(g: PgnGame) {
  const h = g.headers;
  const s = [h.White, h.Black, h.Date, h.Round, h.Event, g.moves.replace(/\{[^}]*\}|\s+/g, "").slice(0, 400)].join("|");
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = (a * 33) ^ c;
    b = (b * 31) ^ c;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
