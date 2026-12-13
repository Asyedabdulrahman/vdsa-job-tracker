"use client";

import { useSyncExternalStore } from "react";

/** Height the top bar and frame take on desktop. Full-height pages size to 100dvh minus this. */
export const CHROME = "calc(3.5rem + 0.5rem + 2px)";

const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** True on laptop-width screens. */
export function useWide(): boolean {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia("(min-width: 1024px)").matches, () => false);
}
