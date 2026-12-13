"use client";

/** Admin: is the app getting members to apply? Headline numbers, an 8-week trend, and who to nudge. */
import { Bell, Megaphone, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { todayLocal } from "@/lib/date";
import { STATUSES, STATUS_LABEL, type Status } from "@/lib/types";
import { useApp } from "./AppShell";
import { Button, StatusDot, cx } from "./ui";

interface Report {
  members: { onboarded: number; activeWeek: number; withResume: number; offeringHelp: number; onList: number };
  week: { appliers: number; applications: number; perApplier: number; applierShare: number };
  trend: { weekStart: string; applications: number; appliers: number }[];
  pipeline: Record<Status, number>;
  referrals: { sent: number; accepted: number; referred: number; acceptRate: number };
  tailored: number;
  inactive: { id: string; name: string; email: string; lastApplied: string; saved: number; hasResume: boolean }[];
  topPosts: { id: string; company: string; role: string; saved: number; applied: number }[];
}

const shortDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function AdminImpact() {
  const { fail, notify } = useApp();
  const [report, setReport] = useState<Report | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<{ report: Report }>(`/api/admin/impact?today=${todayLocal()}`);
      setReport(r.report);
      setPicked(new Set(r.report.inactive.map((m) => m.id)));
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    // Load the report on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const nudge = async () => {
    setBusy("nudge");
    try {
      const r = await api<{ sent: number }>("/api/admin/nudge", { body: { memberIds: [...picked] } });
      notify(`Nudged ${r.sent} ${r.sent === 1 ? "member" : "members"}`, 'They\'ll see "One application today?" in their notifications.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy("");
    }
  };

  const recap = async () => {
    if (!window.confirm("Send every member their week in numbers? Do this once a week.")) return;
    setBusy("recap");
    try {
      const r = await api<{ sent: number }>("/api/admin/recap", { body: { today: todayLocal() } });
      notify(`Weekly recap sent to ${r.sent} members`);
    } catch (e) {
      fail(e);
    } finally {
      setBusy("");
    }
  };

  if (!report) return <div className="mt-4 h-64 animate-pulse rounded-xl bg-surface-2/70" />;
  const { members: m, week, referrals: ref } = report;

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted">The last 7 days, counted by each member&apos;s applied date.</p>
        <div className="flex gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => void load()}>
            <RefreshCw className="size-3.5" /> Refresh
          </Button>
          <Button size="sm" disabled={busy === "recap"} onClick={() => void recap()}>
            <Megaphone className="size-3.5" /> Send weekly recap
          </Button>
        </div>
      </div>

      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Members applying this week" value={`${week.applierShare}%`} sub={`${week.appliers} of ${m.onboarded} members`} />
        <Stat label="Applications this week" value={week.applications} sub={week.appliers ? `${week.perApplier} per member who applied` : "No applications yet"} />
        <Stat label="Referral acceptance (30 days)" value={ref.sent ? `${ref.acceptRate}%` : "—"} sub={`${ref.sent} asked · ${ref.referred} referred`} />
        <Stat label="Interviews and offers now" value={report.pipeline.interviewing + report.pipeline.offer} sub={`${report.pipeline.interviewing} interviewing · ${report.pipeline.offer} offers`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Applications per week">
          <WeeklyBars trend={report.trend} />
        </Panel>
        <Panel title="Members">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
            <Row label="Joined the app" value={m.onboarded} />
            <Row label="Active this week" value={m.activeWeek} />
            <Row label="Uploaded a resume" value={m.withResume} pct={m.onboarded ? Math.round((m.withResume / m.onboarded) * 100) : 0} />
            <Row label="Offering help" value={m.offeringHelp} />
            <Row label="Resumes tailored (30 days)" value={report.tailored} />
            <Row label="On the member list" value={m.onList} />
          </dl>
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-[12px] font-medium text-muted">All boards right now</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
              {STATUSES.map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <StatusDot status={s} />
                  {STATUS_LABEL[s]} <span className="font-semibold tabular-nums">{report.pipeline[s]}</span>
                </span>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title={`Haven't applied this week (${report.inactive.length})`}
          action={
            <Button size="sm" variant="primary" disabled={!picked.size || busy === "nudge"} onClick={() => void nudge()}>
              <Bell className="size-3.5" /> Nudge {picked.size}
            </Button>
          }
        >
          {report.inactive.length === 0 ? (
            <p className="text-[13px] text-muted">Everyone applied this week.</p>
          ) : (
            <ul className="scroll-thin -mx-1 max-h-[360px] divide-y divide-line overflow-y-auto">
              {report.inactive.map((x) => (
                <li key={x.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-1 py-2 hover:bg-surface-2/50">
                    <input
                      type="checkbox"
                      checked={picked.has(x.id)}
                      onChange={() =>
                        setPicked((p) => {
                          const n = new Set(p);
                          if (n.has(x.id)) n.delete(x.id);
                          else n.add(x.id);
                          return n;
                        })
                      }
                      className="size-4 accent-[var(--color-accent)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{x.name || x.email}</span>
                      <span className="block truncate text-[11.5px] text-muted">
                        {x.lastApplied ? `Last applied ${shortDate(x.lastApplied)}` : "Never applied"} · {x.saved} saved{!x.hasResume && " · no resume"}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Posts members act on">
          {report.topPosts.length === 0 ? (
            <p className="text-[13px] text-muted">No posts yet.</p>
          ) : (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-muted">
                  <th className="pb-2 font-medium">Job</th>
                  <th className="pb-2 text-right font-medium">Saved</th>
                  <th className="pb-2 text-right font-medium">Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {report.topPosts.map((p) => (
                  <tr key={p.id}>
                    <td className="max-w-0 py-2 pr-3">
                      <span className="block truncate font-medium">{p.company}</span>
                      <span className="block truncate text-[11.5px] text-muted">{p.role}</span>
                    </td>
                    <td className="py-2 text-right tabular-nums text-muted">{p.saved}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{p.applied}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-1 text-[26px] font-semibold tabular-nums leading-none tracking-[-0.02em]">{value}</p>
      <p className="mt-1.5 text-[12px] text-subtle">{sub}</p>
    </div>
  );
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, pct }: { label: string; value: number; pct?: number }) {
  return (
    <div>
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="text-[17px] font-semibold tabular-nums">
        {value}
        {pct !== undefined && <span className="ml-1 text-[12px] font-normal text-subtle">{pct}%</span>}
      </dd>
    </div>
  );
}

/** One series, so one colour and no legend. Hover a bar for its numbers; a table carries them for screen readers. */
function WeeklyBars({ trend }: { trend: Report["trend"] }) {
  const max = useMemo(() => Math.max(1, ...trend.map((t) => t.applications)), [trend]);
  const ticks = useMemo(() => {
    const step = Math.max(1, Math.ceil(max / 3));
    return [0, step, step * 2, step * 3];
  }, [max]);
  const top = ticks[ticks.length - 1];
  return (
    <div>
      <div className="relative h-44 pl-7" aria-hidden>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="w-5 -translate-y-px text-right text-[10.5px] tabular-nums text-subtle">{t}</span>
            <span className={cx("h-px flex-1", t === 0 ? "bg-line-strong" : "bg-line/70")} />
          </div>
        ))}
        <div className="absolute inset-0 left-7 flex items-end gap-[2px] pl-0">
          {trend.map((t, i) => (
            <div key={t.weekStart} className="group relative flex h-full flex-1 items-end justify-center">
              <div
                className={cx("w-[68%] max-w-9 rounded-t-[4px] transition-colors", i === trend.length - 1 ? "bg-accent" : "bg-accent/55 group-hover:bg-accent/80")}
                style={{ height: `${(t.applications / top) * 100}%`, minHeight: t.applications ? 2 : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-fg px-2 py-1 text-[11.5px] text-bg shadow-lg group-hover:block">
                Week of {shortDate(t.weekStart)}: <b>{t.applications}</b> {t.applications === 1 ? "application" : "applications"} · {t.appliers} {t.appliers === 1 ? "member" : "members"}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex gap-[2px] pl-7 text-[10.5px] text-subtle" aria-hidden>
        {trend.map((t, i) => (
          <span key={t.weekStart} className="flex-1 text-center">
            {i === trend.length - 1 ? "This wk" : shortDate(t.weekStart)}
          </span>
        ))}
      </div>
      <div className="relative h-0 overflow-hidden">
      <table className="sr-only">
        <caption>Applications per week</caption>
        <thead>
          <tr>
            <th>Week starting</th>
            <th>Applications</th>
            <th>Members who applied</th>
          </tr>
        </thead>
        <tbody>
          {trend.map((t) => (
            <tr key={t.weekStart}>
              <td>{t.weekStart}</td>
              <td>{t.applications}</td>
              <td>{t.appliers}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
