"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Gate } from "@/components/Gate";
import { useAuth } from "@/components/AuthProvider";
import { GitHubMark } from "@/components/LoginButtons";
import { SessionPlanner } from "@/components/studio/SessionPlanner";
import { DrillLibrary } from "@/components/studio/DrillLibrary";
import { VideoManager } from "@/components/studio/VideoManager";
import { IngredientManager } from "@/components/studio/IngredientManager";
import { SponsorEditor } from "@/components/studio/SponsorEditor";
import { PlayerProfile } from "@/components/studio/PlayerProfile";
import { GameStats } from "@/components/studio/GameStats";
import { SponsorsManager } from "@/components/studio/SponsorsManager";
import { AchievementsEditor } from "@/components/studio/AchievementsEditor";
import { ChessResultsImport } from "@/components/studio/chess/ChessResultsImport";
import { PgnImport } from "@/components/studio/chess/PgnImport";
import { MiscManager } from "@/components/studio/MiscManager";
import { BooksManager } from "@/components/studio/BooksManager";
import { ChessSessions } from "@/components/studio/chess/ChessSessions";
import { ChessCourses } from "@/components/studio/chess/ChessCourses";
import { ChessClasses, ChessGames, ChessTournaments } from "@/components/studio/chess/ChessRecords";
import { ChessComSetup } from "@/components/studio/chess/ChessComSetup";

const SECTIONS = [
  ["tt", "Table Tennis"],
  ["chess", "Chess"],
  ["books", "Books"],
  ["misc", "Miscellaneous"],
] as const;
type SectionKey = (typeof SECTIONS)[number][0];

const TABS: Record<SectionKey, readonly (readonly [string, string])[]> = {
  tt: [
    ["sessions", "Plan sessions"],
    ["library", "Drill library"],
    ["videos", "Memories"],
    ["ingredients", "Ingredients"],
    ["sponsor", "Sponsor page"],
    ["sponsors", "Sponsors"],
    ["profile", "Player profile"],
    ["games", "Game stats"],
    ["achievements", "Achievements"],
  ],
  chess: [
    ["sessions", "Sessions"],
    ["courses", "Courses"],
    ["classes", "Classes"],
    ["games", "Games"],
    ["tournaments", "Tournaments"],
    ["achievements", "Achievements"],
    ["chesscom", "Chess.com"],
  ],
  books: [["books", "Books"]],
  misc: [["activities", "Activities"]],
};

export default function StudioPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted">Loading…</p>}>
      <Studio />
    </Suspense>
  );
}

function Studio() {
  const params = useSearchParams();
  const qSection = params.get("section");
  const qTab = params.get("tab");
  const [section, setSection] = useState<SectionKey>("tt");
  const [tab, setTab] = useState<string>("sessions");
  useEffect(() => {
    const sec = (SECTIONS.some(([k]) => k === qSection) ? qSection : "tt") as SectionKey;
    setSection(sec);
    setTab(qTab && TABS[sec].some(([k]) => k === qTab) ? qTab : TABS[sec][0][0]);
  }, [qSection, qTab]);
  const pick = (sec: SectionKey) => {
    setSection(sec);
    setTab(TABS[sec][0][0]);
  };
  const { user, githubLinked, connectGithub } = useAuth();
  const pill = (on: boolean) => `flex-1 shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition sm:flex-none ${on ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`;
  return (
    <Gate title="Studio">
      <div className="pt-6">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1">
            <p className="eyebrow">Studio</p>
            <h1 className="font-display text-4xl font-bold uppercase">Build the journey</h1>
          </div>
          {user && !githubLinked && (
            <button onClick={connectGithub} className="btn btn-ghost flex items-center gap-2">
              <GitHubMark /> Connect GitHub login
            </button>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Studio section">
          {SECTIONS.map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={section === k}
              onClick={() => pick(k)}
              className={`rounded-2xl border px-3 py-3 text-center font-display text-lg font-bold uppercase tracking-wide transition sm:text-xl ${section === k ? "border-ball bg-ball/10 text-ink" : "border-line bg-card text-ink-2 hover:border-line-2 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {TABS[section].length > 1 && (
          <div className="no-scrollbar mt-3 flex w-full gap-1 overflow-x-auto rounded-full border border-line bg-card p-1 sm:w-fit" role="tablist">
            {TABS[section].map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={pill(tab === k)}>
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="mt-6">
          {section === "tt" && (
            <>
              {tab === "sessions" && <SessionPlanner />}
              {tab === "library" && <DrillLibrary />}
              {tab === "videos" && <VideoManager />}
              {tab === "ingredients" && <IngredientManager />}
              {tab === "sponsor" && <SponsorEditor />}
              {tab === "sponsors" && <SponsorsManager />}
              {tab === "profile" && <PlayerProfile />}
              {tab === "games" && <GameStats />}
              {tab === "achievements" && <AchievementsEditor activity="tt" name="Table Tennis" />}
            </>
          )}
          {section === "chess" && (
            <>
              {tab === "sessions" && <ChessSessions />}
              {tab === "courses" && <ChessCourses />}
              {tab === "classes" && <ChessClasses />}
              {tab === "games" && (
                <div className="space-y-6">
                  <PgnImport />
                  <ChessResultsImport />
                  <ChessGames />
                </div>
              )}
              {tab === "tournaments" && <ChessTournaments />}
              {tab === "achievements" && <AchievementsEditor activity="chess" name="Chess" />}
              {tab === "chesscom" && <ChessComSetup />}
            </>
          )}
          {section === "books" && <BooksManager />}
          {section === "misc" && <MiscManager />}
        </div>
      </div>
    </Gate>
  );
}
