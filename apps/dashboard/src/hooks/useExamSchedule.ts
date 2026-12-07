import { useEffect, useState } from "react";
import useSWR from "swr";
import type { ExamSchedule, ExamType, Kelas, Prodi } from "@/types";

export interface UseExamScheduleOptions {
  prodi?: Prodi | null;
  semester?: number | string | null;
  kelas?: Kelas | string | null;
  type?: ExamType;
  agama?: string | null;
}

export interface ExamScheduleResponse {
  success: boolean;
  type: ExamType;
  prodi: Prodi;
  count: number;
  exams: ExamSchedule[];
}

const fetcher = async (url: string): Promise<ExamScheduleResponse> => {
  const res = await fetch(url);
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || "Gagal memuat jadwal ujian.");
  }
  return res.json();
};

export function useExamSchedule(options: UseExamScheduleOptions = {}) {
  const { prodi, semester, kelas, type = "UTS", agama = "islam" } = options;

  const params = new URLSearchParams();
  if (prodi) params.set("prodi", prodi);
  if (semester !== undefined && semester !== null) params.set("semester", String(semester));
  if (kelas) params.set("kelas", String(kelas));
  if (agama) params.set("agama", agama);
  params.set("type", type);

  const key = `/api/schedule/exam?${params.toString()}`;
  const storageKey = `fatisda_exam_cache_${params.toString()}`;

  const [cachedData, setCachedData] = useState<ExamScheduleResponse | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        setCachedData(JSON.parse(raw) as ExamScheduleResponse);
      } else {
        setCachedData(null);
      }
    } catch {
      setCachedData(null);
    }
  }, [storageKey]);

  const { data, error, isLoading, mutate } = useSWR<ExamScheduleResponse>(key, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60000,
    onSuccess: (fresh) => {
      if (typeof window !== "undefined" && fresh?.exams) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(fresh));
        } catch {
          // Ignore quota error
        }
      }
    },
  });

  const resolved = data ?? cachedData;

  return {
    exams: resolved?.exams ?? [],
    count: resolved?.count ?? 0,
    type: resolved?.type ?? type,
    isLoading: isLoading && !cachedData,
    isError: error && !cachedData,
    isOfflineCache: Boolean(error && cachedData),
    mutate,
  };
}
