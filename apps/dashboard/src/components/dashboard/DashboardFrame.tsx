"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { mutate as globalMutate } from "swr";

import { useGuild } from "@/components/providers/GuildProvider";
import { useGuilds } from "@/hooks/useGuilds";
import { useRole } from "@/hooks/useRole";
import { useCourses } from "@/hooks/useCourses";
import { useBrowserNotifications } from "@/hooks/useBrowserNotifications";
import { useToast } from "@/components/providers/ToastProvider";
import type { TaskInitialPreset } from "@/components/kanban/NewTaskModal";

import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { MobileNav } from "@/components/layout/MobileNav";

const NewTaskModal = dynamic(
  () => import("@/components/kanban/NewTaskModal").then((m) => m.NewTaskModal),
  { ssr: false }
);

const SIDEBAR_COLLAPSE_KEY = "taskpanel_sidebar_collapsed";

interface DashboardFrameProps {
  children: React.ReactNode;
  onNewTask?: () => void;
  defaultTaskPreset?: TaskInitialPreset | null;
}

export function DashboardFrame({ children, onNewTask, defaultTaskPreset = null }: DashboardFrameProps) {
  const { guilds, isLoading: guildsLoading } = useGuilds();
  const { selectedGuild, setSelectedGuild } = useGuild();
  const { user, roles } = useRole();
  const { courses, isLoading: coursesLoading } = useCourses();
  const { showToast } = useToast();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [internalCreateOpen, setInternalCreateOpen] = useState(false);

  const defaultFallbackGuild = "1547427568599302287";
  const effectiveGuild = selectedGuild ?? guilds[0]?.id ?? defaultFallbackGuild;

  const triggerNewTask = useCallback(() => {
    if (onNewTask) {
      onNewTask();
    } else {
      setInternalCreateOpen(true);
    }
  }, [onNewTask]);

  useBrowserNotifications(Boolean(user), effectiveGuild);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.key.toLowerCase() !== "n") return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;
      event.preventDefault();
      triggerNewTask();
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [triggerNewTask]);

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
            <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#161920]" />
            <div className="space-y-1.5">
              <div className="h-4 w-24 animate-pulse rounded-md bg-slate-200 dark:bg-[#161920]" />
              <div className="h-3 w-16 animate-pulse rounded-md bg-slate-100 dark:bg-slate-700" />
            </div>
          </div>
          <div className="mt-8 space-y-2">
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-[#161920]" />
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-[#161920]" />
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-[#161920]" />
            <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-[#161920]" />
          </div>
        </aside>

        {/* Skeleton Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-liquid-border bg-white px-4 dark:border-white/[0.08] dark:bg-[#111318] sm:h-16 md:px-6">
            <div className="h-4 w-32 animate-pulse rounded-md bg-slate-200 dark:bg-[#161920]" />
            <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200 dark:bg-[#161920]" />
          </header>
          <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3.5 pb-20 sm:p-5 md:p-6 md:pb-6">
            <div className="mx-auto w-full max-w-[1500px] min-w-0 space-y-5">
              <div className="h-8 w-48 max-w-full animate-pulse rounded-xl bg-slate-200 dark:bg-[#161920]" />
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
          onNewTask={triggerNewTask}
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

      {!onNewTask && internalCreateOpen && (
        <NewTaskModal
          open={internalCreateOpen}
          guildId={effectiveGuild}
          courses={courses}
          roles={roles.map((r) => String(r))}
          user={user}
          userId={user?.id}
          initialPreset={defaultTaskPreset}
          onClose={() => setInternalCreateOpen(false)}
          onCreated={() => {
            void globalMutate((key) => typeof key === "string" && key.startsWith("/api/tasks"));
            showToast({ variant: "success", title: "Tugas baru berhasil dibuat" });
          }}
        />
      )}
    </div>
  );
}

export default DashboardFrame;
