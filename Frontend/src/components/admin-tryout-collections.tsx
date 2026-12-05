"use client";

import { useEffect, useRef, useState } from "react";
import { LuFolder, LuSettings, LuTrash2, LuTriangleAlert } from "react-icons/lu";
import { AdminDialog, AdminPageHeader } from "@/components/admin-primitives";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { adminTryOutError, deleteTryOutCollection, loadTryOutCollectionDeletion, saveTryOutCollection, type TryOutCollectionCounts, type TryOutCollectionDeletion, type TryOutCollections } from "@/lib/admin-tryout-api";
import styles from "./admin-tryout-builder.module.css";

function Publication({ counts, name }: { counts: TryOutCollectionCounts; name: string }) {
  return <div className={styles.publication}>
    <p>{counts.levels.length ? counts.levels.join(" · ") : "Belum ada level"}</p>
    <dl><div><dt>Paket</dt><dd>{counts.package_count}</dd></div><div><dt>Published</dt><dd>{counts.published_count}</dd></div><div><dt>Draft</dt><dd>{counts.draft_count}</dd></div></dl>
    <progress aria-label={`Progres publikasi ${name}`} aria-valuetext={`${counts.published_count} dari ${counts.package_count} paket Published`} max={counts.package_count || 1} value={counts.published_count} />
  </div>;
}

