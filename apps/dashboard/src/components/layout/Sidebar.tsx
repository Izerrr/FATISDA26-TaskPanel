"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardList,
  FolderGit2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings2,
  Sparkles,
  Sun,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { signOutAndCleanup } from "@/lib/client-session-cleanup";

import type { Course, User } from "@/types";

import { SidebarInstallButton } from "@/components/pwa/InstallPrompt";
import { useSessionManager } from "@/components/providers/SessionManager";
import { useTheme } from "@/components/providers/ThemeProvider";
import { TaskPanelLogo } from "@/components/ui/TaskPanelLogo";
import { useAgamaPreference } from "@/hooks/useAgamaPreference";
import { useExamMode } from "@/hooks/useExamMode";
import { matchesAgamaFilter } from "@/lib/schedule/constants";
import { formatCourseCode } from "@/lib/course-code";

const FeedbackModal = dynamic(
  () => import("@/components/dashboard/FeedbackModal").then((m) => m.FeedbackModal),
  { ssr: false }
);

interface SidebarProps {
  courses: Course[];
  user: User | null;
  guildId: string | null;
  mobileOpen?: boolean;
  onClose?: () => void;
  desktopCollapsed?: boolean;
  onToggleDesktopCollapse?: () => void;
}

const navItems = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/tasks", label: "Tugas", icon: ClipboardList },
  { href: "/dashboard/schedule", label: "Jadwal Kuliah", icon: CalendarDays },
  { href: "/dashboard/schedule/exam", label: "Jadwal UTS / UAS", icon: GraduationCap },
  { href: "/dashboard/courses", label: "Mata Kuliah & Vault", icon: BookOpen },
  { href: "/dashboard/class", label: "Ruang Kelas", icon: Users },
  { href: "/dashboard/profile", label: "Profil Saya", icon: UserRound },
] as const;

function getProdiLabel(prodi: User["prodi"]) {
  switch (prodi) {
    case "INFORMATIKA":
      return "Informatika";
    case "SAINS_DATA":
      return "Sains Data";
    case "INFORMATIKA_PSDKU_KEBUMEN":
      return "Informatika PSDKU Kebumen";
    default:
      return null;
  }
}

function getRoleLabels(user: User | null) {
  if (!user) return ["Mahasiswa"];
  const roles = user.roles ?? [];
  const labels: string[] = [];
  if (roles.includes("OWNER")) labels.push("Owner");
  if (roles.includes("ADMIN")) labels.push("Administrator");
  if (roles.includes("KETUA_ANGKATAN")) labels.push("Ketua Angkatan");
  if (roles.includes("PJ_KELAS")) labels.push("PJ Kelas");
  if (roles.includes("PJ_MATKUL")) labels.push("PJ Mata Kuliah");
  if (labels.length === 0) labels.push("Mahasiswa");
  return labels;
}

