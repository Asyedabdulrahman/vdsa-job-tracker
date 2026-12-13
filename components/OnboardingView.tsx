"use client";

/**
 * First sign-in: three short steps that replace the "introduce yourself" WhatsApp message.
 * 1. About you  2. What you're looking for  3. Give back (refer or help others)
 */
import { ArrowLeft, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { firstName } from "@/lib/profile";
import { useSession } from "@/lib/useSession";
import { Brand } from "./AppShell";
import { BasicsFields, GiveBackFields, GoalsFields, SkillInput, draftOf, type ProfileDraft } from "./ProfileFields";
import { Button, cx } from "./ui";

const STEPS = [
  { title: "About you", hint: "So members and admins know who you are." },
  { title: "What you're looking for", hint: "We use this to suggest the jobs that fit you best." },
  { title: "Give back", hint: "Working somewhere, or good at something? Help another member. You can skip this." },
] as const;

export function OnboardingView() {
  const router = useRouter();
  const { state, saveProfile } = useSession();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (state.status === "signedOut") router.replace("/signin");
  }, [state.status, router]);

  // Start from what's already saved (the name typed at sign-in).
  const profile = state.status === "ready" ? state.profile : null;
  if (profile && !draft) setDraft(draftOf(profile));

  if (!draft || !profile) {
    return (
      <div className="flex min-h-dvh items-center justify-center" aria-busy>
        <div className="h-6 w-40 animate-pulse rounded bg-surface-2" />
      </div>
    );
  }

  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const canNext = step === 0 ? draft.name.trim().length > 1 : step === 1 ? draft.targetRoles.length > 0 : true;
  const last = step === STEPS.length - 1;

  const next = async () => {
    setError("");
    if (!last) {
      setStep(step + 1);
      window.scrollTo({ top: 0 });
      return;
    }
    setBusy(true);
    try {
      await saveProfile({ ...draft, finishOnboarding: true });
      router.replace("/resume?welcome=1");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 pb-28 pt-6 md:pt-10">
      <Brand />
      <div className="mt-8 flex items-center gap-2" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <span key={s.title} className={cx("h-1 flex-1 rounded-full transition-colors", i <= step ? "bg-accent" : "bg-line")} />
        ))}
      </div>
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
        Step {step + 1} of {STEPS.length}
      </p>
      <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.03em]">
        {step === 0 ? (
          <>
            Vanakkam{draft.name ? `, ${firstName(draft.name)}` : ""}. <span className="font-serif font-normal italic">Let&apos;s set you up.</span>
          </>
        ) : (
          STEPS[step].title
        )}
      </h1>
      <p className="mt-1.5 text-[14px] leading-6 text-muted">{STEPS[step].hint}</p>

      <div className="mt-6 flex flex-col gap-5">
        {step === 0 && <BasicsFields d={draft} set={set} />}
        {step === 1 && (
          <>
            <GoalsFields d={draft} set={set} />
            <SkillInput value={draft.skills} onChange={(v) => set("skills", v)} label="Your top skills (you can upload a resume next to add more)" />
          </>
        )}
        {step === 2 && <GiveBackFields d={draft} set={set} />}
      </div>

      {error && (
        <p role="alert" className="mt-4 text-[13px] text-rose-700">
          {error}
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
          {step > 0 && (
            <Button variant="ghost" onClick={() => setStep(step - 1)}>
              <ArrowLeft className="size-4" /> Back
            </Button>
          )}
          <span className="ml-auto text-[12.5px] text-subtle">{!canNext && (step === 0 ? "Enter your name" : "Pick at least one role")}</span>
          {last && (
            <Button variant="ghost" disabled={busy} onClick={() => void next()}>
              Skip
            </Button>
          )}
          <Button variant="primary" disabled={!canNext || busy} onClick={() => void next()}>
            {last ? (
              <>
                <Check className="size-4" /> {busy ? "Saving…" : "Finish"}
              </>
            ) : (
              "Continue"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
