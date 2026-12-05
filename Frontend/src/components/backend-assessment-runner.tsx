"use client";



import { tryoutStudyRecommendations } from "@/lib/tryout-study-recommendation";



import { PlacementRichText } from "@/components/placement-rich-text";
import { QuestionAudioPlayer } from "@/components/question-audio-player";
import { AssessmentContent } from "@/components/assessment-content";
import { AssessmentPassageContent } from "@/components/assessment-passage-content";
import { MiniCheckpointResult } from "@/components/mini-checkpoint-result";
import { requestAchievementNotice } from "@/lib/program-achievement-api";
import miniStyles from "./mini-checkpoint-student.module.css";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Noto_Sans_JP } from "next/font/google";



import { Fragment, useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

import { useAssessmentAttempt } from "@/components/assessment-hooks";

import { LoadingSkeleton } from "@/components/loading-skeleton";

import { useLearningRequest } from "@/components/learning-hooks";

import { apiRequest } from "@/lib/api";

import { FiClock, FiList, FiBarChart2, FiFileText, FiAlertTriangle, FiBookOpen, FiHeadphones, FiCheckSquare, FiArrowLeft, FiArrowRight, FiMenu, FiX } from "react-icons/fi";

import "./assessment-layout.css";

import "./answer-review.css";
import "./tryout-timing.css";

import { assessmentSessions, assessmentSessionLabels, attemptTimingGroups, normalizeTryOutDurations, tryOutTimingSessions, tryOutTimingSessionLabels, tryOutRemaining, type AttemptDomain } from "@/lib/assessment-attempt";



const tryOutJapaneseFont = Noto_Sans_JP({
  variable: "--font-tryout-japanese",
  weight: ["400", "700"],
  display: "swap",
  preload: false,
  fallback: ["Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", "sans-serif"],
});

export function BackendAssessmentRunner({ path, domain = "learning", title, startBody = {}, className = "learning-question-page", onComplete, onResultViewChange, onBack, scope, autoStart = false, startActions, readingContext, resultContext, resultOnly = false, miniContext }: { miniContext?: { level: string; chapter: number; chapterTitle: string; ready: boolean; questionCount: number; durationMinutes: number | null; passingScore: number | null; href: string }; resultOnly?: boolean; resultContext?: { level: string; bestScore: number | null }; readingContext?: { label: string; href: string }; startActions?: (busy: boolean) => ReactNode; onBack?: () => void; autoStart?: boolean; scope?: string; path: string; domain?: AttemptDomain; title: string; startBody?: object; className?: string; onComplete?: () => void; onResultViewChange?: (visible: boolean) => void }) {

  const [reviewing, setReviewing] = useState(false);
  const [miniEntered, setMiniEntered] = useState(false);
  const pathname = usePathname();
  const miniExperience = Boolean(miniContext);
  const tryoutExperience = domain === "tryout" || domain === "checkpoint" || miniExperience;
  const historyKind = miniExperience ? "mini" : domain;

  const examName = miniContext ? "Mini Checkpoint" : domain === "checkpoint" ? "Checkpoint" : "Try Out";

  const learningKind = domain === "learning" && "kind" in startBody && (startBody.kind === "audio" || startBody.kind === "reading" || startBody.kind === "mini") ? startBody.kind : undefined;
  const flow = useAssessmentAttempt(path, domain, scope, domain === "learning" && "kind" in startBody && startBody.kind === "audio", resultOnly, learningKind);

  const loadInfo = useCallback((signal: AbortSignal) => tryoutExperience && !miniExperience && !resultOnly

    ? apiRequest<{ data: { duration_minutes: number | null; max_score: number; sessions: Record<string, string>; timing_mode?: string; session_duration_minutes?: Record<string, number>; break_duration_minutes?: number } }>(path.replace(/\/attempts$/, ""), { signal }).then(response => response.data)

    : Promise.resolve(undefined), [tryoutExperience, miniExperience, path, resultOnly]);

  const info = useLearningRequest(loadInfo, path);

  const automaticStart = useRef(false);

  useEffect(() => {

    if (miniExperience || automaticStart.current || flow.loadingAttempt || flow.busy || flow.attempt || flow.error) return;

    if (!autoStart && !(domain === "learning" && !scope && new URLSearchParams(window.location.search).get("start") === "1")) return;

    automaticStart.current = true;

    void flow.start(startBody);

  }, [autoStart, domain, scope, flow, startBody, miniExperience]);

  const [requestedIndex, setQuestionIndex] = useState(0);

  const [checking, setChecking] = useState(false);

  const [navigatorVisible, setNavigatorVisible] = useState(true);
  const mobileNavigator = useRef<HTMLDialogElement>(null);
  const [mobileSession, setMobileSession] = useState<string | null>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 640px)");
    const closeOnDesktop = () => { if (desktop.matches) mobileNavigator.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const [confirming, setConfirming] = useState<false | "sync" | "submit">(false);

  const actionDialog = useRef<HTMLDialogElement>(null);
  const unansweredDialog = useRef<HTMLDialogElement>(null);

  const [examAction, setExamAction] = useState<"start" | "exit">("start");

  function requestStart() {

    if (miniContext && (!miniContext.ready || flow.error)) return;
    if (!tryoutExperience) { void flow.start(startBody); return; }

    setExamAction("start");

    actionDialog.current?.showModal();

  }

  async function confirmExamAction() {

    if (examAction === "start") {

      actionDialog.current?.close();

      setQuestionIndex(0);

      setChecking(false);

      setReviewing(false);

      if (miniContext) setMiniEntered(true);
      await flow.start(startBody);

    } else if (await flow.abandon()) {

      actionDialog.current?.close();

      onBack?.();

    }

  }

  const examDialog = tryoutExperience ? <dialog ref={actionDialog} className="tryout-finish-dialog" aria-labelledby="tryout-action-title" aria-describedby="tryout-action-description" onCancel={event => { if (flow.busy) event.preventDefault(); }}>

    <div className="tryout-finish-icon"><FiAlertTriangle aria-hidden="true" /></div>

    <h2 id="tryout-action-title">{examAction === "start" ? `Siap memulai ${examName} sekarang?` : "Yakin ingin keluar sesi?"}</h2>

    <p id="tryout-action-description">{examAction === "start" ? "Waktu ujian akan langsung berjalan setelah kamu menekan Mulai dan tetap berjalan meskipun kamu berpindah halaman. Pastikan kamu sudah siap dan koneksi internet stabil." : "Keluar Sesi akan mengakhiri pengerjaan ini. Jawaban tidak dapat dilanjutkan; saat memulai kembali, kamu akan mengerjakan dari soal pertama dengan jawaban kosong dan waktu penuh. Jika hanya ingin berpindah halaman, gunakan menu lain tanpa menekan Keluar Sesi."}</p>

    {examAction === "exit" && flow.error && <p role="alert">{flow.error}</p>}

    <div className="tryout-check-actions"><button type="button" className="button button-secondary" autoFocus disabled={flow.busy} onClick={() => actionDialog.current?.close()}>Kembali</button><button type="button" className="button button-primary" disabled={flow.busy} onClick={() => void confirmExamAction()}>{flow.busy ? "Memproses?" : examAction === "start" ? "Mulai" : "Keluar Sesi"}</button></div>

  </dialog> : null;

  const checkHeading = useRef<HTMLHeadingElement>(null);
  const breakHeading = useRef<HTMLHeadingElement>(null);

  const finishDialog = useRef<HTMLDialogElement>(null);

  const finishDecision = useRef<((confirmed: boolean) => void) | null>(null);

  const [pendingUnanswered, setPendingUnanswered] = useState(0);

  useEffect(() => () => { finishDecision.current?.(false); }, []);

  function decideFinish(confirmed: boolean) {

    finishDialog.current?.close();

    finishDecision.current?.(confirmed);

    finishDecision.current = null;

  }



  const finalSubmission = useRef(false);



  const [now, setNow] = useState(0);

  const expiredSubmission = useRef<number | string | null>(null);
  const expiryRetry = useRef({ key: "", failures: 0, after: 0 });

  const attempt = flow.attempt;
  const perSession = domain === "tryout" && attempt?.timing_mode === "per_session";
  const lockedReview = perSession && attempt?.status === "in_progress" && attempt?.phase === "review";
  const sessionLocked = perSession && attempt?.status === "in_progress" && !lockedReview;
  const onBreak = sessionLocked && attempt?.phase === "break";
  const timingGroups = attempt ? attemptTimingGroups(attempt) : [];
  const activeGroup = timingGroups[attempt?.current_session ?? 0];
  const activeSession = activeGroup?.key ?? assessmentSessions[0];
  const activeSessions = sessionLocked ? activeGroup?.categories ?? [] : domain === "checkpoint" ? attempt?.active_sessions ?? assessmentSessions : assessmentSessions;
  const combinedSession = sessionLocked && activeSession === "grammar_reading";
  const prestartPerSession = domain === "tryout" && info.data?.timing_mode === "per_session";
  const sessionDurations = normalizeTryOutDurations(info.data?.session_duration_minutes);
  const prestartSessions = prestartPerSession ? tryOutTimingSessions.map((code, index) => [code, tryOutTimingSessionLabels[index]] as const) : Object.entries(info.data?.sessions ?? {});
  const totalMinutes = prestartPerSession
    ? tryOutTimingSessions.every(session => typeof sessionDurations[session] === "number") && typeof info.data?.break_duration_minutes === "number"
      ? tryOutTimingSessions.reduce((sum, session) => sum + sessionDurations[session]!, 0) + info.data.break_duration_minutes * (tryOutTimingSessions.length - 1)
      : null
    : info.data?.duration_minutes;

  useEffect(() => {
    if (!perSession || (attempt?.status === "in_progress" && !onBreak && !lockedReview)) return;
    finishDecision.current?.(false);
    finishDecision.current = null;
    mobileNavigator.current?.close();
    finishDialog.current?.close();
    if (onBreak) breakHeading.current?.focus();
    if (lockedReview) checkHeading.current?.focus();
  }, [perSession, attempt?.status, onBreak, lockedReview]);

  const isReading = domain === "learning" && "kind" in startBody && startBody.kind === "reading";

  const questions = miniContext ? (attempt?.questions ?? []).map(item => ({ ...item, session: item.category === "vocabulary" ? "vocabulary_kanji" : item.category ?? item.session })) : sessionLocked ? onBreak ? [] : (attempt?.questions ?? []).filter(item => activeSessions.some(category => item.session === category)) : attempt?.questions ?? [];
  const index = Math.min(requestedIndex, Math.max(questions.length - 1, 0));

  const question = questions[Math.min(index, Math.max(questions.length - 1, 0))];

  const sessionIndex = assessmentSessions.findIndex(session => session === question?.session);

  const sessionLabel = assessmentSessionLabels[sessionIndex];

  const sessionQuestions = tryoutExperience && !combinedSession ? questions.filter(item => item.session === question?.session) : questions;

  function navigateTryOut(position: number, check = false) {

    if (!questions[position] || lockedReview || (sessionLocked && remaining === 0)) return;

    setQuestionIndex(position);

    setChecking(check);

    if (!tryoutExperience) return;

    const url = new URL(window.location.href);

    if (check) url.searchParams.set(`${historyKind}_stage`, "check");

    else url.searchParams.delete(`${historyKind}_stage`);

    if (questions[position]) url.searchParams.set(`${historyKind}_question`, String(questions[position].id));

    else url.searchParams.delete(`${historyKind}_question`);

    window.history.pushState(null, "", url);

  }

  function setIndex(value: number | ((previous: number) => number)) {

    navigateTryOut(typeof value === "function" ? value(index) : value);

  }

  const restoreTryOut = useEffectEvent(() => {

    const params = new URLSearchParams(window.location.search);

    const position = questions.findIndex(item => String(item.id) === params.get(`${historyKind}_question`));

    setQuestionIndex(Math.max(0, position));

    setChecking(params.get(`${historyKind}_stage`) === "check" && (!sessionLocked || position >= 0));

  });

  useEffect(() => {

    if (!tryoutExperience || !attempt?.id) return;

    const restore = () => restoreTryOut();

    const timer = window.setTimeout(restore, 0);

    window.addEventListener("popstate", restore);

    return () => { window.clearTimeout(timer); window.removeEventListener("popstate", restore); };

  }, [tryoutExperience, attempt?.id, sessionLocked, attempt?.current_session, attempt?.phase]);

  useEffect(() => {

    if (checking) checkHeading.current?.focus();

  }, [checking]);

  async function finishTryOut() {

    if (finalSubmission.current || attempt?.status !== "in_progress") return;

    finalSubmission.current = true;

    setConfirming("sync");

    try {

      if (attempt && tryOutRemaining(attempt, performance.now()) === 0) { await (miniContext ? flow.submit() : flow.expire()); return; }

      const synced = await flow.synchronize();

      if (!synced || synced.status === "completed" || (perSession && (synced.phase !== "session" || synced.current_session !== attempt?.current_session))) return;

      if (tryOutRemaining(synced, performance.now()) === 0) { await (miniContext ? flow.submit() : flow.expire()); return; }

      const unanswered = synced.questions.filter(item => (!sessionLocked || activeSessions.some(category => item.session === category)) && !synced.answers[item.id]).length;

      setPendingUnanswered(unanswered);

      const accepted = await new Promise<boolean>(resolve => {

        finishDecision.current = resolve;

        finishDialog.current?.showModal();

      });

      if (accepted) {

        setConfirming("submit");

        await flow.submit();

      }

    } finally {

      finalSubmission.current = false;

      setConfirming(false);

    }

  }

  const result = attempt?.result;
  const showingResult = attempt?.status === "completed" && Boolean(result);
  useEffect(() => { onResultViewChange?.(showingResult); }, [onResultViewChange, showingResult]);

  useEffect(() => {
    if (domain !== "learning" || !result || attempt?.status !== "completed" || flow.busy || reviewing) return;
    const programId = /^\/api\/student\/programs\/(\d+)\/chapters\//.exec(path)?.[1];
    if (!programId) return;
    // Fetch only after result commit; never interrupt an active assessment.
    const frame = requestAnimationFrame(() => requestAchievementNotice(Number(programId)));
    return () => cancelAnimationFrame(frame);
  }, [domain, path, result, attempt?.status, flow.busy, reviewing]);

  const passed = domain === "learning" && "kind" in startBody && startBody.kind === "mini" ? result?.passed : result?.overall_pass;

  useEffect(() => {

    if (tryoutExperience || !attempt?.expires_at || attempt.status === "completed") return;

    const timer = window.setInterval(() => setNow(scope ? performance.now() : Date.now()), scope ? 250 : 1000);

    return () => window.clearInterval(timer);

  }, [tryoutExperience, attempt?.expires_at, attempt?.status, scope]);

  useEffect(() => {

    if (attempt?.status === "completed") onComplete?.();

  }, [attempt?.id, attempt?.status, onComplete]);

  useEffect(() => {

    if (!tryoutExperience || !(onBreak ? attempt?.break_ends_at : attempt?.expires_at) || attempt?.status === "completed") return;

    const tick = () => setNow(performance.now());
    const resume = () => {
      if (document.visibilityState === "hidden") return;
      expiryRetry.current = { key: "", failures: 0, after: 0 };
      tick();
    };
    const timer = window.setInterval(tick, 250);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };

  }, [tryoutExperience, attempt?.id, attempt?.expires_at, attempt?.break_ends_at, attempt?.status, onBreak]);

  const remaining = tryoutExperience && attempt ? tryOutRemaining(attempt, now) : !tryoutExperience && attempt?.expires_at ? scope && attempt.server_now && attempt.request_started_at !== undefined && attempt.received_at !== undefined ? Math.max(0, Math.ceil((Date.parse(attempt.expires_at) - Date.parse(attempt.server_now) - Math.max(0, Math.max(now, attempt.received_at) - attempt.request_started_at)) / 1000)) : !scope && now ? Math.max(0, Math.ceil((Date.parse(attempt.expires_at) - now) / 1000)) : null : null;

  const breakRemaining = onBreak && attempt ? tryOutRemaining({ ...attempt, expires_at: attempt.break_ends_at }, now) : null;
  const deadline = onBreak ? attempt?.break_ends_at : attempt?.expires_at;
  const expiryKey = perSession && attempt ? `${attempt.id}:${attempt.phase}:${attempt.current_session}:${deadline}` : attempt?.id;
  const phaseRemaining = onBreak ? breakRemaining : remaining;

  useEffect(() => {

    if (lockedReview || attempt?.status !== "in_progress" || phaseRemaining !== 0) return;

    if (tryoutExperience) {

      if (!perSession) {
        if (miniContext && flow.busy) return;
        if (expiredSubmission.current === expiryKey) return;
        expiredSubmission.current = expiryKey ?? null;
        void (miniContext ? flow.submit() : flow.expire());
        return;
      }
      if (flow.submitting || flow.busy || expiredSubmission.current === expiryKey || (expiryRetry.current.key === String(expiryKey) && performance.now() < expiryRetry.current.after)) return;

      expiredSubmission.current = expiryKey ?? null;
      const key = String(expiryKey);
      void flow.expire().then(updated => {
        const updatedDeadline = updated?.phase === "break" ? updated.break_ends_at : updated?.expires_at;
        if (updated && (!perSession || `${updated.id}:${updated.phase}:${updated.current_session}:${updatedDeadline}` !== key)) return;
        if (expiredSubmission.current === expiryKey) expiredSubmission.current = null;
        const failures = expiryRetry.current.key === key ? expiryRetry.current.failures + 1 : 1;
        expiryRetry.current = { key, failures, after: performance.now() + Math.min(30000, 2000 * 2 ** Math.min(failures - 1, 4)) };
      });

      return;

    }

    if (flow.busy) return;

    if (scope) {

      if (expiredSubmission.current === attempt.id) return;

      expiredSubmission.current = attempt.id;

      void flow.submit();

    } else if (!flow.error) void flow.submit();

  }, [remaining, phaseRemaining, now, flow, attempt?.status, attempt?.id, scope, domain, tryoutExperience, perSession, lockedReview, expiryKey]);

  const countdown = tryoutExperience && !onBreak && remaining !== null ? `${String(Math.floor(remaining / 3600)).padStart(2, "0")}:${String(Math.floor(remaining / 60) % 60).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}` : null;
  const tryOutTimer = countdown !== null ? <div className="checkpoint-timer" role="timer"><span>TIMER</span><FiClock aria-hidden="true" /><strong>{countdown}</strong><small>{sessionLocked ? "Sisa waktu sesi" : "Sisa waktu ujian"}</small></div> : null;

  if (flow.loadingAttempt) return <section className={className}><LoadingSkeleton variant="assessment" label="Memuat…" /></section>;

  if (resultOnly && !attempt) return <section className={className}>{flow.error ? <p role="alert">{flow.error}</p> : <p role="status">Hasil tidak tersedia.</p>}</section>;

  if (miniContext && (!attempt || (attempt.status === "in_progress" && !miniEntered))) return <section className="tryout-prestart">{examDialog}<div className="tryout-prestart-layout"><div className="tryout-prestart-main"><section className="tryout-prestart-info"><p className="dash-kicker">EVALUASI CHAPTER {miniContext.chapter}</p><h1>{title}</h1><p>{miniContext.level} · Chapter {miniContext.chapter} · {miniContext.chapterTitle}</p><div className="tryout-info-tiles"><div><FiList aria-hidden="true" /><strong>{attempt?.questions.length ?? miniContext.questionCount} Soal</strong><span>Jumlah soal</span></div><div><FiClock aria-hidden="true" /><strong>{attempt?.duration_minutes ?? miniContext.durationMinutes ?? "—"} Menit</strong><span>Satu timer untuk seluruh chapter</span></div><div><FiBarChart2 aria-hidden="true" /><strong>{attempt?.passing_score ?? miniContext.passingScore ?? "—"} / 100</strong><span>Batas lulus</span></div><div><FiCheckSquare aria-hidden="true" /><strong>100</strong><span>Skor Maksimal</span></div></div></section><section className="assessment-warning"><h2><FiAlertTriangle aria-hidden="true" />Instruksi & Ketentuan Ujian</h2>{attempt?.status === "in_progress" && <p role="status">Kamu memiliki pengerjaan yang belum selesai. Pilih Lanjutkan Mini Checkpoint untuk meneruskan jawaban dan soal dari pengerjaan sebelumnya. Perubahan soal terbaru berlaku saat memulai pengerjaan baru.</p>}<p>Waktu berjalan sejak Mini Checkpoint dimulai dan tetap berjalan saat kamu berpindah halaman. Seluruh soal menggunakan satu timer. Audio hanya dapat diputar satu kali saat pengerjaan.</p><p>Periksa jawaban sebelum mengumpulkan. Setelah dikumpulkan, jawaban tidak dapat diubah. Pembahasan tersedia pada hasil.</p></section>{flow.error && <p role="alert">{flow.error}</p>}<div className="tryout-check-actions"><Link className="button button-secondary" href={miniContext.href}>Kembali ke Aktivitas Chapter</Link><button className="button button-primary" type="button" disabled={flow.busy || (!attempt && (!miniContext.ready || Boolean(flow.error)))} onClick={() => attempt ? setMiniEntered(true) : requestStart()}>{attempt ? "Lanjutkan Mini Checkpoint" : !miniContext.ready ? "Sedang Disiapkan" : flow.busy ? "Memproses…" : "Mulai Mini Checkpoint"}</button></div></div></div></section>;

  if (!attempt && tryoutExperience) return <section className="tryout-prestart">{examDialog}<div className="tryout-prestart-layout"><div className="tryout-prestart-main"><section className="tryout-prestart-info"><p className="dash-kicker">INFORMASI SIMULASI</p><h1>{title}</h1><div className="tryout-info-tiles"><div><FiClock aria-hidden="true" /><strong>{totalMinutes == null ? "—" : `${totalMinutes} Menit`}</strong><span>{prestartPerSession ? "Total perkiraan waktu" : "Total Waktu"}</span></div><div><FiList aria-hidden="true" /><strong>{info.data ? prestartSessions.length : "—"}</strong><span>Pembagian</span></div><div><FiBarChart2 aria-hidden="true" /><strong>{info.data?.max_score ?? "—"}</strong><span>Skor Maksimal</span></div><div><FiCheckSquare aria-hidden="true" /><strong>Review Mode</strong><span>Tersedia: —</span></div></div></section><section className="assessment-warning"><h2><FiAlertTriangle aria-hidden="true" />Instruksi & Ketentuan Ujian</h2><p>{prestartPerSession ? `Tiga sesi waktu: Kosakata & Kanji, Tata Bahasa & Reading, dan Audio. Tata Bahasa dan Reading menggunakan waktu yang sama dalam Sesi 2. Kamu dapat berpindah di antara keduanya selama sesi aktif. Empat bagian penilaian tetap terpisah. Total waktu mencakup ${tryOutTimingSessions.length - 1} jeda${info.data?.break_duration_minutes == null ? "" : `, masing-masing ${info.data.break_duration_minutes} menit`}. Sesi berikutnya dimulai otomatis saat waktu istirahat habis. Kamu juga dapat memulai lebih awal dengan menekan Mulai Sesi Berikutnya. Sesi yang selesai tidak dapat dibuka kembali selama ujian.` : info.data?.duration_minutes != null ? `Pengerjaan dibatasi ${info.data.duration_minutes} menit sesuai durasi yang ditampilkan. Waktu berjalan sejak ${examName} dimulai.` : "Ikuti informasi waktu yang ditampilkan saat pengerjaan."}</p><p>Pastikan koneksi internet stabil. Periksa jawaban sebelum menyelesaikan kuis. Setelah submit final, jawaban tidak dapat diubah; gunakan Review Jawaban pada hasil untuk memeriksa jawaban.</p></section></div><section className="tryout-sections"><h2>Materi Sesi</h2>{prestartSessions.map(([code, label], index) => { const Icon = code === "audio" ? FiHeadphones : code === "reading" ? FiBookOpen : code === "grammar" ? FiFileText : FiList; return <div key={code}><Icon aria-hidden="true" /><strong>{prestartPerSession && `Sesi ${index + 1} — `}<PlacementRichText value={label} /></strong>{prestartPerSession && <span className="tryout-session-duration">{sessionDurations[code as keyof typeof sessionDurations] == null ? "Durasi belum tersedia" : `${sessionDurations[code as keyof typeof sessionDurations]} menit`}</span>}</div>; })}</section><div className="tryout-prestart-action"><p className="exam-start-notice">Dengan menekan Mulai, kamu menyatakan telah membaca dan memahami instruksi serta ketentuan ujian di atas.</p>{startActions?.(flow.busy)}{flow.error && <p role="alert">{flow.error}</p>}<button className="button button-primary" type="button" disabled={flow.busy} onClick={requestStart}>Mulai {examName}</button>{onBack && <button className="button button-secondary" type="button" disabled={flow.busy} onClick={onBack}>Kembali</button>}</div>{info.error && <p className="tryout-prestart-error" role="alert">{info.error}</p>}</div></section>;

  if (!attempt) return <section className={className}><header className="learning-question-head"><h1>{title}</h1></header>{flow.error && <p role="alert">{flow.error}</p>}<button className="button button-primary" type="button" disabled={flow.busy || domain === "placement"} onClick={() => void flow.start(startBody)}>Mulai</button></section>;

  if (miniContext && attempt.status === "completed" && result && !reviewing) return <><MiniCheckpointResult title={title} level={miniContext.level} chapter={miniContext.chapter} chapterTitle={miniContext.chapterTitle} percentage={result.percentage} passed={passed ?? undefined} passingScore={result.passing_score ?? attempt.passing_score ?? miniContext.passingScore} correct={result.correct} wrong={result.wrong} unanswered={result.unanswered} href={miniContext.href} busy={flow.busy} retryDisabled={!miniContext.ready} onReview={async () => { if (await flow.review()) { setIndex(0); setReviewing(true); } }} onRetry={requestStart} />{examDialog}{flow.error && <p role="alert">{flow.error}</p>}</>;

  if (tryoutExperience && attempt.status === "completed" && result && !reviewing) return (

    <section className={`tryout-result-page${tryoutExperience ? " tryout-result-redesign" : ""}`}>

      {examDialog}

      {tryoutExperience && onBack && <button className="result-back-link" type="button" onClick={onBack}><FiArrowLeft aria-hidden="true" />Kembali ke Daftar</button>}

      <header className="tryout-result-header"><div><h1>Hasil {title}</h1>{miniContext && <p>{miniContext.level} · Chapter {miniContext.chapter} · {miniContext.chapterTitle}</p>}<p>{tryoutExperience ? "Lihat pencapaianmu dan temukan materi yang perlu ditingkatkan." : "Ringkasan hasil pengerjaan simulasi"}</p></div>{resultContext && <span className="tryout-best-score">{tryoutExperience ? "Skor Terbaik" : "Best Score"}: <strong>{resultContext.bestScore ?? "—"}</strong></span>}</header>

      {flow.error && <p role="alert">{flow.error}</p>}

      {tryoutExperience && <div className="result-hero-summary">

        <section className="result-best-card"><h2>{miniContext ? "Nilai Mini Checkpoint" : "Skor Terbaik"}</h2><div className="result-hero-value">{miniContext ? result.percentage ?? "—" : resultContext?.bestScore ?? "—"}<span>{miniContext ? " / 100" : " poin"}</span></div><h3>{miniContext ? passed ? "Lulus" : "Belum lulus" : "Tetap semangat!"}</h3><p>{miniContext ? `Batas lulus: ${result.passing_score ?? attempt.passing_score ?? miniContext.passingScore ?? "—"} / 100. Tinjau pembahasan untuk memahami jawabanmu.` : "Setiap latihan adalah langkah untuk meningkatkan kemampuanmu. Yuk, tinjau jawaban dan coba lagi!"}</p></section>

        <section className="result-total-card"><h2>Jawaban Benar</h2><div className="result-hero-value">{result.correct}<span>/ {result.correct + result.wrong + result.unanswered} soal</span></div><span className="result-status">{passed === true ? "Lulus" : passed === false ? "Belum lulus" : "—"}</span><p>Hasil pengerjaan simulasi ini</p></section>

      </div>}

      {!miniContext && <section className="tryout-result-score">

        <div className="tryout-result-details">

          <h2>{tryoutExperience ? "Rincian Nilai per Bagian" : "RINCIAN SKOR"}</h2>

          <div className="tryout-result-sessions">{result.sessions?.map(section => (

            <article key={section.code}>

              <h3>{assessmentSessionLabels[assessmentSessions.findIndex(code => code === section.code)] ?? section.label}</h3>

              <div><span>Jawaban benar</span><strong>{section.correct} / {section.correct + section.wrong + section.unanswered} soal</strong></div>

              {tryoutExperience && <small>Batas lulus: {section.passing_score} {section.passing_score_basis === "points" ? "poin" : "jawaban benar"}</small>}

              {tryoutExperience && <span className="tryout-result-pass" data-passed={section.pass}>{section.pass ? "Lulus" : "Belum lulus"}</span>}

            </article>

          ))}</div>

        </div>

        {!tryoutExperience && <div className="tryout-result-total"><h2>TOTAL SKOR</h2><strong>{result.earned ?? result.correct}</strong><span>/ {result.max ?? result.correct + result.wrong + result.unanswered}</span><p>{passed === true ? "LULUS" : passed === false ? "BELUM LULUS" : "—"}</p></div>}

      </section>}

      <div className="tryout-result-info-grid tryout-result-learning-card">

        <section className="tryout-result-reference"><h2>Ringkasan Jawaban</h2><dl><div><dt>{tryoutExperience ? "Benar" : "Jawaban Benar"}</dt><dd>{result.correct}</dd></div><div><dt>{tryoutExperience ? "Salah" : "Jawaban Salah"}</dt><dd>{result.wrong}</dd></div><div><dt>{tryoutExperience ? "Kosong" : "Tidak Dijawab"}</dt><dd>{result.unanswered}</dd></div></dl></section>

        {!miniContext && <section className="tryout-result-recommendation"><h2>Rekomendasi Belajar</h2>{tryoutStudyRecommendations(result.sessions).length ? <><p className="study-recommendation-intro">{tryoutExperience ? "Fokus pada materi yang perlu ditingkatkan. Pilih salah satu untuk melihat saran belajar." : "Mulai dari materi dengan nilai terendah. Gunakan Review Jawaban untuk melihat bagian yang perlu diulang."}</p><ol className="study-recommendation-list">{tryoutStudyRecommendations(result.sessions).map((item, index) => <li key={item.code}><span className="study-recommendation-number" aria-hidden="true">{index + 1}</span><div><header><h3>{assessmentSessionLabels[assessmentSessions.findIndex(code => code === item.code)] ?? item.label}</h3><span className="study-recommendation-score" aria-label={`Nilai sesi ${item.percentage} persen`}>{item.percentage}%</span></header><p>{item.description}</p>{resultContext && <Link className="study-recommendation-link" href={`/journey/${encodeURIComponent(resultContext.level.toLowerCase())}`}>Pelajari {item.code === "reading" ? "Reading" : item.code === "audio" ? "Audio" : assessmentSessionLabels[assessmentSessions.findIndex(code => code === item.code)] ?? item.label}<FiArrowRight aria-hidden="true" /></Link>}</div></li>)}</ol></> : <p>Rincian nilai sesi belum tersedia untuk menentukan rekomendasi belajar.</p>}</section>}

      </div>

      <div className="tryout-result-actions" aria-label="Aksi hasil ujian">
        {miniContext && <Link className="button button-secondary" href={miniContext.href}>Kembali ke Aktivitas Chapter</Link>}

        {tryoutExperience && <button className="button button-primary tryout-result-review" type="button" disabled={flow.busy} onClick={async () => { if (await flow.review()) { setIndex(0); setReviewing(true); } }}>{miniContext ? "Lihat Pembahasan" : "Review Jawaban"}<FiArrowRight aria-hidden="true" /></button>}

        {!tryoutExperience && onBack && <button className="button button-secondary tryout-result-back" type="button" onClick={onBack}><FiArrowLeft aria-hidden="true" />Kembali ke Daftar</button>}

        {!resultOnly && <button className="button button-secondary tryout-result-retry" type="button" disabled={flow.busy || Boolean(miniContext && !miniContext.ready)} onClick={requestStart}>{miniContext ? "Coba Lagi" : `Ulangi ${examName}`}</button>}

        {!tryoutExperience && <button className="button button-primary tryout-result-review" type="button" disabled={flow.busy} onClick={async () => { if (await flow.review()) { setIndex(0); setReviewing(true); } }}>{miniContext ? "Lihat Pembahasan" : "Review Jawaban"}<FiArrowRight aria-hidden="true" /></button>}

        {tryoutExperience && onBack && <button className="button result-back-link" type="button" onClick={onBack}>Kembali ke Daftar</button>}

      </div>

    </section>

  );

  if (domain === "learning" && (attempt.kind === "audio" || attempt.kind === "reading") && attempt.status === "completed" && result && !reviewing) return (

    <div><section className="daily-practice-result" aria-label={`Hasil ${title}`}>

      <header className="daily-result-header"><span className="daily-result-icon">{isReading ? <FiBookOpen aria-hidden="true" /> : <FiHeadphones aria-hidden="true" />}</span><div><p>LATIHAN SELESAI</p><h1>Hasil {title}</h1><p>Ringkasan jawaban latihanmu.</p></div></header>

      {flow.error && <p role="alert">{flow.error}</p>}

      <div className="daily-result-summary">

        <div className="daily-result-score"><span>Jawaban benar</span><strong>{result.correct}</strong><span>dari {result.correct + result.wrong + result.unanswered} soal</span></div>

        <dl className="daily-result-stats"><div><dt>Jawaban benar</dt><dd>{result.correct}</dd></div><div><dt>Jawaban salah</dt><dd>{result.wrong}</dd></div><div><dt>Tidak dijawab</dt><dd>{result.unanswered}</dd></div></dl>

      </div>

      {!isReading && result.recommendation_level && result.recommendation_level.trim() !== "—" && <section className="daily-result-note"><h2>Rekomendasi</h2><p>{result.recommendation_level}</p></section>}

      <footer className="daily-result-actions"><button className="button daily-result-retry" type="button" disabled={flow.busy} onClick={() => { setIndex(0); void flow.start(startBody); }}>Coba Lagi</button><button className="button daily-result-review" type="button" disabled={flow.busy} onClick={async () => { if (await flow.review()) { setIndex(0); setReviewing(true); } }}>Review Jawaban<FiArrowRight aria-hidden="true" /></button></footer>

    </section><div className="daily-result-chapter-link"><Link className="button button-primary" href={readingContext?.href ?? pathname.replace(/\/(audio|reading)\/?$/, "")}>Lanjut ke Aktivitas Chapter<FiArrowRight aria-hidden="true" /></Link></div></div>

  );

  if (attempt.status === "completed" && result && !reviewing) return <section className="checkpoint-result tryout-result-report"><h1>Hasil {title}</h1>{flow.error && <p role="alert">{flow.error}</p>}<div className="checkpoint-result-stats"><div><span>Jawaban benar dari seluruh soal</span><strong>{result.correct} / {result.correct + result.wrong + result.unanswered}</strong></div><div><span>Jawaban benar</span><strong>{result.correct}</strong></div><div><span>Tidak Dijawab</span><strong>{result.unanswered}</strong></div></div>{result.sessions && <section className="tryout-section-scores">{result.sessions.map(section => <article key={section.code}><strong>{tryoutExperience ? assessmentSessionLabels[assessmentSessions.findIndex(code => code === section.code)] ?? section.label : section.label}</strong><b>{section.correct} / {section.correct + section.wrong + section.unanswered} soal</b><small>Passing score: {section.passing_score} • {section.passing_score_basis === "points" ? "Skor" : "Jawaban benar"}</small>{(!tryoutExperience || result.total_passing_score != null) && <span>{section.pass ? "LULUS" : "TIDAK LULUS"}</span>}</article>)}</section>}{(!tryoutExperience || result.total_passing_score != null) && <p>{passed === true ? "LULUS" : passed === false ? "TIDAK LULUS" : "—"}</p>}<section className="checkpoint-recommendation"><p className="dash-kicker">REKOMENDASI</p><p>{isReading ? "Data topik bacaan belum cukup untuk memberikan rekomendasi belajar." : result.recommendation_level ?? "—"}</p></section>{domain !== "placement" && <button className="button button-secondary" type="button" disabled={flow.busy} onClick={async () => { if (await flow.review()) { setIndex(0); setReviewing(true); } }}>Review Jawaban</button>}<button className="button button-secondary" type="button" disabled={flow.busy} onClick={() => { setIndex(0); void flow.start(startBody); }}>Coba Lagi</button></section>;

  if (onBreak) {
    const nextLabel = activeGroup?.label;
    return <section className="tryout-break" aria-labelledby="tryout-break-title" aria-busy={flow.busy}>
      <header className="tryout-break-header"><span className="tryout-break-icon"><FiCheckSquare aria-hidden="true" /></span><p className="dash-kicker">JEDA ANTAR SESI</p><h1 ref={breakHeading} tabIndex={-1} id="tryout-break-title">Sesi {attempt.current_session} selesai!</h1><p>Jawabanmu sudah tersimpan.</p></header>
      <div className="tryout-break-body">
        <h2>Waktu Istirahat</h2>
        <div className="tryout-break-timer" role="timer" aria-label="Sisa waktu istirahat"><FiClock aria-hidden="true" /><strong>{breakRemaining === null ? "—" : `${String(Math.floor(breakRemaining / 60)).padStart(2, "0")}:${String(breakRemaining % 60).padStart(2, "0")}`}</strong></div>
        <p>Sesi berikutnya akan dimulai otomatis saat waktu istirahat habis.</p>
        <section className="tryout-break-next"><span>Sesi berikutnya</span><h2>{nextLabel}</h2><p>{attempt.session_duration_minutes?.[activeSession] == null ? "Durasi sesi belum tersedia." : `Durasi pengerjaan: ${attempt.session_duration_minutes[activeSession]} menit.`}</p></section>
        {flow.error && <p role="alert">{flow.error}<button type="button" className="button button-secondary" disabled={flow.busy} onClick={() => void (miniContext ? flow.submit() : flow.expire())}>Coba Lagi</button></p>}
        <button type="button" className="button button-primary" disabled={flow.busy || breakRemaining === 0} onClick={() => { setQuestionIndex(0); setChecking(false); void flow.nextSession(); }}>{flow.busy ? "Memproses…" : "Mulai Sesi Berikutnya"}</button>
        <small>Kamu dapat memulai lebih awal jika sudah siap. Sesi yang selesai tidak dapat dibuka kembali.</small>
      </div>
    </section>;
  }

  if (tryoutExperience && attempt.status === "in_progress" && (checking || lockedReview)) {

    const answered = questions.filter(item => Boolean(flow.answers[item.id])).length;

    const unanswered = questions.length - answered;

    return <section className={`tryout-answer-check${miniContext ? " mini-answer-check" : ""}`} aria-busy={Boolean(confirming)}>

      <header className="tryout-check-header"><div className="tryout-check-heading"><div><p className="tryout-check-eyebrow">{miniContext ? title : "PEMERIKSAAN AKHIR"}</p><h1 ref={checkHeading} tabIndex={-1}>Periksa Jawaban</h1></div>{miniContext && !lockedReview && countdown !== null && <div className="mini-answer-check-timer" role="timer" aria-label="Sisa waktu"><FiClock aria-hidden="true" /><div><span>Sisa waktu</span><strong>{countdown}</strong></div></div>}</div>{!miniContext && <p>{title}</p>}{lockedReview ? <div className="tryout-expired-notice" role="status"><h2>Waktu Try Out telah habis</h2><p>Seluruh jawabanmu sudah tersimpan. Kamu dapat memeriksa jawaban sebelum melihat hasil Try Out.</p></div> : <p>Periksa kelengkapan jawabanmu. Pilih nomor soal untuk kembali mengedit sebelum menyelesaikan kuis.</p>}<dl className="tryout-check-summary"><div><dt>Total soal</dt><dd>{questions.length}</dd></div><div><dt>Terjawab</dt><dd>{answered}</dd></div><div><dt>Belum dijawab</dt><dd>{unanswered}</dd></div></dl></header>

      <dialog ref={finishDialog} className="tryout-finish-dialog" aria-labelledby="tryout-finish-title" aria-describedby="tryout-finish-description" onCancel={event => { event.preventDefault(); decideFinish(false); }}>

        <div className="tryout-finish-icon"><FiCheckSquare aria-hidden="true" /></div><h2 id="tryout-finish-title">{sessionLocked ? "Selesaikan Sesi?" : "Selesaikan Kuis?"}</h2><p id="tryout-finish-description">{sessionLocked ? `Jawaban sesi ${activeGroup?.label ?? sessionLabel} akan dikumpulkan dan tidak dapat diubah. Pastikan kamu sudah memeriksa jawaban sesi ini.` : "Jawaban akan dikumpulkan secara final dan tidak dapat diubah. Pastikan kamu sudah memeriksa jawabanmu."}</p>

        {pendingUnanswered > 0 && <p className="tryout-check-warning">Masih ada {pendingUnanswered} soal yang belum dijawab. Kamu tetap dapat menyelesaikan {sessionLocked ? "sesi ini" : examName}, tetapi soal yang kosong akan dihitung sebagai tidak benar.</p>}

        <div className="tryout-check-actions"><button type="button" className="button button-secondary" autoFocus onClick={() => decideFinish(false)}>Kembali Periksa</button><button type="button" className="button button-primary" onClick={() => decideFinish(true)}>{sessionLocked ? "Ya, Selesaikan Sesi" : "Ya, Selesaikan Kuis"}</button></div>

      </dialog>

      {!miniContext && !lockedReview && tryOutTimer}

      {flow.error && <p role="alert">{flow.error}{!lockedReview && remaining === 0 && <button type="button" disabled={flow.busy} onClick={() => void (miniContext ? flow.submit() : flow.expire())}>Coba Lagi</button>}</p>}

      <div className="tryout-check-sessions">{(miniContext ? [...new Set(questions.map(item => item.session))] : activeSessions).map(session => {

        const section = assessmentSessions.findIndex(category => category === session);
        const items = questions.map((item, position) => ({ item, position })).filter(({ item }) => item.session === session);

        return <section className="tryout-check-card" key={String(session)} aria-labelledby={`tryout-check-${session}`}>

          <h2 id={`tryout-check-${session}`}>{miniContext && session === "grammar" ? "Pola Kalimat" : assessmentSessionLabels[section] ?? "Soal Chapter"}</h2>

          <p>{items.filter(({ item }) => Boolean(flow.answers[item.id])).length}/{items.length} dijawab</p>

          <nav aria-label={`Pemeriksaan ${miniContext && session === "grammar" ? "Pola Kalimat" : assessmentSessionLabels[section] ?? "Soal Chapter"}`}><div className="tryout-check-numbers">{items.map(({ item, position }) => {

            const checked = Boolean(flow.answers[item.id]);

            return <button type="button" key={item.id} disabled={lockedReview || (sessionLocked && remaining === 0) || Boolean(confirming)} className={checked ? "answered" : "unanswered"} aria-label={`Soal ${position + 1}, ${checked ? "Terjawab" : "Belum Dijawab"}`} onClick={() => navigateTryOut(position)}>{checked ? <FiCheckSquare aria-hidden="true" /> : <FiAlertTriangle aria-hidden="true" />}<span>{position + 1}</span></button>;

          })}</div></nav>

        </section>;

      })}</div>

      {unanswered > 0 && <p className="tryout-check-warning">Masih ada {unanswered} soal yang belum dijawab. Kamu tetap dapat menyelesaikan {sessionLocked ? "sesi ini" : examName}, tetapi soal yang kosong akan dihitung sebagai tidak benar.</p>}

      <footer className="tryout-check-actions">{lockedReview ? <button type="button" className="button button-primary" aria-busy={flow.submitting} disabled={flow.busy || flow.submitting} onClick={() => void flow.submit()}>{flow.submitting ? "Mengumpulkan…" : "Lihat Hasil Try Out"}</button> : <><button type="button" className="button button-secondary" disabled={Boolean(confirming)} onClick={() => navigateTryOut(index)}>Kembali ke Soal</button><button type="button" className="button button-primary" aria-busy={Boolean(confirming)} disabled={Boolean(confirming) || flow.submitting} onClick={() => void finishTryOut()}>{confirming === "sync" ? "Menyinkronkan…" : confirming === "submit" ? "Mengumpulkan…" : sessionLocked ? "Selesaikan Sesi" : "Selesaikan Kuis"}</button></>}</footer>

    </section>;

  }

  const isFirst = index === 0;

  const isLast = index >= questions.length - 1;

  const allAnswered = domain === "learning" && startBody && "kind" in startBody && startBody.kind !== "mini"

    ? questions.every(item => Boolean(flow.answers[item.id]))

    : true;

  const sessionPosition = sessionQuestions.findIndex(item => item.id === question?.id);

  const navigatorPage = Math.floor(Math.max(0, sessionPosition) / 25);

  const navigatorQuestions = miniContext ? sessionQuestions : tryoutExperience ? sessionQuestions.slice(navigatorPage * 25, (navigatorPage + 1) * 25) : sessionQuestions;

  const navigatorGroups = tryoutExperience && !miniContext ? sessionQuestions.reduce<{ key: string; instruction: typeof question.instruction; items: typeof sessionQuestions }[]>((groups, item) => {

    const key = JSON.stringify([combinedSession ? item.session : null, item.instruction ?? null]);

    const previous = groups[groups.length - 1];

    if (previous?.key === key) previous.items.push(item);

    else groups.push({ key, instruction: item.instruction, items: [item] });

    return groups;

  }, []) : [{ key: "questions", instruction: undefined, items: navigatorQuestions }];

  const saveStatus = flow.busy ? "Menyimpan…" : flow.error ? "—" : "Tersimpan";

  const mobileTryout = (domain === "tryout" && !reviewing && attempt.status === "in_progress") || Boolean(miniContext);
  const miniCategories = miniContext ? [...new Set(questions.map(item => item.session))] : [];
  const miniCategoryLabel = (session: typeof question.session) => session === "grammar" ? "Pola Kalimat" : session === "vocabulary_kanji" ? "Kosakata & Kanji" : session === "reading" ? "Reading" : session === "audio" ? "Audio" : "Soal Chapter";
  const mobileQuestions = questions.filter(item => item.session === (mobileSession && activeSessions.some(category => category === mobileSession) ? mobileSession : question?.session));
  const answeredCount = questions.filter(item => flow.answers[item.id]).length;
  const answerReview = reviewing && attempt.status === "completed";
  const reviewAnswerAvailable = answerReview && question?.correct_option !== undefined && Object.hasOwn(question.options, question.correct_option);
  const activeMini = Boolean(miniContext) && !answerReview;
  const miniNavigator = (mobile = false) => activeMini ? <>
    <div className="mini-question-navigator">
      <h2>Navigasi Soal</h2>
      <nav className="mini-number-grid" aria-label="Nomor soal Mini Checkpoint">
        {questions.map((item, position) => <button type="button" key={item.id} aria-label={`Soal ${position + 1}, ${flow.answers[item.id] ? "sudah dijawab" : "belum dijawab"}`} aria-current={position === index ? "step" : undefined} className={[position === index ? "active" : "", flow.answers[item.id] ? "answered" : ""].filter(Boolean).join(" ")} onClick={() => { setIndex(position); if (mobile) mobileNavigator.current?.close(); }}>{position + 1}</button>)}
      </nav>
      <p className="mini-nav-legend"><span className="active">Aktif</span><span className="answered">Dijawab</span><span>Belum dijawab</span></p>
    </div>
    <p className="mini-save-status"><span>{answeredCount} dari {questions.length} soal dijawab</span><span role="status">{saveStatus}</span></p>
  </> : <div className="mini-question-navigator"><h2>Navigator Soal</h2><p className="mini-nav-status">{answeredCount} dari {questions.length} soal dijawab <span role="status">{saveStatus}</span></p><div className="mini-category-list" role="group" aria-label="Kategori soal">{miniCategories.map(category => { const items = questions.filter(item => item.session === category); return <button type="button" key={String(category)} aria-pressed={question?.session === category} onClick={() => { setIndex(questions.findIndex(item => item.session === category)); }}><span>{miniCategoryLabel(category)}</span><small>{items.filter(item => flow.answers[item.id]).length}/{items.length} dijawab</small></button>; })}</div><nav className="mini-number-grid" aria-label={`Nomor soal ${miniCategoryLabel(question?.session)}`}>{sessionQuestions.map(item => { const position = questions.findIndex(candidate => candidate.id === item.id); return <button type="button" key={item.id} aria-label={`Soal ${position + 1}, ${flow.answers[item.id] ? "sudah dijawab" : "belum dijawab"}`} aria-current={position === index ? "step" : undefined} className={position === index ? "active" : flow.answers[item.id] ? "answered" : ""} onClick={() => { setIndex(position); if (mobile) mobileNavigator.current?.close(); }}>{position + 1}</button>; })}</nav><p className="mini-nav-legend"><span className="active">Aktif</span><span className="answered">Dijawab</span><span>Belum dijawab</span></p>{!answerReview && <button type="button" className="button button-primary" disabled={flow.submitting} onClick={() => { if (mobile) mobileNavigator.current?.close(); navigateTryOut(index, true); }}>Periksa Jawaban</button>}</div>;

  const readingLayout = isReading;
  const practiceNavigator = readingLayout || (domain === "learning" && attempt.kind === "audio");

  const examReading = tryoutExperience && question?.session === "reading" && !activeMini;
  const tryoutImages = domain === "tryout" || Boolean(miniContext);

  const QuestionPanel = Fragment;

  const readingPassage = isReading && question ? <section className="reading-passage" key={question.passage?.id ?? JSON.stringify(question.passage ?? question.reading_passage ?? null)} aria-label="Teks bacaan">

    {readingLayout && <header className="reading-passage-header"><FiBookOpen aria-hidden="true" /><h2>Teks Reading</h2></header>}

    <div className="reading-passage-body" lang="ja" tabIndex={0} role="region" aria-label="Isi teks Reading">

      {question.passage ? <><h3><PlacementRichText value={question.passage.title} /></h3><div><PlacementRichText value={question.passage.body} /></div></> : question.reading_passage && <div><PlacementRichText value={question.reading_passage} /></div>}

    </div>

  </section> : null;

  return (

    <div className={tryoutExperience ? `${className}${miniContext ? ` ${miniStyles.runner}${!answerReview ? ` ${miniStyles.active}` : ""}` : ""}${domain === "checkpoint" || miniContext ? ` checkpoint-readable-content ${tryOutJapaneseFont.variable}` : ""} tryout-runner-polished${tryoutExperience ? " tryout-placement-style" : ""}${domain === "tryout" ? ` tryout-readable-content ${tryOutJapaneseFont.variable}` : ""}${mobileTryout ? " tryout-mobile-exam" : ""}` : `${className}${domain === "learning" && attempt.kind === "mini" ? ` checkpoint-readable-content ${tryOutJapaneseFont.variable}` : ""}${readingLayout ? " reading-workspace" : ""}${domain === "learning" && (attempt.kind === "audio" || attempt.kind === "reading") && !answerReview ? " daily-practice-runner" : ""}`}>

      {examDialog}

      {mobileTryout && <>
        <nav className="tryout-mobile-footer" aria-label={miniContext ? "Navigasi Mini Checkpoint" : "Navigasi pengerjaan Try Out"}>
          <button type="button" className="button button-secondary" disabled={isFirst} onClick={() => setIndex(index - 1)}><FiArrowLeft aria-hidden="true" />Sebelumnya</button>
          <button type="button" className="button button-secondary" aria-haspopup="dialog" aria-controls="tryout-mobile-navigator" onClick={() => { setMobileSession(String(question?.session ?? assessmentSessions[0])); mobileNavigator.current?.showModal(); }}><FiMenu aria-hidden="true" /><span>Navigator<small>{miniContext ? index + 1 : sessionPosition + 1} / {miniContext ? questions.length : sessionQuestions.length}</small></span></button>
          <button type="button" className="button button-secondary" disabled={isLast && !miniContext} onClick={() => miniContext && isLast ? answerReview ? setReviewing(false) : navigateTryOut(index, true) : setIndex(index + 1)}>{miniContext && isLast ? answerReview ? "Hasil" : "Periksa" : "Selanjutnya"}<FiArrowRight aria-hidden="true" /></button>
        </nav>
        <dialog ref={mobileNavigator} id="tryout-mobile-navigator" className="tryout-mobile-sheet" aria-labelledby="tryout-mobile-navigator-title" aria-describedby="tryout-mobile-navigator-description" onClick={event => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) event.currentTarget.close(); } }}>
          <header><div><h2 id="tryout-mobile-navigator-title">Navigator Soal</h2><p id="tryout-mobile-navigator-description">{miniContext ? activeMini ? "Pilih nomor soal" : "Pilih kategori atau nomor soal" : sessionLocked ? "Pilih nomor soal pada sesi aktif" : "Pilih sesi atau nomor soal"}</p></div><button type="button" className="button button-secondary" aria-label="Tutup Navigator" autoFocus onClick={() => mobileNavigator.current?.close()}><FiX aria-hidden="true" /></button></header>
          <div className="tryout-mobile-sheet-content">
            {miniContext ? miniNavigator(true) : <>{sessionLocked ? <section className="tryout-active-session" aria-label="Sesi aktif"><span>Sesi {(attempt.current_session ?? 0) + 1} dari {timingGroups.length}</span><strong>{activeGroup?.label}</strong>{combinedSession && <div className="tryout-mobile-sessions" role="group" aria-label="Pilihan bagian sesi aktif">{activeSessions.map(category => <button type="button" key={category} aria-pressed={(mobileSession ?? question?.session) === category} onClick={() => setMobileSession(category)}>{assessmentSessionLabels[assessmentSessions.indexOf(category)]}</button>)}</div>}</section> : <div className="tryout-mobile-sessions" role="group" aria-label="Pilihan sesi">
              {activeSessions.map(session => {
                const position = assessmentSessions.indexOf(session);
                const items = questions.filter(item => item.session === session);
                return <button type="button" key={session} aria-pressed={(mobileSession ?? question?.session) === session} disabled={!items.length} onClick={() => setMobileSession(session)}><span>{assessmentSessionLabels[position]}</span><small>{items.filter(item => flow.answers[item.id]).length}/{items.length} dijawab</small></button>;
              })}
            </div>}
            <nav className="tryout-mobile-numbers" aria-label="Nomor soal sesi">
              {mobileQuestions.map((item, position) => <button type="button" key={item.id} aria-label={`Soal ${position + 1}`} aria-current={item.id === question?.id ? "step" : undefined} className={item.id === question?.id ? "active" : flow.answers[item.id] ? "answered" : ""} onClick={() => { setIndex(questions.findIndex(candidate => candidate.id === item.id)); mobileNavigator.current?.close(); }}>{position + 1}</button>)}
            </nav>
            <p className="tryout-mobile-legend"><span>Aktif</span><span>Terjawab</span><span>Belum dijawab</span></p></>}
          </div>
          {!miniContext && <footer><p>{answeredCount} / {questions.length} dijawab</p><button type="button" className="button button-primary tryout-check-answer" disabled={flow.submitting} onClick={() => { mobileNavigator.current?.close(); navigateTryOut(index, true); }}>Periksa Jawaban</button></footer>}
        </dialog>
      </>}

      <header className={`learning-question-head${tryoutExperience ? " tryout-exam-topbar" : ""}`} aria-label={tryoutExperience ? `Informasi pengerjaan ${examName}` : undefined}>

        {miniContext ? <div><h1>{answerReview ? "Pembahasan Mini Checkpoint" : "Mini Checkpoint"}</h1><p>{miniContext.level} · Chapter {miniContext.chapter} · {miniCategoryLabel(question?.session)}</p></div> : readingLayout ? <div><h1>{answerReview ? `Pembahasan ${title}` : title}</h1>{readingContext && <p>{readingContext.label}</p>}</div> : tryoutExperience ? <h1>{reviewing ? "Pembahasan " : ""}<strong>{title.split(" - ")[0]}</strong><span>{title.includes(" - ") ? ` | ${title.split(" - ").slice(1).join(" - ")}` : ""}{sessionLabel ? ` - ${sessionLabel}` : ""}</span></h1> : tryoutExperience ? <><h1>{reviewing ? "Pembahasan " : ""}Soal {Math.min(index + 1, questions.length)} dari {questions.length}</h1><p>{title}{sessionLabel ? ` • ${sessionLabel}` : ""}</p><p className="tryout-runner-status">{questions.filter(item => flow.answers[item.id]).length} / {questions.length} Terjawab<span role="status">{saveStatus}</span></p></> : <h1>{answerReview ? `Pembahasan ${title}` : title}</h1>}

        {domain !== "tryout" && sessionLocked && <p className="tryout-active-session">Sesi {(attempt.current_session ?? 0) + 1} dari {timingGroups.length} — {activeGroup?.label}</p>}

        {mobileTryout && <div className="tryout-mobile-status"><span>{miniContext ? miniCategoryLabel(question?.session) : sessionLabel}</span><strong>Soal {miniContext ? index + 1 : sessionPosition + 1} dari {miniContext ? questions.length : sessionQuestions.length}</strong><progress aria-label={miniContext ? "Progres jawaban Mini Checkpoint" : "Progress jawaban Try Out"} value={answeredCount} max={questions.length || 1} /></div>}

        {activeMini ? <div className="mini-remaining-time" role="timer"><span>Waktu tersisa</span><strong>{remaining === null ? "—" : `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`}</strong></div> : tryOutTimer ?? (tryoutExperience && <div className="checkpoint-timer" role="timer"><span>Sisa waktu</span><strong>—</strong><small>Durasi belum tersedia</small></div>)}

        {!readingLayout && !(domain === "learning" && attempt.kind === "audio") && !tryoutExperience && remaining !== null && (

          <div className="checkpoint-timer" role="timer">

            <span>Waktu tersisa</span>

            <strong>{String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}</strong>

          </div>

        )}

      </header>

      {flow.error && <p role="alert">{flow.error}{!resultOnly && <button type="button" disabled={flow.busy} onClick={() => void (tryoutExperience && remaining === 0 ? miniContext ? flow.submit() : flow.expire() : scope && remaining === 0 ? flow.submit() : flow.retrySave())}>Coba Lagi</button>}</p>}

      <dialog ref={unansweredDialog} className="tryout-finish-dialog" aria-labelledby="unanswered-title" aria-describedby="unanswered-description">
        <h2 id="unanswered-title">Belum semua soal dijawab</h2>
        <p id="unanswered-description">Pilih jawaban untuk soal {questions.flatMap((item, position) => flow.answers[item.id] ? [] : [position + 1]).join(", ")} sebelum mengumpulkan jawaban.</p>
        <div className="tryout-check-actions"><button type="button" className="button button-primary" autoFocus onClick={() => unansweredDialog.current?.close()}>Kembali ke Soal</button></div>
      </dialog>

      {tryoutExperience && !navigatorVisible && <div className="tryout-navigator-toggle"><button type="button" className="button button-secondary" aria-label="Tampilkan Navigator" title="Tampilkan Navigator" aria-expanded={false} aria-controls="tryout-question-navigator" onClick={() => setNavigatorVisible(true)}><FiMenu aria-hidden="true" /></button></div>}

      <div className={["learning-question-layout", tryoutExperience && !navigatorVisible && "tryout-navigator-hidden", answerReview && "answer-review", examReading && tryoutExperience && "tryout-shared-reading", isReading && "reading-panels"].filter(Boolean).join(" ")}>

        {isReading && !readingLayout && question && <section className="reading-passage" aria-label="Teks bacaan" tabIndex={0}>

          {question.instruction && <p className="reading-instruction"><PlacementRichText value={question.instruction} /></p>}

          {question.passage ? <><h2><PlacementRichText value={question.passage.title} /></h2><p><PlacementRichText value={question.passage.body} /></p></> : question.reading_passage && <p><PlacementRichText value={question.reading_passage} /></p>}

        </section>}

        <QuestionPanel>

        <main>

          {readingLayout && readingPassage}

          {examReading && question && <section className="exam-reading-passage" key={question.passage?.id ?? question.id} aria-label="Teks bacaan"><h2><FiBookOpen aria-hidden="true" /> Teks Bacaan</h2><div className="exam-reading-scroll" role="region" aria-label="Isi teks bacaan" tabIndex={0} lang="ja">

            {question.passage ? <><h3><PlacementRichText value={question.passage.title} /></h3><AssessmentPassageContent passage={tryoutImages ? question.passage : { body: question.passage.body }} /></> : <PlacementRichText value={question.reading_passage ?? ""} />}

          </div></section>}

          {question && (

            <section className={`learning-question-card${examReading ? " exam-reading-questions" : ""}`} tabIndex={examReading ? 0 : undefined} aria-label={examReading ? "Pertanyaan dan pilihan jawaban" : undefined}>

              <p className="dash-kicker">{activeMini ? <>SOAL {index + 1} DARI {questions.length}</> : tryoutExperience ? <>{domain !== "tryout" && (miniContext || sessionLabel) && <span className="tryout-session-badge">{miniContext ? miniCategoryLabel(question?.session) : sessionLabel}</span>}<span>Soal {miniContext ? `${index + 1} dari ${questions.length}` : sessionPosition + 1}</span></> : <>SOAL {Math.min(index + 1, questions.length)} DARI {questions.length}</>}</p>

              {!isReading && !examReading && question.passage && <section className="reading-passage" aria-label={tryoutImages && question.session === "grammar" ? "Kelompok soal tata bahasa" : undefined}><h2><PlacementRichText value={question.passage.title} /></h2><AssessmentPassageContent passage={tryoutImages ? question.passage : { body: question.passage.body }} /></section>}

              {!isReading && !examReading && question.reading_passage && <p><PlacementRichText value={question.reading_passage} /></p>}

              {(question.audio_url_resolved_url === undefined ? question.audio_url : question.audio_url_resolved_url) ? (

                attempt.status === "completed" ? <audio controls src={(question.audio_url_resolved_url === undefined ? question.audio_url : question.audio_url_resolved_url) || undefined} aria-label={question.title ?? "Audio"} /> : <QuestionAudioPlayer key={`${attempt.id}:${question.id}`} endpoint={`/api/assessment-audio/${domain}/${attempt.id}/${question.id}`} src={(question.audio_url_resolved_url === undefined ? question.audio_url : question.audio_url_resolved_url)!} disabled={remaining === 0 || lockedReview} />

              ) : question.audio_url ? <p role="status">Audio belum tersedia.</p> : null}

              <AssessmentContent content={tryoutImages ? question : {}}>
              {!isReading && question.instruction && <p className={miniContext ? "mini-question-instruction" : undefined}><PlacementRichText value={question.instruction} /></p>}

              {readingLayout ? <div className="reading-question-copy" tabIndex={0} role="region" aria-label="Isi pertanyaan">

                {question.instruction && <div><PlacementRichText value={question.instruction} /></div>}

                <h2><PlacementRichText value={question.question ?? question.prompt ?? ""} /></h2>

                {question.japanese?.text && <p lang="ja"><ruby>{question.japanese.text}{question.japanese.reading && <rt>{question.japanese.reading}</rt>}</ruby></p>}

              </div> : <>

                <h2><PlacementRichText value={question.question ?? question.prompt ?? ""} /></h2>

                {question.japanese?.text && <p lang="ja"><ruby>{question.japanese.text}{question.japanese.reading && <rt>{question.japanese.reading}</rt>}</ruby></p>}

              </>}
              </AssessmentContent>

              {tryoutExperience && answerReview && <p className="answer-review-legend">Hijau = Jawaban benar. Merah lembut = Jawaban siswa yang salah. Tidak dijawab = Tidak ada pilihan yang dipilih.</p>}
              {tryoutImages && answerReview && !flow.answers[question.id] && <p role="status">Tidak dijawab</p>}
              {tryoutExperience && answerReview && !reviewAnswerAvailable && <p role="status">Jawaban benar belum tersedia.</p>}

              <fieldset disabled={Boolean((scope || tryoutExperience) && remaining === 0) || reviewing || flow.submitting || (!tryoutExperience && flow.busy) || attempt.status === "completed"}>

                <legend className="sr-only">Pilihan jawaban</legend>

                {Object.entries(question.options).map(([option, label]) => (

                  <label key={option} className={answerReview ? !reviewAnswerAvailable ? "" : option === question.correct_option ? "review-correct" : flow.answers[question.id] === option ? "review-wrong" : "" : flow.answers[question.id] === option ? "selected" : ""}>

                    <input

                      type="radio"

                      name={`answer-${question.id}`}

                      checked={flow.answers[question.id] === option}

                      onChange={() => flow.answer(question.id, option)}

                    />

                    {tryoutExperience ? <><span className="tryout-option-letter">{option}.</span>{" "}<span className="tryout-option-text"><PlacementRichText value={label} /></span></> : <span>{option}. <PlacementRichText value={label} /></span>}

                    {reviewAnswerAvailable && (option === question.correct_option ? <strong className="tryout-review-label">{flow.answers[question.id] === option ? "Jawaban kamu · Benar" : "Jawaban benar"}</strong> : flow.answers[question.id] === option ? <strong className="tryout-review-label">Jawaban kamu · Salah</strong> : null)}

                  </label>

                ))}

              </fieldset>

              {reviewing && attempt.status === "completed" && (

                <section className={`answer-explanation${readingLayout ? " reading-answer-explanation" : ""}`}>

                  {miniContext && <h3>Pembahasan</h3>}<p>{!miniContext && "Penjelasan: "}{question.explanation ? <PlacementRichText value={question.explanation.replace(/\s*Jawaban benar\s*:\s*[A-D]\s*\.?\s*(?=(?:<\/[^>]+>\s*)*$)/i, "")} /> : "Belum tersedia."}</p>

                </section>

              )}

            </section>

          )}



          <div className="learning-question-actions">

            {reviewing ? (

              <>

                {!miniContext && <button className="button button-secondary" data-navigation="back" type="button" onClick={() => setReviewing(false)}>Kembali ke Hasil</button>}
                {miniContext && <button className="button button-secondary" data-navigation="back" type="button" disabled={isFirst} onClick={() => setIndex(index - 1)}>Sebelumnya</button>}
                {miniContext && isLast && <button className="button button-primary" data-navigation="next" type="button" onClick={() => setReviewing(false)}>Kembali ke Hasil</button>}

                {!isLast && <button className="button button-primary" data-navigation="next" type="button" onClick={() => setIndex(value => value + 1)}>{readingLayout ? "Soal Berikutnya" : "Selanjutnya"}</button>}

              </>

            ) : (

              <>

                {!isFirst && (

                  <button className="button button-secondary" data-navigation="back" type="button" onClick={() => setIndex(value => value - 1)}>

                    Sebelumnya

                  </button>

                )}

                {!isLast && (

                  <button className="button button-primary" data-navigation="next" type="button" onClick={() => setIndex(value => value + 1)}>

                    {readingLayout ? "Soal Berikutnya" : "Selanjutnya"}

                  </button>

                )}

                {tryoutExperience && isLast && questions.length > 0 && <button type="button" className="button button-primary tryout-check-answer" data-navigation="next" disabled={flow.submitting} onClick={() => navigateTryOut(index, true)}>Periksa Jawaban</button>}

                {!tryoutExperience && isLast && questions.length > 0 && (

                  <button type="button" className="button button-primary" data-navigation="next" disabled={flow.busy || Boolean(flow.error)} onClick={() => { if (!allAnswered) { unansweredDialog.current?.showModal(); return; } void flow.submit(); }}>

                    {flow.submitting ? "Mengumpulkan…" : flow.busy ? "Menyimpan…" : "Kumpulkan Jawaban"}

                  </button>

                )}

              </>

            )}

          </div>

        </main>

        <aside id={tryoutExperience ? "tryout-question-navigator" : undefined} hidden={tryoutExperience && !navigatorVisible} className={`learning-question-sidebar${practiceNavigator ? " practice-question-navigator" : ""}`}>

          {!answerReview && (readingLayout || (domain === "learning" && attempt.kind === "audio")) && (attempt.expires_at ? remaining !== null && <div className="checkpoint-timer practice-compact-timer" role="timer"><span>Waktu tersisa</span><strong>{String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}</strong></div> : <PracticeElapsedTimer startedAt={attempt.started_at} />)}

          {miniContext ? miniNavigator() : <><nav aria-label="Navigasi soal">

            {practiceNavigator ? <h2>Navigasi Soal</h2> : tryoutExperience ? <header className="tryout-navigator-heading"><h2>NAVIGATOR SOAL</h2><button type="button" className="button button-secondary" aria-label="Sembunyikan Navigator" title="Sembunyikan Navigator" aria-expanded={true} aria-controls="tryout-question-navigator" onClick={() => setNavigatorVisible(false)}><FiMenu aria-hidden="true" /></button></header> : tryoutExperience && <h2>NAVIGATOR SOAL</h2>}

            {navigatorGroups.map((group, groupIndex) => <section className={tryoutExperience ? "tryout-navigator-group" : undefined} key={`${group.key}-${groupIndex}`}>

              {combinedSession && (groupIndex === 0 || navigatorGroups[groupIndex - 1].items[0]?.session !== group.items[0]?.session) && <h3>{assessmentSessionLabels[assessmentSessions.findIndex(category => category === group.items[0]?.session)]}</h3>}
              {tryoutExperience && group.instruction && <h3><PlacementRichText value={group.instruction} /></h3>}

              <div className={tryoutExperience ? "tryout-group-number-grid" : undefined}>

              {group.items.map(item => {

                const position = questions.findIndex(question => question.id === item.id);

                return <button

                  type="button"

                  key={item.id}

                  aria-label={`Soal ${position + 1}`}

                  aria-current={position === index ? "step" : undefined}

                  title={practiceNavigator ? (flow.answers[item.id] ? "Terjawab" : "Belum dijawab") : undefined}

                  className={tryoutExperience ? [position === index ? "active" : "", flow.answers[item.id] ? "answered" : ""].filter(Boolean).join(" ") : position === index ? "active" : flow.answers[item.id] ? "answered" : ""}

                  onClick={() => setIndex(position)}

                >

                  {position + 1}

                </button>;

              })}

              </div>

            </section>)}

            {practiceNavigator && <p className="reading-nav-legend">Oranye: aktif · Bertanda: terjawab · Putih: belum dijawab</p>}

            {!tryoutExperience && tryoutExperience && sessionQuestions.length > 25 && <footer className="tryout-navigator-pages"><button type="button" aria-label="Halaman soal sebelumnya" disabled={navigatorPage === 0} onClick={() => setIndex(questions.findIndex(item => item.id === sessionQuestions[(navigatorPage - 1) * 25]?.id))}><FiArrowLeft aria-hidden="true" /></button><span>{navigatorPage + 1} / {Math.ceil(sessionQuestions.length / 25)}</span><button type="button" aria-label="Halaman soal selanjutnya" disabled={(navigatorPage + 1) * 25 >= sessionQuestions.length} onClick={() => setIndex(questions.findIndex(item => item.id === sessionQuestions[(navigatorPage + 1) * 25]?.id))}><FiArrowRight aria-hidden="true" /></button></footer>}

          </nav>

          {tryoutExperience ? <>{sessionLocked ? <section className="tryout-active-session" aria-label="Sesi aktif"><span>Sesi {(attempt.current_session ?? 0) + 1} dari {timingGroups.length}</span><strong>{activeGroup?.label}</strong><small>Sesi dikerjakan berurutan. Lanjutkan setelah sesi ini selesai.</small>{combinedSession && <div className="tryout-session-list" role="group" aria-label="Pilihan bagian sesi aktif">{activeSessions.map(category => <button type="button" key={category} aria-pressed={question?.session === category} disabled={!questions.some(item => item.session === category)} onClick={() => setIndex(questions.findIndex(item => item.session === category))}>{assessmentSessionLabels[assessmentSessions.indexOf(category)]}</button>)}</div>}</section> : <><h2>{miniContext ? "PILIH BAGIAN" : "PILIH SESI"}</h2><div className="tryout-session-list">{activeSessions.map(session => <button type="button" key={session} aria-pressed={question?.session === session} disabled={!questions.some(item => item.session === session)} onClick={() => setIndex(questions.findIndex(item => item.session === session))}>{assessmentSessionLabels[assessmentSessions.indexOf(session)]}</button>)}</div></>}{!reviewing && attempt.status !== "completed" && <div className="tryout-sidebar-actions">{questions.length > 0 && <button type="button" className="button button-primary tryout-check-answer" disabled={flow.submitting} onClick={() => navigateTryOut(index, true)}>Periksa Jawaban</button>}{onBack && <button type="button" className="button button-secondary" disabled={flow.busy} onClick={() => { if (!tryoutExperience) { onBack(); return; } setExamAction("exit"); actionDialog.current?.showModal(); }}>Keluar Sesi</button>}</div>}</> : <span role="status">{saveStatus}</span>}

          </>}
        </aside>

        </QuestionPanel>

      </div>

    </div>

  );

}



function PracticeElapsedTimer({ startedAt }: { startedAt?: string }) {

  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {

    if (!startedAt || !Number.isFinite(Date.parse(startedAt))) return;

    const tick = () => setNow(Date.now());

    tick();

    const timer = window.setInterval(tick, 1000);

    return () => window.clearInterval(timer);

  }, [startedAt]);

  const seconds = startedAt && now !== null ? Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000)) : null;

  if (seconds === null) return null;

  return <div className="checkpoint-timer" role="timer"><span><FiClock aria-hidden="true" /> Durasi berjalan</span><strong>{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</strong></div>;

}
