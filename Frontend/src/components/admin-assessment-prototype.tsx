"use client";

import { useCallback, useMemo, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { FiEdit2, FiEye, FiFileText, FiSave, FiSend, FiTrash2, FiUpload } from "react-icons/fi";
import { useEditorNavigation } from "@/components/admin-editor-navigation";
import { useContent } from "@/lib/public-content-api";
import { useLearningRequest } from "@/components/learning-hooks";
import { adminAssessmentApi, loadTryOutCollections, type TryOutCollection } from "@/lib/admin-tryout-api";
import { AdminTryOutCollections } from "@/components/admin-tryout-collections";
import { AdminTryoutQuestionBuilder } from "@/components/admin-tryout-question-builder";
import { AdminDataTable, AdminDialog, AdminPageHeader, AdminSection, AdminShell, AdminStatusBadge, AdminTabs } from "@/components/admin-primitives";
import { AdminErrorDialog } from "@/components/admin-error-dialog";
import { AdminAssessmentPreview } from "@/components/admin-assessment-preview";
import { AdminTryoutResults } from "@/components/admin-tryout-results";
import tryoutStyles from "./admin-tryout-builder.module.css";
import { AdminQuestionWorkspace } from "@/components/admin-question-workspace";
import { assessmentSessions, tryOutTimingSessions, tryOutTimingSessionLabels } from "@/lib/assessment-attempt";
import { tryOutTimingTotals, assessmentError, assessmentSections, copyAssessment, miniAssessmentContexts, tryoutAssessmentContexts, type AdminAssessment, type AdminAssessmentKind, type AdminAssessmentQuestion } from "@/components/admin-assessment-fixtures";


function StudioNavigationGuard({ dirty, saving, discard }: { dirty: boolean; saving: boolean; discard: () => void }) {
  const setGuard = useEditorNavigation()?.setGuard;
  useEffect(() => {
    setGuard?.({ dirty, saving, discard });
    return () => setGuard?.(null);
  }, [setGuard, dirty, saving, discard]);
  return null;
}

function AssessmentWorkspace({ kind, navigation }: { kind: AdminAssessmentKind; navigation?: ReactNode }) {
  const mini = kind === "mini";
  const collectionMode = kind === "tryout";
  const title = mini ? "Mini Checkpoint" : kind === "checkpoint" ? "Checkpoint" : "Try Out";
  const pathname = usePathname();
  const fromBank = collectionMode && (pathname === "/admin/bank-soal" || pathname === "/admin/bank-soal/baru");
  const currentPath = kind === "checkpoint" ? "/admin/checkpoint" : fromBank ? "/admin/bank-soal" : "/admin/try-out";
  const { loadAdminTryOuts, saveAdminTryOut, deleteAdminTryOut, setAdminTryOutStatus, publishAdminTryOutQuestions, adminTryOutError } = useMemo(() => adminAssessmentApi(kind === "checkpoint" ? "checkpoint" : "tryout"), [kind]);
  const catalog = useContent<{ id: number; code: string; name: string; family: string; status: string }>("/api/admin/programs");
  const programs = catalog.data.filter(program => program.status === "active" && program.family === "jlpt" && tryoutAssessmentContexts.some(code => code === program.code.toUpperCase()));
  const contexts: readonly string[] = mini ? miniAssessmentContexts : programs.map(program => program.code.toUpperCase());
  const programName = (code: string) => programs.find(program => program.code.toUpperCase() === code)?.name ?? code;
  const [tab, setTab] = useState(`Daftar ${title}`);
  const [confirmClose, setConfirmClose] = useState(false);
  const [questionDirty, setQuestionDirty] = useState(false);
  const [packageForm, setPackageForm] = useState(true);
  const targetSelect = useRef<HTMLSelectElement>(null);
  const [savedRows, setRows] = useState<AdminAssessment[] | null>(null);
  const load = useCallback((signal: AbortSignal) => mini ? Promise.resolve([]) : loadAdminTryOuts(signal).then(data => { if (!signal.aborted) setRows(data); return data; }), [mini, setRows, loadAdminTryOuts]);
  const request = useLearningRequest(load, `admin-${kind}`);
  const rows = savedRows ?? request.data ?? [];
  const [collectionId, setCollectionId] = useState<number | null>();
  const [savedCollections, setCollections] = useState<TryOutCollection[]>();
  const loadCollections = useCallback((signal: AbortSignal) => kind === "tryout" ? loadTryOutCollections(signal) : Promise.resolve([]), [kind]);
  const collectionsRequest = useLearningRequest(loadCollections, `admin-${kind}-collections`);
  const collections = savedCollections ?? collectionsRequest.data;
  const collectionName = collectionId === null ? "Try Out Lainnya" : `Try Out ${collections?.find(item => item.id === collectionId)?.year ?? ""}`;
  const packageRows = collectionMode ? rows.filter(row => (row.collectionId ?? null) === collectionId) : rows;
  const [draft, setDraft] = useState<AdminAssessment | null>(null);
  const [questionDraft, setQuestionDraft] = useState<AdminAssessmentQuestion | null>(null);
  const [view, setView] = useState<string | null>(null);
  const [results, setResults] = useState<AdminAssessment | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; question: boolean; label: string } | null>(null);
  const [search, setSearch] = useState("");
  const [context, setContext] = useState("");
  const [questionTarget, setQuestionTarget] = useState("");
  const [chapter, setChapter] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [popup, setPopup] = useState<{ message: string } | null>(null);
  const [message, setMessage] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const successDialog = <AdminDialog open={saveSuccess} title="Try Out berhasil disimpan" close={() => setSaveSuccess(false)} actions={<button type="button" className="button button-primary" onClick={() => setSaveSuccess(false)}>OK</button>}><p>Perubahan Try Out berhasil disimpan.</p></AdminDialog>;
  const reportError = useCallback((detail: string) => {
    setError(detail); setMessage(""); setPopup({ message: `${detail}\n\nPeriksa bagian yang disebutkan, perbaiki isian lalu coba lagi. Jika permintaan server gagal, periksa koneksi atau masuk kembali bila sesi berakhir. Perubahan editor tetap tersedia selama halaman tidak ditutup.` });
  }, [setError, setMessage, setPopup]);
  useEffect(() => {
    let active = true;
    const detail = [request.error && `Daftar ${title}: ${request.error}\nGunakan Coba Lagi pada daftar.`, catalog.error && `Katalog program: ${catalog.error}\nGunakan Coba Lagi pada katalog program.`].filter(Boolean).join("\n");
    if (detail) queueMicrotask(() => { if (active) reportError(detail); });
    return () => { active = false; };
  }, [request.error, catalog.error, reportError, title]);
  const [pending, setPending] = useState<{ action: "save" | "status" | "questions" | "delete"; id: string } | null>(null);
  const busy = pending !== null;
  const busyRef = useRef(false);
  const [uploading, setUploading] = useState(false);
  const uploadingRef = useRef(false);
  const uploadBusy = useCallback((value: boolean) => { uploadingRef.current = value; setUploading(value); }, []);
  function beginWrite(action: NonNullable<typeof pending>["action"], id: string) {
    if (busyRef.current || uploadingRef.current) return false;
    busyRef.current = true; setPending({ action, id }); return true;
  }
  function endWrite() { busyRef.current = false; setPending(null); }
  const closeEditor = useCallback(() => { setDraft(null); setTab(`Daftar ${title}`); setQuestionDirty(false); setQuestionDraft(null); setDeleting(null); setError(""); }, [setDraft, setQuestionDraft, setDeleting, setError, title]);
  const closeView = useCallback(() => setView(null), [setView]);
  const closeDelete = useCallback(() => setDeleting(null), [setDeleting]);
  const query = search.trim().toLowerCase();
  const visible = packageRows.filter((row) => (!context || row.context === context) && (!questionTarget || row.id === questionTarget) && (!chapter || row.chapter === chapter) && (!status || row.status === status) && [row.title, row.context, row.chapter, row.session, row.part, ...row.questions.map((question) => question?.prompt ?? "")].some((value) => (value ?? "").toLowerCase().includes(query))).sort((a, b) => Number(a.order) - Number(b.order) || a.id.localeCompare(b.id));
  const viewItem = rows.find((row) => row.id === view);
  const timingTotals = draft?.kind === "tryout" ? tryOutTimingTotals(draft) : null;
  function edit(item: AdminAssessment) {
    if (busyRef.current) return;
    setPackageForm(true); setDraft(copyAssessment({ ...item, order: String(Math.max(1, Number(item.order))) })); setError(""); setQuestionDraft(null);
  }
  async function persist(next: AdminAssessment) {
    if (uploadingRef.current) return;
    setError(""); setMessage("");
    if (!request.data && !savedRows) { reportError("Data awal belum berhasil dimuat. Coba Lagi sebelum menyimpan."); return; }
    const issue = assessmentError(next);
    if (issue) { reportError(`${title} / ${next.title || "tanpa judul"}:\n${issue}`); return; }
    if (!beginWrite("save", next.id)) return;
    try {
      const { id, rows: saved } = await saveAdminTryOut(next, rows.find(row => row.id === next.id));
      const item = saved.find(row => row.id === id);
      setRows(saved);
      if (item) {
        if (collectionMode) { setCollectionId(item.collectionId ?? null); setQuestionTarget(""); }
        if (!packageForm || id !== next.id) { setDraft(copyAssessment(item)); setQuestionDirty(false); setPackageForm(false); }
        else closeEditor();
      }
      setMessage(`${title} berhasil disimpan.`);
      if (kind === "tryout") setSaveSuccess(true);
    }
    catch (cause) { reportError(`Simpan ${title}: ${adminTryOutError(cause, next)}`); }
    finally { endWrite(); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement>(":invalid");
    if (invalid) { invalid.focus(); reportError(`${invalid.labels?.[0]?.childNodes[0]?.textContent?.trim() || "Isian paket"}: ${invalid.validationMessage}`); return; }
    if (draft) await persist(draft);
  }
  const packageDirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(rows.find(row => row.id === draft.id)));
  useEffect(() => {
    if (!packageDirty && !questionDirty && !uploading) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [packageDirty, questionDirty, uploading]);
  function requestClose() {
    if (busyRef.current || uploadingRef.current) return;
    if (packageDirty || questionDirty) { setConfirmClose(true); return; }
    closeEditor();
  }
  async function toggleAssessment(item: AdminAssessment) {
    const next = { ...item, status: item.status === "Draft" ? "Published" : "Draft" } as AdminAssessment;
    const issue = assessmentError(next);
    if (issue) { reportError(`Status ${item.title}:\n${issue}`); return; }
    if (draft || !beginWrite("status", item.id)) return;
    try {
      await setAdminTryOutStatus(item.id, next.status);
      setRows(current => (current ?? rows).map(row => row.id === item.id ? { ...row, status: next.status } : row));
      setMessage("Status diubah.");
    } catch (cause) { reportError(`Ubah status ${item.title}: ${adminTryOutError(cause, item)}`); }
    finally { endWrite(); }
  }
  async function publishQuestions(item: AdminAssessment) {
    if (uploadingRef.current) return;
    if (packageDirty || questionDirty) { reportError("Publish semua soal: Simpan perubahan sebelum mempublikasikan semua soal."); return; }
    if (!/^\d+$/.test(item.id) || !beginWrite("questions", item.id)) return;
    setError(""); setMessage("");
    try {
      const result = await publishAdminTryOutQuestions(item.id);
      const persistedIds = new Set(item.questions.map(question => question.id));
      const published = (row: AdminAssessment): AdminAssessment => ({ ...row, questions: row.questions.map(question => persistedIds.has(question.id) ? { ...question, status: "Published" } : question) });
      setRows(current => (current ?? rows).map(row => row.id === item.id ? published(row) : row));
      if (draft?.id === item.id) setDraft(published(item));
      setMessage(`${item.questions.length} soal Published (${result.published_count} baru dipublikasikan).`);
    } catch (cause) { reportError(`Publish soal ${item.title}: ${adminTryOutError(cause, item)}`); }
    finally { endWrite(); }
  }
  function manageQuestions(item: AdminAssessment, question?: AdminAssessmentQuestion) {
    if (collectionMode && (busyRef.current || uploadingRef.current || draft)) return;
    edit(item); setPackageForm(false); setTab("Bank Soal");
    setQuestionTarget(collectionMode ? "" : item.id);
    if (question) setQuestionDraft({ ...question, answers: [...question.answers] });
  }
  function openBank() {
    if (draft && !packageForm) { setTab("Bank Soal"); return; }
    const item = packageRows.find(row => row.id === questionTarget)
      ?? (!collectionMode ? packageRows.find(row => !context || row.context === context) : undefined);
    if (item) manageQuestions(item);
    else {
      setTab("Bank Soal");
      if (collectionMode) targetSelect.current?.focus();
    }
  }
  const questionBuilder = draft && !packageForm ? <AdminTryoutQuestionBuilder onUploadBusyChange={uploadBusy} bulkAction={<button className="button" type="button" disabled={busy || uploading || packageDirty || questionDirty} title={packageDirty || questionDirty ? "Simpan perubahan terlebih dahulu" : undefined} onClick={() => void publishQuestions(draft)}><FiUpload aria-hidden="true" />Publish Semua Soal</button>} navigation={<AdminTabs tabs={[`Daftar ${title}`, "Bank Soal"]} active="Bank Soal" onChange={value => { if (value !== "Bank Soal") requestClose(); }} label={`Tampilan ${title}`} />} saveStatus={packageDirty || questionDirty ? "Perubahan belum disimpan" : message || "Semua perubahan tersimpan"} draft={draft} initialQuestion={questionDraft} onDirtyChange={setQuestionDirty} busy={busy} error={error} onChange={setDraft} onSave={persist} onClose={requestClose} onDelete={async question => { if (/^\d+$/.test(question.id)) { if (!beginWrite("delete", question.id)) return; try { setRows(await deleteAdminTryOut(draft.id, question)); } catch (cause) { reportError(`Hapus soal: ${adminTryOutError(cause, draft)}`); return; } finally { endWrite(); } } setDraft({ ...draft, questions: draft.questions.filter(item => item.id !== question.id) }); }} /> : null;
  const backToCollections = () => { closeEditor(); setCollectionId(undefined); setQuestionTarget(""); setResults(null); };
  const collectionRoot = [
    { label: "Admin", href: "/admin" },
    ...(fromBank ? [pathname === "/admin/bank-soal" ? { label: "Bank Soal", onSelect: backToCollections, guard: true } : { label: "Bank Soal", href: "/admin/bank-soal" }] : []),
    { label: "Koleksi Try Out", onSelect: backToCollections, guard: true },
  ];
  const collectionTrail = [...collectionRoot, { label: collectionName, onSelect: requestClose }];
  if (collectionMode && collectionId === undefined) return <AdminShell current={currentPath} breadcrumbs={collectionRoot}><main className={`admin-page ${tryoutStyles.workspace}`}>{navigation}
    {collectionsRequest.error && <p role="alert">Koleksi Try Out gagal dimuat. {collectionsRequest.error} <button type="button" onClick={collectionsRequest.retry}>Coba Lagi</button></p>}
    {request.error && !savedRows && <p role="alert">Paket Try Out gagal dimuat. {request.error} <button type="button" onClick={request.retry}>Coba Lagi</button></p>}
    {collections && (request.data || savedRows) ? <AdminTryOutCollections collections={collections} packages={rows} onChange={setCollections} onOpen={setCollectionId} /> : !collectionsRequest.error && !request.error && <p role="status">Memuat koleksi…</p>}
  </main></AdminShell>;
  if (kind === "tryout" && results) return <AdminShell current={currentPath} breadcrumbs={collectionMode ? [...collectionRoot, { label: collectionName, onSelect: () => setResults(null) }, { label: `Hasil ${results.title}` }] : [{ label: "Admin", href: "/admin" }, { label: "Try Out", onSelect: () => setResults(null) }, { label: `Hasil ${results.title}` }]}><main className={`admin-public-prototype ${tryoutStyles.workspace}`}><AdminTryoutResults key={results.id} id={results.id} title={results.title} level={results.context} packages={rows} onPackageChange={id => { const item = rows.find(row => row.id === id); if (item && collectionMode) { setCollectionId(item.collectionId ?? null); setQuestionTarget(""); } setResults(item ?? null); }} onClose={() => setResults(null)} /></main></AdminShell>;
  if (questionBuilder) return <AdminShell current={currentPath} breadcrumbs={[...(collectionMode ? collectionTrail : [{ label: "Admin", href: "/admin" }, { label: `Daftar ${title}`, onSelect: requestClose }]), { label: draft?.title || "Kelola Soal" }]}><main className={`${tryoutStyles.workspace} ${tryoutStyles.studio}`}>
    <StudioNavigationGuard dirty={packageDirty || questionDirty} saving={busy || uploading} discard={closeEditor} />
    {questionBuilder}
    {successDialog}
    <AdminErrorDialog error={popup} close={() => { setPopup(null); setError(""); }} />
    <AdminDialog open={confirmClose} title="Tutup builder?" close={() => setConfirmClose(false)} actions={<><button type="button" className="button" onClick={() => setConfirmClose(false)}>Lanjut Mengedit</button><button type="button" className="button button-primary" onClick={() => { setConfirmClose(false); closeEditor(); }}>Buang Perubahan dan Tutup</button></>}><p>Perubahan belum disimpan ke backend.</p></AdminDialog>
  </main></AdminShell>;
  return <AdminShell current={mini ? "/admin/mini-checkpoint" : currentPath} breadcrumbs={collectionMode ? collectionTrail : undefined}><main className={`admin-public-prototype admin-assessment-prototype ${tryoutStyles.workspace}`}>{!collectionMode && navigation}
    {collectionMode && draft && <StudioNavigationGuard dirty={packageDirty || questionDirty} saving={busy || uploading} discard={closeEditor} />}
    {successDialog}
    <AdminErrorDialog error={popup} close={() => { setPopup(null); setError(""); }} />
    <AdminPageHeader title={collectionMode ? collectionName : title} description="Kelola simulasi ujian dan bank soal HiruAcademy." actions={<button className="button button-primary" type="button" disabled={!request.data && !savedRows} onClick={() => edit({ id: crypto.randomUUID(), kind, title: "", context: context || contexts[0] || "", chapter: mini ? chapter : "", session: mini ? "1" : "", part: mini ? "1" : "", duration: "", maxScore: mini ? "100" : "180", passingScore: "", order: String((kind === "tryout" ? rows.filter(row => (row.collectionId ?? null) === (collectionId ?? null)) : rows).reduce((max, row) => Math.max(max, Number(row.order)), 0) + 1), ...(kind === "tryout" ? { collectionId: collectionId ?? null } : {}), status: "Draft", questions: [] })}>+ Buat {title}</button>} />
    {mini && <p role="status">OPEN: konfigurasi sesi, part, timer Mini belum tersedia di backend.</p>}{request.error && <p role="alert">Data {title} gagal dimuat. {request.error} <button type="button" onClick={request.retry}>Coba Lagi</button></p>}<p role="status">{message}</p>
    <AdminTabs tabs={[`Daftar ${title}`, "Bank Soal"]} active={tab} onChange={value => { if (collectionMode && draft) requestClose(); else if (value === "Bank Soal") openBank(); else if (draft && !packageForm && (packageDirty || questionDirty)) requestClose(); else { closeEditor(); setTab(value); } }} label={`Tampilan ${title}`} />
    {catalog.error && <p role="alert">{catalog.error} <button type="button" onClick={catalog.reload}>Coba Lagi</button></p>}
    <AdminSection><div className={tryoutStyles.toolbar}>
      <div className={tryoutStyles.filters}>
        <label className="admin-field">Program<select aria-label="Program" value={context} disabled={tab === "Bank Soal" && Boolean(draft)} onChange={event => { setContext(event.target.value); setChapter(""); setQuestionTarget(""); }}><option value="">Semua Program</option>{contexts.map(value => <option key={value} value={value}>{programName(value)}</option>)}</select></label>
        <label className="admin-field">{title} tujuan<select aria-label={`${title} tujuan`} ref={targetSelect} value={questionTarget} disabled={tab === "Bank Soal" && (packageDirty || questionDirty)} onChange={event => { setQuestionTarget(event.target.value); if (tab === "Bank Soal") { const item = rows.find(row => row.id === event.target.value); if (item) manageQuestions(item); else closeEditor(); } }}><option value="">Pilih {title}</option>{packageRows.filter(row => !context || row.context === context).map(row => <option key={row.id} value={row.id}>{programName(row.context)} / {row.title}</option>)}</select></label>
        <label className="admin-field">Status<select aria-label="Status" value={status} onChange={event => setStatus(event.target.value)}><option value="">Semua</option><option>Draft</option><option>Published</option></select></label>
        <label className="admin-field">Cari judul<input type="search" aria-label={`Cari ${title}`} placeholder="Cari judul..." value={search} onChange={event => setSearch(event.target.value)} /></label>
      </div>
    </div>{tab === "Bank Soal" && <p>Pilih {title} untuk mengelola soal.</p>}{(collectionMode || tab !== "Bank Soal") && <AdminDataTable loading={request.loading && !request.data && !savedRows} caption={collectionMode ? "Daftar Paket Try Out" : `Daftar ${title}`} empty={request.error ? "Data gagal dimuat. Gunakan Coba Lagi." : `Belum ada ${title} sesuai filter.`} rows={visible} rowKey={(row) => row.id} columns={[
      ...(collectionMode ? [{ key: "order", header: "Urutan", cell: (row: AdminAssessment) => row.order }] : []),
      { key: "title", header: "Judul", cell: (row) => row.title },
      { key: "context", header: "Program", cell: (row) => `${programName(row.context)}${mini ? ` • ${row.chapter} • Sesi ${row.session} • Part ${row.part}` : ""}` },
      { key: "questions", header: "Jumlah Soal", cell: (row) => `${row.questions.length} soal • ${row.questions.filter(question => question.status === "Draft").length} Draft • ${row.questions.filter(question => question.status === "Published").length} Published` },
      { key: "access", header: "Akses", cell: (row) => <span className={tryoutStyles.accessBadge}>{row.accessType === "free" ? "Gratis" : "Membership"}</span> },
      { key: "duration", header: "Durasi", cell: (row) => row.kind === "tryout" ? (tryOutTimingTotals(row) ? `${tryOutTimingTotals(row)!.total} menit` : "Belum diatur") : row.duration ? `${row.duration} menit` : "Belum diatur" },
      { key: "passing", header: "Nilai Lulus", cell: (row) => row.passingScore || "Belum diatur" },
      { key: "status", header: "Status", cell: (row) => <AdminStatusBadge status={row.status} /> },
    ]} actions={{ cell: (row) => <div className={tryoutStyles.rowActions}><div className={tryoutStyles.actionGrid}>{collectionMode && <button className="button button-primary" type="button" disabled={busy || Boolean(draft)} onClick={() => manageQuestions(row)}>Kelola Soal</button>}{kind === "tryout" && <button className="button" type="button" onClick={() => setResults(row)}>Hasil &amp; Analitik</button>}<button className="button" type="button" onClick={() => edit(row)}><FiEdit2 aria-hidden="true" />Detail</button><button className="button" type="button" onClick={() => setView(row.id)}><FiEye aria-hidden="true" />Preview</button><button className="button" type="button" disabled={busy || Boolean(draft)} aria-busy={pending?.action === "status" && pending.id === row.id} aria-label={row.status === "Published" ? "Kembalikan ke Draft" : "Publish"} title={row.status === "Published" ? "Kembalikan ke Draft" : "Publish"} onClick={() => toggleAssessment(row)}>{row.status === "Published" ? <FiFileText aria-hidden="true" /> : <FiSend aria-hidden="true" />}{pending?.action === "status" && pending.id === row.id ? row.status === "Draft" ? "Mempublikasikan…" : "Mengubah ke Draft…" : row.status === "Draft" ? "Publish" : null}</button><button className="button" type="button" onClick={() => setDeleting({ id: row.id, question: false, label: row.title })}><FiTrash2 aria-hidden="true" />Hapus</button></div></div> }} />}</AdminSection>
    <AdminDialog open={Boolean(draft) && packageForm && !deleting} title={`${rows.some(row => row.id === draft?.id) ? "Edit" : "Tambah"} ${title}`} close={requestClose} className={tryoutStyles.packageDialog} actions={draft && <>{rows.some(row => row.id === draft.id) && <button type="button" className="button" onClick={() => setPackageForm(false)}>Kelola Soal</button>}<button className="button button-primary" type="submit" form="tryout-settings" disabled={busy} aria-busy={pending?.action === "save" && pending.id === draft.id}><FiSave aria-hidden="true" />{pending?.action === "save" && pending.id === draft.id ? `Menyimpan ${title}?` : rows.some(row => row.id === draft.id) ? `Simpan ${title}` : "Buat & Buka Builder"}</button></>}>{draft && <>
      <form id="tryout-settings" className={tryoutStyles.packageForm} noValidate onSubmit={save}>
        {packageForm && <><section className={tryoutStyles.packageFields} aria-label="Informasi Dasar">
        <h3 className={tryoutStyles.formHeading}>Informasi Dasar</h3><label className="admin-field">Judul<input required placeholder={mini ? "Contoh: Mini Checkpoint Chapter 1" : `Contoh: ${title} JLPT N4`} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label className="admin-field">Program<select value={draft.context} onChange={(event) => { setDraft({ ...draft, context: event.target.value }); }} >{contexts.map((value) => <option key={value} value={value}>{programName(value)}</option>)}</select></label>
        {mini && <><label className="admin-field">Chapter<input required placeholder="Contoh: Chapter 1" value={draft.chapter} onChange={(event) => setDraft({ ...draft, chapter: event.target.value })} /></label><label className="admin-field">Sesi<input placeholder="Contoh: 1" type="number" min="1" step="1" value={draft.session} onChange={(event) => setDraft({ ...draft, session: event.target.value })} /></label><label className="admin-field">Part<select value={draft.part} onChange={(event) => setDraft({ ...draft, part: event.target.value })}><option>1</option><option>2</option></select></label></>}
        {!mini && <label className="admin-field">Akses {title}<select aria-label={`Akses ${title}`} value={draft.accessType ?? "membership"} onChange={event => setDraft({ ...draft, accessType: event.target.value as "free" | "membership" })}><option value="free">Gratis</option><option value="membership">Memerlukan Membership</option></select></label>}
        </section><section className={tryoutStyles.packageFields} aria-label="Pengaturan Ujian"><h3 className={tryoutStyles.formHeading}>Pengaturan Ujian</h3>{kind === "tryout" ? <fieldset className={tryoutStyles.timingFields}>
          <legend>Pengaturan Waktu Try Out</legend>
          <p>Atur durasi setiap sesi dan waktu istirahat di antara sesi.</p>
          <div className={tryoutStyles.timingCards}>{tryOutTimingSessions.map((session, index) => <div className={tryoutStyles.timingCard} key={session}>
            <label className="admin-field"><strong>Sesi {index + 1} — {tryOutTimingSessionLabels[index]}</strong>Durasi pengerjaan (menit)<input aria-label={`Sesi ${index + 1} — ${tryOutTimingSessionLabels[index]}: Durasi pengerjaan (menit)`} aria-describedby={session === "grammar_reading" ? "tryout-grammar-reading-help" : undefined} required type="number" min="1" max={2147483647} step="1" value={draft.sessionDurationMinutes?.[session] ?? ""} onChange={event => setDraft({ ...draft, sessionDurationMinutes: { vocabulary_kanji: "", grammar_reading: "", audio: "", ...draft.sessionDurationMinutes, [session]: event.target.value } })} /></label>
            {session === "grammar_reading" && <p id="tryout-grammar-reading-help">Tata Bahasa dan Reading dikerjakan dalam satu sesi dengan waktu bersama.</p>}
          </div>)}</div>
          <div className={tryoutStyles.timingBreak}><label className="admin-field"><strong>Waktu istirahat</strong>Durasi istirahat (menit)<input required type="number" min="1" max={2147483647} step="1" value={draft.breakDurationMinutes ?? ""} aria-describedby="tryout-break-help" onChange={event => setDraft({ ...draft, breakDurationMinutes: event.target.value })} /></label><p id="tryout-break-help">Istirahat tersedia setelah Sesi 1 dan Sesi 2.</p></div>
          <dl className={tryoutStyles.timingSummary} aria-live="polite"><div><dt>Total waktu pengerjaan</dt><dd>{timingTotals ? `${timingTotals.work} menit` : "Belum diatur"}</dd></div><div><dt>Total waktu istirahat (2 kali)</dt><dd>{timingTotals ? `${timingTotals.rest} menit` : "Belum diatur"}</dd></div><div><dt>Perkiraan total waktu Try Out</dt><dd>{timingTotals ? `${timingTotals.total} menit` : "Belum diatur"}</dd></div></dl>
        </fieldset> : <label className="admin-field">Durasi (menit)<input placeholder={mini ? "Contoh: 15" : undefined} type="number" min="1" max={mini ? undefined : 2147483647} step="1" value={draft.duration} onChange={(event) => setDraft({ ...draft, duration: event.target.value })} /></label>}
        <label className="admin-field">Skor maksimal<input placeholder={mini ? "Contoh: 100" : "Contoh: 180"} type="number" min="1" step="1" value={draft.maxScore} onChange={(event) => setDraft({ ...draft, maxScore: event.target.value })} /></label>
        <label className="admin-field">{mini ? "Nilai minimum lulus" : "Nilai minimum lulus keseluruhan"}<input placeholder="Contoh: 0" type="number" min="0" max={draft.maxScore} step={mini ? "any" : "1"} value={draft.passingScore} onChange={(event) => setDraft({ ...draft, passingScore: event.target.value })} /></label>
        {!mini && <fieldset className={tryoutStyles.sectionPassingFields}><legend>Nilai minimum lulus per bagian</legend>{assessmentSessions.map((session, index) => <label className="admin-field" key={session}>{assessmentSections(draft)[index]}<input type="number" min="0" step="1" placeholder="Masukkan nilai minimum lulus" value={draft.sessionPassingScores?.[session] ?? ""} onChange={event => setDraft({ ...draft, sessionPassingScores: { ...draft.sessionPassingScores, [session]: event.target.value === "" ? Number.NaN : Number(event.target.value) } })} /></label>)}<p>Isi nilai minimum untuk setiap bagian, atau kosongkan seluruhnya untuk memakai ketentuan penilaian bawaan.</p></fieldset>}
        {kind === "tryout" && <label className="admin-field">Tahun/Koleksi<select value={draft.collectionId ?? ""} disabled={!collections} onChange={event => {
          const next = event.target.value === "" ? null : Number(event.target.value);
          setDraft({ ...draft, collectionId: next, order: String(rows.filter(row => row.id !== draft.id && (row.collectionId ?? null) === next).length + 1) });
        }}><option value="">Try Out Lainnya</option>{collections?.map(item => <option key={item.id} value={item.id}>Try Out {item.year}</option>)}</select></label>}
        <label className="admin-field">Urutan<input placeholder="Contoh: 1" type="number" min="1" step="1" value={draft.order} onChange={(event) => setDraft({ ...draft, order: event.target.value })} /></label>
        <label className="admin-field">Status<select value={draft.status} disabled={!mini && !rows.some(row => row.id === draft.id)} onChange={(event) => setDraft({ ...draft, status: event.target.value as AdminAssessment["status"] })}><option>Draft</option>{(mini || rows.some(row => row.id === draft.id)) && <option>Published</option>}</select></label>
        {!mini && !rows.some(row => row.id === draft.id) && <p>Paket baru disimpan sebagai Draft. Lengkapi soal dan poin di Builder, lalu Publish melalui menu tindakan setelah seluruh ketentuan terpenuhi.</p>}
        </section></>}
        <p>{draft.questions.length} soal • {assessmentSections(draft).length} {kind === "tryout" ? "bagian soal" : "sesi"}</p>
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </form>
       </>}</AdminDialog>
    <AdminDialog open={confirmClose} title="Tutup builder?" close={() => setConfirmClose(false)} actions={<><button type="button" className="button" onClick={() => setConfirmClose(false)}>Lanjut Mengedit</button><button type="button" className="button button-primary" onClick={() => { setConfirmClose(false); closeEditor(); }}>Buang Perubahan dan Tutup</button></>}><p>Perubahan {title} belum disimpan. Tutup tanpa menyimpan?</p></AdminDialog>
    <AdminDialog open={Boolean(viewItem)} title={`Detail ${title}`} close={closeView}>{viewItem && <AdminAssessmentPreview key={viewItem.id} assessment={viewItem} />}</AdminDialog>
    <AdminDialog open={Boolean(deleting)} title={`Hapus ${deleting?.question ? "Soal" : title}?`} close={closeDelete} actions={<><button className="button" type="button" onClick={closeDelete}>Batal</button><button className="button button-primary" type="button" onClick={async () => { if (!deleting || !beginWrite("delete", deleting.id)) return; try { if (deleting.question && draft) { const question = draft.questions.find(question => question.id === deleting.id); if (question && /^\d+$/.test(question.id)) setRows(await deleteAdminTryOut(draft.id, question)); setDraft({ ...draft, questions: draft.questions.filter(question => question.id !== deleting.id) }); } else setRows(await deleteAdminTryOut(deleting.id)); closeDelete(); } catch (cause) { reportError(`Hapus ${deleting.label}: ${adminTryOutError(cause, draft ?? undefined)}`); } finally { endWrite(); } }}>Hapus</button></>}><p>Hapus {deleting?.label} dari sesi ini? Halaman siswa tidak berubah.</p></AdminDialog>
  </main></AdminShell>;
}

export function AdminMiniCheckpointPrototype() { return <AdminQuestionWorkspace kind="Mini Checkpoint" />; }
export function AdminTryoutPrototype({ navigation }: { navigation?: ReactNode } = {}) { return <AssessmentWorkspace kind="tryout" navigation={navigation} />; }

export function AdminCheckpointPrototype() { return <AssessmentWorkspace kind="checkpoint" />; }
