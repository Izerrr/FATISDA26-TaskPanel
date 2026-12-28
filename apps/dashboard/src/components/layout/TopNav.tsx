import { Menu, Moon, PanelLeftOpen, Plus, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { TaskPanelLogo } from "@/components/ui/TaskPanelLogo";
import { ProfileMenu } from "./ProfileMenu";
import { GlobalSearch } from "./GlobalSearch";
import { AnnouncementPopover } from "./AnnouncementPopover";
import { NextClassPill } from "./NextClassPill";

interface TopNavProps {
  onToggleMobileMenu?: () => void;
  onNewTask?: () => void;
  desktopCollapsed?: boolean;
  onToggleDesktopCollapse?: () => void;
}

export function TopNav({
  onToggleMobileMenu,
  onNewTask,
  desktopCollapsed = false,
  onToggleDesktopCollapse,
}: TopNavProps) {
  const { theme, mounted, toggleTheme } = useTheme();

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-liquid-border bg-white/95 px-3 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#111318]/95 sm:h-16 sm:px-4 md:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-liquid-text-secondary transition hover:bg-black/[0.04] hover:text-liquid-text active:scale-95 dark:text-slate-400 dark:hover:bg-[#1B1F27] dark:hover:text-slate-100 md:hidden"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}

        {desktopCollapsed && onToggleDesktopCollapse && (
          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-600 transition hover:bg-blue-50 hover:text-liquid-accent dark:border-white/[0.08] dark:bg-[#161920]/70 dark:text-slate-300 dark:hover:bg-blue-950/50 dark:hover:text-blue-400 md:flex"
            aria-label="Buka sidebar"
            title="Buka sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}

        <div className="hidden md:block shrink-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-liquid-text-secondary dark:text-slate-400">
            FTSDUAENAM
          </p>
          <h1 className="text-sm font-bold text-liquid-text dark:text-slate-100">Task &amp; Schedule Workspace</h1>
        </div>

        <div className="flex min-w-0 items-center gap-2 md:hidden">
          <TaskPanelLogo className="h-7 w-7 shrink-0" />
          <span className="truncate text-sm font-bold tracking-tight text-liquid-text dark:text-slate-100">
            TaskPanel
          </span>
        </div>

        <div className="hidden min-w-0 flex-1 lg:flex">
          <NextClassPill />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <GlobalSearch />

        {onNewTask && (
          <button
            type="button"
            onClick={onNewTask}
            className="flex h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-liquid-accent px-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-liquid-accent-hover active:scale-95 sm:px-3"
            title="Tambah Tugas Baru (Alt+N)"
            aria-label="Tambah Tugas Baru"
          >
            <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Tugas Baru</span>
          </button>
        )}

        {/* Desktop / Tablet Theme Toggle (on mobile also available in ProfileMenu & Sidebar) */}
        <button
          type="button"
          data-theme-anim
          onClick={toggleTheme}
          className="relative hidden h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/[0.03] text-liquid-text-secondary transition-all duration-300 hover:bg-black/[0.06] hover:text-liquid-text active:scale-90 dark:bg-[#161920]/70 dark:text-slate-400 dark:hover:bg-[#1B1F27] dark:hover:text-amber-300 sm:flex"
          aria-label={theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
          title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
        >
          <div className="relative h-4 w-4">
            <Sun
              className={`absolute inset-0 h-4 w-4 text-amber-400 transform ${
                mounted ? "transition-all duration-500 ease-out" : ""
              } ${theme === "dark" ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0"}`}
            />
            <Moon
              className={`absolute inset-0 h-4 w-4 text-slate-600 transform ${
                mounted ? "transition-all duration-500 ease-out" : ""
              } ${theme === "dark" ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"}`}
            />
          </div>
        </button>

        {/* Announcement & Browser Notification Popover */}
        <AnnouncementPopover />

        {/* User Profile Menu */}
        <ProfileMenu />
      </div>
    </header>
  );
}
