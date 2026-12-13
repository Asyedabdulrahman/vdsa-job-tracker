"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Brand } from "./AppShell";
import { Button, Field, cx, inputClass } from "./ui";

/** Only paths inside the app, so a link can't send someone elsewhere after sign-in. */
function nextPath(): string {
  const n = new URLSearchParams(window.location.search).get("next") ?? "/";
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/signin") ? n : "/";
}

export function SignInView() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    // Already signed in: go straight in.
    void api<{ me: unknown }>("/api/me")
      .then((r) => live && r.me && router.replace(nextPath()))
      .catch(() => {});
    void api<{ preview: boolean }>("/api/auth/config")
      .then((r) => live && setPreview(r.preview))
      .catch(() => live && setPreview(false));
    return () => {
      live = false;
    };
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ me: { onboarded: boolean } }>("/api/auth/signin", { body: { email, name } });
      router.replace(r.me.onboarded ? nextPath() : "/onboarding");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't sign in. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Brand />
        <h1 className="mt-8 text-[28px] font-semibold leading-tight tracking-[-0.03em]">
          Sign in to <span className="font-serif font-normal italic">apply more.</span>
        </h1>
        <p className="mt-2 text-[14px] leading-6 text-muted">The job tracker for Vanakkam DSA members: jobs from the community, your board, your resume and people who can refer you.</p>

        {preview === false && (
          <p className="mt-8 rounded-xl border border-line bg-surface p-4 text-[13.5px] leading-6 text-muted">
            Google sign-in is coming soon. Ask a VDSA admin for access.
          </p>
        )}

        {preview && (
          <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
            <Field label="Email">
              {(id) => (
                <input id={id} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com" className={cx(inputClass, "h-11")} />
              )}
            </Field>
            <Field label="Your name" hint="New here? We'll set up your profile next.">
              {(id) => <input id={id} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className={cx(inputClass, "h-11")} />}
            </Field>
            {error && (
              <p role="alert" className="text-[13px] text-rose-700">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" disabled={busy || !email} className="h-11">
              {busy ? "Signing in…" : "Continue"}
            </Button>
            <p className="text-[12px] leading-5 text-subtle">Preview sign-in with email. Google sign-in replaces this before launch.</p>
          </form>
        )}
      </div>
    </div>
  );
}
