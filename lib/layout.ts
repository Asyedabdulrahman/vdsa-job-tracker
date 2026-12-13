"use client";

/** Desktop layout structure, remembered on this device. Phones always use the same stacked layout. */
import { useCallback, useSyncExternalStore } from "react";

export const LAYOUTS = [
  { id: "focus", label: "Focus", hint: "Top navigation, focused Home (default)" },
  { id: "topbar", label: "Dashboard", hint: "Top navigation, dashboard tiles" },
  { id: "sidebar", label: "Sidebar", hint: "Side menu, two-column Home" },
] as const;

export type LayoutId = (typeof LAYOUTS)[number]["id"];
export const LAYOUT_KEY = "vdsa-job-tracker:layout:v1";
const listeners = new Set<() => void>();

export const parseLayout = (raw: string | null): LayoutId =>
  raw === "dock" ? "focus" : LAYOUTS.some((l) => l.id === raw) ? (raw as LayoutId) : "focus";

function read(): string | null {
  try {
    return window.localStorage.getItem(LAYOUT_KEY);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === LAYOUT_KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLayout() {
  const layout = parseLayout(useSyncExternalStore(subscribe, read, () => null));
  const setLayout = useCallback((id: LayoutId) => {
    try {
      window.localStorage.setItem(LAYOUT_KEY, id);
    } catch {
      /* storage unavailable: layout lasts for this visit only */
    }
    listeners.forEach((l) => l());
  }, []);
  return { layout, setLayout };
}

/** Height the shell takes around the page on desktop (frame padding, top bar, dock). Pages size to 100dvh minus this. */
export const CHROME: Record<LayoutId, string> = {
  sidebar: "calc(1rem + 2px)",
  topbar: "calc(3.5rem + 0.5rem + 2px)",
  focus: "calc(3.5rem + 0.5rem + 2px)",
};

const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** True on laptop-width screens, where the alternative Home layouts apply. */
export function useWide(): boolean {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia("(min-width: 1024px)").matches, () => false);
}
