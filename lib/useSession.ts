"use client";
/**
 * Who is signed in, their profile and goal settings, loaded once from /api/me.
 * Pages use it through `useApp()`.
 */
import { useCallback, useEffect, useState } from "react";
import { api, SIGNED_OUT_EVENT } from "./api";
import { todayLocal } from "./date";
import type { Profile, ProfilePatch } from "./profile";

export interface Me {
  id: string;
  email: string;
  name: string;
  role: "member" | "admin";
  onboarded: boolean;
}

export interface GoalSettings {
  goal: number;
  /** First day of the first 30-day sprint; later sprints follow back to back. */
  sprintStart: string;
}

interface MeResponse {
  me: Me | null;
  profile?: Profile;
  settings?: GoalSettings & { feedSeenAt: string };
}

export type SessionState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "error"; message: string }
  | { status: "ready"; me: Me; profile: Profile; settings: GoalSettings };

export function useSession() {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  const load = useCallback(async () => {
    try {
      const r = await api<MeResponse>(`/api/me?today=${todayLocal()}`);
      if (!r.me || !r.profile || !r.settings) setState({ status: "signedOut" });
      else setState({ status: "ready", me: r.me, profile: r.profile, settings: { goal: r.settings.goal, sprintStart: r.settings.sprintStart } });
    } catch (e) {
      setState({ status: "error", message: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    // Loading the session on mount is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const out = () => setState({ status: "signedOut" });
    window.addEventListener(SIGNED_OUT_EVENT, out);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, out);
  }, [load]);

  const saveProfile = useCallback(async (patch: ProfilePatch & { finishOnboarding?: boolean }) => {
    const r = await api<{ profile: Profile }>("/api/me", { method: "PATCH", body: patch });
    setState((s) =>
      s.status === "ready"
        ? {
            ...s,
            profile: r.profile,
            me: { ...s.me, name: r.profile.name, onboarded: r.profile.onboarded },
            settings: { goal: r.profile.goal, sprintStart: s.settings.sprintStart },
          }
        : s,
    );
    return r.profile;
  }, []);

  const setGoal = useCallback((goal: number) => void saveProfile({ goal }).catch(() => {}), [saveProfile]);

  return { state, reload: load, saveProfile, setGoal };
}

/** Sign out, then go to the sign-in page. */
export async function signOut(go: (path: string) => void) {
  await api("/api/auth/signout", { method: "POST" }).catch(() => {});
  go("/signin");
}
