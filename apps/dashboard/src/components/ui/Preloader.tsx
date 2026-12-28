"use client";

import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";

interface PreloaderProps {
  visible: boolean;
  message?: string;
  subtext?: string;
}

export function Preloader({ visible, message = "Menyelaraskan Sesi...", subtext = "FTSDUAENAM TaskPanel" }: PreloaderProps) {
  const [shouldRender, setShouldRender] = useState(visible);

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
    } else {
      const timer = setTimeout(() => setShouldRender(false), 300);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  if (!shouldRender) return null;

  return (
    <aside
      aria-label="Status Pemuatan"
      className={`fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/20 dark:bg-black/60 backdrop-blur-md transition-opacity duration-300 ${visible ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
    >
      <div
        className={`relative flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 dark:border-[#2563EB]/40 bg-white/95 dark:bg-[#0A0B0E]/95 px-8 py-6 shadow-2xl shadow-slate-900/10 dark:shadow-sky-500/10 transition-all duration-300 ${
          visible ? "scale-100 translate-y-0" : "scale-95 translate-y-2"
        }`}
      >
        {/* Glowing Steam-style Orbital Ring Loader */}
        <div className="relative mb-4 flex h-14 w-14 items-center justify-center">
          {/* Subtle Ambient Glow Behind Ring */}
          <div className="absolute inset-0 rounded-full bg-[#2563EB]/20 blur-lg animate-pulse" />

          {/* Outer Track Ring */}
          <div className="absolute inset-0 rounded-full border-2 border-slate-200 dark:border-white/[0.08]" />

          {/* Spinning Gradient Arc */}
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-sky-500 border-r-indigo-500 animate-spin" />

          {/* Inner Pulsing Core Icon */}
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-md">
            <BookOpen className="h-4 w-4 animate-pulse" />
          </div>
        </div>

        {/* Text Details */}
        <p className="text-xs font-bold tracking-wide text-slate-800 dark:text-slate-100 text-center">{message}</p>

        <p className="mt-1 text-[10px] font-medium tracking-wider text-[#1D4ED8] dark:text-blue-400/80 uppercase">{subtext}</p>
      </div>
    </aside>
  );
}
