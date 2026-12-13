"use client";

/** My profile: completion, then each part of the profile in its own card, saved together. */
import { Check, ChevronRight, FileText, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { profileCompletion, type Profile } from "@/lib/profile";
import { useApp } from "./AppShell";
import { BasicsFields, GiveBackFields, GoalsFields, LinksFields, Section, SkillInput, draftOf, type ProfileDraft } from "./ProfileFields";
import { Button, cx } from "./ui";

export function ProfileView() {
  const { profile, saveProfile, notify, fail, reloadSession } = useApp();
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [base, setBase] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);

  // Start (or restart after a save elsewhere) from the saved profile.
  if (profile && profile !== base) {
    setBase(profile);
    setDraft(draftOf(profile));
  }
  const dirty = useMemo(() => !!draft && !!profile && JSON.stringify(draft) !== JSON.stringify(draftOf(profile)), [draft, profile]);
  if (!profile || !draft) return null;

  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const { percent, steps } = profileCompletion(profile);

  const save = async () => {
    setBusy(true);
    try {
      await saveProfile(draft);
      notify("Profile saved", "Your matches are updated.");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const dropLearning = async (skill: string) => {
    try {
      await api("/api/skills", { method: "POST", body: { skill, remove: "learning" } });
      await reloadSession();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <section className="mx-auto w-full min-w-0 max-w-3xl px-4 pb-32 pt-4 md:px-6 md:pt-6">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">My profile</p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em]">{profile.name || "Your profile"}</h1>
        <p className="mt-0.5 text-[13px] text-muted">{profile.email}</p>
      </header>

      {/* Completion */}
      <div className="mt-5 rounded-2xl border border-line bg-surface p-4 md:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">Profile {percent}% complete</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {percent === 100 ? "All set. Your job matches and referrals use this profile." : "A complete profile gives better job matches and makes referrers say yes."}
            </p>
          </div>
          <span className="font-serif text-[30px] italic tabular-nums text-accent">{percent}%</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
        </div>
        <ul className="mt-3 grid gap-1 sm:grid-cols-2">
          {steps.map((s) => (
            <li key={s.id}>
              <Link href={s.href} className={cx("flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-surface-2", s.done ? "text-muted" : "font-medium")}>
                <span className={cx("flex size-4 items-center justify-center rounded-full", s.done ? "bg-emerald-600 text-white" : "ring-1 ring-line-strong")}>
                  {s.done && <Check className="size-3" />}
                </span>
                <span className={cx(s.done && "line-through decoration-line-strong")}>{s.label}</span>
                {!s.done && <ChevronRight className="ml-auto size-3.5 text-subtle" />}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 flex flex-col gap-4">
        <Section title="About you">
          <BasicsFields d={draft} set={set} />
        </Section>
        <Section title="What you're looking for" hint="Used to rank jobs for you.">
          <GoalsFields d={draft} set={set} />
        </Section>
        <Section
          id="skills"
          title="Skills"
          hint={
            <>
              Only add skills you can talk about in an interview.{" "}
              <Link href="/resume" className="inline-flex items-center gap-1 font-medium text-fg underline decoration-line-strong underline-offset-2">
                <FileText className="size-3" /> Add from my resume
              </Link>
            </>
          }
        >
          <SkillInput value={draft.skills} onChange={(v) => set("skills", v)} />
          {profile.learning.length > 0 && (
            <div>
              <p className="text-[13px] font-medium text-muted">Learn next</p>
              <p className="text-[12px] text-subtle">Skills you marked &quot;Not yet&quot; while tailoring a resume.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.learning.map((s) => (
                  <span key={s} className="flex h-7 items-center gap-1 rounded-full bg-amber-50 pl-2.5 pr-1 text-[13px] text-amber-900 ring-1 ring-amber-200">
                    {s}
                    <button type="button" aria-label={`Remove ${s} from learn next`} onClick={() => void dropLearning(s)} className="flex size-5 items-center justify-center rounded-full hover:bg-amber-100">
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </Section>
        <Section title="Links">
          <LinksFields d={draft} set={set} />
        </Section>
        <Section title="Give back" hint="Shown in Reach out, so members can ask you for a referral or help.">
          <GiveBackFields d={draft} set={set} />
        </Section>
      </div>

      {/* Save bar */}
      <div className={cx("fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 transition-transform md:bottom-0", dirty ? "translate-y-0" : "translate-y-[200%]")}>
        <div className="mx-auto flex max-w-3xl items-center gap-2 border-t border-line bg-panel/95 px-4 py-3 shadow-lg backdrop-blur md:mb-4 md:rounded-xl md:border">
          <span className="text-[13px] text-muted">You have unsaved changes</span>
          <Button className="ml-auto" variant="ghost" onClick={() => setDraft(draftOf(profile))}>
            Discard
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save profile"}
          </Button>
        </div>
      </div>
    </section>
  );
}
