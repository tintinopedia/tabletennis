"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import "@fontsource/bangers/400.css";
import "@fontsource/noto-sans-symbols-2/400.css";

const WORDS = ["LOADING", "A", "CHAMPION"];
const PIECES = ["♜", "♞", "♝", "♛", "♚", "♟\uFE0E"]; // chess pieces doing a wave under the ball
const MIN_MS = 900; // long enough to see it, short enough not to annoy
const MAX_MS = 12000; // never block the page for longer than this

const READY_EVENT = "tt:home-ready";
declare global {
  interface Window {
    __ttHomeReady?: boolean;
  }
}
/** Called by Home once everything on it has loaded */
export function signalHomeReady() {
  window.__ttHomeReady = true;
  window.dispatchEvent(new Event(READY_EVENT));
}

/** Full-screen comic loader shown when someone opens the Home page, until all of Home has loaded.
 *  Lives in the layout (above everything) and is rendered on the server, so it is the first thing a visitor sees. */
export function HomeLoader() {
  const path = usePathname();
  const [onHome] = useState(path === "/"); // only for a visit that starts on Home
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (window.__ttHomeReady) setReady(true);
    const on = () => setReady(true);
    window.addEventListener(READY_EVENT, on);
    return () => window.removeEventListener(READY_EVENT, on);
  }, []);
  const [phase, setPhase] = useState<"show" | "fade" | "gone">(path === "/" ? "show" : "gone");
  const [minDone, setMinDone] = useState(false);
  const [fonts, setFonts] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const a = setTimeout(() => setMinDone(true), MIN_MS);
    const b = setTimeout(() => setTimedOut(true), MAX_MS);
    document.fonts?.ready.then(() => setFonts(true)).catch(() => setFonts(true));
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  const done = timedOut || (ready && minDone && fonts);
  useEffect(() => {
    if (done && phase === "show") setPhase("fade");
  }, [done, phase]);
  useEffect(() => {
    if (phase !== "fade") return;
    const t = setTimeout(() => setPhase("gone"), 450);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "gone") return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [phase]);

  if (phase === "gone" || !onHome) return null;
  let n = 0;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading a champion"
      className={`fixed inset-0 z-[300] grid place-items-center overflow-hidden transition-opacity duration-[450ms] ${phase === "fade" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      style={{
        background: "radial-gradient(circle at 50% 42%, #16264a 0%, #0b1324 55%, #070b15 100%)",
      }}
    >
      {/* comic halftone and speed burst */}
      <div aria-hidden className="loader-halftone absolute inset-0 opacity-40" />
      <div aria-hidden className="loader-burst absolute left-1/2 top-[44%] h-[150vmax] w-[150vmax] -translate-x-1/2 -translate-y-1/2" />

      <div className="relative flex flex-col items-center px-4">
        {/* the ball bouncing on its shadow */}
        <div className="relative mb-6 h-24 w-16" aria-hidden>
          <span className="loader-ball absolute left-1/2 top-0 block h-12 w-12 -translate-x-1/2 rounded-full" />
          <span className="loader-shadow absolute bottom-0 left-1/2 block h-2.5 w-12 -translate-x-1/2 rounded-[50%] bg-black/50" />
        </div>

        {/* chess pieces doing a wave, in step with the letters */}
        <div className="mb-6 flex gap-3" aria-hidden>
          {PIECES.map((p, i) => (
            <span key={p} className="loader-piece inline-block" style={{ animationDelay: `${i * 110}ms` }}>
              {p}
            </span>
          ))}
        </div>

        <h1 className="loader-text flex flex-wrap justify-center gap-x-[0.35em] text-center leading-none" style={{ fontFamily: "Bangers, 'Barlow Condensed', system-ui, sans-serif" }}>
          {WORDS.map((w) => (
            <span key={w} className="inline-flex">
              {[...w].map((ch) => {
                const i = n++;
                return (
                  <span key={i} className="loader-letter inline-block" style={{ animationDelay: `${i * 70}ms`, rotate: `${((i * 37) % 9) - 4}deg` }}>
                    {ch}
                  </span>
                );
              })}
            </span>
          ))}
        </h1>
        <p className="mt-5 font-display text-sm font-semibold uppercase tracking-[0.3em] text-[#9fb3d9]">Tintin · My Journal</p>
      </div>
    </div>
  );
}
