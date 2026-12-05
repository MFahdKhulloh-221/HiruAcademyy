"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { StudentNavigation } from "@/components/student-navigation";
import { StudentTopbar } from "@/components/student-topbar";
import { LuArrowRight, LuCalendarDays, LuLockKeyhole } from "react-icons/lu";
import { useSearchParams } from "next/navigation";
import type { StudentBreadcrumbItem } from "@/components/student-breadcrumb";
import styles from "./assessment-access.module.css";
import { useCallback, useEffect, useState } from "react";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { apiRequest } from "@/lib/api";
import { useLearningRequest } from "@/components/learning-hooks";
import { BackendAssessmentRunner } from "@/components/backend-assessment-runner";
import { normalizeTryOutDurations, tryOutTimingSessions } from "@/lib/assessment-attempt";

const levels = ["N5", "N4", "N3", "N2", "N1"];
const collectionKey = (item: TryOut) => item.collection ? String(item.collection.id) : "other";
const collectionTitle = (collection: TryOut["collection"]) => collection ? `Try Out ${collection.year}` : "Try Out Lainnya";

type TryOut = { collection?: { id: number; year: number; sort_order: number } | null; session_duration_minutes?: Record<string, number> | null; break_duration_minutes?: number | null; duration_minutes?: number | null; question_count?: number; published_question_count?: number; access_type?: "free" | "membership"; can_access?: boolean; id: number; program_id: number; level: string; title: string; max_score: number; section_passing_score: number; total_passing_score: number | null; sessions: Record<string, string> };
const loadTryOuts = (signal: AbortSignal) => apiRequest<{ data: TryOut[] }>("/api/student/try-outs", { signal }).then(response => response.data);

