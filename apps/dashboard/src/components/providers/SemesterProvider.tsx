"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import useSWR from "swr";
import { useRole } from "@/hooks/useRole";

interface PublicSemesterResponse {
  activeSemester?: number;
  periodLabel?: string;
}

interface SemesterContextValue {
  /** Global active semester configured by Admin (`SystemSetting.active_semester`). */
  activeSemester: number;
  /** Academic period label (e.g. "Genap 2026/2027"). */
  periodLabel: string;
  /** The user's personal default semester (`user.semester ?? activeSemester`). */
  defaultSemester: number;
  /** The semester currently being viewed (can temporarily differ from defaultSemester for archive browsing). */
  viewingSemester: number;
  /** True when the user is temporarily viewing a different semester than their default. */
  isArchiveView: boolean;
  setViewingSemester: (semester: number) => void;
  resetToDefaultSemester: () => void;
  refreshPublicSettings: () => Promise<unknown>;
}

const SemesterContext = createContext<SemesterContextValue>({
  activeSemester: 1,
  periodLabel: "Ganjil 2026/2027",
  defaultSemester: 1,
  viewingSemester: 1,
  isArchiveView: false,
  setViewingSemester: () => {},
  resetToDefaultSemester: () => {},
  refreshPublicSettings: async () => undefined,
});

const VIEWING_SEM_STORAGE_KEY = "ftsd26_viewing_semester";

const settingsFetcher = (url: string) =>
  fetch(url, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

export function SemesterProvider({ children }: { children: ReactNode }) {
  const { user } = useRole();
  const { data, mutate } = useSWR<PublicSemesterResponse>("/api/settings/public", settingsFetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
  });

  const activeSemester =
    typeof data?.activeSemester === "number" && data.activeSemester >= 1 && data.activeSemester <= 8
      ? data.activeSemester
      : 1;
  const periodLabel =
    typeof data?.periodLabel === "string" && data.periodLabel.trim()
      ? data.periodLabel.trim()
      : "Ganjil 2026/2027";

  const defaultSemester =
    typeof user?.semester === "number" && user.semester >= 1 && user.semester <= 8
      ? user.semester
      : activeSemester;

  const [overrideSemester, setOverrideSemester] = useState<number | null>(null);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(VIEWING_SEM_STORAGE_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 8) {
          setOverrideSemester(parsed);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setViewingSemester = useCallback(
    (semester: number) => {
      if (!Number.isInteger(semester) || semester < 1 || semester > 8) return;
      if (semester === defaultSemester) {
        setOverrideSemester(null);
        try {
          window.sessionStorage.removeItem(VIEWING_SEM_STORAGE_KEY);
        } catch {
          // Ignore storage access errors
        }
        return;
      }
      setOverrideSemester(semester);
      try {
        window.sessionStorage.setItem(VIEWING_SEM_STORAGE_KEY, String(semester));
      } catch {
        // Ignore storage access errors
      }
    },
    [defaultSemester],
  );

  const resetToDefaultSemester = useCallback(() => {
    setOverrideSemester(null);
    try {
      window.sessionStorage.removeItem(VIEWING_SEM_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const viewingSemester = overrideSemester ?? defaultSemester;
  const isArchiveView = viewingSemester !== defaultSemester;

  const value = useMemo<SemesterContextValue>(
    () => ({
      activeSemester,
      periodLabel,
      defaultSemester,
      viewingSemester,
      isArchiveView,
      setViewingSemester,
      resetToDefaultSemester,
      refreshPublicSettings: mutate,
    }),
    [
      activeSemester,
      periodLabel,
      defaultSemester,
      viewingSemester,
      isArchiveView,
      setViewingSemester,
      resetToDefaultSemester,
      mutate,
    ],
  );

  return <SemesterContext.Provider value={value}>{children}</SemesterContext.Provider>;
}

export function useSemester() {
  return useContext(SemesterContext);
}
