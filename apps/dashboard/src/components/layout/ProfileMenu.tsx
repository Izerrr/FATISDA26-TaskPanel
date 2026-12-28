"use client";

import { LogOut, UserRound, ChevronRight, Moon, Sun, Sparkles } from "lucide-react";
import { useSession } from "next-auth/react";
import { signOutAndCleanup } from "@/lib/client-session-cleanup";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRole } from "@/hooks/useRole";
import { useTheme } from "@/components/providers/ThemeProvider";

const FeedbackModal = dynamic(
  () => import("@/components/dashboard/FeedbackModal").then((m) => m.FeedbackModal),
  { ssr: false }
);

export function ProfileMenu() {
  const { data: session } = useSession();
  const { user, roles } = useRole();
  const { theme, toggleTheme } = useTheme();

  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const displayName = user?.name || user?.username || session?.user?.name || "Mahasiswa";
  const displayAvatar = user?.avatar || session?.user?.image || null;

  return (
    <>
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex h-9 w-9 items-center justify-center rounded-xl p-0.5 transition hover:bg-black/[0.04] dark:hover:bg-[#1B1F27] ring-2 ring-transparent hover:ring-liquid-accent/30"
          title="Menu Profil Saya"
          aria-label="Menu Profil Saya"
          aria-expanded={open}
          aria-haspopup="menu"
        >
          {displayAvatar ? (
            <img
              src={displayAvatar}
              alt={displayName}
              className="h-8 w-8 rounded-lg object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-liquid-accent text-xs font-bold text-white shadow-sm">
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}
        </button>

        {open && (
          <div className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#111318] shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* User Preview Header */}
            <Link
              href="/dashboard/profile"
              onClick={() => setOpen(false)}
              className="block p-4 border-b border-slate-100 dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-[#1B1F27]/60 transition group"
            >
              <div className="flex items-center gap-3">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={displayName}
                    className="h-10 w-10 shrink-0 rounded-xl object-cover ring-2 ring-liquid-accent/20"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-liquid-accent text-sm font-bold text-white shadow-sm">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-liquid-accent dark:group-hover:text-blue-400 transition-colors">
                    {displayName}
                  </p>
                  <p className="truncate text-[11px] font-mono text-slate-400">
                    {user?.username ? `@${user.username.replace(/^@+/, "")}` : user?.nim || user?.email || "Akun Terverifikasi"}
                  </p>
                </div>

                <ChevronRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </div>

              {roles && roles.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {roles.slice(0, 2).map((r) => (
                    <span
                      key={String(r)}
                      className="rounded-md bg-liquid-accent/10 px-1.5 py-0.5 text-[9px] font-bold text-liquid-accent dark:bg-[#2563EB]/20 dark:text-blue-300"
                    >
                      {r === "OWNER" ? "Owner" : r === "ADMIN" ? "Admin" : r === "KETUA_ANGKATAN" ? "Ketua Angkatan" : r === "PJ_KELAS" ? "PJ Kelas" : r === "PJ_MATKUL" ? "PJ Matkul" : "Mahasiswa"}
                    </span>
                  ))}
                </div>
              )}
            </Link>

            {/* Action Links */}
            <div className="p-1.5 space-y-1">
              <Link
                href="/dashboard/profile"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B1F27] transition"
              >
                <div className="flex items-center gap-2">
                  <UserRound className="h-3.5 w-3.5 text-liquid-accent dark:text-blue-400" />
                  <span>Lihat Profil Saya</span>
                </div>
                <span className="text-[10px] text-slate-400">Buka →</span>
              </Link>

              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#1B1F27] sm:hidden"
              >
                <div className="flex items-center gap-2">
                  {theme === "dark" ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-slate-600" />
                  )}
                  <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
                </div>
                <span className="text-[10px] text-slate-400">Ubah</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setFeedbackOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50/70 dark:hover:bg-amber-950/40 transition group"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span className="group-hover:text-amber-700 dark:group-hover:text-amber-300 transition-colors">Lapor Bug &amp; Masukan</span>
                </div>
                <span className="rounded bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-400">Beta</span>
              </button>

              <button
                type="button"
                onClick={() => signOutAndCleanup("/login")}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar dari Akun</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {feedbackOpen && (
        <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      )}
    </>
  );
}