export function SenseiTryoutScreen({ membership = "sensei", kind = "tryout" }: { membership?: "free" | "lms" | "sensei"; kind?: "tryout" | "checkpoint" }) {
  const checkpoint = kind === "checkpoint";
  const title = checkpoint ? "Checkpoint" : "Try Out";
  const endpoint = checkpoint ? "/api/student/checkpoint-packages" : "/api/student/try-outs";
  const loadCatalog = useCallback((signal: AbortSignal) => checkpoint ? apiRequest<{ data: TryOut[] }>(endpoint, { signal }).then(response => response.data) : loadTryOuts(signal), [checkpoint, endpoint]);
  const catalog = useLearningRequest(loadCatalog, endpoint);
  const params = useSearchParams();
  const packageId = params.get("tryout");
  const [showResult, setShowResult] = useState(false);
  const [selected, setSelected] = useState<TryOut>();
  const [resumeId, setResumeId] = useState<number>();
  const [resumeRevision, setResumeRevision] = useState(0);
  const [historyRevision, setHistoryRevision] = useState(0);
  const refreshHistory = useCallback(() => setHistoryRevision(value => value + 1), []);
  useEffect(() => {
    if (!checkpoint) return;
    const timer = window.setTimeout(() => {
      const match = new URLSearchParams(window.location.search).get(kind);
      if (match && /^[1-9]\d*$/.test(match)) setResumeId(Number(match));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [checkpoint, kind]);
  const active = checkpoint ? selected ?? catalog.data?.find(item => item.id === resumeId) : catalog.data?.find(item => String(item.id) === packageId);
  const groups = new Map<string, TryOut[]>();
  if (!checkpoint) for (const item of catalog.data ?? []) {
    const key = collectionKey(item);
    const items = groups.get(key);
    if (items) items.push(item);
    else groups.set(key, [item]);
  }
  const groupKey = active && !checkpoint ? collectionKey(active) : params.get("collection");
  const group = !checkpoint && groupKey ? groups.get(groupKey) : undefined;
  const groupCollection = group?.[0].collection;
  const level = levels.find(value => value === params.get("level")) ?? "";
  const loadHistory = useCallback((signal: AbortSignal) => active && active.can_access !== false ? apiRequest<{ data: { best_score: number | null; attempts: { id: number; status: string; timing_mode?: string; expires_at?: string | null; server_now?: string }[] } }>(`${endpoint}/${active.id}/history`, { signal }).then(response => response.data) : Promise.resolve({ best_score: null, attempts: [] }), [active, endpoint]);
  const history = useLearningRequest(loadHistory, `tryout-history-${active?.id ?? ""}-${historyRevision}`);
  const resumable = history.data?.attempts.find(item => item.status === "in_progress" && ((!checkpoint && item.timing_mode === "per_session") || item.expires_at === null || (item.expires_at && item.server_now && Date.parse(item.expires_at) > Date.parse(item.server_now))));
  const resume = () => {
    if (!resumable) return;
    const url = new URL(window.location.href);
    url.searchParams.set("attempt", String(resumable.id));
    url.searchParams.delete(`${kind}_stage`);
    url.searchParams.delete(`${kind}_question`);
    window.history.replaceState(null, "", url);
    setResumeRevision(value => value + 1);
  };
  function navigate(collection: string | null, item?: TryOut) {
    const url = new URL(window.location.href);
    for (const key of [kind, "attempt", `${kind}_stage`, `${kind}_question`]) url.searchParams.delete(key);
    if (!checkpoint) {
      if (collection) url.searchParams.set("collection", collection);
      else url.searchParams.delete("collection");
      setShowResult(false);
      if (item && item.id === active?.id) setResumeRevision(value => value + 1);
    } else { setSelected(item); setResumeId(undefined); }
    if (item) url.searchParams.set(kind, String(item.id));
    window.history.replaceState(null, "", url);
  }
  const backToList = () => navigate(checkpoint ? null : groupKey);
  const breadcrumbs: StudentBreadcrumbItem[] | undefined = checkpoint ? active ? [{ label: title, onSelect: backToList }, { label: active.title }] : undefined : [
    { label: title, onSelect: () => navigate(null) },
    ...(group ? [{ label: groupCollection ? String(groupCollection.year) : "Lainnya", onSelect: backToList }] : []),
    ...(active ? [{ label: active.title, onSelect: () => navigate(groupKey, active) }] : []),
    ...(active && showResult ? [{ label: "Hasil" }] : []),
  ];
  const frame = (content: ReactNode) => <div className="supporting-shell student-shell"><StudentNavigation membership={membership} /><div className="supporting-body"><StudentTopbar membership={membership} backToDashboard breadcrumbs={breadcrumbs} /><main className="supporting-main">{content}</main></div></div>;
  const content = () => {
  if (active?.can_access === false) return <div className={styles.page}><header><p className="dash-kicker">{title.toUpperCase()}</p><h1>{active.title}</h1></header><section className={styles.locked} aria-labelledby="assessment-access-title"><span className={styles.icon} aria-hidden="true"><LuLockKeyhole /></span><div><h2 id="assessment-access-title">Buka akses {title} {active.level.toUpperCase()}</h2><p>{checkpoint ? `Checkpoint ini tersedia untuk siswa JLPT ${active.level.toUpperCase()} dengan paket Belajar dengan Sensei.` : `Try Out ini memerlukan membership program ${active.level.toUpperCase()}.`}</p><p className={styles.hint}>Program dan paket yang sesuai akan langsung dipilihkan di halaman membership.</p><div className={styles.actions}><Link className="button button-primary" href={`/renewal?target=${encodeURIComponent(active.level)}&plan=${checkpoint ? "sensei" : "lms"}`}>Lihat Paket {checkpoint ? "Belajar dengan Sensei" : "Belajar Mandiri"}</Link><button type="button" className="button button-secondary" onClick={backToList}>Kembali ke Daftar</button></div></div></section></div>;
  if (active) return <div className="sensei-tryout" data-membership={membership}>{history.error && <p role="alert">{history.error}</p>}<BackendAssessmentRunner key={`${active.id}-${resumeRevision}`} startActions={resumable ? busy => <div className="tryout-resume-notice"><p>Ada {title} yang masih aktif. Lanjutkan untuk memakai jawaban dan waktu yang tersimpan, atau mulai attempt baru.</p><button className="button button-secondary" type="button" disabled={busy} onClick={resume}>Lanjutkan {title}</button></div> : undefined} path={`${endpoint}/${active.id}/attempts`} domain={kind} title={active.title} resultContext={{ level: active.level, bestScore: history.data?.best_score ?? null }} className="tryout-runner tryout-clean-focus" onComplete={refreshHistory} onResultViewChange={checkpoint ? undefined : setShowResult} onBack={backToList} /></div>;
  if (!checkpoint && !group) return <div className="sensei-tryout">
    <header className="tryout-page-header"><div><h1>Try Out</h1><p>Pilih koleksi untuk melihat paket simulasi JLPT.</p></div></header>
    {catalog.error && <p role="alert">{catalog.error} <button type="button" onClick={catalog.retry}>Coba Lagi</button></p>}
    {!catalog.data && !catalog.error && <LoadingSkeleton variant="cards" label="Memuat koleksi…" />}
    {catalog.data && (packageId || groupKey) && <p role="status">{packageId ? "Paket Try Out" : "Koleksi"} tidak tersedia.</p>}
    {catalog.data && !groups.size && <p role="status">Belum ada Try Out yang dipublikasikan.</p>}
    <section className="level-grid tryout-collection-grid" aria-label="Koleksi Try Out">{Array.from(groups, ([key, items]) => {
      const collection = items[0].collection;
      return <article className="level-card tryout-collection-card" key={key}>
        <div className="level-card-top"><span className="level-code"><LuCalendarDays aria-hidden="true" /></span><span className="level-status">{items.length} paket</span></div>
        <h2>{collectionTitle(collection)}</h2>
        <p>{collection ? `Paket simulasi JLPT dalam koleksi ${collection.year}.` : "Paket simulasi JLPT di luar koleksi tahun."}</p>
        <ul className="tryout-collection-levels" aria-label="Level JLPT tersedia">{levels.filter(value => items.some(item => item.level.toUpperCase() === value)).map(value => <li className="level-status" key={value}>{value}</li>)}</ul>
        <button type="button" className="button button-primary" onClick={() => navigate(key)}>Lihat Try Out <LuArrowRight aria-hidden="true" /></button>
      </article>;
    })}</section>
  </div>;
  const packages = checkpoint ? catalog.data : group?.filter(item => !level || item.level.toUpperCase() === level);
  return <div className="sensei-tryout"><header className="tryout-page-header"><div><h1>{checkpoint ? title : collectionTitle(groupCollection)}</h1><p>Simulasikan ujian sebelum ujian sebenarnya.</p></div>{!checkpoint && <label className="tryout-level-select">Level<select value={level} onChange={event => {
    const url = new URL(window.location.href);
    if (event.target.value) url.searchParams.set("level", event.target.value);
    else url.searchParams.delete("level");
    window.history.replaceState(null, "", url);
  }}><option value="">Semua Level</option>{levels.map(value => <option key={value}>{value}</option>)}</select></label>}</header>{catalog.error && <p role="alert">{catalog.error}<button type="button" onClick={catalog.retry}>Coba Lagi</button></p>}{!catalog.data && !catalog.error && <LoadingSkeleton variant="list" label="Memuat…" />}<section className="tryout-catalog"><div className="tryout-catalog-toolbar"><h2>Simulasi yang tersedia</h2></div><div>{packages?.length === 0 && <p role="status">{checkpoint ? `Belum ada ${title} yang dipublikasikan.` : "Tidak ada paket Try Out untuk level ini."}</p>}{packages?.map((item, index) => <article className="tryout-card" key={item.id}><div className="tryout-card-number">{String(index + 1).padStart(2, "0")}</div><div className="tryout-card-main"><header className="tryout-card-header"><h3>{item.title}</h3><span className="tryout-status-badge status-tersedia">{item.can_access === false ? "TERKUNCI" : "TERSEDIA"} {"\u00b7"} {item.access_type === "free" ? "GRATIS" : "MEMBERSHIP"}</span></header><div className="tryout-card-meta"><span>{item.level.toUpperCase()} {"\u00b7"} {checkpoint ? Object.keys(item.sessions).length : tryOutTimingSessions.length} sesi{item.published_question_count != null ? ` \u00b7 ${item.published_question_count} soal` : ""}{!checkpoint && item.session_duration_minutes && item.break_duration_minutes != null ? ` \u00b7 Perkiraan ${Object.values(normalizeTryOutDurations(item.session_duration_minutes)).reduce((total, minutes) => total + minutes, 0) + item.break_duration_minutes * (tryOutTimingSessions.length - 1)} menit termasuk 2 kali istirahat` : item.duration_minutes != null ? ` \u00b7 ${item.duration_minutes} menit` : ""}</span></div></div><footer>{item.can_access === false ? <><Link className="button button-primary" href={`/renewal?target=${encodeURIComponent(item.level)}&plan=${checkpoint ? "sensei" : "lms"}`}>Upgrade Membership</Link></> : <button className="button button-primary" type="button" onClick={() => navigate(groupKey, item)}>Mulai {title}</button>}</footer></article>)}</div></section></div>;
  };
  return frame(content());
}
