"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock3 } from "lucide-react";
import { useSchedule } from "@/hooks/useSchedule";
import { getCurrentLiveClassStatus } from "@/lib/schedule-utils";

export function NextClassPill() {
  const { schedules } = useSchedule();
  const [, setTick] = useState(0);

  // Update status setiap 30 detik (hanya saat tab aktif agar hemat RAM/CPU)
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setTick((t) => t + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const liveStatus = getCurrentLiveClassStatus(schedules);

  if (liveStatus.state === "ONGOING") {
    const courseName = liveStatus.schedule.courseName ?? liveStatus.schedule.course?.name ?? "Kuliah";
    const room = liveStatus.schedule.room;

    return (
      <Link
        href="/dashboard/schedule"
        className="flex items-center gap-1.5 rounded-xl border border-emerald-200/90 bg-emerald-50/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 transition hover:bg-emerald-100 hover:shadow-sm dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200 max-w-[140px] sm:max-w-[360px] lg:max-w-full"
        title={`Sedang berlangsung: ${courseName}${room ? ` di ${room}` : ""}`}
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
        <span className="truncate font-bold lg:shrink-0 lg:overflow-visible lg:whitespace-nowrap">
          {courseName}
        </span>
        {room && (
          <span className="hidden sm:inline truncate max-w-[140px] lg:max-w-[260px] xl:max-w-none rounded bg-emerald-100/80 px-1.5 py-0.5 text-[10px] text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
            {room}
          </span>
        )}
        <span className="shrink-0 whitespace-nowrap text-[10px] text-emerald-700 dark:text-emerald-400">
          {liveStatus.minutesRemaining}m
        </span>
      </Link>
    );
  }

  if (liveStatus.state === "UPCOMING_SOON") {
    const courseName = liveStatus.schedule.courseName ?? liveStatus.schedule.course?.name ?? "Kuliah";
    const room = liveStatus.schedule.room;
    const timeLabel =
      liveStatus.minutesUntilStart < 60
        ? `${liveStatus.minutesUntilStart}m lagi`
        : `pk ${liveStatus.schedule.startTime}`;

    return (
      <Link
        href="/dashboard/schedule"
        className="flex items-center gap-1.5 rounded-xl border border-blue-200/90 bg-blue-50/90 px-2.5 py-1 text-[11px] font-semibold text-blue-900 transition hover:bg-blue-100 hover:shadow-sm dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-200 max-w-[140px] sm:max-w-[360px] lg:max-w-full"
        title={`Kuliah berikutnya: ${courseName} (${timeLabel})${room ? ` di ${room}` : ""}`}
      >
        <Clock3 className="h-3 w-3 shrink-0 text-liquid-accent dark:text-blue-400" />
        <span className="truncate font-bold lg:shrink-0 lg:overflow-visible lg:whitespace-nowrap">
          {courseName}
        </span>
        {room && (
          <span className="hidden sm:inline truncate max-w-[140px] lg:max-w-[260px] xl:max-w-none rounded bg-blue-100/80 px-1.5 py-0.5 text-[10px] text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
            {room}
          </span>
        )}
        <span className="shrink-0 whitespace-nowrap text-[10px] font-medium text-blue-700 dark:text-blue-400">
          {timeLabel}
        </span>
      </Link>
    );
  }

  return null;
}
