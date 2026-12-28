"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";

type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "fatisda_theme";
const DARK_THEME_COLOR = "#0a0b0e";
const LIGHT_THEME_COLOR = "#f6f7fa";

interface ThemeContextType {
  theme: Theme;
  mounted: boolean;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  mounted: false,
  toggleTheme: () => {},
  setTheme: () => {},
});

function readStoredTheme(): Theme | null {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "dark" || saved === "light" ? saved : null;
  } catch {
    return null;
  }
}

function syncMetaThemeColors(theme: Theme) {
  if (typeof document === "undefined") return;
  const color = theme === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute("content", color);
  });
}

function applyRootThemeDom(theme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  } else {
    root.classList.remove("dark");
    root.style.colorScheme = "light";
  }
  syncMetaThemeColors(theme);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);
  const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function applyTheme(newTheme: Theme, options?: { persist?: boolean; animate?: boolean }) {
    const persist = options?.persist ?? true;
    const animate = options?.animate ?? true;

    setThemeState(newTheme);
    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, newTheme);
      } catch {}
    }

    if (typeof document === "undefined") return;

    const root = document.documentElement;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (animate && !prefersReducedMotion) {
      root.classList.add("theme-transitioning");
    }

    applyRootThemeDom(newTheme);

    if (animate && !prefersReducedMotion) {
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
      transitionTimeoutRef.current = setTimeout(() => {
        root.classList.remove("theme-transitioning");
      }, 400);
    }
  }

  useEffect(() => {
    const saved = readStoredTheme();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const initialTheme: Theme = saved ?? (mq.matches ? "dark" : "light");

    setThemeState(initialTheme);
    applyRootThemeDom(initialTheme);
    setMounted(true);

    // Sync cross-tab theme changes without echoing localStorage.setItem back
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && (e.newValue === "light" || e.newValue === "dark")) {
        applyTheme(e.newValue, { persist: false, animate: true });
      }
    };

    // Follow live OS color-scheme changes only if user has not manually locked a theme
    const handleSystemChange = (e: MediaQueryListEvent) => {
      if (readStoredTheme() !== null) return;
      applyTheme(e.matches ? "dark" : "light", { persist: false, animate: true });
    };

    window.addEventListener("storage", handleStorage);
    mq.addEventListener("change", handleSystemChange);

    return () => {
      window.removeEventListener("storage", handleStorage);
      mq.removeEventListener("change", handleSystemChange);
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
      document.documentElement.classList.remove("theme-transitioning");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setTheme(newTheme: Theme) {
    applyTheme(newTheme, { persist: true, animate: true });
  }

  function toggleTheme() {
    applyTheme(theme === "dark" ? "light" : "dark", { persist: true, animate: true });
  }

  return (
    <ThemeContext.Provider value={{ theme, mounted, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
