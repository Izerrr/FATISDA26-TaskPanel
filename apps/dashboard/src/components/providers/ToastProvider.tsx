"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from "lucide-react";

export type ToastVariant = "success" | "error" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
  action?: ToastAction;
}

interface ToastItem extends ToastOptions {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Safe fallback if a component renders outside provider (e.g. isolated unit tests)
    return {
      showToast: () => "",
      dismissToast: () => {},
    };
  }
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (options: ToastOptions) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const item: ToastItem = {
        ...options,
        id,
        variant: options.variant ?? "info",
      };
      const duration = options.durationMs ?? (options.action ? 6000 : 3800);

      setToasts((prev) => [...prev.slice(-3), item]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-3 bottom-20 z-[80] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-full sm:max-w-sm"
      >
        {toasts.map((toast) => {
          const isError = toast.variant === "error";
          const isSuccess = toast.variant === "success";
          const Icon = isError ? AlertCircle : isSuccess ? CheckCircle2 : Info;
          const borderClass = isError
            ? "border-rose-200 dark:border-rose-500/30"
            : isSuccess
              ? "border-emerald-200 dark:border-emerald-500/30"
              : "border-blue-200 dark:border-[#2563EB]/30";
          const iconClass = isError
            ? "text-rose-600 dark:text-rose-400"
            : isSuccess
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-[#1D4ED8] dark:text-blue-400";

          return (
            <div
              key={toast.id}
              role={isError ? "alert" : "status"}
              className={`pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border ${borderClass} bg-white/95 p-3.5 text-slate-900 shadow-2xl backdrop-blur-md dark:bg-[#161920]/95 dark:text-slate-100`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {toast.description}
                  </p>
                )}
                {toast.action && (
                  <button
                    type="button"
                    onClick={() => {
                      void toast.action?.onClick();
                      dismissToast(toast.id);
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{toast.action.label}</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Tutup notifikasi"
                className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1B1F27] dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
