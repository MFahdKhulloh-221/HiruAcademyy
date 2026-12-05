"use client";

import { useCallback } from "react";
import { StudentLoading } from "@/components/loading-skeleton";
import { ChapterAssessment } from "@/components/chapter-assessment";
import { LearningDashboard } from "@/components/learning-dashboard";
import { LearningJourney } from "@/components/learning-journey";
import { LearningVertical } from "@/components/learning-vertical";
import { LearningShell } from "@/components/learning-shell";
import { loadChapterContext, useLearningCatalog, useLearningRequest } from "@/components/learning-hooks";
import { MiniCheckpointScreen } from "@/components/mini-checkpoint-screen";
import { ClassDetailScreen, ReplayPlayerScreen, ReplayScreen, ScheduleScreen } from "@/components/sensei-screens";
import { JourneyShell } from "@/components/journey-shell";
import { SenseiShell } from "@/components/sensei-shell";
import { SenseiTryoutScreen } from "@/components/sensei-tryout-screen";
import { learningMembership } from "@/lib/learning-api";

type RouteKind = "dashboard" | "levels" | "journey" | "learning" | "video" | "grammar" | "kanji" | "flashcards" | "audio" | "reading" | "mini-checkpoint" | "checkpoint" | "tryout" | "schedule" | "class-detail" | "replay" | "replay-player" | "mini";

export function StaticStudentRoute({ kind, level, chapter }: { kind: RouteKind; level?: string; chapter?: string }) {
  if (kind === "dashboard") return <LearningDashboard />;
  if (kind === "levels" || kind === "journey") return <LearningJourney level={kind === "journey" ? level : undefined} />;
  if (kind === "learning" || kind === "video" || kind === "grammar" || kind === "kanji" || kind === "flashcards") {
    return level && chapter ? <LearningVertical key={`${level}/${chapter}/${kind}`} kind={kind} level={level} chapter={chapter} /> : <LearningJourney />;
  }
  if (kind === "checkpoint" && !level && !chapter) return <StudentServiceRoute kind={kind} />;
  if (kind === "audio" || kind === "reading" || kind === "mini-checkpoint") {
    return level && chapter ? <AssessmentRoute key={`${level}/${chapter}/${kind}`} kind={kind} level={level} chapter={chapter} /> : <LearningJourney />;
  }
  return <StudentServiceRoute kind={kind} />;
}

function AssessmentRoute({ kind, level, chapter }: { kind: "audio" | "reading" | "mini-checkpoint"; level: string; chapter: string }) {
  const load = useCallback((signal: AbortSignal) => loadChapterContext(level, chapter, signal), [level, chapter]);
  const request = useLearningRequest(load, `${level}/${chapter}`);
  if (!request.data) return request.error ? <main className="learning-content"><p role="alert">{request.error}</p><button type="button" onClick={request.retry}>Coba Lagi</button></main> : <StudentLoading shell="learning" variant="assessment" label="Memuat…" />;
  return <LearningShell membership={learningMembership(request.data.access)} level={level} programName={request.data.program.name} chapter={chapter} displayNumber={request.data.chapter.display_number} current={kind === "audio" ? "audio" : "reading"} breadcrumbLabel={kind === "mini-checkpoint" ? "Mini Checkpoint" : kind === "audio" ? "Audio" : "Reading"}><ChapterAssessment context={request.data} level={level} chapterSlug={chapter} kind={kind === "mini-checkpoint" ? "mini" : kind} /></LearningShell>;
}

function StudentServiceRoute({ kind }: { kind: RouteKind }) {
  const request = useLearningCatalog();
  if (!request.data) return request.error ? <main className="supporting-main"><p role="alert">{request.error}</p><button type="button" onClick={request.retry}>Coba Lagi</button></main> : <StudentLoading shell={(kind === "tryout" || kind === "checkpoint") ? "supporting" : "sensei"} variant={kind === "replay-player" ? "learning" : "cards"} label="Memuat…" />;
  const membership = learningMembership(request.data.access);
  if (kind === "tryout" || kind === "checkpoint") return <SenseiTryoutScreen membership={membership} kind={kind} />;
  if (kind === "class-detail") return <ClassDetailScreen membership={membership} />;
  if (kind === "replay-player") return <ReplayPlayerScreen membership={membership} />;
  if (kind === "mini") return <MiniCheckpointScreen membership={membership} resolvedCatalog={request.data} />;
  if (kind === "replay") return <JourneyShell membership={membership}><ReplayScreen /></JourneyShell>;
  return <SenseiShell membership={membership}>{kind === "schedule" && <ScheduleScreen />}</SenseiShell>;
}
