export type ChangelogCategory = "feature" | "ui" | "fix" | "infra";

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  summary: string;
  highlights: Array<{
    category: ChangelogCategory;
    text: string;
  }>;
}

export const APP_VERSION = "v4.2";

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: "v4.2",
    date: "28 Des 2026",
    title: "Rework Tampilan Obsidian-Cobalt & Halaman Changelog",
    summary: "Pembaruan menyeluruh palet warna gelap ke obsidian netral dengan aksen cobalt, redesign halaman login full-viewport, serta penambahan halaman changelog.",
    highlights: [
      { category: "ui", text: "Halaman login baru full-viewport dengan visual pixel mark TaskPanel dan 1 font Inter yang bersih." },
      { category: "ui", text: "Kartu login dilengkapi ringkasan fitur utama, perbandingan singkat Discord vs Google UNS, dan cakupan prodi." },
      { category: "ui", text: "Seluruh halaman dashboard, modal, tabel, dan kalender dimigrasikan ke palet Obsidian-Cobalt (#0A0B0E / #111318 / #161920 / #2563EB)." },
      { category: "ui", text: "Card sambutan 'Halo, <nama>' di Overview diperhalus dengan pola dot-matrix tipis." },
      { category: "feature", text: "Halaman Changelog (/dashboard/changelog) dengan filter kategori agar semua pembaruan mudah dilacak." },
      { category: "infra", text: "Pipeline CI/CD GitHub Actions (branch staging -> main) dengan proteksi anti-spam Discord & Web Push di environment Preview." },
    ],
  },
  {
    version: "v4.1",
    date: "15 Des 2026",
    title: "Normalisasi Matkul, Ketentuan Ujian 2-Arah & Audit Keamanan",
    summary: "Pembersihan duplikasi nama mata kuliah dari Google Sheets, fitur Input Master UTS/UAS terpisah, serta perbaikan keamanan dan DevTools.",
    highlights: [
      { category: "fix", text: "Nama matkul terpotong dari Google Sheets (seperti 'Statistika & Proba...') otomatis dinormalisasi dan digabung agar tidak muncul ganda." },
      { category: "feature", text: "Ketentuan ujian 2-arah (Bentuk & Sifat, Batasan Materi, Catatan/Perlengkapan) dengan akses PJ Matkul/Kelas/Admin." },
      { category: "feature", text: "Modal Input Master terpisah antara UTS dan UAS lengkap dengan deteksi header rekap otomatis dan generator broadcast WhatsApp." },
      { category: "fix", text: "Perbaikan tampilan NextClassPill di desktop agar nama mata kuliah tidak terpotong." },
      { category: "fix", text: "Penonaktifan global relay notifikasi DM Discord bot agar notifikasi fokus lewat channel server saja." },
      { category: "fix", text: "Perbaikan peringatan Chrome DevTools (meta mobile-web-app-capable, InstallPrompt, dan atribut label/id/name form)." },
    ],
  },
  {
    version: "v4.0",
    date: "07 Des 2026",
    title: "Rebranding FTSDUAENAM, Audit UI/UX Mobile & Web Push",
    summary: "Penyeragaman branding FTSDUAENAM, penyusunan ulang urutan Overview, dukungan sidebar collapsible di desktop, dan notifikasi browser.",
    highlights: [
      { category: "ui", text: "Penyeragaman seluruh branding menjadi FTSDUAENAM dan perapihan spacing serta sudut kartu." },
      { category: "ui", text: "Urutan Overview disusun ulang: Tingkat Penyelesaian -> Jadwal Ujian (collapsible) -> Deadline & Jadwal -> Papan Tugas -> Kelompok Saya -> Beban & Komposisi." },
      { category: "ui", text: "Sidebar desktop dapat diperkecil (collapse) dan drawer mobile dibuat lebih halus." },
      { category: "feature", text: "Dukungan notifikasi browser (Web Push) untuk tugas baru dan pengingat deadline." },
      { category: "fix", text: "Penyempurnaan singkatan kode mata kuliah agar lebih mudah dibaca." },
    ],
  },
];
