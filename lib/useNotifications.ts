"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export interface AppNotification {
  id: string;
  kind: "nudge" | "referral_request" | "referral_update" | "match" | "system";
  title: string;
  body: string;
  href: string;
  read: boolean;
  created_at: string;
}

/** The bell: checks every minute while the tab is visible. */
export function useNotifications(enabled: boolean) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ items: AppNotification[]; unread: number }>("/api/notifications");
      setItems(r.items);
      setUnread(r.unread);
    } catch {
      /* try again next tick */
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // Fetching on mount and on a timer is what this effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const t = setInterval(() => document.visibilityState === "visible" && void refresh(), 60_000);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, refresh]);

  const markRead = useCallback(async () => {
    if (!unread) return;
    setUnread(0);
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    await api("/api/notifications", { method: "POST" }).catch(() => {});
  }, [unread]);

  return { items, unread, refresh, markRead };
}
