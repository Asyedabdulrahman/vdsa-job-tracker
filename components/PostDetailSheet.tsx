"use client";

import { ArrowUpRight, Briefcase, Check, Clock, IndianRupee, MapPin, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { timeAgo, type FeedPost } from "@/lib/feed";
import { isSafeHttpUrl, linkHost } from "@/lib/jobs";
import type { Status } from "@/lib/types";
import { Button, Sheet } from "./ui";

/** A feed post's full details, before the member has saved it. */
export function PostDetailSheet({
  post,
  onClose,
  onSave,
}: {
  post: FeedPost | null;
  onClose: () => void;
  onSave: (post: FeedPost, status: Status) => void;
}) {
  return (
    <Sheet flush open={!!post} onClose={onClose} title={post?.company ?? ""} subtitle={post?.role || undefined}>
      {post && <Details post={post} onSave={onSave} />}
    </Sheet>
  );
}

function Details({ post, onSave }: { post: FeedPost; onSave: (post: FeedPost, status: Status) => void }) {
  const link = isSafeHttpUrl(post.apply_link);
  const posted = new Date(post.posted_at);
  return (
    <div className="flex flex-1 flex-col gap-5 pt-1">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Fact icon={<MapPin className="size-4" />} label="Location" value={post.location} />
        <Fact icon={<Briefcase className="size-4" />} label="Experience" value={post.experience_required} />
        <Fact icon={<IndianRupee className="size-4" />} label="Salary" value={post.salary_range} />
        <Fact
          icon={<Clock className="size-4" />}
          label="Posted"
          value={`${timeAgo(post.posted_at)} · ${posted.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}${post.posted_by ? ` · by ${post.posted_by}` : ""}`}
        />
      </dl>

      {post.apply_link && (
        <div>
          <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">Apply link</h3>
          {link ? (
            <a
              href={post.apply_link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex max-w-full items-center gap-1.5 text-[14px] font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg"
            >
              <span className="truncate">{linkHost(post.apply_link) || post.apply_link}</span>
              <ArrowUpRight className="size-4 shrink-0" />
            </a>
          ) : (
            <p className="break-all text-[13px] text-muted">{post.apply_link}</p>
          )}
        </div>
      )}

      <div>
        <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">Job description</h3>
        {post.jd ? (
          <p className="whitespace-pre-wrap text-[14px] leading-6 text-fg/90">{post.jd}</p>
        ) : (
          <p className="text-[13px] text-muted">No description in the post. Open the apply link for the full details.</p>
        )}
      </div>

      <div className="sticky bottom-0 -mx-5 mt-auto flex items-center gap-2 border-t border-line bg-panel px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-6 md:px-6">
        {link && (
          <a
            href={post.apply_link}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-2/60 px-3 text-sm font-medium hover:bg-surface-2 sm:mr-auto sm:flex-none"
          >
            <span className="sm:hidden">Open link</span>
            <span className="hidden sm:inline">Open apply link</span>
            <ArrowUpRight className="size-4" />
          </a>
        )}
        <Button className="flex-1 sm:flex-none" onClick={() => onSave(post, "saved")}>
          <Plus className="size-4" />
          Save
        </Button>
        <Button variant="primary" className="flex-1 whitespace-nowrap sm:flex-none" onClick={() => onSave(post, "applied")}>
          <Check className="size-4" />I applied
        </Button>
      </div>
    </div>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-subtle">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[12px] text-muted">{label}</dt>
        <dd className="text-[14px] font-medium">{value || <span className="font-normal text-subtle">Not mentioned</span>}</dd>
      </div>
    </div>
  );
}
