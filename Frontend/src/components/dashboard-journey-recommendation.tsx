"use client";

import Link from "next/link";
import { useState } from "react";
import { LuSparkles, LuShuffle, LuLockKeyhole, LuTrophy, LuBookOpen, LuLayers3, LuVolume2, LuBookMarked } from "react-icons/lu";
import { programSlug, type learningDashboard } from "@/lib/learning-api";
import { dailyPractices, dailyPracticeCategories } from "@/lib/student-daily-practice-api";
import { useLearningRequest } from "./learning-hooks";
import styles from "./dashboard-practice.module.css";

type Entry = Awaited<ReturnType<typeof learningDashboard>>["chapters"][number];
export function accessibleJourney(data: Awaited<ReturnType<typeof learningDashboard>>) {
  return data.chapters.filter(item => ["full", "preview"].includes(item.chapter.access) && ["full", "preview"].includes(data.catalog.access.learning[item.program.code]));
}
const kinds = ["video", "module", "flashcard", "audio", "reading"] as const;
const categoryIcons = { vocabulary: LuLayers3, grammar: LuBookOpen, reading: LuBookMarked, audio: LuVolume2 };
export function DashboardJourneyRecommendation({ entry, nextEntry }: { entry?: Entry; nextEntry?: Entry }) {
  const { data, loading, error } = useLearningRequest(dailyPractices, "dashboard-daily-practices");
  const [selected, setSelected] = useState<number>();
  const options = (data ?? []).filter(item => item.status !== "completed").sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
  const index = Math.max(0, options.findIndex(item => item.id === selected));
  const recommendation = options[index];
  const Icon = recommendation ? categoryIcons[recommendation.category] : undefined;
  const mini = entry?.program.family === "jlpt" && ["n5", "n4", "n3", "n2"].includes(entry.program.code) && entry.chapter.mini_checkpoint?.exists;
  const progress = entry?.progress;
  const required = mini ? kinds.map(kind => progress?.activities[kind]) : [];
  const known = required.length > 0 && required.every(Boolean);
  const done = required.filter(activity => activity?.complete).length;
  const open = mini && progress?.mini_eligible === true && progress.mini_unlocked && !progress.mini_completed;
  const base = entry ? `/learn/${encodeURIComponent(programSlug(entry.program.code))}/chapter-${entry.chapter.chapter_number}` : "";
  return <div className={styles.journeyPanels}>
    <section className={styles.panel} aria-label="Rekomendasi latihan">
      <div className={styles.heading}><LuSparkles aria-hidden="true" /><h2>Rekomendasi Latihan</h2>{recommendation && <span className={styles.badge}>{recommendation.status === "in_progress" ? "Sedang dikerjakan" : "Belum dikerjakan"}</span>}</div>
      {recommendation ? <>
        <div className={styles.item} aria-live="polite">{Icon && <Icon aria-hidden="true" />}<div><strong>{recommendation.title}</strong><p>{dailyPracticeCategories[recommendation.category]} · Target {recommendation.target_level.toUpperCase()}</p></div></div>
        <div className={styles.actions}>
          <Link className={styles.start} href={`/practice?category=${recommendation.category}`}>Lihat Latihan →</Link>
          {options.length > 1 && <button type="button" className={styles.shuffle} onClick={() => setSelected(options[(index + 1) % options.length].id)}><LuShuffle aria-hidden="true" /> Rekomendasi Lain</button>}
        </div>
      </> : error ? <p role="alert">Gagal memuat rekomendasi latihan.</p> : <p role="status">{loading ? "Memuat rekomendasi latihan." : data?.length ? "Hebat! Kamu sudah menyelesaikan semua latihan yang tersedia." : "Belum ada latihan harian tersedia."}</p>}
    </section>
    <section className={`${styles.panel} ${styles.mini}`} aria-label="Menuju Mini Checkpoint"><div className={styles.heading}>{open || progress?.mini_completed ? <LuTrophy aria-hidden="true" /> : <LuLockKeyhole aria-hidden="true" />}<h2>{progress?.mini_completed ? "Mini Checkpoint Selesai" : open ? "Mini Checkpoint Sudah Terbuka!" : "Menuju Mini Checkpoint"}</h2></div>
      {!mini ? <p>Mini Checkpoint belum tersedia untuk chapter program ini.</p> : progress?.mini_completed ? <><p>Mini Checkpoint chapter ini sudah selesai.</p>{nextEntry && <Link className={styles.start} href={`/learn/${encodeURIComponent(programSlug(nextEntry.program.code))}/chapter-${nextEntry.chapter.chapter_number}`}>Lanjutkan Journey →</Link>}</> : open ? <><p>Semua aktivitas yang diperlukan sudah selesai. Saatnya menguji kemampuanmu!</p><Link className={styles.start} href={`${base}/mini-checkpoint`}>Kerjakan Mini Checkpoint →</Link></> : <>{known && <><p>{done} dari {required.length} aktivitas selesai</p><progress aria-label="Aktivitas prasyarat Mini Checkpoint" value={done} max={required.length} /></>}<p>{progress?.mini_eligible !== true ? "Mini Checkpoint belum terbuka untuk akses programmu." : known && done < required.length ? `Tinggal ${required.length - done} aktivitas lagi! Selesaikan aktivitas wajib untuk membuka Mini Checkpoint Chapter ${entry!.chapter.display_number}.` : "Mini Checkpoint masih terkunci. Periksa kesiapan aktivitas melalui Journey."}</p></>}
    </section>
  </div>;
}
