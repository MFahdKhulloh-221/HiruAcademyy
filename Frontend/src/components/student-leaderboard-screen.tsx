"use client";

import { useCallback, useId, useRef, useState } from "react";
import { LuCrown, LuInfo, LuMedal, LuTrophy } from "react-icons/lu";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { StudentAvatar } from "@/components/student-avatar";
import { useLearningRequest } from "@/components/learning-hooks";
import { studentLeaderboard, type LeaderboardScope, type StudentLeaderboardEntry } from "@/lib/learning-api";

const categories = { free: "Free Member", lms: "LMS Mandiri", sensei: "Sensei" };
const scopes: { value: LeaderboardScope; label: string }[] = [
  { value: "all", label: "Semua Siswa" }, { value: "lms", label: "LMS Mandiri" }, { value: "sensei", label: "Sensei" },
];
const rules = [
  { title: "Peringkat berdasarkan Total XP", description: "Peringkat diurutkan berdasarkan Total XP tertinggi, bukan streak. Filter Semua Siswa, LMS Mandiri, dan Sensei memakai aturan XP yang sama." },
  { title: "Akumulasi XP sepanjang masa", description: "Semua XP yang tercatat sejak akun dibuat dihitung. Total XP tidak direset saat berganti minggu, bulan, tahun, atau membership." },
  { title: "XP dari materi", description: "Video dan modul masing-masing memberi 10 XP per materi baru yang selesai. Flashcard memberi 10 XP per deck dalam satu chapter, bukan per kartu. Reward ini hanya diberikan sekali." },
  { title: "XP dari latihan dan assessment", description: "Latihan audio, reading, Mini Checkpoint, Try Out, dan Checkpoint versi baru masing-masing memberi 20 XP. Reward berlaku sekali per jenis latihan dan chapter, atau per paket assessment. Mengulang aktivitas yang sama pada hari berikutnya tidak memberi XP lagi. Attempt harus selesai dengan minimal satu jawaban tersimpan; submit normal audio dan reading wajib menjawab seluruh soal. Nilai dan kelulusan tidak menambah nominal XP." },
  { title: "Bonus chapter", description: "Tambahan 30 XP diberikan sekali saat seluruh aktivitas belajar yang dihitung dalam chapter selesai. Kategori tanpa konten dilewati; Mini Checkpoint, Checkpoint, dan Try Out bukan syarat bonus." },
  { title: "XP tanpa batas harian", description: "Tidak ada batas XP per hari maupun per minggu. Selesaikan aktivitas berbeda untuk menambah XP. Aktivitas yang sudah mendapat reward tidak memberi XP lagi saat diulang, termasuk pada hari atau minggu berikutnya." },
  { title: "Streak harian", description: "Selesaikan minimal satu aktivitas yang memenuhi syarat setiap hari WIB untuk menjaga streak. Banyak aktivitas dalam sehari tetap dihitung satu hari. Pengerjaan ulang latihan yang memenuhi syarat tetap bisa menjaga streak meski tidak memberi XP lagi. Login, membuka materi, atau attempt yang belum selesai tidak cukup; mengulang video, modul, atau deck lama tidak mencatat hari aktif baru." },
  { title: "Saat streak terputus", description: "Jika hari ini belum belajar, streak sebelumnya masih bertahan selama hari ini. Jika satu hari penuh terlewat tanpa aktivitas yang memenuhi syarat, streak putus dan aktivitas berikutnya memulai lagi dari satu hari. Streak tidak direset setiap minggu." },
  { title: "Tantangan 7 Hari Pertama", description: "Aktif belajar minimal 5 hari berbeda dalam 7 hari pertama sejak tanggal pendaftaran untuk mendapat badge Pemula Konsisten. Tidak harus berturut-turut. Tantangan ini hanya sekali, bukan mingguan, dan tidak memberi bonus XP." },
];

export function LeaderboardRules() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  return <>
    <button ref={trigger} type="button" className="leaderboard-info" aria-label="Aturan Leaderboard HiruAcademy" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}><LuInfo aria-hidden="true" /></button>
    <dialog ref={dialog} className="mini-locked-dialog leaderboard-rules" aria-labelledby={titleId} onClose={() => trigger.current?.focus()}>
      <form method="dialog"><button type="submit" className="button button-secondary" aria-label="Tutup" autoFocus>×</button></form>
      <h2 id={titleId}>Aturan Leaderboard HiruAcademy</h2>
      <ol>{rules.map(rule => <li key={rule.title}><strong>{rule.title}.</strong> {rule.description}</li>)}</ol>
    </dialog>
  </>;
}

