"use client";

import { useEffect, useState } from "react";

import { useGuild } from "@/components/providers/GuildProvider";
import { useGuilds } from "@/hooks/useGuilds";
import { useRole } from "@/hooks/useRole";
import { useCourses } from "@/hooks/useCourses";
import { useBrowserNotifications } from "@/hooks/useBrowserNotifications";

import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { MobileNav } from "@/components/layout/MobileNav";

const SIDEBAR_COLLAPSE_KEY = "taskpanel_sidebar_collapsed";

interface DashboardFrameProps {
  children: React.ReactNode;
  onNewTask?: () => void;
}

export function DashboardFrame({ children, onNewTask }: DashboardFrameProps) {
  const { guilds, isLoading: guildsLoading } = useGuilds();
  const { selectedGuild, setSelectedGuild } = useGuild();
  const { user } = useRole();
  const { courses, isLoading: coursesLoading } = useCourses();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  const defaultFallbackGuild = "1547427568599302287";
  const effectiveGuild = selectedGuild ?? guilds[0]?.id ?? defaultFallbackGuild;

  useBrowserNotifications(Boolean(user), effectiveGuild);

  useEffect(() => {
    try {
      if (localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "true") {
        setDesktopCollapsed(true);
      }
    } catch {}
  }, []);

  function handleToggleDesktopCollapse() {
    setDesktopCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      } catch {}
      return next;
    });
  }

  useEffect(() => {
    if (guilds.length > 0) {
      const isValid = selectedGuild && guilds.some((g) => g.id === selectedGuild);
      if (!isValid) {
        setSelectedGuild(guilds[0].id);
      }
    }
  }, [guilds, selectedGuild, setSelectedGuild]);

  if (guildsLoading || coursesLoading) {
    return (
      <div className="flex h-[100dvh] w-full max-w-full overflow-hidden bg-liquid-bg dark:bg-[#0A0B0E]">
        {/* Skeleton Sidebar (Desktop) */}
        <aside className="hidden h-full w-72 shrink-0 flex-col border-r border-liquid-border bg-white p-6 dark:border-white/[0.08] dark:bg-[#111318] md:flex">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-1.5">
              <div className="h-4 w-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-16 animate-pulse rounded-md bg-slate-100 dark:bg-slate-700" />
            </div>
          </div>
          <div className="mt-8 space-y-2">
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          </div>
        </aside>

        {/* Skeleton Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-liquid-border bg-white px-4 dark:border-white/[0.08] dark:bg-[#111318] sm:h-16 md:px-6">
            <div className="h-4 w-32 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
            <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          </header>
          <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3.5 pb-20 sm:p-5 md:p-6 md:pb-6">
            <div className="mx-auto w-full max-w-[1500px] min-w-0 space-y-5">
              <div className="h-8 w-48 max-w-full animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <div className="h-24 animate-pulse rounded-2xl bg-white shadow-sm dark:bg-[#111318]" />
                <div className="h-24 animate-pulse rounded-2xl bg-white shadow-sm dark:bg-[#111318]" />
                <div className="h-24 animate-pulse rounded-2xl bg-white shadow-sm dark:bg-[#111318]" />
                <div className="h-24 animate-pulse rounded-2xl bg-white shadow-sm dark:bg-[#111318]" />
              </div>
              <div className="h-80 animate-pulse rounded-2xl bg-white shadow-sm dark:bg-[#111318]" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full max-w-full overflow-hidden bg-liquid-bg dark:bg-[#0A0B0E]">
      <Sidebar
        courses={courses}
        user={user}
        guildId={effectiveGuild}
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        desktopCollapsed={desktopCollapsed}
        onToggleDesktopCollapse={handleToggleDesktopCollapse}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopNav
          onToggleMobileMenu={() => setMobileMenuOpen(true)}
          onNewTask={onNewTask}
          desktopCollapsed={desktopCollapsed}
          onToggleDesktopCollapse={handleToggleDesktopCollapse}
        />

        <main className="min-h-0 w-full max-w-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3.5 pb-20 sm:p-5 md:p-6 md:pb-6">
          <div className="mx-auto w-full max-w-[1500px] min-w-0 space-y-4 sm:space-y-5">
            {children}
          </div>
        </main>
      </div>

      <MobileNav />
    </div>
  );
}

export default DashboardFrame;
