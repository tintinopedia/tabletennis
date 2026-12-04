"use client";
import { holidayOn } from "@/lib/holidays";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Toast, useToast } from "@/components/ui";
import {
  BlockList,
  CompletedEdit,
  NotAttended,
  PracticeUpdate,
  fmtSlot,
  useBlockConfirm,
  AREA_CLS,
} from "@/components/chess/Blocks";
import { ChessComPanel, useChessCom } from "@/components/chess/ChessComPanel";
import { ChessProfileCard } from "@/components/chess/ChessProfileCard";
import { GamesTab } from "@/components/chess/GamesTab";
import { FetchUpcoming } from "@/components/chess/FetchUpcoming";
import { put, remove, saveError } from "@/lib/store";
import { fmtDate, todayIso } from "@/lib/analytics";
import {
  courseProgress,
  describeBlock,
  schedule,
  useAbsences,
  useChessConfig,
  useClasses,
  useCourses,
  useGames,
  usePlan,
  useTournaments,
  type ChessClass,
} from "@/lib/chess";

const TABS = [
  ["practice", "Practice"],
  ["class", "Class"],
  ["games", "Games"],
  ["tournaments", "Tournaments"],
  ["chesscom", "Chess.com"],
] as const;
type Tab = (typeof TABS)[number][0];
const dLong = (iso: string) =>
  fmtDate(iso, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export default function ChessPage() {
  const { user } = useAuth();
  const courses = useCourses();
  const plan = usePlan();
  const absences = useAbsences();
  const classes = useClasses();
  const games = useGames();
  const tournaments = useTournaments();
  const { config, chesscom, ready } = useChessConfig();
  const cc = useChessCom(
    chesscom.show || user ? chesscom.username || "tintinopedia" : "",
    chesscom.months,
  );
  const [tab, setTab] = useState<Tab>("practice");
  const [toast, showToast] = useToast();
  const confirm = useBlockConfirm(showToast);
  const [editing, setEditing] = useState<string | null>(null);

  const sched = useMemo(
    () => schedule(plan ?? [], absences ?? [], config),
    [plan, absences, config],
  );
  if (
    !courses ||
    !plan ||
    !absences ||
    !classes ||
    !games ||
    !tournaments ||
    !ready
  )
    return (
      <p className="py-20 text-center text-muted">Loading the chess journal…</p>
    );

  const today = todayIso();
  const done = sched.filter((s) => s.status !== "pending");
  const pending = sched.filter((s) => s.status === "pending");
  const current = pending[0];
  const attended = done.length;
  const missed = absences.length;
  const attendance =
    attended + missed
      ? Math.round((attended / (attended + missed)) * 100)
      : null;
  const minutes = done.reduce(
    (a, s) =>
      a +
      s.blocks.reduce(
        (b, x, i) =>
          b + ((s.coverage?.[i] ?? s.status === "covered") ? x.minutes : 0),
        0,
      ),
    0,
  );
  const progress = courseProgress(courses, plan);
  const notCovered = done.flatMap((s) =>
    s.blocks
      .map((b, i) => ({ s, b, i }))
      .filter(
        ({ s, i }) => s.status === "partial" && s.coverage?.[i] === false,
      ),
  );
  const nextClass =
    classes.find((c) => c.status === "upcoming" && c.date >= today) ??
    classes.find((c) => c.status === "upcoming");
  const log = [
    ...done.map((s) => ({ date: s.slotDate, s })),
    ...absences.map((a) => ({ date: a.date, a })),
  ].sort((x, y) => y.date.localeCompare(x.date));
  const ccRapid = cc.data?.ratings.find((r) => r.key === "chess_rapid")?.rating;

  return (
    <div className="space-y-6 pt-6">
      <Toast text={toast} />
      <ChessProfileCard />
      <section className="court-bg relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7fe6ee]">
          Chess journal
        </p>
        <h1 className="font-display text-4xl font-bold uppercase leading-none sm:text-5xl">
          Tintin at the board
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          Coach classes, practice sessions on openings, middlegame tactics and
          endgames, games and tournaments.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <Tile
            label="Practice done"
            value={String(attended)}
            sub={`${Math.round(minutes / 6) / 10} hours of practice`}
          />
          <Tile
            label="Attendance"
            value={attendance == null ? "-" : `${attendance}%`}
            sub={`${missed} missed`}
          />
          <Tile
            label="Up next"
            value={current ? fmtSlot(current.slotDate) : "-"}
            sub={current ? `Session #${current.seq}` : "Nothing planned"}
          />
          <Tile
            label={ccRapid ? "Chess.com rapid" : "Next class"}
            value={
              ccRapid ? String(ccRapid) : nextClass ? nextClass.number : "-"
            }
            sub={
              ccRapid
                ? `@${cc.data?.username}`
                : nextClass
                  ? `${fmtDate(nextClass.date)} · ${nextClass.topic}`
                  : "Nothing scheduled"
            }
          />
        </div>
      </section>

      <div
        className="no-scrollbar sticky top-[53px] z-20 flex gap-1 overflow-x-auto rounded-full border border-line bg-paper/90 p-1 backdrop-blur md:top-[68px] md:w-fit"
        role="tablist"
      >
        {TABS.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`flex-1 shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition md:flex-none ${tab === k ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "practice" && (
        <div className="space-y-6">
          {/* Now */}
          <section className="card p-5">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="font-display flex-1 text-2xl font-bold uppercase">
                {current?.due ? "Due now" : "Next practice"}
              </h2>
              {user && (
                <Link
                  href="/studio?section=chess&tab=sessions"
                  className="text-sm font-medium text-[#8fbcf3] hover:underline"
                >
                  Plan in Studio
                </Link>
              )}
            </div>
            {current ? (
              <>
                <p className="text-sm text-muted">
                  Session #{current.seq} ·{" "}
                  {current.slotDate
                    ? dLong(current.slotDate)
                    : "Add practice slots in Studio"}{" "}
                  {current.slotTime && `· ${current.slotTime}`}
                </p>
                <div className="mt-3">
                  <BlockList
                    item={current}
                    courses={courses}
                    busy={confirm.busy}
                    onToggle={
                      user ? (i, v) => confirm.toggle(current, i, v) : undefined
                    }
                  />
                </div>
                {user && (
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <p className="flex-1 text-xs text-muted">
                      Switch each part to Done as you finish it. When every part
                      is done, the session moves to Completed.
                    </p>
                    <NotAttended item={current} onDone={showToast} />
                  </div>
                )}
                {user ? (
                  <PracticeUpdate
                    key={current.id + current.slotDate}
                    item={current}
                    courses={courses}
                    onDone={showToast}
                  />
                ) : (
                  current.due && (
                    <p className="mt-3 text-xs text-muted">
                      Ahaan updates this after the session.
                    </p>
                  )
                )}
              </>
            ) : (
              <p className="py-6 text-center text-sm text-muted">
                No practice sessions planned yet.
              </p>
            )}
          </section>

          {/* Course progress */}
          <section className="card p-5">
            <h2 className="font-display text-2xl font-bold uppercase">
              What&apos;s covered
            </h2>
            <p className="text-sm text-muted">
              Chapters and sections done in each course, and what comes next.
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {progress.map(
                ({ course, total, covered, sessions, remaining }) => (
                  <div
                    key={course.id}
                    className="rounded-xl border border-line bg-card-2/40 p-4"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${AREA_CLS[course.area]}`}
                      >
                        {course.area}
                      </span>
                      <span className="num ml-auto text-xs text-muted">
                        {sessions} session{sessions === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="mt-2 font-semibold">
                      {course.url ? (
                        <a
                          href={course.url}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                        >
                          {course.name}
                        </a>
                      ) : (
                        course.name
                      )}
                    </p>
                    {total ? (
                      <>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card-3">
                          <div
                            className="h-full rounded-full bg-good"
                            style={{ width: `${(covered / total) * 100}%` }}
                          />
                        </div>
                        <p className="num mt-1 text-xs text-muted">
                          {covered} of {total} done
                        </p>
                        {remaining[0] && (
                          <p className="mt-2 text-xs text-ink-2">
                            Next: {remaining[0].label}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1 text-xs text-muted">
                        Ongoing course, tracked by sessions
                      </p>
                    )}
                  </div>
                ),
              )}
            </div>
            {notCovered.length > 0 && (
              <div className="mt-4 rounded-xl border border-warn/40 bg-warn-soft p-3">
                <p className="text-sm font-semibold text-warn">
                  Planned but not covered
                </p>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {notCovered.map(({ s, b, i }) => {
                    const d = describeBlock(b, courses);
                    return (
                      <li key={`${s.id}-${i}`}>
                        {fmtSlot(s.slotDate)}: {d.course}
                        {d.detail && ` (${d.detail})`}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Upcoming */}
            <section className="card p-5">
              <h2 className="font-display text-2xl font-bold uppercase">
                Upcoming
              </h2>
              <p className="text-sm text-muted">
                A missed session moves to the next slot, so these dates can
                shift.{user ? " Confirm each part when it is done." : ""}
              </p>
              <ol className="mt-3 divide-y divide-line">
                {pending.slice(1, 9).map((s) => (
                  <li key={s.id} className="flex gap-3 py-3">
                    <span className="w-24 shrink-0 text-sm">
                      <span className="block font-semibold">
                        {fmtSlot(s.slotDate)}
                      </span>
                      <span className="text-xs text-muted">#{s.seq}</span>
                      {holidayOn(s.slotDate) && (
                        <span
                          className="mt-0.5 block text-[10px] font-semibold text-warn"
                          title={holidayOn(s.slotDate)}
                        >
                          Bank holiday
                        </span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <BlockList
                        item={s}
                        courses={courses}
                        busy={confirm.busy}
                        onToggle={
                          user ? (i, v) => confirm.toggle(s, i, v) : undefined
                        }
                      />
                      {user && (
                        <div className="mt-2 flex justify-end">
                          <NotAttended item={s} onDone={showToast} />
                        </div>
                      )}
                    </div>
                  </li>
                ))}
                {pending.length <= 1 && (
                  <li className="py-6 text-center text-sm text-muted">
                    Nothing else planned yet.
                  </li>
                )}
              </ol>
            </section>

            {/* Done log */}
            <section className="card p-5">
              <h2 className="font-display text-2xl font-bold uppercase">
                Completed
              </h2>
              <p className="text-sm text-muted">
                Sessions Ahaan has updated, with his notes.
              </p>
              <ol className="mt-3 divide-y divide-line">
                {log.length === 0 && (
                  <li className="py-6 text-center text-sm text-muted">
                    No sessions recorded yet.
                  </li>
                )}
                {log.slice(0, 12).map((r) =>
                  "a" in r && r.a ? (
                    <li key={`a${r.a.id}`} className="flex gap-3 py-3 text-sm">
                      <span className="w-24 shrink-0 font-semibold">
                        {fmtSlot(r.a.date)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad">
                          Not attended
                        </span>
                        {r.a.note && (
                          <span className="mt-1 block text-ink-2">
                            “{r.a.note}”
                          </span>
                        )}
                        {user && (
                          <button
                            className="ml-2 text-xs font-semibold text-[#8fbcf3] hover:underline"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Undo "not attended" on ${fmtSlot(r.a!.date)}? The session goes back to that day.`,
                                )
                              )
                                remove("chessAbsences", r.a!.id).then(
                                  () =>
                                    showToast(
                                      "Undone. The session is back on that day.",
                                    ),
                                  (e) => showToast(saveError(e)),
                                );
                            }}
                          >
                            Undo
                          </button>
                        )}
                      </span>
                    </li>
                  ) : (
                    "s" in r &&
                    r.s && (
                      <li key={r.s.id} className="flex gap-3 py-3">
                        <span className="w-24 shrink-0 text-sm">
                          <span className="block font-semibold">
                            {fmtSlot(r.s.slotDate)}
                          </span>
                          <span className="text-xs text-muted">#{r.s.seq}</span>
                        </span>
                        <div className="min-w-0 flex-1">
                          {editing === r.s.id ? (
                            <CompletedEdit
                              item={r.s}
                              courses={courses}
                              onClose={() => setEditing(null)}
                              onDone={showToast}
                            />
                          ) : (
                            <>
                              <BlockList
                                item={r.s}
                                courses={courses}
                                showCoverage
                              />
                              {r.s.notes && (
                                <p className="mt-1.5 text-sm text-ink-2">
                                  “{r.s.notes}”
                                </p>
                              )}
                              {user && (
                                <button
                                  className="mt-1.5 text-xs font-semibold text-[#8fbcf3] hover:underline"
                                  onClick={() => setEditing(r.s!.id)}
                                >
                                  Edit
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </li>
                    )
                  ),
                )}
              </ol>
            </section>
          </div>
        </div>
      )}

      {tab === "class" && (
        <ClassesView classes={classes} canEdit={!!user} onDone={showToast} />
      )}

      {tab === "games" && (
        <GamesTab games={games} cc={cc} canEdit={!!user} onDone={showToast} />
      )}

      {tab === "tournaments" && user && (
        <section className="card p-4">
          <FetchUpcoming existing={tournaments} onDone={showToast} />
        </section>
      )}
      {tab === "tournaments" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {(["upcoming", "completed"] as const).map((st) => {
            const list = tournaments.filter((t) => t.status === st);
            return (
              <section key={st} className="card p-5">
                <h2 className="font-display text-2xl font-bold uppercase">
                  {st === "upcoming" ? "Upcoming tournaments" : "Played"}
                </h2>
                <ul className="mt-3 divide-y divide-line">
                  {list.length === 0 && (
                    <li className="py-6 text-center text-sm text-muted">
                      None yet.
                    </li>
                  )}
                  {(st === "upcoming" ? [...list].reverse() : list).map((t) => (
                    <li key={t.id} className="py-3 text-sm">
                      <p className="font-semibold">
                        {t.link ? (
                          <a
                            href={t.link}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline"
                          >
                            {t.name}
                          </a>
                        ) : (
                          t.name
                        )}
                      </p>
                      <p className="text-xs text-muted">
                        {dLong(t.startDate)}
                        {t.endDate && t.endDate !== t.startDate
                          ? ` to ${dLong(t.endDate)}`
                          : ""}
                        {t.venue ? ` · ${t.venue}` : ""}
                        {t.format ? ` · ${t.format}` : ""}
                      </p>
                      {st === "completed" && (t.points != null || t.rank) && (
                        <p className="mt-1">
                          {t.points != null && (
                            <span className="num font-semibold">
                              {t.points}
                              {t.rounds ? `/${t.rounds}` : ""} points
                            </span>
                          )}
                          {t.rank && (
                            <span className="ml-2 rounded-full bg-ball/15 px-2 py-0.5 text-xs text-ball">
                              {t.rank}
                            </span>
                          )}
                        </p>
                      )}
                      {t.notes && (
                        <p className="mt-1 text-xs text-ink-2">{t.notes}</p>
                      )}
                      {t.link && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(st === "upcoming" ? ([["View", t.link]] as [string, string][]) : crLinks(t.link)).map(([label, href]) => (
                            <a
                              key={label}
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-full border border-line-2 px-3 py-1 text-xs font-medium text-ink-2 transition hover:border-ink hover:text-ink"
                            >
                              {label}
                            </a>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {tab === "chesscom" &&
        (!chesscom.username ? (
          <section className="card p-8 text-center text-sm text-muted">
            Chess.com is not connected yet.
            {user && (
              <Link
                href="/studio?section=chess&tab=chesscom"
                className="btn btn-primary mt-3 block w-fit mx-auto"
              >
                Connect in Studio
              </Link>
            )}
          </section>
        ) : !chesscom.show && !user ? (
          <section className="card p-8 text-center text-sm text-muted">
            Chess.com analysis is private for now.
          </section>
        ) : cc.loading ? (
          <p className="card p-8 text-center text-sm text-muted">
            Loading Chess.com data…
          </p>
        ) : cc.error ? (
          <p className="card p-8 text-center text-sm text-bad">{cc.error}</p>
        ) : (
          cc.data && <ChessComPanel data={cc.data} />
        ))}
    </div>
  );
}

function Tile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/5 bg-paper/40 p-3 sm:p-4">
      <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted sm:text-[11px]">
        {label}
      </p>
      <p className="font-display num truncate text-xl font-bold leading-tight sm:text-3xl">
        {value}
      </p>
      <p className="truncate text-[11px] text-ink-2 sm:text-xs">{sub}</p>
    </div>
  );
}

function ClassesView({
  classes,
  canEdit,
  onDone,
}: {
  classes: ChessClass[];
  canEdit: boolean;
  onDone: (m: string) => void;
}) {
  const today = todayIso();
  const upcoming = classes.filter((c) => c.status === "upcoming");
  const past = classes.filter((c) => c.status !== "upcoming").reverse();
  const att = past.filter((c) => c.status === "attended").length;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="font-display text-2xl font-bold uppercase">
          Upcoming classes
        </h2>
        <ul className="mt-3 divide-y divide-line">
          {upcoming.length === 0 && (
            <li className="py-6 text-center text-sm text-muted">
              No classes scheduled.
            </li>
          )}
          {upcoming.map((c) => (
            <li key={c.id} className="py-3">
              <ClassRow c={c} />
              {canEdit && c.date <= today && (
                <ClassUpdate c={c} onDone={onDone} />
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="card p-5">
        <h2 className="font-display text-2xl font-bold uppercase">
          Class history
        </h2>
        <p className="text-sm text-muted">
          {att} attended · {past.length - att} missed
        </p>
        <ul className="mt-3 divide-y divide-line">
          {past.length === 0 && (
            <li className="py-6 text-center text-sm text-muted">
              No classes recorded yet.
            </li>
          )}
          {past.map((c) => (
            <li key={c.id} className="py-3">
              <ClassRow c={c} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ClassRow({ c }: { c: ChessClass }) {
  return (
    <div className="text-sm">
      <p className="font-semibold">
        <span className="text-ball">{c.number}</span> {c.topic}
        {c.status !== "upcoming" && (
          <span
            className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.status === "attended" ? "bg-good-soft text-good" : "bg-bad-soft text-bad"}`}
          >
            {c.status === "attended" ? "Attended" : "Absent"}
          </span>
        )}
      </p>
      <p className="text-xs text-muted">
        {dLong(c.date)}
        {c.time ? ` · ${c.time}` : ""}
        {c.coach ? ` · ${c.coach}` : ""}
      </p>
      {c.homework && (
        <p className="mt-1 text-xs text-ink-2">Homework: {c.homework}</p>
      )}
      {c.notes && <p className="mt-1 text-xs text-ink-2">“{c.notes}”</p>}
    </div>
  );
}

function ClassUpdate({
  c,
  onDone,
}: {
  c: ChessClass;
  onDone: (m: string) => void;
}) {
  const [notes, setNotes] = useState(c.notes ?? "");
  const [err, setErr] = useState<string | null>(null);
  const mark = async (status: "attended" | "absent") => {
    try {
      await put("chessClasses", c.id, { ...c, status, notes: notes.trim() });
      onDone(
        status === "attended" ? "Class marked attended" : "Class marked absent",
      );
    } catch (e) {
      setErr(saveError(e));
    }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input
        className="field min-w-0 flex-1 px-3 py-1.5 text-sm"
        placeholder="Notes (optional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <button
        className="btn btn-primary !py-1.5"
        onClick={() => mark("attended")}
      >
        Attended
      </button>
      <button className="btn btn-ghost !py-1.5" onClick={() => mark("absent")}>
        Absent
      </button>
      {err && <span className="w-full text-sm text-bad">{err}</span>}
    </div>
  );
}

/** Buttons for a tournament link. chess-results links also get standings, pairings and crosstable pages of the same event. */
function crLinks(link: string): [string, string][] {
  try {
    const u = new URL(link);
    const m = u.pathname.match(/^\/tnr(\d+)\.aspx$/i);
    if (!/chess-results\.com$/i.test(u.hostname) || !m) return [["View", link]];
    const page = (art: string, extra = "") => `https://chess-results.com/tnr${m[1]}.aspx?lan=1&art=${art}${extra}&turdet=YES`;
    return [
      ["View my results", u.searchParams.get("art") === "9" ? link : page("9")],
      ["Standings", page("1")],
      ["Pairings", page("2")],
      ["Crosstable", page("4")],
      ["Tournament info", page("0").replace("&art=0", "")],
    ];
  } catch {
    return [["View", link]];
  }
}