export function LeaderboardRows({ entries }: { entries: StudentLeaderboardEntry[] }) {
  return <ol className="dash-leaderboard-list leaderboard-rows">{entries.map(row => <li key={row.user_id} value={row.rank} className={`dash-leaderboard-item${row.is_current_user ? " current-user" : ""}`}>
    <span className="dash-rank-badge">{row.rank === 1 ? <LuTrophy aria-hidden="true" /> : row.rank <= 3 ? <LuMedal aria-hidden="true" /> : null}{row.rank}</span>
    <StudentAvatar name={row.name} url={row.avatar_url} className="leaderboard-avatar" />
    <div className="dash-leaderboard-info"><strong>{row.name}{row.is_current_user && " (Kamu)"}</strong><small>{categories[row.category]} · {row.streak_days} Hari Streak</small></div>
    <strong className="leaderboard-xp">{row.total_xp.toLocaleString("id-ID")} XP</strong>
  </li>)}</ol>;
}

function LeaderboardPodium({ entries }: { entries: StudentLeaderboardEntry[] }) {
  return <ol className="leaderboard-podium" aria-label="Podium peringkat teratas" role="list">{entries.map(row => <li key={row.user_id} value={row.rank} className={`dash-leaderboard-item${row.is_current_user ? " current-user" : ""}`}>
    <span className="leaderboard-podium-place">{row.rank === 1 ? <LuCrown aria-hidden="true" /> : <LuMedal aria-hidden="true" />}Peringkat {row.rank}</span>
    <StudentAvatar name={row.name} url={row.avatar_url} className="leaderboard-avatar" />
    <strong className="leaderboard-podium-name">{row.name}{row.is_current_user && " (Kamu)"}</strong>
    <small>{categories[row.category]} · {row.streak_days} Hari Streak</small>
    <div className="leaderboard-podium-score">
      <strong>{row.rank === 1 && <LuTrophy aria-hidden="true" />}{row.total_xp.toLocaleString("id-ID")}</strong>
      <span>Total XP</span>
    </div>
  </li>)}</ol>;
}

export function StudentLeaderboardScreen() {
  const [scope, setScope] = useState<LeaderboardScope>("all");
  const load = useCallback((signal: AbortSignal) => studentLeaderboard(scope, signal), [scope]);
  const request = useLearningRequest(load, `leaderboard-${scope}`);
  const top = request.data?.entries.filter(row => row.rank <= 20) ?? [];
  const podium = top.filter(row => row.rank <= 3);
  const ranking = top.filter(row => row.rank > 3);
  const self = request.data?.self;
  const outside = self && !top.some(row => row.user_id === self.user_id) ? self : null;
  return <>
    <header className="supporting-header"><p className="dash-kicker">LEADERBOARD</p><div className="leaderboard-title"><h1>Bandingkan konsistensi, bukan tekanan</h1><LeaderboardRules /></div><p>Peringkat berdasarkan Total XP yang terkumpul sejak akun dibuat.</p></header>
    <div className="leaderboard-scopes" role="group" aria-label="Filter Leaderboard">{scopes.map(item => <button key={item.value} type="button" aria-pressed={scope === item.value} onClick={() => setScope(item.value)}>{item.label}</button>)}</div>
    <section className="dash-leaderboard-section" aria-busy={request.loading}>
      {!request.data && !request.error && <LoadingSkeleton variant="ranking" rows={5} label="Memuat leaderboard…" />}
      {request.error && <p role="alert">{request.error} <button type="button" className="button button-secondary" onClick={request.retry}>Coba Lagi</button></p>}
      {request.data && <>
        {top.length === 0 && <p role="status">Belum ada data untuk ditampilkan.</p>}
        {podium.length > 0 && <LeaderboardPodium entries={podium} />}
        {ranking.length > 0 && <div className="leaderboard-ranking">
          <h2>Peringkat berikutnya</h2>
          <LeaderboardRows entries={ranking} />
        </div>}
        {outside && <div className="leaderboard-self"><LeaderboardRows entries={[outside]} /></div>}
      </>}
    </section>
  </>;
}
