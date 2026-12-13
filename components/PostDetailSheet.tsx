"use client";

import { ArrowUpRight, Check, Kanban, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { timeAgo, type FeedPost } from "@/lib/feed";
import { isSafeHttpUrl, linkHost } from "@/lib/jobs";
import type { MatchBreakdown } from "@/lib/match";
import type { Status } from "@/lib/types";
import { MatchPanel } from "./Match";
import { ReferrersHint } from "./ReferrersHint";
import { Button, Sheet, cx } from "./ui";

/**
 * A feed post before the member has saved it. Same layout as the job modal: the post on the
 * left, and on the right the Application panel, empty until the member saves or applies.
 */
export function PostDetailSheet({
  post,
  match,
  onClose,
  onSave,
}: {
  post: FeedPost | null;
  match: MatchBreakdown | null;
  onClose: () => void;
  onSave: (post: FeedPost, status: Status) => void;
}) {
  return (
    <Sheet flush wide open={!!post} onClose={onClose} title={post?.company ?? ""} subtitle={post?.role || undefined}>
      {post && <Details post={post} match={match} onClose={onClose} onSave={onSave} />}
    </Sheet>
  );
}

function Details({ post, match, onClose, onSave }: { post: FeedPost; match: MatchBreakdown | null; onClose: () => void; onSave: (post: FeedPost, status: Status) => void }) {
  const link = isSafeHttpUrl(post.apply_link);
  const posted = `${timeAgo(post.posted_at)} · ${new Date(post.posted_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;

  return (
    <div className="flex flex-1 flex-col gap-7 pt-1">
      <div className="grid gap-x-8 gap-y-7 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* Left: the job, as the VDSA team posted it. */}
        <div className="flex min-w-0 flex-col gap-7">
          <Section title="Job">
            <Fact label="Company" value={post.company} wide />
            <Fact label="Role" value={post.role} wide />
            <Fact label="Location" value={post.location} />
            <Fact label="Experience" value={post.experience_required} />
            <Fact label="Salary range" value={post.salary_range} />
            <Fact label="Posted" value={`${posted}${post.posted_by ? ` · ${post.posted_by}` : ""}`} />
            <Fact
              label="Apply link"
              wide
              value={
                post.apply_link &&
                (link ? (
                  <a
                    href={post.apply_link}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex max-w-full items-center gap-1 underline decoration-line-strong underline-offset-4 hover:decoration-fg"
                  >
                    <span className="truncate">{linkHost(post.apply_link) || post.apply_link}</span>
                    <ArrowUpRight className="size-3.5 shrink-0" />
                  </a>
                ) : (
                  <span className="break-all">{post.apply_link}</span>
                ))
              }
            />
          </Section>

          <Section title="Job description" single>
            {post.jd ? (
              <p className="whitespace-pre-wrap text-[14px] leading-6 text-fg/90">{post.jd}</p>
            ) : (
              <p className="text-[13px] text-muted">No description in the post. Open the apply link for the full details.</p>
            )}
          </Section>
        </div>

        {/* Right: how well the member fits, then the Application panel waiting for them to start tracking. */}
        <div className="flex min-w-0 flex-col gap-4">
        <MatchPanel match={match} postId={post.id} />
        <ReferrersHint company={post.company} postId={post.id} />
        <div
          className={cx(
            "flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface-2/50 p-6 text-center",
            "bg-[radial-gradient(var(--line-strong)_1px,transparent_1px)] bg-[size:14px_14px]",
          )}
        >
          <div className="flex max-w-[260px] flex-col items-center rounded-xl bg-surface-2/90 px-4 py-5 backdrop-blur-[1px]">
            <span className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-sm">
              <Kanban className="size-[18px]" />
            </span>
            <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">Application</h3>
            <p className="mt-1.5 text-[14px] font-semibold">Not on your board yet</p>
            <p className="mt-1 text-[13px] leading-5 text-muted">
              Save this job to track it in VDSA Jobs — status, applied date, follow-ups, referral and notes.
            </p>
            <div className="mt-4 flex w-full flex-col gap-2">
              <Button variant="primary" onClick={() => onSave(post, "applied")}>
                <Check className="size-4" />I applied
              </Button>
              <Button onClick={() => onSave(post, "saved")}>
                <Plus className="size-4" />
                Save to board
              </Button>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* Same action bar as the job modal. */}
      <div className="sticky bottom-0 -mx-5 mt-auto flex items-center gap-2 border-t border-line bg-panel px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-6 md:px-6">
        {link && (
          <a
            href={post.apply_link}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-2/60 px-3 text-sm font-medium hover:bg-surface-2 md:flex-none md:px-3.5"
          >
            <span className="md:hidden">Open link</span>
            <span className="hidden md:inline">Open apply link</span>
            <ArrowUpRight className="size-4" />
          </a>
        )}
        {/* Phones: the Application panel is far below, so its actions live here. */}
        <div className="flex flex-[2] gap-2 md:hidden">
          <Button className="flex-1" onClick={() => onSave(post, "saved")}>
            <Plus className="size-4" />
            Save
          </Button>
          <Button variant="primary" className="flex-1 whitespace-nowrap" onClick={() => onSave(post, "applied")}>
            <Check className="size-4" />I applied
          </Button>
        </div>
        <div className="ml-auto hidden md:block">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children, single }: { title: string; children: ReactNode; single?: boolean }) {
  return (
    <section className="flex min-w-0 flex-col">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">{title}</h3>
      <div className={cx("grid grid-cols-1 gap-3.5", !single && "sm:grid-cols-2")}>{children}</div>
    </section>
  );
}

/** A read-only field, shaped like the job modal's inputs. */
function Fact({ label, value, wide }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", wide && "sm:col-span-2")}>
      <span className="text-[13px] font-medium text-muted">{label}</span>
      <div className="flex min-h-10 items-center rounded-lg border border-line bg-surface-2/40 px-3 text-[14px]">
        {value ? <span className="min-w-0 truncate">{value}</span> : <span className="text-subtle">Not mentioned</span>}
      </div>
    </div>
  );
}
