"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/* Minimal Web Bluetooth typings (not in the TS DOM lib). */
type Char = EventTarget & { value?: DataView; startNotifications: () => Promise<Char>; readValue: () => Promise<DataView> };
type Server = { connected: boolean; disconnect: () => void; getPrimaryService: (s: string) => Promise<{ getCharacteristic: (c: string) => Promise<Char> }> };
type Dev = EventTarget & { name?: string; gatt?: Server & { connect: () => Promise<Server> } };
type BtNav = Navigator & { bluetooth?: { requestDevice: (o: object) => Promise<Dev> } };

/** Standard Heart Rate Measurement value (0x2A37). */
const parseHr = (dv: DataView) => (dv.getUint8(0) & 1 ? dv.getUint16(1, true) : dv.getUint8(1));

export type HeartRate = {
  supported: boolean;
  status: "idle" | "connecting" | "live" | "error";
  msg: string;
  name: string;
  battery: number | null;
  bpm: number | null;
  /** latest reading, readable from timers without re-rendering */
  latest: React.RefObject<number | null>;
  connect: () => Promise<void>;
  disconnect: () => void;
};

/** One Bluetooth heart rate strap for the page (Chrome on Android, Bluefy on iPhone/iPad). */
export function useHeartRate(): HeartRate {
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState<HeartRate["status"]>("idle");
  const [msg, setMsg] = useState("");
  const [name, setName] = useState("");
  const [bpm, setBpm] = useState<number | null>(null);
  const [battery, setBattery] = useState<number | null>(null);
  const latest = useRef<number | null>(null);
  const dev = useRef<Dev | null>(null);

  useEffect(() => {
    setSupported(!!(navigator as BtNav).bluetooth);
    return () => {
      if (dev.current?.gatt?.connected) dev.current.gatt.disconnect();
    };
  }, []);

  const connect = useCallback(async () => {
    const bt = (navigator as BtNav).bluetooth;
    if (!bt) return;
    try {
      setStatus("connecting");
      setMsg("");
      const d = await bt.requestDevice({ filters: [{ services: ["heart_rate"] }], optionalServices: ["battery_service"] });
      dev.current = d;
      d.addEventListener("gattserverdisconnected", () => {
        latest.current = null;
        setBpm(null);
        setStatus("idle");
        setMsg("Strap disconnected. Tap Connect to pair again. A running drill keeps timing.");
      });
      const srv = await d.gatt!.connect();
      const ch = await (await srv.getPrimaryService("heart_rate")).getCharacteristic("heart_rate_measurement");
      ch.addEventListener("characteristicvaluechanged", (e) => {
        const v = (e.target as Char).value;
        if (!v) return;
        const hr = parseHr(v);
        if (hr < 30 || hr > 240) return;
        latest.current = hr;
        setBpm(hr);
      });
      await ch.startNotifications();
      try {
        const b = await (await srv.getPrimaryService("battery_service")).getCharacteristic("battery_level");
        setBattery((await b.readValue()).getUint8(0));
      } catch {}
      setName(d.name || "Heart rate strap");
      setStatus("live");
    } catch (e) {
      const err = e as Error;
      setStatus(err.name === "NotFoundError" ? "idle" : "error");
      setMsg(err.name === "NotFoundError" ? "" : `Could not connect: ${err.message}`);
    }
  }, []);
  const disconnect = useCallback(() => {
    if (dev.current?.gatt?.connected) dev.current.gatt.disconnect();
  }, []);

  return { supported, status, msg, name, battery, bpm, latest, connect, disconnect };
}

/** Connection bar shown above the drills. */
export function HrBar({ hr, hint = "Tap Start on a drill to record it." }: { hr: HeartRate; hint?: string }) {
  if (!hr.supported)
    return (
      <div className="mt-4 rounded-xl border border-line bg-card p-3 text-sm text-ink-2">
        ♥ Live heart rate needs Chrome (on a Mac, PC or Android) or the Bluefy browser on iPhone/iPad.
      </div>
    );
  const live = hr.status === "live";
  return (
    <div className="mt-4 rounded-xl border border-critical/30 bg-card p-3">
      <div className="flex items-center gap-3">
        <span className={`text-2xl text-brand ${live ? "animate-pulse" : ""}`} aria-hidden>
          ♥
        </span>
        <div className="flex flex-1 items-baseline gap-1">
          <b className="num font-display text-4xl leading-none">{live && hr.bpm ? hr.bpm : "--"}</b>
          <span className="text-sm text-muted">bpm</span>
        </div>
        {live ? (
          <button onClick={hr.disconnect} className="btn btn-ghost shrink-0">
            Disconnect
          </button>
        ) : (
          <button onClick={hr.connect} disabled={hr.status === "connecting"} className="btn shrink-0 bg-brand text-white">
            {hr.status === "connecting" ? "Connecting…" : "Connect HR strap"}
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        {live
          ? `Live from ${hr.name}${hr.battery != null ? ` · battery ${hr.battery}%` : ""}. ${hint}`
          : hr.msg || "Wear the strap, wet the pads, close other apps using it, then tap Connect."}
      </p>
    </div>
  );
}

export const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
