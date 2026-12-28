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
    title: "Tampilan Baru & Halaman Riwayat Pembaruan",
    summary: "Suasana gelap kini lebih tenang dan selaras di semua halaman, halaman masuk dibuat lebih lega, dan kini ada catatan pembaruan yang bisa dibuka langsung dari aplikasi.",
    highlights: [
      { category: "ui", text: "Halaman masuk tampil penuh satu layar dengan ilustrasi pixel baru, ringkasan fitur, dan perbandingan singkat akun Discord vs Google UNS." },
      { category: "ui", text: "Warna mode gelap kini lebih menyatu dan nyaman dipandang di seluruh menu, kartu tugas, kalender, hingga pop-up." },
      { category: "ui", text: "Bagian sapaan di beranda tampil lebih rapi di dalam kartu dengan aksen titik halus." },
      { category: "feature", text: "Catatan pembaruan kini bisa dibaca kapan saja dari bagian bawah menu samping, lengkap dengan filter kategori." },
      { category: "infra", text: "Alur uji coba pembaruan diperketat agar versi percobaan tidak pernah mengganggu notifikasi kelas maupun bot Discord utama." },
    ],
  },
  {
    version: "v4.1",
    date: "15 Des 2026",
    title: "Ketentuan Ujian, Rapihan Mata Kuliah & Pengingat Lebih Fokus",
    summary: "Persiapan ujian makin praktis dengan rekap ketentuan yang bisa diisi bersama, daftar mata kuliah lebih bersih, dan pengingat Discord tidak lagi spam lewat DM.",
    highlights: [
      { category: "feature", text: "PJ matkul, PJ kelas, dan admin sekarang bisa mengisi serta memperbarui ketentuan ujian (sifat ujian, kisi-kisi, dan perlengkapan)." },
      { category: "feature", text: "Input massal ketentuan UTS dan UAS dipisah agar tidak tertukar, dan siap dijadikan pesan broadcast WhatsApp." },
      { category: "fix", text: "Nama mata kuliah panjang dari jadwal yang sebelumnya terpotong atau muncul dobel sekarang digabung rapi." },
      { category: "fix", text: "Nama kelas berikutnya di bilah atas desktop tidak lagi terpotong saat layar lebar." },
      { category: "fix", text: "Pengingat dari bot Discord difokuskan lewat channel server saja agar tidak memenuhi DM pribadi." },
    ],
  },
  {
    version: "v4.0",
    date: "07 Des 2026",
    title: "Identitas FTSDUAENAM, Mode Mobile & Notifikasi Browser",
    summary: "Penyesuaian menyeluruh untuk pengalaman harian yang lebih ringan di HP maupun laptop.",
    highlights: [
      { category: "ui", text: "Identitas aplikasi diseragamkan menjadi FTSDUAENAM dengan jarak dan sudut kartu yang lebih konsisten." },
      { category: "ui", text: "Urutan beranda dirapikan agar progres, ujian, deadline, dan jadwal hari ini lebih mudah dipantau sekilas." },
      { category: "ui", text: "Menu samping di desktop bisa dilipat untuk ruang kerja lebih lega, dan navigasi HP dibuat lebih mulus." },
      { category: "feature", text: "Notifikasi browser bisa diaktifkan untuk mendapatkan pengingat tugas baru dan tenggat langsung di perangkat." },
      { category: "fix", text: "Singkatan kode mata kuliah disesuaikan agar lebih akrab dan mudah dikenali." },
    ],
  },
];
