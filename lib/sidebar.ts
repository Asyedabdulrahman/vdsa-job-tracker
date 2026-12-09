"use client";

/** Desktop sidebar preferences (hidden or shown, and its width), remembered on this device. */
import { useCallback, useMemo, useSyncExternalStore } from "react";

export const SIDEBAR_MIN = 184;
export const SIDEBAR_MAX = 340;
export const SIDEBAR_DEFAULT = 216;

export interface SidebarPrefs {
  collapsed: boolean;
  width: number;
}

const KEY = "vdsa-job-tracker:sidebar:v1";
const listeners = new Set<() => void>();

export const clampWidth = (w: number) => Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, w)));

export function parseSidebar(raw: string | null): SidebarPrefs {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<SidebarPrefs>) : {};
    return {
      collapsed: v.collapsed === true,
      width: typeof v.width === "number" && Number.isFinite(v.width) ? clampWidth(v.width) : SIDEBAR_DEFAULT,
    };
  } catch {
    return { collapsed: false, width: SIDEBAR_DEFAULT };
  }
}

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSidebar() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const prefs = useMemo(() => parseSidebar(raw), [raw]);

  const save = useCallback((patch: Partial<SidebarPrefs>) => {
    const next = { ...parseSidebar(read()), ...patch };
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ ...next, width: clampWidth(next.width) }));
    } catch {
      /* storage unavailable (private mode): keep the current layout */
    }
    listeners.forEach((l) => l());
  }, []);

  return { ...prefs, setCollapsed: (collapsed: boolean) => save({ collapsed }), setWidth: (width: number) => save({ width }) };
}
