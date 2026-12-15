"use client";
import { useEffect, useState } from "react";

type Sentinel = { released: boolean; release: () => Promise<void>; addEventListener: (t: "release", f: () => void) => void };
type WakeNav = Navigator & { wakeLock?: { request: (t: "screen") => Promise<Sentinel> } };

/**
 * Keeps the phone screen on while the page is open (Screen Wake Lock API).
 * Browsers drop the lock when the tab is hidden, so it is taken again on return,
 * and on the next tap for phones that refuse it before the first touch.
 */
export function useWakeLock(enabled = true): "on" | "off" | "unsupported" {
  const [state, setState] = useState<"on" | "off" | "unsupported">("off");
  useEffect(() => {
    if (!enabled) return;
    const nav = navigator as WakeNav;
    if (!nav.wakeLock) {
      setState("unsupported");
      return;
    }
    let lock: Sentinel | null = null;
    let alive = true;
    const take = async () => {
      if (!alive || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        lock = await nav.wakeLock!.request("screen");
        if (!alive) {
          lock.release().catch(() => {});
          return;
        }
        setState("on");
        lock.addEventListener("release", () => alive && setState("off"));
      } catch {
        setState("off");
      }
    };
    const onVis = () => document.visibilityState === "visible" && take();
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("pointerdown", take);
    take();
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("pointerdown", take);
      lock?.release().catch(() => {});
    };
  }, [enabled]);
  return state;
}
