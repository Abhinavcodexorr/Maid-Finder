"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type BrandTheme = "blue" | "maroon";

const STORAGE_KEY = "helpzone_theme";

interface ThemeContextValue {
  theme: BrandTheme;
  setTheme: (next: BrandTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: BrandTheme) {
  if (typeof document === "undefined") return;
  if (theme === "maroon") {
    document.documentElement.dataset.theme = "maroon";
  } else {
    delete document.documentElement.dataset.theme;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<BrandTheme>("blue");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "maroon" || saved === "blue") {
        applyTheme(saved);
        // Sync after SSR without triggering a synchronous render cascade warning.
        Promise.resolve().then(() => setThemeState(saved));
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  const setTheme = useCallback((next: BrandTheme) => {
    setThemeState(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, []);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
