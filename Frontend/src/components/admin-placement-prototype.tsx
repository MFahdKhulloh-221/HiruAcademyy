"use client";

import Image from "next/image";
import Link from "next/link";
import { PlacementRichText, PlacementTextEditor } from "@/components/placement-rich-text";
import { placementText } from "@/lib/placement-rich-text";
import { LuCircleCheck, LuCopy, LuSettings, LuTriangleAlert } from "react-icons/lu";
import { type FormEvent, useState } from "react";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { AdminMediaUpload } from "@/components/admin-media-upload";
import { AdminDataTable, AdminDialog, AdminEmptyState, AdminFilterToolbar, AdminPageHeader, AdminSection, AdminShell, AdminStatusBadge, AdminTabs } from "@/components/admin-primitives";
import type { PlacementQuestion, PlacementSettings } from "@/components/admin-placement-preview";
import { useLearningRequest } from "@/components/learning-hooks";
import { loadAdminPlacement, loadAdminPlacementLeads, saveAdminPlacement, saveAdminPlacementQuestion, placementQuestionView, deleteAdminPlacementQuestion, setAdminPlacementPaused } from "@/lib/admin-placement-api";
import { adminMediaUrl } from "@/lib/admin-media";
import { studentWhatsAppUrl } from "@/lib/admin-whatsapp";
import styles from "./admin-placement-builder.module.css";

const formatLeadDate = (value?: string | null) => value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value)) : "—";

const letters = ["A", "B", "C", "D"] as const;
const categories = ["Bunpou", "Moji・Goi", "Dokkai", "Choukai"] as const;
const mediaTypes = ["Teks", "Gambar", "Audio", "Reading"] as const;
type MediaType = typeof mediaTypes[number];
type QuestionDraft = PlacementQuestion & { mediaType: MediaType; order: number };

function mediaType(question: PlacementQuestion): MediaType {
  return question.imageUrl ? "Gambar" : question.audioUrl ? "Audio" : question.passage ? "Reading" : "Teks";
}

function questionError(question: PlacementQuestion, kind = mediaType(question)) {
  if (!placementText(question.prompt).trim()) return "Pertanyaan wajib diisi.";
  if (!categories.some(category => category === question.category)) return "Pilih kategori yang tersedia.";
  if (question.answers.length !== 4 || question.answers.some(answer => !placementText(answer).trim())) return "Isi semua pilihan jawaban A–D.";
  if (!letters.some(letter => letter === question.correct)) return "Pilih jawaban benar.";
  if (kind === "Gambar" && !question.imageUrl?.trim()) return "Upload atau pilih gambar terlebih dahulu.";
  if (kind === "Audio" && !question.audioUrl?.trim()) return "Upload atau pilih audio terlebih dahulu.";
  if (kind === "Reading" && !placementText(question.passage ?? "").trim()) return "Isi teks bacaan.";
  if (question.published && question.category === "Choukai" && !question.audioUrl?.trim()) return "Soal Choukai Published memerlukan jenis Audio.";
  if (question.published && question.category === "Dokkai" && !placementText(question.passage ?? "").trim()) return "Soal Dokkai Published memerlukan jenis Reading.";
  return "";
}

export function AdminPlacementPrototype() {
  const request = useLearningRequest(loadAdminPlacement, "admin-placement");
  if (request.error) return <AdminShell current="/admin/placement-hasil"><p role="alert">{request.error}</p><button type="button" onClick={request.retry}>Coba Lagi</button></AdminShell>;
  if (!request.data) return <AdminShell current="/admin/placement-hasil"><LoadingSkeleton variant="list" /></AdminShell>;
  return <PlacementEditor initial={request.data} />;
}

