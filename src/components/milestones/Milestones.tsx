"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { youtubeId } from "@/lib/plan";
import { GENERAL, activityName, useAchievements, useActivities, type Achievement } from "@/lib/activities";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ACT_CLS: Record<string, string> = { tt: "bg-ball/15 text-ball", chess: "bg-[#0b8043]/25 text-[#a7e3bf]", [GENERAL]: "bg-table/20 text-[#8fbcf3]" };
const KIND_CLS: Record<string, string> = { Achievement: "bg-warn-soft text-warn", Accolade: "bg-warn-soft text-warn", Event: "bg-table/20 text-[#8fbcf3]", Milestone: "bg-card-3 text-ink-2" };
const Tag = ({ cls, children }: { cls: string; children: React.ReactNode }) => <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${cls}`}>{children}</span>;

/** Home: every published milestone (achievements, accolades, events) on one timeline, newest first, with a year/month rail */
export function Milestones() {
  const { user } = useAuth();
  const rows = useAchievements(!!user);
  const acts = useActivities() ?? [];
  const [filter, setFilter] = useState("all");
  const [active, setActive] = useState<string | null>(null);
  const [zoom, setZoom] = useState<Achievement | null>(null);
  const [play, setPlay] = useState<{ id: string; title: string } | null>(null);
  const feed = useRef<HTMLDivElement>(null);

  const list = useMemo(() => (rows ?? []).filter((a) => (user ? true : a.published) && (filter === "all" || a.activity === filter)), [rows, filter, user]);
  const groups = useMemo(() => {
    const m = new Map<string, Achievement[]>();
    for (const a of list) {
      const k = a.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return [...m.entries()];
  }, [list]);
  const years = useMemo(() => {
    const y = new Map<string, { key: string; month: number; n: number }[]>();
    for (const [k, items] of groups) y.set(k.slice(0, 4), [...(y.get(k.slice(0, 4)) ?? []), { key: k, month: Number(k.slice(5, 7)) - 1, n: items.length }]);
    return [...y.entries()];
  }, [groups]);
  const filters = [["all", "All"], ...[...new Set((rows ?? []).map((a) => a.activity))].map((id) => [id, activityName(id, acts)])];
  const current = active ?? groups[0]?.[0];

  const jump = (key: string) => {
    const el = feed.current?.querySelector<HTMLElement>(`[data-month="${key}"]`);
    if (el && feed.current) feed.current.scrollTo({ top: el.offsetTop - feed.current.offsetTop, behavior: "smooth" });
    setActive(key);
  };
  const onScroll = () => {
    const f = feed.current;
    if (!f) return;
    const heads = [...f.querySelectorAll<HTMLElement>("[data-month]")];
    const top = f.scrollTop + 8;
    let k = heads[0]?.dataset.month;
    for (const h of heads) if (h.offsetTop - f.offsetTop <= top) k = h.dataset.month;
    if (k && k !== active) setActive(k);
  };

  if (!rows) return null;
  return (
    <section aria-labelledby="milestones-title" id="milestones" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="milestones-title" className="font-display text-2xl font-bold uppercase tracking-wide">
            Milestones
          </h2>
          <p className="text-sm text-ink-2">Achievements, accolades and big days. Jump to any year or month.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.length > 2 &&
            filters.map(([k, label]) => (
              <button key={k} onClick={() => (setFilter(k), setActive(null), feed.current?.scrollTo({ top: 0 }))} className={`rounded-full border px-3 py-1 text-xs font-medium transition ${filter === k ? "border-ink bg-ink text-paper" : "border-line-2 text-ink-2 hover:text-ink"}`}>
                {label}
              </button>
            ))}
          {user && (
            <Link href="/studio" className="ml-1 text-sm font-medium text-[#8fbcf3] hover:underline">
              Add in Studio
            </Link>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        {list.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Milestones will appear here as they are published.</p>
        ) : (
          <div className="flex flex-col md:flex-row">
            {/* year / month rail */}
            <nav aria-label="Jump to month" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line p-3 md:max-h-[600px] md:w-48 md:shrink-0 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-4">
              {years.map(([y, months]) => (
                <div key={y} className="flex shrink-0 items-center gap-1 md:block">
                  <p className="font-display px-2 text-xl font-bold md:mt-2 md:px-0 md:text-2xl">{y}</p>
                  {months.map((m) => (
                    <button key={m.key} onClick={() => jump(m.key)} className={`flex shrink-0 items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm transition md:w-full ${current === m.key ? "bg-card-2 text-ink shadow-[inset_3px_0_0_var(--color-ball)]" : "text-ink-2 hover:text-ink"}`}>
                      <span className="md:hidden">{MONTHS[m.month].slice(0, 3)}</span>
                      <span className="hidden md:inline">{MONTHS[m.month]}</span>
                      <span className="num text-xs text-muted">{m.n}</span>
                    </button>
                  ))}
                </div>
              ))}
            </nav>

            {/* feed */}
            <div ref={feed} onScroll={onScroll} className="relative max-h-[600px] flex-1 overflow-y-auto p-4 sm:p-5">
              {groups.map(([key, items]) => (
                <div key={key} data-month={key} className="mb-4 last:mb-0">
                  <h3 className="font-display mb-3 flex items-center gap-3 text-lg font-bold uppercase text-muted after:h-px after:flex-1 after:bg-line">
                    {MONTHS[Number(key.slice(5, 7)) - 1]} {key.slice(0, 4)}
                  </h3>
                  <ul className="space-y-3">
                    {items.map((a) => {
                      const d = new Date(a.date + "T00:00:00");
                      const yt = a.video ? youtubeId(a.video) : null;
                      return (
                        <li key={a.id} className="grid grid-cols-[56px_minmax(0,1fr)] gap-3 rounded-2xl border border-line bg-card p-3 sm:grid-cols-[64px_minmax(0,1fr)_auto] sm:gap-4 sm:p-4">
                          <div className="rounded-xl bg-card-2 py-2 text-center">
                            <span className="font-display num block text-3xl font-bold leading-none">{d.getDate()}</span>
                            <span className="text-[11px] uppercase text-muted">{d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap gap-1.5">
                              <Tag cls={ACT_CLS[a.activity] ?? "bg-card-3 text-ink-2"}>{activityName(a.activity, acts)}</Tag>
                              {a.activity !== GENERAL || (a.kind && a.kind !== "Event") ? <Tag cls={KIND_CLS[a.kind ?? "Achievement"]}>{a.kind ?? "Achievement"}</Tag> : null}
                              {a.result && <Tag cls="bg-ball/15 text-ball">{a.result}</Tag>}
                              {user && !a.published && <Tag cls="bg-card-3 text-muted">Hidden</Tag>}
                            </div>
                            <h4 className="mt-1.5 text-lg font-semibold leading-snug">{a.title}</h4>
                            {(a.event || a.level) && <p className="text-xs text-muted">{[a.event, a.level].filter(Boolean).join(" · ")}</p>}
                            {a.notes && <p className="mt-1 whitespace-pre-line text-sm text-ink-2">{a.notes}</p>}
                            <div className="mt-2 flex flex-wrap gap-3 text-sm">
                              {a.video && !yt && (
                                <a href={a.video} target="_blank" rel="noopener noreferrer" className="font-medium text-[#8fbcf3] hover:underline">
                                  ▶ Watch video
                                </a>
                              )}
                              {a.link && (
                                <a href={a.link} target="_blank" rel="noopener noreferrer" className="font-medium text-[#8fbcf3] hover:underline">
                                  View link
                                </a>
                              )}
                            </div>
                          </div>
                          {(a.image || yt) && (
                            <div className="col-span-2 flex flex-col gap-2 sm:col-span-1 sm:w-56">
                              {yt && (
                                <button onClick={() => setPlay({ id: yt, title: a.title })} className="group relative overflow-hidden rounded-xl bg-black" aria-label={`Play video: ${a.title}`}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" loading="lazy" className="h-40 w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-100 sm:h-28" />
                                  <span className="absolute inset-0 grid place-items-center">
                                    <span className="grid h-11 w-16 place-items-center rounded-xl bg-[#ff0033] shadow-lg transition group-hover:scale-110 sm:h-9 sm:w-12">
                                      <svg viewBox="0 0 24 24" width="18" height="18" fill="#fff" aria-hidden>
                                        <path d="M8 5v14l11-7z" />
                                      </svg>
                                    </span>
                                  </span>
                                </button>
                              )}
                              {a.image && (
                                <button onClick={() => setZoom(a)} className="overflow-hidden rounded-xl" aria-label={`Enlarge picture: ${a.title}`}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={a.image} alt={a.title} className="h-40 w-full object-cover transition hover:scale-105 sm:h-28" />
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {play && (
        <div role="dialog" aria-label={play.title} className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4" onClick={() => setPlay(null)}>
          <div className="aspect-video w-full max-w-4xl overflow-hidden rounded-2xl bg-black shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${play.id}?autoplay=1&rel=0`}
              title={play.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <p className="mt-3 text-sm text-ink-2">{play.title} · tap outside to close</p>
        </div>
      )}

      {zoom?.image && (
        <div role="dialog" aria-label={zoom.title} className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom.image} alt={zoom.title} className="max-h-[85vh] max-w-full rounded-2xl" />
          <p className="mt-3 text-sm text-ink-2">{zoom.title} · tap to close</p>
        </div>
      )}
    </section>
  );
}