export function Sidebar({
  courses,
  user,
  guildId,
  mobileOpen = false,
  onClose,
  desktopCollapsed = false,
  onToggleDesktopCollapse,
}: SidebarProps) {
  const [prefAgama] = useAgamaPreference();
  const { theme, toggleTheme } = useTheme();

  const visibleCourses = useMemo(() => {
    if (prefAgama === "all" || prefAgama === "semua") return courses;
    return courses.filter((c) => matchesAgamaFilter(c.name, prefAgama));
  }, [courses, prefAgama]);

  const pathname = usePathname();
  const { triggerSync } = useSessionManager();

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const prodiLabel = getProdiLabel(user?.prodi ?? null);
  const profileLabel = [prodiLabel, user?.kelas ? `Kelas ${user.kelas}` : null].filter(Boolean).join(" · ");
  const roleLabels = getRoleLabels(user);

  const canManageVault = (user?.roles || []).some((r) => ["ADMIN", "OWNER", "PJ_KELAS", "PJ_MATKUL", "KETUA_ANGKATAN"].includes(r as string));
  const canAccessAnalytics = (user?.roles || []).some((r) => ["ADMIN", "OWNER", "KETUA_ANGKATAN"].includes(r as string));
  const canAccessSettings = (user?.roles || []).some((r) => ["ADMIN", "OWNER"].includes(r as string));
  const { examMode } = useExamMode();

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, onClose]);

  const [updatingKelas, setUpdatingKelas] = useState(false);

  async function handleSelectKelas(newKelas: string) {
    try {
      setUpdatingKelas(true);
      void triggerSync("Menyimpan kelas...");
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kelas: newKelas }),
      });
      if (res.ok) {
        await triggerSync("Menyegarkan data kelas...", true);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setUpdatingKelas(false);
    }
  }

  async function handleSync() {
    if (syncing) return;
    try {
      setSyncing(true);
      setSyncMessage("");
      void triggerSync("Menyelaraskan dengan Discord...");

      const meResponse = await fetch("/api/me/sync", { method: "POST" });
      const meData = await meResponse.json();
      if (!meResponse.ok) {
        throw new Error(meData.error ?? "Sinkronisasi gagal.");
      }

      if (guildId && canAccessSettings) {
        await fetch(`/api/guilds/${guildId}/sync`, { method: "POST" }).catch(() => null);
      }

      const prodiName = meData.user?.prodi ? meData.user.prodi.replace(/_/g, " ") : null;
      setSyncMessage(
        prodiName
          ? `Profil tersinkron: ${prodiName}${meData.user.kelas ? ` Kelas ${meData.user.kelas}` : ""}`
          : "Profil diperbarui dari Discord.",
      );

      await triggerSync("Menyegarkan data profil...", true);
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : "Sinkronisasi gagal.");
    } finally {
      setSyncing(false);
    }
  }

  function renderSidebarBody(isCollapsedRail: boolean) {
    return (
      <div className="flex h-full w-full flex-col overflow-y-auto overflow-x-hidden bg-transparent">
        {/* Brand Header */}
        <div
          className={`flex items-center border-b border-liquid-border dark:border-white/[0.08] transition-all duration-200 ${
            isCollapsedRail ? "justify-center px-3 py-4" : "justify-between px-5 py-4"
          }`}
        >
          <Link href="/dashboard" onClick={onClose} className="flex items-center gap-3 min-w-0">
            <TaskPanelLogo className="h-9 w-9 shrink-0 drop-shadow-sm" />
            {!isCollapsedRail && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-liquid-text dark:text-slate-100">TaskPanel</p>
                <p className="truncate text-[10px] font-semibold tracking-wider text-liquid-text-secondary dark:text-slate-400">
                  FTSDUAENAM
                </p>
              </div>
            )}
          </Link>

          {!isCollapsedRail && onToggleDesktopCollapse && (
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              className="hidden md:flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1B1F27] dark:hover:text-slate-200"
              aria-label="Kecilkan sidebar"
              title="Kecilkan sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-liquid-text-secondary hover:bg-slate-100 hover:text-liquid-text dark:text-slate-400 dark:hover:bg-[#1B1F27] dark:hover:text-slate-100 md:hidden"
              aria-label="Tutup menu navigasi"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Expand button inside collapsed rail */}
        {isCollapsedRail && onToggleDesktopCollapse && (
          <div className="hidden md:flex justify-center px-2 pt-3">
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/80 text-slate-500 transition hover:bg-blue-50 hover:text-liquid-accent dark:border-white/[0.08] dark:bg-[#161920]/60 dark:text-slate-400 dark:hover:bg-blue-950/50 dark:hover:text-blue-400"
              aria-label="Perluas sidebar"
              title="Perluas sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Profile Summary Card (expanded only) */}
        {!isCollapsedRail && (
          <div className="px-4 pt-4">
            <div className="relative overflow-hidden rounded-2xl border border-blue-200/80 bg-blue-50/60 p-3.5 shadow-sm dark:border-white/[0.08] dark:bg-[#161920]">
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-blue-100/50 via-transparent to-indigo-100/30 opacity-100 dark:opacity-0" />

              <div className="relative z-10">
                <div className="flex items-center gap-3">
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name || user.username}
                      className="h-10 w-10 shrink-0 rounded-xl object-cover ring-2 ring-blue-500/25 dark:ring-blue-400/30"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-liquid-accent text-sm font-bold text-white shadow-sm">
                      {(user?.name ?? user?.username ?? "U").charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-liquid-accent dark:text-blue-400">Welcome back,</p>
                    <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                      {user?.name || user?.username || "Mahasiswa"}
                    </p>
                    {user?.username && (
                      <p className="truncate text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        @{user.username.replace(/^@+/, "")}
                      </p>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  {profileLabel || "Profil belum tersinkron"}
                </p>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {roleLabels.map((role) => (
                    <span
                      key={role}
                      className="rounded-full border border-blue-200/80 bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-liquid-accent shadow-sm dark:border-[#2563EB]/25 dark:bg-[#2563EB]/10 dark:text-blue-300"
                    >
                      {role}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing}
                  className="mt-3 flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-blue-200/90 bg-white py-2 text-xs font-bold text-liquid-accent shadow-sm transition hover:bg-blue-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-[#111318] dark:text-blue-300 dark:hover:bg-[#1B1F27]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                  <span>{syncing ? "Menyelaraskan..." : "Sync Discord"}</span>
                </button>

                {syncMessage && (
                  <p className="mt-1.5 px-1 text-[10px] leading-4 text-liquid-text-secondary dark:text-slate-400">
                    {syncMessage}
                  </p>
                )}

                {!user?.kelas && (
                  <div className="mt-3 rounded-xl border border-blue-200/80 bg-white/80 p-2.5 dark:border-[#2563EB]/25 dark:bg-[#111318]/60">
                    <p className="text-[11px] font-semibold text-blue-900 dark:text-blue-300">Pilih Kelas Kamu:</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(["A", "B", "C", "D", "E"] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          disabled={updatingKelas}
                          onClick={() => handleSelectKelas(k)}
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[10px] font-bold text-liquid-accent shadow-sm transition hover:bg-liquid-accent hover:text-white active:scale-95 disabled:opacity-50 dark:border-[#2563EB]/30 dark:bg-[#161920] dark:text-blue-200 dark:hover:bg-blue-600"
                        >
                          Kls {k}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className={isCollapsedRail ? "px-2.5 pt-3" : "px-4 pt-4"}>
          {!isCollapsedRail && <p className="label px-2">Menu</p>}

          <div className="mt-2 space-y-1">
            {navItems
              .filter((item) => (item.href === "/dashboard/schedule/exam" ? Boolean(examMode?.enabled) : true))
              .map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : item.href === "/dashboard/schedule"
                      ? pathname === "/dashboard/schedule" || pathname.startsWith("/dashboard/schedule/grand")
                      : pathname.startsWith(item.href);

                const isExamLink = item.href === "/dashboard/schedule/exam";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    title={item.label}
                    className={`flex min-h-[42px] items-center rounded-xl text-sm font-medium transition-all duration-150 ${
                      isCollapsedRail ? "justify-center px-2 py-2" : "justify-between gap-3 px-3 py-2.5"
                    } ${
                      isActive
                        ? "bg-liquid-accent/10 text-liquid-accent font-semibold dark:bg-blue-500/15 dark:text-blue-400"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1B1F27]/70 dark:hover:text-slate-100"
                    }`}
                  >
                    <span className={`flex items-center min-w-0 ${isCollapsedRail ? "justify-center" : "gap-3"}`}>
                      <Icon className="h-4 w-4 shrink-0" />
                      {!isCollapsedRail && <span className="truncate">{item.label}</span>}
                    </span>
                    {!isCollapsedRail && isExamLink && examMode.enabled && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/20 dark:text-amber-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                        {examMode.activeType}
                      </span>
                    )}
                  </Link>
                );
              })}
          </div>

          {(canManageVault || canAccessAnalytics || canAccessSettings) && (
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.08] space-y-1">
              {!isCollapsedRail && (
                <div className="flex items-center justify-between px-2 mb-1">
                  <p className="label">Pengelola</p>
                  <span className="rounded bg-blue-500/10 px-1.5 py-0.5 text-[9px] font-bold text-liquid-accent dark:bg-blue-500/20 dark:text-blue-400">
                    ADMIN
                  </span>
                </div>
              )}
              {canManageVault && (
                <Link
                  href="/dashboard/vault-cms"
                  onClick={onClose}
                  title="Kelola Course Vault"
                  className={`flex min-h-[42px] items-center rounded-xl text-sm font-medium transition-all duration-150 ${
                    isCollapsedRail ? "justify-center px-2 py-2" : "gap-3 px-3 py-2.5"
                  } ${
                    pathname.startsWith("/dashboard/vault-cms")
                      ? "bg-liquid-accent/10 text-liquid-accent font-semibold dark:bg-blue-500/15 dark:text-blue-400"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1B1F27]/70 dark:hover:text-slate-100"
                  }`}
                >
                  <FolderGit2 className="h-4 w-4 shrink-0 text-liquid-accent dark:text-blue-400" />
                  {!isCollapsedRail && <span>Kelola Course Vault</span>}
                </Link>
              )}
              {canAccessAnalytics && (
                <Link
                  href="/dashboard/analytics"
                  onClick={onClose}
                  title="Analytics & Statistik"
                  className={`flex min-h-[42px] items-center rounded-xl text-sm font-medium transition-all duration-150 ${
                    isCollapsedRail ? "justify-center px-2 py-2" : "gap-3 px-3 py-2.5"
                  } ${
                    pathname.startsWith("/dashboard/analytics")
                      ? "bg-liquid-accent/10 text-liquid-accent font-semibold dark:bg-blue-500/15 dark:text-blue-400"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1B1F27]/70 dark:hover:text-slate-100"
                  }`}
                >
                  <BarChart3 className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  {!isCollapsedRail && <span>Analytics &amp; Statistik</span>}
                </Link>
              )}
              {canAccessSettings && (
                <Link
                  href="/dashboard/admin/settings"
                  onClick={onClose}
                  title="Pengaturan Sistem"
                  className={`flex min-h-[42px] items-center rounded-xl text-sm font-medium transition-all duration-150 ${
                    isCollapsedRail ? "justify-center px-2 py-2" : "gap-3 px-3 py-2.5"
                  } ${
                    pathname.startsWith("/dashboard/admin/settings")
                      ? "bg-liquid-accent/10 text-liquid-accent font-semibold dark:bg-blue-500/15 dark:text-blue-400"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1B1F27]/70 dark:hover:text-slate-100"
                  }`}
                >
                  <Settings2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  {!isCollapsedRail && <span>Pengaturan Sistem</span>}
                </Link>
              )}
            </div>
          )}
        </nav>

        {/* Courses (expanded only) */}
        {!isCollapsedRail && (
          <div className="px-4 py-4">
            <div className="flex items-center justify-between px-2">
              <p className="label">Mata Kuliah</p>
              <span className="text-[10px] font-semibold text-liquid-text-secondary dark:text-slate-400">
                {visibleCourses.length}
              </span>
            </div>

            <div className="mt-2 space-y-1">
              {visibleCourses.length === 0 ? (
                <p className="px-3 text-xs italic text-liquid-text-secondary dark:text-slate-400">
                  Belum ada data mata kuliah.
                </p>
              ) : (
                visibleCourses.map((course) => (
                  <Link
                    key={course.id}
                    href={`/dashboard/courses/${encodeURIComponent(course.id)}`}
                    onClick={onClose}
                    className="group flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 hover:text-liquid-accent dark:text-slate-400 dark:hover:bg-[#1B1F27]/70 dark:hover:text-blue-400"
                  >
                    <BookOpen className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-liquid-accent dark:text-slate-500 dark:group-hover:text-blue-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-liquid-text transition-colors group-hover:text-liquid-accent dark:text-slate-200 dark:group-hover:text-blue-400">
                        {course.name}
                      </p>
                      <p className="text-[11px] text-liquid-text-secondary dark:text-slate-400">
                        {formatCourseCode(course.code, course.name)}
                      </p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        )}

        {/* Bottom Actions */}
        <div className={`mt-auto border-t border-liquid-border dark:border-white/[0.08] ${isCollapsedRail ? "p-2.5 space-y-2" : "p-4"}`}>
          {isCollapsedRail ? (
            <>
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                title="Lapor Bug & Masukan Beta"
                aria-label="Lapor Bug & Masukan Beta"
                className="flex h-10 w-full items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50/70 text-amber-700 transition hover:bg-amber-100/80 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
              >
                <Sparkles className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => signOutAndCleanup("/login")}
                title="Keluar"
                aria-label="Keluar"
                className="flex h-10 w-full items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-white/[0.08] dark:text-slate-400 dark:hover:border-red-900/50 dark:hover:bg-red-950/30 dark:hover:text-red-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              {/* Theme toggle accessible directly on mobile drawer */}
              <button
                type="button"
                onClick={toggleTheme}
                className="mb-2 flex min-h-[40px] w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#161920]/60 dark:text-slate-200 dark:hover:bg-[#1B1F27] md:hidden"
              >
                <span className="flex items-center gap-2">
                  {theme === "dark" ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-slate-600" />
                  )}
                  <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
                </span>
                <span className="text-[10px] text-slate-400">{theme === "dark" ? "Light" : "Dark"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  setFeedbackOpen(true);
                }}
                className="mb-2.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2 text-xs font-semibold text-amber-800 shadow-sm transition hover:bg-amber-100/80 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/50"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Lapor Bug &amp; Masukan Beta</span>
              </button>

              <SidebarInstallButton />

              <div className="my-2" />

              <button
                type="button"
                onClick={() => signOutAndCleanup("/login")}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-white/[0.08] dark:text-slate-400 dark:hover:border-red-900/50 dark:hover:bg-red-950/30 dark:hover:text-red-400"
              >
                <LogOut className="h-4 w-4" />
                Keluar
              </button>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[10px] text-slate-400 dark:text-slate-500">
                <Link href="/terms" onClick={onClose} className="hover:text-slate-600 dark:hover:text-slate-300 transition underline underline-offset-2">
                  T&amp;C
                </Link>
                <span>•</span>
                <Link href="/privacy" onClick={onClose} className="hover:text-slate-600 dark:hover:text-slate-300 transition underline underline-offset-2">
                  Privasi
                </Link>
                <span>•</span>
                <Link href="/dashboard/changelog" onClick={onClose} className="font-semibold text-[#1D4ED8] hover:opacity-80 dark:text-blue-400 transition underline underline-offset-2">
                  Changelog v4.2
                </Link>
                <span>•</span>
                <a
                  href="https://ftsduaenam.web.id"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Crafted by FTSDUAENAM · 2026"
                  className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[9px] font-bold tracking-wider text-slate-400/70 transition hover:bg-[#2563EB]/10 hover:text-[#1D4ED8] dark:text-slate-600 dark:hover:text-blue-400"
                >
                  <span className="h-1.5 w-1.5 rounded-[1px] bg-[#2563EB]/70" aria-hidden="true" />
                  26
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden h-full shrink-0 border-r border-liquid-border bg-white transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:border-white/[0.08] dark:bg-[#111318] md:block ${
          desktopCollapsed ? "w-[72px]" : "w-72"
        }`}
      >
        {renderSidebarBody(desktopCollapsed)}
      </aside>

      {/* Mobile drawer with smooth GPU-accelerated slide & backdrop fade */}
      <div
        className={`fixed inset-0 z-50 flex md:hidden transition-all duration-300 ${
          mobileOpen ? "visible pointer-events-auto" : "invisible pointer-events-none"
        }`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!mobileOpen}
        aria-label="Menu navigasi"
      >
        <div
          className={`fixed inset-0 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-300 ease-out ${
            mobileOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={onClose}
          aria-hidden="true"
        />

        <div
          className={`sidebar-drawer relative z-10 h-full w-72 max-w-[85vw] bg-white shadow-2xl transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform dark:bg-[#111318] ${
            mobileOpen ? "translate-x-0 opacity-100" : "-translate-x-full opacity-95"
          }`}
        >
          {renderSidebarBody(false)}
        </div>
      </div>

      {feedbackOpen && <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />}
    </>
  );
}
