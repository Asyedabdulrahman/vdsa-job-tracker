"use client";

/** "2 members can refer you at Zoho": shown on a job, links to Reach out filtered to that company. */
import { HandHeart } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Helper } from "@/lib/referrals";

const cache = new Map<string, Helper[]>();

export function ReferrersHint({ company, postId }: { company: string; postId?: string }) {
  const key = company.trim().toLowerCase();
  const [helpers, setHelpers] = useState<Helper[] | null>(() => cache.get(key) ?? null);

  useEffect(() => {
    if (!key || cache.has(key)) return;
    let live = true;
    api<{ helpers: Helper[] }>(`/api/helpers?company=${encodeURIComponent(company)}`)
      .then((r) => {
        cache.set(key, r.helpers);
        if (live) setHelpers(r.helpers);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, company]);

  const list = helpers ?? cache.get(key) ?? [];
  if (!key || list.length === 0) return null;
  const open = list.filter((h) => h.slotsLeft > 0).length;
  const href = `/reach-out?company=${encodeURIComponent(company)}${postId ? `&for=${postId}` : ""}`;
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px] transition-colors hover:border-line-strong">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
        <HandHeart className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">
          {list.length} {list.length === 1 ? "member" : "members"} can refer you at {company}
        </span>
        <span className="block text-[12px] text-muted">{open > 0 ? "Ask for a referral: it often gets you noticed faster." : "No free slots this week. Check back soon."}</span>
      </span>
    </Link>
  );
}
