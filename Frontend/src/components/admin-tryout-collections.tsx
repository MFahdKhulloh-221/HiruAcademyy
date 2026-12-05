"use client";

import { useRef, useState } from "react";
import { LuFolder, LuSettings } from "react-icons/lu";
import { AdminDialog, AdminPageHeader } from "@/components/admin-primitives";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { adminTryOutError, saveTryOutCollection, type TryOutCollectionCounts, type TryOutCollections } from "@/lib/admin-tryout-api";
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
  return <>
    <AdminPageHeader title="Koleksi Tahun Try Out" description="Susun paket simulasi JLPT berdasarkan tahun." actions={<button className="button button-primary" type="button" disabled={busy || !summary} onClick={() => { setError(""); setDraft({ year: "" }); }}>Tambah Tahun</button>} />
    {error && !draft && <p role="alert">{error}</p>}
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
    <AdminDialog open={Boolean(draft)} title={draft?.id ? "Pengaturan Tahun" : "Tambah Tahun"} close={() => { if (!busy) setDraft(undefined); }} actions={<button className="button button-primary" type="submit" form="tryout-collection-year" disabled={busy}>Simpan</button>}>
      {draft && <form id="tryout-collection-year" onSubmit={event => { event.preventDefault(); void save(draft.id, { year: Number(draft.year) }); }}>
        <label className="admin-field">Tahun<input autoFocus type="number" required min={1000} max={9999} step={1} value={draft.year} onChange={event => setDraft({ ...draft, year: event.target.value })} /></label>
        {error && <p role="alert">{error}</p>}
      </form>}
    </AdminDialog>
  </>;
}
