# TaskPanel — FTSDUAENAM

Workspace akademik untuk mahasiswa **FTSDUAENAM** (Informatika, Sains Data, dan Informatika PSDKU Kebumen — Angkatan 2026) yang menggabungkan web dashboard dan bot Discord dalam satu monorepo.

## Fitur Utama

- **Papan Tugas (Kanban, List & Kalender):** kelola tugas kelas, kelompok, dan catatan pribadi lengkap dengan sub-tugas, komentar, dan tenggat waktu.
- **Jadwal Kuliah & Ujian (UTS/UAS):** jadwal harian, tampilan kalender interaktif, ketentuan ujian 2-arah untuk PJ/admin, serta generator rekap pesan WhatsApp.
- **Mata Kuliah & Course Vault:** repositori tautan materi, modul, dan silabus per mata kuliah dengan sistem usulan tautan dari mahasiswa.
- **Ruang Kelas & Diskusi:** daftar kelompok kuliah, diskusi per mata kuliah, dan pengumuman kelas.
- **Autentikasi Ganda & PWA:** masuk dengan Discord (untuk pengurus) atau akun Google kampus (`@student.uns.ac.id`), dukungan instalasi PWA, serta notifikasi browser.
- **Changelog:** catatan pembaruan aplikasi yang bisa dibuka langsung dari menu samping.

## Stack

- **Web Dashboard (`apps/dashboard`):** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, SWR, NextAuth
- **Discord Bot (`apps/bot`):** Node.js, Discord.js v14, TypeScript
- **Database (`packages/database`):** PostgreSQL, Prisma ORM
- **Tooling:** pnpm workspaces, Vitest, GitHub Actions

## Struktur Monorepo

```text
.
├── apps/
│   ├── dashboard/   # Aplikasi web Next.js
│   └── bot/         # Layanan bot Discord
├── packages/
│   └── database/    # Skema Prisma & database client bersama
└── .github/
    └── workflows/   # CI (typecheck, test, dan build)
```

## Menjalankan Secara Lokal

Prasyarat: **Node.js 20+** dan **pnpm 9+**.

```bash
pnpm install
pnpm db:generate
```

Salin file contoh variabel lingkungan (`.env.example`) pada `apps/dashboard` dan `packages/database` sesuai kebutuhan lokal, lalu jalankan:

```bash
# Dashboard (http://localhost:3000)
pnpm dev:dashboard

# Discord Bot (opsional)
pnpm dev:bot
```

## Perintah Umum

| Perintah | Keterangan |
| :--- | :--- |
| `pnpm dev:dashboard` | Menjalankan dashboard dalam mode development |
| `pnpm dev:bot` | Menjalankan bot Discord dalam mode watch |
| `pnpm build:dashboard` | Build produksi dashboard |
| `pnpm build:bot` | Kompilasi TypeScript bot |
| `pnpm db:generate` | Generate Prisma Client |
| `pnpm --filter fatisda-dashboard typecheck` | Type-check TypeScript dashboard |
| `pnpm --filter fatisda-dashboard test` | Menjalankan unit test dashboard |
| `pnpm --filter @if26/bot test` | Menjalankan unit test bot |

## Alur Kontribusi

Perubahan dikembangkan melalui branch `staging` untuk melalui pemeriksaan CI dan uji pratinjau terlebih dahulu, sebelum digabung ke `main` melalui Pull Request.

---

<p align="center">
  Dibuat untuk ekosistem akademik <strong>FTSDUAENAM</strong>.
</p>
