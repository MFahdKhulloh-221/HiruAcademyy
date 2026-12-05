"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { AdminPageHeader } from "@/components/admin-primitives";
import { adminChapterLabel, type AdminChapter } from "@/lib/admin-learning-api";

export const journeyContentRoutes: Record<string, string> = {
  "Video Lesson": "/admin/video-lesson",
  Modul: "/admin/modul",
  "Reading Question": "/admin/reading-question",
  "Audio Question": "/admin/audio-question",
  "Mini Checkpoint": "/admin/kurikulum-materi?tab=Mini%20Checkpoint",
};

export const journeyTabs = {
  Program: { href: "/admin/kurikulum-materi?tab=Program", description: "Kelola program belajar dan pilih yang ditampilkan di katalog publik /program." },
  Chapter: { href: "/admin/kurikulum-materi?tab=Kurikulum", description: "Kelola chapter dan urutan kurikulum berdasarkan program." },
  Flashcard: { href: "/admin/kurikulum-materi?tab=Flashcard", description: "Kelola kartu belajar berdasarkan program dan chapter." },
  "Video Lesson": { href: journeyContentRoutes["Video Lesson"], description: "Kelola video pembelajaran berdasarkan program dan chapter." },
  Modul: { href: journeyContentRoutes.Modul, description: "Kelola modul pembelajaran berdasarkan program dan chapter." },
  "Reading Question": { href: journeyContentRoutes["Reading Question"], description: "Kelola teks bacaan dan soal reading berdasarkan program dan chapter." },
  "Audio Question": { href: journeyContentRoutes["Audio Question"], description: "Kelola audio dan soal listening berdasarkan program dan chapter." },
  "Mini Checkpoint": { href: journeyContentRoutes["Mini Checkpoint"], description: "Kelola soal dan pengaturan Mini Checkpoint per chapter." },
};

export function AdminJourneyHeader({ tab, actions }: { tab: keyof typeof journeyTabs; actions?: ReactNode }) {
  return <><AdminPageHeader title={tab} description={journeyTabs[tab].description} actions={actions} /><AdminJourneyLinks current={journeyTabs[tab].href} /></>;
}

export function AdminJourneyLinks({ current }: { current: string }) {
  const searchParams = useSearchParams();
  const program = searchParams.get("program");
  return <nav className="admin-tabs" aria-label="Journey / Kurikulum & Materi">
    {Object.entries(journeyTabs).map(([label, { href }]) => <Link key={href} href={program ? `${href}${href.includes("?") ? "&" : "?"}program=${encodeURIComponent(program)}` : href} className={current === href ? "active" : undefined} aria-current={current === href ? "page" : undefined}>{label}</Link>)}
  </nav>;
}

export function AdminJourneyToolbar({ programs, chapters, program, chapter, onProgram, onChapter, children, requireProgram = false, singleChapter = false }: {
  programs: readonly { id: number; name: string }[]; chapters?: readonly Pick<AdminChapter, "id" | "program_id" | "title" | "status" | "display_number">[];
  singleChapter?: boolean; requireProgram?: boolean; program: string; chapter?: string; onProgram: (value: string) => void; onChapter?: (value: string) => void; children: ReactNode;
}) {
  return <div className="admin-journey-toolbar">
    <div className="admin-journey-filters">
      <label className="admin-field">Program<select aria-label="Program" value={program} onChange={event => onProgram(event.target.value)}>{!requireProgram && <option value="">Pilih Program</option>}{programs.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {chapters && <label className="admin-field">Chapter<select aria-label="Chapter" disabled={singleChapter && !program} value={chapter ?? ""} onChange={event => onChapter?.(event.target.value)}><option value="">{singleChapter ? "Pilih chapter" : "Semua Chapter"}</option>{chapters.filter(item => !program || String(item.program_id) === program).map(item => <option key={item.id} value={item.id}>{!program && `${programs.find(parent => parent.id === item.program_id)?.name ?? "Program"} · `}{adminChapterLabel(item)}</option>)}</select></label>}
    </div>
    <div className="admin-journey-actions">{children}</div>
  </div>;
}
