"use client";

import { signIn } from "next-auth/react";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, AlertTriangle, Bell, CalendarDays, CheckCircle2, FolderOpen, Kanban, Moon, Sun, X } from "lucide-react";
import { TaskPanelLogo } from "@/components/ui/TaskPanelLogo";
import { PixelTaskPanelMark } from "@/components/ui/PixelTaskPanelMark";
import { useTheme } from "@/components/providers/ThemeProvider";

function LoginContent() {
  const { theme, toggleTheme, mounted } = useTheme();
  const [loadingProvider, setLoadingProvider] = useState<"discord" | "google" | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const compareTriggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchParams = useSearchParams();

  const isExpired = searchParams.get("expired") === "inactivity" || searchParams.get("expired") === "1";
  const authError = searchParams.get("error");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (showComparison && !dialog.open) {
      dialog.showModal();
    } else if (!showComparison && dialog.open) {
      dialog.close();
      compareTriggerRef.current?.focus();
    }
  }, [showComparison]);

  const handleLogin = (provider: "discord" | "google") => {
    setLoadingProvider(provider);
    signIn(provider, { callbackUrl: "/dashboard" });
  };

  return (
    <div
      className="relative z-10 grid min-h-[100dvh] w-full grid-cols-1 items-stretch gap-6 overflow-hidden p-4 sm:p-6 lg:grid-cols-[1.42fr_minmax(380px,440px)] lg:gap-8 lg:p-8"
      style={{
        background: "linear-gradient(155deg, #0b0d13 0%, #0a0b0e 56%, #0c1630 100%)",
      }}
    >
      {/* Animated breathing cobalt glow layer */}
      <div
        aria-hidden="true"
        className="login-glow-breathe pointer-events-none absolute -inset-6"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(37, 99, 235, 0.28), transparent 46%), radial-gradient(circle at 78% 80%, rgba(29, 78, 216, 0.22), transparent 52%)",
        }}
      />

      {/* Slowly drifting dot matrix overlay */}
      <div className="bg-dot-matrix login-dot-drift pointer-events-none absolute -inset-4 opacity-45" />

      {/* Cobalt curves matching ftsduaenam.web.id with animated light pulse */}
      <svg
        viewBox="0 0 800 500"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M-40 360 C 160 410, 290 120, 480 240 C 610 320, 710 190, 840 90" stroke="#2563EB" strokeOpacity="0.85" strokeWidth="1.5" />
        <path
          d="M-40 360 C 160 410, 290 120, 480 240 C 610 320, 710 190, 840 90"
          stroke="#93C5FD"
          strokeOpacity="0.82"
          strokeWidth="2"
          strokeLinecap="round"
          pathLength="1000"
          className="login-curve-pulse"
        />
        <path d="M-20 140 C 200 70, 340 430, 590 360 C 700 330, 770 280, 840 240" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
      </svg>

      {/* Left Brand Hero */}
      <section className="relative z-10 flex min-w-0 flex-col justify-between p-2 text-white sm:p-4 lg:p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <TaskPanelLogo className="h-8 w-8 shrink-0 rounded-xl" />
            <span className="text-base font-bold tracking-tight">TaskPanel</span>
            <span className="text-white/25" aria-hidden="true">×</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-400/25 bg-[#2563EB]/15 px-2 py-0.5 text-[11px] font-bold tracking-wider text-blue-200">
              <span className="grid grid-cols-2 gap-[2px]" aria-hidden="true">
                <span className="h-[4px] w-[4px] rounded-[1px] bg-blue-300" />
                <span className="h-[4px] w-[4px] rounded-[1px] bg-white" />
                <span className="h-[4px] w-[4px] rounded-[1px] bg-blue-500" />
                <span className="h-[4px] w-[4px] rounded-[1px] bg-blue-300" />
              </span>
              FTSDUAENAM
            </span>
          </div>
          <a
            href="https://ftsduaenam.web.id"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/10"
          >
            ftsduaenam.web.id
          </a>
        </div>

        {/* Pixel halftone centerpiece (desktop only for clean mobile above-the-fold) */}
        <div className="my-6 hidden items-center justify-center lg:flex">
          <PixelTaskPanelMark className="h-auto w-full max-w-[330px]" />
        </div>

        <div className="mt-5 max-w-lg lg:mt-0">
          <h1 className="text-3xl font-bold leading-[1.1] tracking-tight text-white sm:text-4xl xl:text-[46px]">
            Semua tugas &amp; jadwal,
            <br />
            dalam satu ruang.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
            Workspace FTSDUAENAM untuk memantau tugas kelas, jadwal kuliah, ujian, dan materi tanpa bolak-balik grup chat.
          </p>
        </div>
      </section>

      {/* Right Inset Auth Card (compact, vertically centered, 1+2+3 content) */}
      <section className="relative z-10 flex flex-col justify-between rounded-[24px] border border-white/80 bg-[#F8FAFC] p-6 text-[#0A0B0E] shadow-[0_24px_60px_rgba(0,0,0,0.42)] dark:border-white/10 dark:bg-[#111318] dark:text-slate-100 sm:p-7 lg:self-center">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={mounted && theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
            title={mounted && theme === "dark" ? "Mode Terang" : "Mode Gelap"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:bg-[#161920] dark:text-slate-300 dark:hover:bg-[#1B1F27] dark:hover:text-white"
          >
            {mounted && theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            ref={compareTriggerRef}
            type="button"
            onClick={() => setShowComparison(true)}
            className="rounded-lg px-2 py-1 text-xs font-medium text-[#1D4ED8] transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-white/5"
          >
            Lihat detail perbandingan
          </button>
        </div>

        <div className="py-3">
          <div className="flex flex-col items-center text-center">
            <TaskPanelLogo className="h-12 w-12 rounded-2xl shadow-lg" />
            <h2 className="mt-4 text-2xl font-bold tracking-tight">Masuk ke TaskPanel</h2>
            <p className="mt-1 text-xs text-[#525C6B] dark:text-slate-400">Lanjut ke kelas, jadwal, dan daftar tugasmu.</p>
          </div>

          {/* Error: Inactivity Expired */}
          {isExpired && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-3 text-left dark:border-amber-900/60 dark:bg-amber-950/50">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Sesi Berakhir</p>
                <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
                  Kamu keluar otomatis karena tidak ada aktivitas selama 24 jam. Silakan masuk kembali.
                </p>
              </div>
            </div>
          )}

          {/* Error: Invalid Domain for Google Login */}
          {authError === "invalid_domain" && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-left dark:border-rose-900/60 dark:bg-rose-950/50">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="text-xs font-bold text-rose-800 dark:text-rose-300">Domain Email Ditolak</p>
                <p className="text-[11px] leading-relaxed text-rose-700 dark:text-rose-400">
                  Login Google hanya diizinkan untuk email resmi mahasiswa (berakhiran <strong>@student.uns.ac.id</strong>).
                </p>
              </div>
            </div>
          )}

          {/* Error: Not In Guild for Discord Login */}
          {authError === "not_in_guild" && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-left dark:border-rose-900/60 dark:bg-rose-950/50">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="text-xs font-bold text-rose-800 dark:text-rose-300">Belum Terdaftar di Server</p>
                <p className="text-[11px] leading-relaxed text-rose-700 dark:text-rose-400">
                  Akun Discord ini belum bergabung di server Discord FTSDUAENAM. Silakan join server terlebih dahulu, atau gunakan opsi <strong>Masuk dengan Akun UNS</strong> di bawah.
                </p>
              </div>
            </div>
          )}

          {/* Error: OAuth Callback State Mismatch */}
          {authError === "OAuthCallback" && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-3 text-left dark:border-amber-900/60 dark:bg-amber-950/50">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Sesi Login Mismatch</p>
                <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
                  Terjadi ketidaksesuaian sesi verifikasi OAuth (biasanya terjadi jika membuka via IP lokal atau browser berbeda). Silakan muat ulang dan coba kembali.
                </p>
              </div>
            </div>
          )}

          {/* Error: Callback error */}
          {authError === "Callback" && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-left dark:border-rose-900/60 dark:bg-rose-950/50">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="text-xs font-bold text-rose-800 dark:text-rose-300">Gagal Verifikasi Server</p>
                <p className="text-[11px] leading-relaxed text-rose-700 dark:text-rose-400">
                  Akun Discord kamu tidak ditemukan di server FTSDUAENAM atau bot tidak dapat memverifikasi statusmu. Silakan gunakan opsi <strong>Masuk dengan Akun UNS</strong> jika kamu mahasiswa.
                </p>
              </div>
            </div>
          )}

          {/* Error: Generic OAuth or Access Denied */}
          {authError && !["invalid_domain", "not_in_guild", "OAuthCallback", "Callback"].includes(authError) && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50/90 p-3 text-left dark:border-red-900/60 dark:bg-red-950/50">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <div>
                <p className="text-xs font-bold text-red-800 dark:text-red-300">Gagal Masuk</p>
                <p className="text-[11px] leading-relaxed text-red-700 dark:text-red-400">
                  Terjadi kendala saat proses autentikasi. Pastikan akun kamu sudah terdaftar atau tergabung di server.
                </p>
                <p className="mt-1 font-mono text-[10px] text-red-700/80 dark:text-red-400/80">Kode error: {authError}</p>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-7 space-y-3">
            <button
              type="button"
              onClick={() => handleLogin("discord")}
              disabled={loadingProvider !== null}
              className="flex h-12 w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-[#0A0B0E] px-4 text-sm font-semibold text-white shadow-md transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-[#0A0B0E] dark:hover:bg-slate-100"
            >
              {loadingProvider === "discord" ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
              ) : (
                <DiscordIcon />
              )}
              <span>{loadingProvider === "discord" ? "Menghubungkan..." : "Masuk dengan Discord"}</span>
            </button>

            <div className="relative flex items-center justify-center py-1">
              <div className="w-full border-t border-slate-200 dark:border-white/10" />
              <span className="absolute bg-[#F8FAFC] px-3 text-xs font-medium text-[#525C6B] dark:bg-[#111318] dark:text-slate-400">
                atau
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleLogin("google")}
              disabled={loadingProvider !== null}
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-[#0A0B0E] shadow-sm transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60 dark:border-white/10 dark:bg-[#181B22] dark:text-slate-100 dark:hover:bg-[#1F242E]"
            >
              {loadingProvider === "google" ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-400 border-t-slate-800 dark:border-t-white" />
              ) : (
                <GoogleIcon />
              )}
              <div className="flex flex-col text-left leading-tight">
                <span>{loadingProvider === "google" ? "Memproses..." : "Masuk dengan Akun UNS"}</span>
                <span className="text-[11px] font-normal text-[#525C6B] dark:text-slate-400">@student.uns.ac.id</span>
              </div>
            </button>
          </div>

          <p className="mt-4 text-center text-xs leading-relaxed text-[#525C6B] dark:text-slate-400">
            Pengurus via Discord · Mahasiswa via email UNS.
          </p>

          {/* 1. Feature highlights */}
          <div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-700 dark:border-white/[0.08] dark:text-slate-300">
            <div className="flex items-center gap-2.5">
              <Kanban className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-blue-400" />
              <span>Kanban tugas kelas &amp; catatan pribadi</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-blue-400" />
              <span>Jadwal kuliah, UTS/UAS &amp; kalender</span>
            </div>
            <div className="flex items-center gap-2.5">
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-blue-400" />
              <span>Vault materi &amp; pengingat tenggat</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Bell className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-blue-400" />
              <span>Notifikasi browser &amp; server Discord</span>
            </div>
          </div>

          {/* 2. Mini comparison */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 text-[11px]">
            <div className="rounded-xl border border-blue-200/70 bg-blue-50/50 p-2.5 dark:border-[#2563EB]/25 dark:bg-[#2563EB]/10">
              <p className="font-bold text-[#0A0B0E] dark:text-slate-100">Discord</p>
              <p className="mt-1 leading-snug text-[#525C6B] dark:text-slate-300">Sync role pengurus, buat tugas kelas &amp; kelola vault.</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/[0.08] dark:bg-[#161920]">
              <p className="font-bold text-[#0A0B0E] dark:text-slate-100">Google UNS</p>
              <p className="mt-1 leading-snug text-[#525C6B] dark:text-slate-300">Lihat jadwal &amp; tugas kelas, plus catatan pribadi.</p>
            </div>
          </div>

          {/* 3. Program studi coverage */}
          <p className="mt-4 text-center text-[11px] font-medium text-[#525C6B] dark:text-slate-400">
            Informatika · Sains Data · PSDKU Kebumen
          </p>
        </div>

        <footer className="border-t border-slate-200 pt-4 text-center text-[11px] leading-relaxed text-[#525C6B] dark:border-white/10 dark:text-slate-400">
          <p>
            Dengan masuk, Anda menyetujui{" "}
            <Link href="/terms" className="font-medium text-[#1D4ED8] underline underline-offset-2 transition hover:opacity-80 dark:text-blue-400">
              Syarat &amp; Ketentuan
            </Link>{" "}
            serta{" "}
            <Link href="/privacy" className="font-medium text-[#1D4ED8] underline underline-offset-2 transition hover:opacity-80 dark:text-blue-400">
              Kebijakan Privasi
            </Link>
            .
          </p>
        </footer>
      </section>

      {/* Native Accessible Comparison Dialog */}
      <dialog
        ref={dialogRef}
        aria-labelledby="comparison-title"
        onCancel={(e) => {
          e.preventDefault();
          setShowComparison(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setShowComparison(false);
        }}
        className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-0 text-[#0A0B0E] shadow-2xl backdrop:bg-black/65 backdrop:backdrop-blur-sm dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="comparison-title" className="text-lg font-bold">
                Bedanya Discord &amp; Google UNS?
              </h2>
              <p className="mt-0.5 text-xs text-[#525C6B] dark:text-slate-400">
                Sesuaikan dengan status kamu di angkatan 2026.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowComparison(false)}
              className="rounded-lg p-1.5 text-[#525C6B] transition hover:bg-slate-100 hover:text-[#0A0B0E] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              aria-label="Tutup perbandingan"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {/* Option 1: Discord */}
            <div className="rounded-2xl border border-blue-200/80 bg-blue-50/60 p-4 dark:border-blue-500/25 dark:bg-blue-500/10">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0A0B0E] text-white dark:bg-white dark:text-[#0A0B0E]">
                  <DiscordIcon />
                </div>
                <div>
                  <h3 className="text-xs font-bold">Discord</h3>
                  <span className="rounded bg-[#2563EB]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8] dark:text-blue-300">
                    Akses Pengurus
                  </span>
                </div>
              </div>

              <div className="mt-3 space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Role sinkron otomatis (PJ Kelas, PJ Matkul, Admin).</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Bisa membuat tugas kelas baru (jika PJ/Admin).</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Notifikasi tugas via Discord Bot &amp; Webhook.</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Kelola materi kuliah di vault.</span>
                </div>
              </div>

              <p className="mt-4 border-t border-blue-200/70 pt-3 text-[10px] text-[#525C6B] dark:border-blue-500/20 dark:text-slate-400">
                Syarat: Terdaftar di server Discord FTSDUAENAM.
              </p>
            </div>

            {/* Option 2: Google Student */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#181B22]">
                  <GoogleIcon />
                </div>
                <div>
                  <h3 className="text-xs font-bold">Akun Google UNS</h3>
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                    Akses Mahasiswa
                  </span>
                </div>
              </div>

              <div className="mt-3 space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Lihat jadwal kuliah lengkap &amp; tugas kelas.</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Buat &amp; kelola tugas personal (catatan pribadi).</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Pilih prodi dan kelas secara mandiri di dashboard.</span>
                </div>
                <div className="flex items-start gap-1.5 text-[#525C6B] dark:text-slate-400">
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>Tidak bisa membuat tugas kelas / role pengurus.</span>
                </div>
              </div>

              <p className="mt-4 border-t border-slate-200 pt-3 text-[10px] text-[#525C6B] dark:border-white/10 dark:text-slate-400">
                Syarat: Email resmi <strong>@student.uns.ac.id</strong>.
              </p>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setShowComparison(false)}
              className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1E40AF] active:scale-95 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
            >
              Mengerti
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#0A0B0E]">
      <Suspense fallback={<div className="min-h-[100dvh] w-full animate-pulse bg-[#0A0B0E]" />}>
        <LoginContent />
      </Suspense>
    </main>
  );
}

function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M20.3 4.7A19.7 19.7 0 0 0 15.6 3c-.2.4-.5.9-.7 1.3a18 18 0 0 0-5.8 0A9 9 0 0 0 8.4 3a19.6 19.6 0 0 0-4.7 1.7C1 9.4.3 14 .6 18.5a20 20 0 0 0 5.9 2.9c.5-.6.9-1.3 1.3-2a13 13 0 0 1-2-1c.2-.1.3-.3.5-.4 3.8 1.7 7.9 1.7 11.6 0l.5.4c-.6.4-1.3.7-2 1 .4.7.8 1.4 1.3 2a20 20 0 0 0 5.9-2.9c.4-5.2-.8-9.7-3.3-13.8ZM8.5 15.8c-1.1 0-2-1.1-2-2.3 0-1.3.9-2.3 2-2.3s2 1 2 2.3c0 1.2-.9 2.3-2 2.3Zm7 0c-1.1 0-2-1.1-2-2.3 0-1.3.9-2.3 2-2.3s2 1 2 2.3c0 1.2-.9 2.3-2 2.3Z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.97 0 12s.45 3.82 1.25 5.42l4.03-3.15Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z" />
    </svg>
  );
}
