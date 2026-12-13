"use client";

/** /resume/tailor?for=<id>: open this job's tailored resume, making it from the main one the first time. */
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "./AppShell";
import type { DocSummary } from "./ResumeView";

export function TailorStart() {
  const postId = useSearchParams().get("for") ?? "";
  const router = useRouter();
  const { posts } = useApp();
  const [error, setError] = useState("");
  const started = useRef(false);
  const post = posts.find((p) => p.id === postId);

  useEffect(() => {
    if (started.current || !postId) return;
    started.current = true;
    (async () => {
      try {
        const { docs } = await api<{ docs: DocSummary[] }>("/api/resume-docs");
        const existing = docs.find((d) => d.postId === postId);
        if (existing) return router.replace(`/resume/${existing.id}`);
        const title = post ? `Resume · ${post.company}`.slice(0, 80) : "Tailored resume";
        const { doc } = await api<{ doc: DocSummary }>("/api/resume-docs", { body: { postId, title } });
        router.replace(`/resume/${doc.id}`);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [postId, post, router]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      {error || !postId ? (
        <>
          <p className="text-[14px] font-medium">{error || "Pick a job to tailor your resume for."}</p>
          <Link href="/for-you" className="mt-3 text-[13px] font-medium underline underline-offset-2">
            See jobs for you
          </Link>
        </>
      ) : (
        <>
          <Loader2 className="size-6 animate-spin text-accent" />
          <p className="mt-3 text-[14px] font-medium">Making a copy of your resume{post ? ` for ${post.company}` : ""}…</p>
        </>
      )}
    </div>
  );
}