export function AdminTryOutCollections({ summary, loading, onChange, onOpen }: { summary?: TryOutCollections; loading: boolean; onChange: (items: TryOutCollections) => void; onOpen: (id: number | null) => void }) {
  const [draft, setDraft] = useState<{ id?: number; year: string }>();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletion, setDeletion] = useState<TryOutCollectionDeletion>();
  const deletionRequest = useRef<AbortController | null>(null);
  useEffect(() => () => deletionRequest.current?.abort(), []);
  const yearInput = useRef<HTMLInputElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const addYear = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (message) addYear.current?.focus(); }, [message]);
  async function save(id: number | undefined, settings: Parameters<typeof saveTryOutCollection>[1]) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      onChange(await saveTryOutCollection(id, settings));
      setDraft(undefined);
    } catch (cause) { setError(adminTryOutError(cause)); }
    finally { lock.current = false; setBusy(false); }
  }

  const collections = summary?.data ?? [];
  const groups = summary ? [...collections, summary.other] : [];
  const selected = collections.find(item => item.id === draft?.id);
  async function confirmRemoval(id: number) {
    deletionRequest.current?.abort();
    const controller = new AbortController();
    deletionRequest.current = controller;
    setError(""); setDeletion(undefined); setConfirmDelete(true);
    try {
      const counts = await loadTryOutCollectionDeletion(id, controller.signal);
      if (!controller.signal.aborted) setDeletion(counts);
    } catch (cause) {
      if (!controller.signal.aborted) setError(`Gagal memuat isi koleksi. ${adminTryOutError(cause)}`);
    }
  }
  async function remove() {
    if (lock.current || !selected || !deletion || error) return;
    lock.current = true; setBusy(true); setError(""); setMessage("");
    try {
      onChange(await deleteTryOutCollection(selected.id, deletion));
      setConfirmDelete(false);
      setDraft(undefined);
      setMessage(`Koleksi Try Out ${deletion.year} berhasil dihapus.`);
    } catch (cause) { setError(`Gagal menghapus koleksi. ${adminTryOutError(cause)}`); }
    finally { lock.current = false; setBusy(false); }
  }
  function cancelRemoval() {
    if (lock.current) return;
    deletionRequest.current?.abort();
    setError(""); setConfirmDelete(false);
  }
  return <>
    <AdminPageHeader title="Koleksi Tahun Try Out" description="Susun paket simulasi JLPT berdasarkan tahun." actions={<button ref={addYear} className="button button-primary" type="button" disabled={busy || !summary} onClick={() => { setError(""); setDraft({ year: "" }); }}>Tambah Tahun</button>} />
    {error && !draft && <p role="alert">{error}</p>}
    <div role="status">{message && <p>{message}</p>}</div>
    {loading && !summary && <LoadingSkeleton variant="cards" rows={3} label="Memuat koleksi Try Out…" />}
    {summary && <>
      <dl className={styles.collectionStats} aria-label="Ringkasan Try Out">
        <div><dt>Total Koleksi Tahun</dt><dd>{collections.length}</dd></div>
        <div><dt>Total Paket</dt><dd>{groups.reduce((total, group) => total + group.package_count, 0)}</dd></div>
        <div><dt>Paket Published</dt><dd>{groups.reduce((total, group) => total + group.published_count, 0)}</dd></div>
      </dl>
      <div className={styles.collectionGrid}>
        {collections.map(item => <article className={styles.collectionCard} key={item.id}>
          <div className={styles.collectionCardTop}>
            <span className={styles.folder}><LuFolder aria-hidden="true" /></span>
            <label className={styles.position}>Posisi<select aria-label={`Posisi Try Out ${item.year}`} value={item.sort_order} disabled={busy} onChange={event => void save(item.id, { sort_order: Number(event.target.value) })}>{collections.map((collection, index) => <option key={collection.id} value={index + 1}>{index + 1}</option>)}</select></label>
            <button type="button" className={`button ${styles.iconButton}`} aria-label={`Pengaturan Tahun ${item.year}`} title="Pengaturan Tahun" disabled={busy} onClick={() => { setError(""); setDraft({ id: item.id, year: String(item.year) }); }}><LuSettings aria-hidden="true" /></button>
          </div>
          <h2><span>Try Out</span> {item.year}</h2>
          <Publication counts={item} name={`Try Out ${item.year}`} />
          <button className="button button-primary" type="button" disabled={busy} onClick={() => onOpen(item.id)} aria-label={`Kelola Paket Try Out ${item.year}`}>Kelola Paket</button>
        </article>)}
        {!collections.length && <p>Belum ada koleksi tahun.</p>}
      </div>
      <article className={`${styles.collectionCard} ${styles.otherCollection}`}>
        <span className={styles.folder}><LuFolder aria-hidden="true" /></span>
        <div><h2>Try Out Lainnya</h2><p>Paket tanpa koleksi tahun.</p></div>
        <Publication counts={summary.other} name="Try Out Lainnya" />
        <button className="button" type="button" disabled={busy} onClick={() => onOpen(null)} aria-label="Kelola Paket Try Out Lainnya">Kelola Paket</button>
      </article>
    </>}
    <AdminDialog className={styles.yearDialog} open={Boolean(draft) && !confirmDelete} title={draft?.id ? "Pengaturan Koleksi" : "Tambah Tahun"} initialFocusRef={yearInput} close={() => { if (!busy) setDraft(undefined); }}>
      {draft && <>
        <form className={styles.yearForm} onSubmit={event => { event.preventDefault(); void save(draft.id, { year: Number(draft.year) }); }}>
          <p className={styles.yearNote}>{draft.id ? "Ubah tahun dan lihat ringkasan paket dalam koleksi ini." : "Buat koleksi tahun untuk mengelompokkan paket Try Out."}</p>
          <div className={`admin-field ${styles.yearField}`}>
            <label htmlFor="tryout-collection-year">Tahun Koleksi</label>
            <input id="tryout-collection-year" aria-describedby="tryout-collection-year-help" ref={yearInput} type="number" required min={1000} max={9999} step={1} value={draft.year} onChange={event => setDraft({ ...draft, year: event.target.value })} />
            <p className={styles.yearNote} id="tryout-collection-year-help">Tahun ini menjadi nama koleksi yang mengelompokkan paket Try Out.</p>
          </div>
          {selected && <dl className={styles.yearStats} aria-label="Ringkasan paket koleksi">
            <div><dt>Total Paket</dt><dd>{selected.package_count}</dd></div>
            <div><dt>Published</dt><dd>{selected.published_count}</dd></div>
            <div><dt>Draft</dt><dd>{selected.draft_count}</dd></div>
          </dl>}
          {error && <p role="alert">{error}</p>}
          <div className={styles.yearActions}>
            <button className="button" type="button" disabled={busy} onClick={() => setDraft(undefined)}>Batal</button>
            <button className="button button-primary" type="submit" disabled={busy}>{draft.id ? "Simpan Perubahan" : "Simpan"}</button>
          </div>
        </form>
        {selected && <div className={styles.yearDanger}>
          <p className={styles.yearNote}>Menghapus koleksi juga menghapus seluruh paket, soal, dan bacaan di dalamnya secara permanen.</p>
          <button className={`button ${styles.collectionDelete}`} type="button" disabled={busy} onClick={() => void confirmRemoval(selected.id)}><LuTrash2 aria-hidden="true" /> Hapus Koleksi</button>
        </div>}
      </>}
    </AdminDialog>
    <AdminDialog className={`${styles.collectionDialog} ${styles.deleteConfirm}`} open={confirmDelete} close={cancelRemoval} initialFocusRef={cancelDelete} title={<>
      <span className={styles.deleteIcon}><LuTrash2 aria-hidden="true" /></span>
      Hapus Try Out {deletion?.year ?? selected?.year}?
    </>} actions={<>
      <button ref={cancelDelete} className="button" type="button" disabled={busy} onClick={cancelRemoval}>Batal</button>
      <button className={`button ${styles.collectionDelete} ${styles.deleteAll}`} type="button" disabled={busy || !deletion || Boolean(error)} onClick={() => void remove()}>{busy ? "Menghapus…" : "Hapus Semua"}</button>
    </>}>
      {deletion ? <>
        <p>Koleksi ini berisi <strong>{deletion.package_count} paket Try Out</strong>. Jika dihapus, seluruh paket, soal, dan bacaan terkait juga akan dihapus.</p>
        <dl className={styles.deleteSummary}>
          <div><dt>Koleksi tahun</dt><dd>{deletion.year}</dd></div>
          <div><dt>Paket Try Out</dt><dd>{deletion.package_count} paket</dd></div>
          <div><dt>Jumlah soal</dt><dd>{deletion.question_count} soal</dd></div>
        </dl>
        <p className={styles.deleteWarning}><LuTriangleAlert aria-hidden="true" />Tindakan ini bersifat permanen dan tidak dapat dibatalkan.</p>
        <p><strong>Apakah Anda yakin ingin menghapus koleksi ini beserta seluruh isinya?</strong></p>
      </> : !error && <p role="status">Memuat jumlah paket dan soal…</p>}
      {error && <p role="alert">{error}</p>}
    </AdminDialog>
  </>;
}