function PlacementEditor({ initial }: { initial: Awaited<ReturnType<typeof loadAdminPlacement>> }) {
  const [configId, setConfigId] = useState(initial.config?.id);
  const [settings, setSettings] = useState(initial.settings);
  const [publication, setPublication] = useState(initial.config?.publication);
  const [settingsDraft, setSettingsDraft] = useState<PlacementSettings | null>(null);
  const [rows, setRows] = useState(initial.questions.map(question => ({ ...placementQuestionView(question), order: question.sort_order })));
  const [bankCategory, setBankCategory] = useState("");
  const groupCategory = categories.find(category => category === bankCategory);
  const groupedRows = rows.filter(row => !categories.some(category => category === row.category) || !bankCategory || row.category === bankCategory);
  const [draft, setDraft] = useState<QuestionDraft | null>(null);
  const [deleting, setDeleting] = useState<PlacementQuestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const leadsRequest = useLearningRequest(loadAdminPlacementLeads, "admin-placement-leads");
  const [tab, setTab] = useState("Soal");
  const [copyMessage, setCopyMessage] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const [leadPage, setLeadPage] = useState(1);
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const leads = (leadsRequest.data ?? []).filter(lead => !lead.attempt_status || lead.attempt_status === "completed");
  const filteredLeads = leads.filter(lead => {
    const query = leadSearch.trim().toLocaleLowerCase("id-ID");
    if (!query) return true;
    const wa = lead.whatsapp_consent === false ? "" : lead.whatsapp;
    const rec = lead.recommended_program?.title || lead.recommended_level || "";
    return `${lead.name} ${wa} ${lead.target} ${rec}`.toLocaleLowerCase("id-ID").includes(query);
  });
  const leadPages = Math.max(1, Math.ceil(filteredLeads.length / 10));
  const currentLeadPage = Math.min(leadPage, leadPages);
  const pagedLeads = filteredLeads.slice((currentLeadPage - 1) * 10, currentLeadPage * 10);
  const selectedLead = leads.find(lead => lead.id === selectedLeadId) ?? null;
  const { status, valid_question_count: ready, minimum_questions: minimum, reason } = publication ?? { status: "unavailable" as const, valid_question_count: 0, minimum_questions: 15, reason: null };
  const remaining = Math.max(0, minimum - ready);
  const publicationLabel = status === "active" ? "Aktif" : status === "paused" ? "Dinonaktifkan Sementara" : "Belum Tersedia";
  const publicationMessage = status === "active"
    ? "Placement Test sudah aktif. Pengunjung website sudah dapat mengikuti tes. Seluruh soal aktif akan digunakan pada tes baru."
    : status === "paused"
      ? "Placement Test dinonaktifkan sementara. Pengunjung belum dapat memulai tes baru."
      : !configId ? "Isi dan simpan Pengaturan Tes terlebih dahulu."
        : reason === "invalid_config" ? "Lengkapi judul, deskripsi, dan durasi di Pengaturan Tes."
          : remaining ? `Tambahkan ${remaining} soal lagi. Placement Test akan otomatis aktif setelah tersedia minimal ${minimum} soal siap pakai.` : "Periksa kembali Pengaturan Tes.";

  async function toggleAvailability() {
    if (!configId || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const saved = await setAdminPlacementPaused(configId, status === "active");
      setPublication(saved.publication);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Status Placement Test gagal diubah."); }
    finally { setBusy(false); }
  }

  async function copyWhatsApp(value: string) {
    setCopyMessage("");
    try {
      await navigator.clipboard.writeText(value);
      setCopyMessage("Nomor WhatsApp berhasil disalin.");
    } catch {
      setCopyMessage("Gagal menyalin. Pilih nomor WhatsApp dan salin secara manual.");
    }
  }

  function close() {
    if (busy) return;
    setDraft(null); setSettingsDraft(null); setDeleting(null); setSelectedLeadId(null); setError("");
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settingsDraft || busy) return;
    if (!settingsDraft.title.trim() || !settingsDraft.description.trim()) { setError("Judul dan deskripsi wajib diisi."); return; }
    const minutes = Number(settingsDraft.minutes);
    if (!/^\d+$/.test(settingsDraft.minutes) || !Number.isSafeInteger(minutes) || minutes < 1 || minutes > 2147483647) { setError("Durasi total harus berupa menit bulat positif."); return; }
    setBusy(true); setError("");
    try {
      const next = { ...settingsDraft, title: settingsDraft.title.trim(), description: settingsDraft.description.trim(), introHeading: settingsDraft.introHeading.trim() || settingsDraft.title.trim() };
      const saved = await saveAdminPlacement(next, configId);
      setConfigId(saved.id); setSettings(next); setSettingsDraft(null); setPublication(saved.publication);
      setMessage("Pengaturan Placement Test disimpan.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Pengaturan gagal disimpan."); }
    finally { setBusy(false); }
  }

  async function saveQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !configId || busy) return;
    const invalid = questionError(draft, draft.mediaType);
    if (invalid) { setError(invalid); return; }
    setBusy(true); setError("");
    try {
      await saveAdminPlacementQuestion(draft, configId, draft.order);
      setPublication(undefined);
      const fresh = await loadAdminPlacement();
      setPublication(fresh.config?.publication);
      setRows(fresh.questions.map(question => ({ ...placementQuestionView(question), order: question.sort_order }))); setDraft(null); setMessage("Soal disimpan.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Soal gagal disimpan. Muat ulang sebelum mencoba lagi jika koneksi terputus."); }
    finally { setBusy(false); }
  }

  function addQuestion() {
    setError(""); setMessage("");
    if (!configId) { setSettingsDraft(settings); setError("Simpan pengaturan tes terlebih dahulu, lalu tambah soal."); return; }
    if (!groupCategory) { setError("Pilih kategori bank soal terlebih dahulu."); return; }
    setDraft({ id: crypto.randomUUID(), prompt: "", answers: ["", "", "", ""], correct: "", category: groupCategory, level: null, published: false, passage: null, explanation: "", imageUrl: "", audioUrl: "", mediaType: "Teks", order: Math.max(0, ...rows.map(row => row.order)) + 1 });
  }

  const image = adminMediaUrl(draft?.imageUrl);
  const audio = adminMediaUrl(draft?.audioUrl);

  return <AdminShell current="/admin/placement-hasil"><main className={styles.builder}>
    <AdminPageHeader title="Placement Test" actions={<button type="button" className="button button-primary" onClick={() => { setError(""); setSettingsDraft({ ...settings }); }}><LuSettings aria-hidden="true" />Pengaturan Tes</button>} />
    {message && <p role="status">{message}</p>}
    <AdminTabs tabs={["Soal", "Hasil Placement Test"]} active={tab} onChange={setTab} label="Placement Test">
    {tab === "Soal" ? <>
    <section className={`${styles.summary} ${styles.publication} ${status === "active" ? styles.ready : status === "unavailable" ? styles.warning : ""}`} aria-labelledby="placement-publication-title">
      <h2 id="placement-publication-title">Status Placement Test</h2>
      <div className={styles.publicationDetails} role="status">
        {!publication && configId ? <p>{busy ? "Memeriksa status…" : "Status belum dapat dipastikan. Muat ulang halaman untuk memeriksa."}</p> : <>
          <p className={styles.publicationLabel}>{status === "active" ? <LuCircleCheck aria-hidden="true" /> : <LuTriangleAlert aria-hidden="true" />}<strong>{publicationLabel}</strong></p>
          <p>{ready}/{minimum} soal siap pakai</p>
          <progress className={styles.progress} aria-label="Kesiapan soal Placement Test" aria-valuetext={`${ready} soal siap pakai, minimal ${minimum}`} max={minimum} value={Math.min(ready, minimum)} />
          <p>{publicationMessage}</p>
          {status === "paused" && !publication?.can_reactivate && <p>{remaining ? `Tambahkan ${remaining} soal siap pakai sebelum mengaktifkan kembali.` : "Lengkapi Pengaturan Tes sebelum mengaktifkan kembali."}</p>}
        </>}
      </div>
      <div className={styles.actions}>
        {status !== "unavailable" && <button type="button" className="button button-secondary" disabled={busy || (status === "paused" && !publication?.can_reactivate)} onClick={toggleAvailability}>{status === "paused" ? "Aktifkan Kembali" : "Nonaktifkan Sementara"}</button>}
        <Link href="/placement" className="button button-secondary">Lihat Halaman Publik</Link>
      </div>
    </section>
    <section aria-label="Kelompok bank soal" className={`${styles.summary} ${styles.bank}`}>
      <div className={styles.content}>
        <h2>Bank Soal</h2>
        <p>Pilih kategori sebelum menambah soal. Kategori soal mengikuti pilihan ini. Soal dengan kategori belum lengkap tetap ditampilkan untuk diperbaiki.</p>
        <div className={styles.questionMeta}>
          <label className="admin-field">Kategori kelompok<select value={bankCategory} onChange={event => setBankCategory(event.target.value)}><option value="">Semua kategori</option>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
        </div>
        <div className={styles.bankFooter}><p>{groupCategory ? `Kategori: ${groupCategory}` : "Pilih kategori untuk menambah soal."} {groupedRows.length} soal ditampilkan.</p>
        <button type="button" className="button button-primary" disabled={!groupCategory} onClick={addQuestion}>+ Tambah Soal</button></div>
        {error && !draft && !settingsDraft && !deleting && <p role="alert">{error}</p>}
      </div>
    </section>
    {!groupedRows.length ? <AdminEmptyState title="Belum ada soal" description="Pilih kelompok dan tambahkan soal pertama untuk memulai." /> : <ol className={styles.list} aria-label="Daftar soal Placement Test">{groupedRows.map((row, index) => <li key={row.id} className={styles.card}>
      <div className={styles.content}><div className={styles.meta}><strong>Soal {index + 1}</strong><span>{row.category}</span><AdminStatusBadge status={row.published ? "Published" : "Draft"} /></div><p className={styles.prompt}><PlacementRichText value={row.prompt} /></p>{questionError(row) && <small>Belum siap: {questionError(row)}</small>}</div>
      <div className={styles.actions}><button type="button" className="button button-secondary" aria-label={`Edit soal ${index + 1}`} onClick={() => { setError(""); setDraft({ ...row, answers: [...row.answers], mediaType: mediaType(row), order: row.order }); }}>Edit</button><button type="button" className="button button-secondary" aria-label={`Hapus soal ${index + 1}`} onClick={() => { setError(""); setDeleting(row); }}>Hapus</button></div>
    </li>)}</ol>}

    </> : <AdminSection title="Hasil Placement Test" description="Daftar peserta yang telah menyelesaikan Placement Test.">
      <AdminFilterToolbar>
        <label className="admin-field">Cari peserta<input type="search" placeholder="Nama, WhatsApp, target, atau rekomendasi" value={leadSearch} onChange={event => { setLeadSearch(event.target.value); setLeadPage(1); }} /></label>
      </AdminFilterToolbar>
      {leadsRequest.error && <p role="alert">{leadsRequest.error} <button type="button" className="button" onClick={leadsRequest.retry}>Coba Lagi</button></p>}
      <AdminDataTable
        loading={leadsRequest.loading && !leadsRequest.data}
        caption="Data Hasil Placement Test"
        rows={pagedLeads}
        rowKey={lead => String(lead.id)}
        empty={leadsRequest.error ? "Data gagal dimuat." : "Belum ada hasil Placement selesai."}
        columns={[
          { key: "date", header: "Tanggal (WIB)", cell: lead => formatLeadDate(lead.completed_at ?? lead.date) },
          { key: "name", header: "Nama", cell: lead => lead.name || "—" },
          { key: "whatsapp", header: "WhatsApp", cell: lead => {
            const raw = lead.whatsapp_consent === false ? "" : lead.whatsapp;
            const url = studentWhatsAppUrl(raw);
            return url ? <a href={url} target="_blank" rel="noopener noreferrer">{raw}</a> : "Belum tersedia";
          } },
          { key: "target", header: "Target JLPT", cell: lead => lead.target || "—" },
          { key: "score", header: "Nilai", cell: lead => lead.score !== null && lead.score !== undefined ? `${lead.score}%` : "—" },
          { key: "level", header: "Rekomendasi", cell: lead => lead.recommended_level ? <div><AdminStatusBadge status={lead.recommended_level} />{lead.recommended_program?.title && <div><small>{lead.recommended_program.title}</small></div>}</div> : "—" },
        ]}
        actions={{
          cell: lead => <div className={styles.actions}>
            <button type="button" className="button button-secondary" onClick={() => { setCopyMessage(""); setSelectedLeadId(lead.id); }}>Detail</button>
          </div>
        }}
      />
      {filteredLeads.length > 10 && <div className={styles.bankFooter}><span role="status">Halaman {currentLeadPage} / {leadPages} · {filteredLeads.length} peserta</span><div className={styles.pagination}><button type="button" className="button button-secondary" disabled={currentLeadPage <= 1} onClick={() => setLeadPage(currentLeadPage - 1)}>Sebelumnya</button><button type="button" className="button button-secondary" disabled={currentLeadPage >= leadPages} onClick={() => setLeadPage(currentLeadPage + 1)}>Berikutnya</button></div></div>}
    </AdminSection>}
    </AdminTabs>

    <AdminDialog open={Boolean(selectedLead)} title="Detail Hasil Placement" close={close}>
      {selectedLead && <div className={styles.deleteConfirmation}>
        <dl className="admin-user-detail">
          <div><dt>Nama Peserta</dt><dd>{selectedLead.name || "—"}</dd></div>
          <div><dt>WhatsApp</dt><dd>{(() => {
            const raw = selectedLead.whatsapp_consent === false ? "" : selectedLead.whatsapp;
            const url = studentWhatsAppUrl(raw);
            return url ? <span className={styles.actions}><span>{raw}</span><button type="button" className={`button button-secondary ${styles.copyWhatsApp}`} style={{ minWidth: 44, minHeight: 44 }} aria-label="Salin nomor WhatsApp" title="Salin nomor WhatsApp" onClick={() => void copyWhatsApp(raw)}><LuCopy aria-hidden="true" /></button></span> : "Belum tersedia";
          })()}</dd></div>
          <div><dt>Nilai Placement</dt><dd>{selectedLead.score !== null && selectedLead.score !== undefined ? `${selectedLead.score}%` : "—"}</dd></div>
          <div><dt>Waktu Pengerjaan (WIB)</dt><dd>{formatLeadDate(selectedLead.completed_at ?? selectedLead.date)}</dd></div>
          <div><dt>Target JLPT</dt><dd>{selectedLead.target || "—"}</dd></div>
          <div><dt>Rekomendasi Level</dt><dd>{selectedLead.recommended_level || "—"}</dd></div>
          <div><dt>Rekomendasi Program</dt><dd>{selectedLead.recommended_program?.title || "Belum tersedia"}</dd></div>
        </dl>
        <p role="status">{copyMessage}</p>
        <div className={styles.actions}>
          <button type="button" className="button button-secondary" onClick={() => setSelectedLeadId(null)}>Tutup</button>
        </div>
      </div>}
    </AdminDialog>

    <AdminDialog open={Boolean(draft)} title={rows.some(row => row.id === draft?.id) ? "Edit Soal" : "Tambah Soal"} close={close}>
      {draft && <form className={`admin-prototype-form ${styles.form} ${styles.questionForm}`} onSubmit={saveQuestion}>
        <fieldset disabled={busy} className={styles.fields}>
          <div className={styles.questionMeta}>
            <p role="note" aria-label="Metadata kelompok soal">Kategori soal: <strong>{draft.category}</strong>. Kategori tetap saat soal diedit.</p>
            {!categories.some(category => category === draft.category) && <div><p>Kategori lama belum lengkap. Pilih kategori di bank soal, lalu terapkan sebelum menyimpan.</p><button type="button" className="button button-secondary" disabled={!groupCategory} onClick={() => { if (groupCategory) setDraft({ ...draft, category: groupCategory }); }}>Gunakan kategori bank terpilih</button></div>}
            <label className="admin-field">Jenis soal<select value={draft.mediaType} onChange={event => setDraft({ ...draft, mediaType: event.target.value as MediaType, image: undefined, audio: undefined, imageUrl: "", audioUrl: "", passage: null })}>{mediaTypes.map(kind => <option key={kind}>{kind}</option>)}</select></label>
          </div>
          {(draft.mediaType === "Gambar" || draft.mediaType === "Audio") && <div className={styles.media}>
            <AdminMediaUpload key={`${draft.id}-${draft.mediaType}`} kind={draft.mediaType === "Gambar" ? "image" : "audio"} label={draft.mediaType === "Gambar" ? "Upload gambar" : "Upload audio"} onUploaded={path => setDraft(current => current && ({ ...current, ...(current.mediaType === "Gambar" ? { imageUrl: path } : { audioUrl: path }) }))} />
            {draft.mediaType === "Gambar" && image && <Image unoptimized src={image} alt="Pratinjau gambar soal" width={640} height={360} className={styles.image} />}
            {draft.mediaType === "Audio" && audio && <audio controls preload="metadata" src={audio} aria-label="Pratinjau audio soal" />}
          </div>}
          {draft.mediaType === "Reading" && <div className="admin-field"><span>Teks bacaan</span><PlacementTextEditor label="Teks bacaan" value={draft.passage ?? ""} onChange={value => setDraft({ ...draft, passage: value })} /></div>}
          <div className="admin-field"><span>Pertanyaan</span><PlacementTextEditor label="Pertanyaan" value={draft.prompt} onChange={value => setDraft({ ...draft, prompt: value })} /></div>
          <div className={styles.grid}>{letters.map((letter, index) => <div key={letter} className="admin-field"><span>Pilihan {letter}</span><PlacementTextEditor label={`Pilihan ${letter}`} value={draft.answers[index]} onChange={value => setDraft({ ...draft, answers: draft.answers.map((answer, i) => i === index ? value : answer) })} /></div>)}</div>
          <label className="admin-field">Jawaban benar<select value={draft.correct} onChange={event => setDraft({ ...draft, correct: event.target.value })} required><option value="">Pilih jawaban</option>{letters.map(letter => <option key={letter}>{letter}</option>)}</select></label>
          <div className="admin-field"><span>Penjelasan jawaban (opsional)</span><PlacementTextEditor label="Penjelasan jawaban" value={draft.explanation} onChange={value => setDraft({ ...draft, explanation: value })} /></div>
          <label className="admin-field">Status<select value={draft.published ? "published" : "draft"} onChange={event => setDraft({ ...draft, published: event.target.value === "published" })}><option value="draft">Draft</option><option value="published">Published</option></select></label>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}><button type="button" className="button button-secondary" disabled={busy} onClick={close}>Batal</button><button type="submit" className="button button-primary" disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button></div>
      </form>}
    </AdminDialog>

    <AdminDialog open={Boolean(settingsDraft)} title="Pengaturan Tes" close={close}>
      {settingsDraft && <form className={`admin-prototype-form ${styles.form}`} onSubmit={saveSettings}>
        <fieldset disabled={busy} className={styles.fields}>
          <label className="admin-field">Judul<input value={settingsDraft.title} maxLength={255} onChange={event => setSettingsDraft({ ...settingsDraft, title: event.target.value })} required /></label>
          <label className="admin-field">Deskripsi<textarea rows={3} value={settingsDraft.description} onChange={event => setSettingsDraft({ ...settingsDraft, description: event.target.value })} required /></label>
          <label className="admin-field">Durasi total (menit)<input type="number" min="1" max="2147483647" step="1" value={settingsDraft.minutes} onChange={event => setSettingsDraft({ ...settingsDraft, minutes: event.target.value })} required /><small>Durasi keseluruhan tes, bukan per soal.</small></label>
          <label className="admin-field">Jumlah soal aktif (otomatis)<input readOnly value={ready} /></label>
          <p>Placement Test otomatis tersedia saat pengaturan lengkap dan minimal {minimum} soal siap pakai, kecuali sedang dinonaktifkan sementara.</p>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}><button type="button" className="button button-secondary" disabled={busy} onClick={close}>Batal</button><button type="submit" className="button button-primary" disabled={busy}>{busy ? "Menyimpan…" : "Simpan Pengaturan"}</button></div>
      </form>}
    </AdminDialog>

    <AdminDialog open={Boolean(deleting)} title="Hapus Soal?" close={close}>
      <div className={styles.deleteConfirmation}><p className={styles.prompt}><PlacementRichText value={deleting?.prompt ?? ""} /></p><p>Soal dihapus dari bank. Snapshot dan histori attempt tetap tersimpan.</p>
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}><button type="button" className="button button-secondary" disabled={busy} onClick={close}>Batal</button><button type="button" className="button button-primary" disabled={busy} onClick={async () => {
        if (!deleting || busy) return;
        setBusy(true); setError("");
        try {
          await deleteAdminPlacementQuestion(deleting.id);
          setRows(current => current.filter(row => row.id !== deleting.id)); setDeleting(null); setMessage("Soal dihapus dari bank.");
          setPublication(undefined);
          setPublication((await loadAdminPlacement()).config?.publication);
        } catch (cause) { setError(cause instanceof Error ? cause.message : "Soal gagal dihapus."); }
        finally { setBusy(false); }
      }}>{busy ? "Menghapus…" : "Hapus Soal"}</button></div></div>
    </AdminDialog>
  </main></AdminShell>;
}
