"use client";
import { useEffect, useMemo, useState } from "react";
import { subscribe } from "./store";

/** Built-in activities; anything else is a Miscellaneous activity created in Studio */
export const BUILTIN = [
  { id: "tt", name: "Table Tennis", href: "/table-tennis" },
  { id: "chess", name: "Chess", href: "/chess" },
] as const;

export type Activity = { id: string; name: string; description?: string; since?: string; order: number; showOnHome: boolean; createdAt: number };
export const ACH_LEVELS = ["Club", "School", "District", "State", "National", "International", "Online", "Other"] as const;
export type Achievement = {
  id: string;
  activity: string; // "tt" | "chess" | activity id
  title: string;
  date: string;
  event?: string;
  result?: string; // e.g. Gold, 1st place, Grade 3 passed
  level?: (typeof ACH_LEVELS)[number] | "";
  link?: string;
  notes?: string; // shown as the milestone's description
  kind?: (typeof MILESTONE_KINDS)[number];
  video?: string; // optional video link (YouTube etc.)
  image?: string; // optional image (data URL, compressed)
  published: boolean;
  createdAt: number;
};

export function useActivities() {
  const [rows, setRows] = useState<Activity[] | null>(null);
  useEffect(() => subscribe<Activity>("activities", setRows), []);
  return useMemo(() => (rows ? [...rows].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt) : null), [rows]);
}

/** Public visitors see published achievements only; the signed-in account sees all */
export function useAchievements(all: boolean) {
  const [rows, setRows] = useState<Achievement[] | null>(null);
  useEffect(() => subscribe<Achievement>("achievements", setRows, { publishedOnly: !all }), [all]);
  return useMemo(() => (rows ? [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt) : null), [rows]);
}

export const MILESTONE_KINDS = ["Achievement", "Accolade", "Event", "Milestone"] as const;
/** Milestones not tied to one activity (Annual Day, school events) use this activity id */
export const GENERAL = "general";

export function activityName(id: string, acts: Activity[]) {
  if (id === GENERAL) return "Events";
  return BUILTIN.find((b) => b.id === id)?.name ?? acts.find((a) => a.id === id)?.name ?? "Other";
}
