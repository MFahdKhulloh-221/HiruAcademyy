"use client";

import { useRef, useState } from "react";
import { LuArrowDown, LuArrowUp } from "react-icons/lu";
import { AdminDataTable, AdminDialog, AdminPageHeader } from "@/components/admin-primitives";
import type { AdminAssessment } from "@/components/admin-assessment-fixtures";
import { adminTryOutError, saveTryOutCollection, type TryOutCollection } from "@/lib/admin-tryout-api";

export function AdminTryOutCollections({ collections, packages, onChange, onOpen }: { collections: TryOutCollection[]; packages: AdminAssessment[]; onChange: (items: TryOutCollection[]) => void; onOpen: (id: number | null) => void }) {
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

  const rows = [...collections.map(item => ({ id: item.id as number | null, name: `Try Out ${item.year}`, item })), { id: null, name: "Try Out Lainnya", item: undefined }];
  return <>
    <AdminPageHeader title="Koleksi Tahun Try Out" actions={<button className="button button-primary" type="button" disabled={busy} onClick={() => { setError(""); setDraft({ year: "" }); }}>Tambah Tahun</button>} />
    {error && !draft && <p role="alert">{error}</p>}
    <AdminDataTable rows={rows} rowKey={row => String(row.id)} caption="Daftar Koleksi Tahun" columns={[
      { key: "name", header: "Koleksi", cell: row => row.name },
      { key: "counts", header: "Paket", cell: row => { const items = packages.filter(item => (item.collectionId ?? null) === row.id); const published = items.filter(item => item.status === "Published").length; return `${items.length} paket · ${items.length - published} Draft · ${published} Published`; } },
      { key: "order", header: "Urutan", cell: ({ item, name }) => item ? <div className="tryout-collection-order">
        <button type="button" className="button" aria-label={`Naikkan ${name}`} disabled={busy || item.sort_order === 1} onClick={() => void save(item.id, { sort_order: item.sort_order - 1 })}><LuArrowUp aria-hidden="true" /></button>
        <select aria-label={`Posisi ${name}`} value={item.sort_order} disabled={busy} onChange={event => void save(item.id, { sort_order: Number(event.target.value) })}>{collections.map((collection, index) => <option key={collection.id} value={index + 1}>{index + 1}</option>)}</select>
        <button type="button" className="button" aria-label={`Turunkan ${name}`} disabled={busy || item.sort_order === collections.length} onClick={() => void save(item.id, { sort_order: item.sort_order + 1 })}><LuArrowDown aria-hidden="true" /></button>
      </div> : "Terakhir" },
    ]} actions={{ cell: ({ id, item, name }) => <div className="tryout-collection-order"><button type="button" className="button button-primary" onClick={() => onOpen(id)} disabled={busy}>Kelola Paket</button>{item && <button type="button" className="button" aria-label={`Pengaturan ${name}`} disabled={busy} onClick={() => { setError(""); setDraft({ id: item.id, year: String(item.year) }); }}>Pengaturan Tahun</button>}</div> }} />
    <AdminDialog open={Boolean(draft)} title={draft?.id ? "Pengaturan Tahun" : "Tambah Tahun"} close={() => { if (!busy) setDraft(undefined); }} actions={<button className="button button-primary" type="submit" form="tryout-collection-year" disabled={busy}>Simpan</button>}>
      {draft && <form id="tryout-collection-year" onSubmit={event => { event.preventDefault(); void save(draft.id, { year: Number(draft.year) }); }}>
        <label className="admin-field">Tahun<input autoFocus type="number" required min={1000} max={9999} step={1} value={draft.year} onChange={event => setDraft({ ...draft, year: event.target.value })} /></label>
        {error && <p role="alert">{error}</p>}
      </form>}
    </AdminDialog>
  </>;
}
