"use client";

import { useSyncExternalStore } from "react";
import { todayLocal } from "./date";

function subscribe(onChange: () => void) {
  // Re-check when the tab comes back and once a minute, so "today" rolls over at local midnight.
  const timer = setInterval(onChange, 60_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** Today's local date (`YYYY-MM-DD`). Empty during server prerender: the server's clock and zone aren't the user's. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => todayLocal(), () => "");
}
