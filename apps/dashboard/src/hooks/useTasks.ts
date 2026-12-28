"use client";

import useSWR from "swr";
import type { Task } from "@/types";

interface TaskResponse {
  tasks: Task[];
}

async function fetcher(url: string): Promise<TaskResponse> {
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Gagal memuat tugas.");
  }

  return response.json();
}

export function useTasks(guildId?: string | null, enabled = true, semester?: number | null) {
  const params = new URLSearchParams();
  if (guildId) params.set("guildId", guildId);
  if (typeof semester === "number" && Number.isInteger(semester) && semester >= 1 && semester <= 8) {
    params.set("semester", String(semester));
  }
  const qs = params.toString();
  const url = enabled ? (qs ? `/api/tasks?${qs}` : "/api/tasks") : null;

  const { data, error, isLoading, mutate } = useSWR<TaskResponse>(url, fetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
    keepPreviousData: true,
    refreshInterval: 30000,
  });

  return {
    tasks: data?.tasks ?? [],
    isLoading: isLoading && !data,
    isError: Boolean(error && !data),
    error,
    mutate,
  };
}
