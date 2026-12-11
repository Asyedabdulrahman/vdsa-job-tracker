"use client";

/** Colour theme, remembered on this device. Themes only swap CSS variables (see app/globals.css). */
import { useCallback, useEffect, useSyncExternalStore } from "react";

export const THEMES = [
  { id: "indigo", label: "Indigo", swatch: "#4f46e5" },
  { id: "ocean", label: "Ocean", swatch: "#2563eb" },
  { id: "teal", label: "Teal", swatch: "#0f766e" },
  { id: "copper", label: "Copper", swatch: "#c2410c" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export const THEME_KEY = "vdsa-job-tracker:theme:v1";
const listeners = new Set<() => void>();

export const parseTheme = (raw: string | null): ThemeId =>
  THEMES.some((t) => t.id === raw) ? (raw as ThemeId) : "indigo";

function read(): string | null {
  try {
    return window.localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === THEME_KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useTheme() {
  const theme = parseTheme(useSyncExternalStore(subscribe, read, () => null));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setTheme = useCallback((id: ThemeId) => {
    try {
      window.localStorage.setItem(THEME_KEY, id);
    } catch {
      /* storage unavailable: theme lasts for this visit only */
    }
    document.documentElement.dataset.theme = id;
    listeners.forEach((l) => l());
  }, []);

  return { theme, setTheme };
}
