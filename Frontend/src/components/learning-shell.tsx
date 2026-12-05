import type { ReactNode } from "react";
import { StudentTopbar } from "@/components/student-topbar";
import { StudentNavigation } from "@/components/student-navigation";
import videoStyles from "./learning-video.module.css";
import flashcardStyles from "./flashcard-session.module.css";
import type { Membership } from "@/lib/dashboard-mock";

export function LearningShell({ membership, level, programName, chapter, displayNumber, current, breadcrumbLabel, detail, children }: { membership: Membership; level: string; programName: string; chapter: string; displayNumber: number; current: "overview" | "video" | "document" | "flashcards" | "audio" | "reading"; breadcrumbLabel?: string; detail?: { label: string; parentPath: string }; children: ReactNode }) {
  const query = `?membership=${membership}`;
  const journeyHref = `/journey/${level}${query}`;
  const base = `/learn/${level}/${chapter}`;
  const breadcrumbs = [
    { label: "Perjalanan Level", href: `/journey${query}` },
    { label: programName, href: journeyHref },
    { label: `Chapter ${displayNumber}`, href: `${base}${query}` },
    ...(breadcrumbLabel ? [{ label: breadcrumbLabel, href: detail ? `${base}/${detail.parentPath}${query}` : undefined }] : []),
    ...(detail ? [{ label: detail.label }] : []),
  ];
  return (
    <div className="learning-shell student-shell">
      <StudentNavigation membership={membership} />
      <div className="learning-main"><StudentTopbar membership={membership} breadcrumbs={breadcrumbs} /><main className={current === "flashcards" ? `learning-content flashcard-page ${flashcardStyles.content}` : current === "video" ? `learning-content ${videoStyles.content}` : "learning-content"}>{children}</main></div>
    </div>
  );
}
