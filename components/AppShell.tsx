"use client";

import { Bell, ChevronDown, ClipboardPaste, FileText, Handshake, Home as HomeIcon, Kanban, LogOut, Newspaper, Plus, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { api } from "@/lib/api";
import { todayLocal } from "@/lib/date";
import { timeAgo, type FeedPost, type NewPost, type PostPatch } from "@/lib/feed";
import { celebration, goalProgress, REJECTION_NOTE, type GoalProgress } from "@/lib/goals";
import { countsAsApplication } from "@/lib/jobs";
import { CHROME } from "@/lib/layout";
import { scoreMatch, extractRequirements, type MatchBreakdown } from "@/lib/match";
import { firstName, matchProfileOf, type Profile, type ProfilePatch } from "@/lib/profile";
import { LEGACY_IMPORTED_KEY, legacyJobs, type NewJob, type Placement } from "@/lib/store";
import { THEMES, useTheme } from "@/lib/theme";
import { STATUS_LABEL, type Job, type Status } from "@/lib/types";
import { useFeed } from "@/lib/useFeed";
import { useJobs } from "@/lib/useJobs";
import { useNotifications, type AppNotification } from "@/lib/useNotifications";
import { signOut, useSession, type GoalSettings, type Me } from "@/lib/useSession";
import { useToday } from "@/lib/useToday";
import { EditSheet, type EditTarget } from "./EditSheet";
import { ImportSheet } from "./ImportSheet";
import { PostDetailSheet } from "./PostDetailSheet";
import { Button, Toast, cx, type ToastData } from "./ui";

/**
 * Open panels live in the web address — `?job=<id>`, `?job=new`, `?paste=1` — so the browser's
 * Back button closes them (`?post=<id>` shows a feed post), a job can be bookmarked, and a refresh keeps it open.
 */
const PANEL_PARAMS = ["job", "paste", "post"];

function writePanelUrl(params: Record<string, string> | null) {
  const url = new URL(window.location.href);
  for (const k of PANEL_PARAMS) url.searchParams.delete(k);
  for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
  const ours = (window.history.state as { vdsaPanel?: boolean } | null)?.vdsaPanel;
  const state = { ...(window.history.state ?? {}), vdsaPanel: !!params };
  // Opening a panel adds a history entry; switching between panels replaces it.
  if (params && !ours) window.history.pushState(state, "", url);
  else window.history.replaceState(state, "", url);
}

interface AppContextValue {
  me: Me | null;
  profile: Profile | null;
  isAdmin: boolean;
  saveProfile: (patch: ProfilePatch & { finishOnboarding?: boolean }) => Promise<Profile>;
  reloadSession: () => Promise<void>;

  jobs: Job[];
  /** Session, jobs and feed have loaded. */
  ready: boolean;
  today: string;
  progress: GoalProgress | null;
  setGoal: (goal: number) => void;
  refreshJobs: () => Promise<void>;

  posts: FeedPost[];
  seenBefore: string | null;
  /** Feed post id → the member's job saved from it. */
  savedFromFeed: Map<string, Job>;
  /** Feed post id → how well the member fits it (empty until the profile has skills or roles). */
  matches: Map<string, MatchBreakdown>;

  query: string;
  setQuery: (q: string) => void;
  tab: Status;
  setTab: (s: Status) => void;
  searchRef: RefObject<HTMLInputElement | null>;

  openJob: (job: Job) => void;
  newJob: (status?: Status) => void;
  openImport: (text?: string) => void;
  move: (job: Job, status: Status, placement: Placement) => void;
  savePost: (post: FeedPost, status?: Status, placement?: Placement) => void;
  /** Mark a feed post as applied (adding it to the board if needed) and record which resume was sent. */
  applyWithResume: (post: FeedPost, docId: string) => Promise<void>;
  /** Show a feed post's full details, or the member's own copy if it's already on their board. */
  openPost: (post: FeedPost) => void;
  notify: (title: string, detail?: string, action?: ToastData["action"]) => void;
  /** Show an error message from a failed request. */
  fail: (e: unknown) => void;

  publishPosts: (items: NewPost[]) => Promise<void>;
  updatePost: (id: string, patch: PostPatch) => Promise<void>;
  deletePost: (post: FeedPost) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppShell>");
  return ctx;
}

/** Pages render their content once the member's data has loaded; a placeholder until then. */
export function Ready({ children }: { children: ReactNode }) {
  const { ready } = useApp();
  if (ready) return children;
  return (
    <div className="px-4 pt-5 md:px-6" aria-hidden>
      <div className="h-6 w-48 animate-pulse rounded bg-surface-2" />
      <div className="mt-4 h-24 max-w-xl animate-pulse rounded-xl bg-surface-2/70" />
    </div>
  );
}

/** Pages only admins may see. The server checks too; this just shows a friendly message. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useApp();
  if (isAdmin) return children;
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <ShieldCheck className="mx-auto size-8 text-subtle" />
      <h1 className="mt-3 text-lg font-semibold">Admins only</h1>
      <p className="mt-1 text-sm text-muted">This page is for the VDSA admins.</p>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const live = session.state.status === "ready" ? session.state : null;
  const signedIn = !!live;
  const me = live?.me ?? null;
  const profile = live?.profile ?? null;
  const settings: GoalSettings | null = live?.settings ?? null;
  const isAdmin = me?.role === "admin";
  const store = useJobs(signedIn);
  const feed = useFeed(signedIn);
  const bell = useNotifications(signedIn);
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Status>("saved");
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [importing, setImporting] = useState<{ text: string } | null>(null);
  const [viewingPost, setViewingPost] = useState<FeedPost | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const today = useToday();
  const { setGoal } = session;
  const dataReady = signedIn && store.ready && feed.ready;
  const progress = useMemo(
    () => (settings && today ? goalProgress(store.jobs, settings.goal, settings.sprintStart, today) : null),
    [store.jobs, settings, today],
  );

  // Signed out: go to sign-in. New member: finish the profile first.
  useEffect(() => {
    if (session.state.status === "signedOut") router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
    else if (signedIn && !profile?.onboarded) router.replace("/onboarding");
  }, [session.state.status, signedIn, profile?.onboarded, pathname, router]);

  // Latest jobs/settings for messages computed after an async change.
  const latest = useRef<{ jobs: Job[]; posts: FeedPost[]; settings: GoalSettings | null }>({ jobs: [], posts: [], settings: null });
  useEffect(() => {
    latest.current = { jobs: store.jobs, posts: feed.posts, settings };
  }, [store.jobs, feed.posts, settings]);

  const notify = useCallback(
    (title: string, detail?: string, action?: ToastData["action"]) => setToast({ id: Date.now(), title, detail, action }),
    [],
  );
  const fail = useCallback((e: unknown) => notify("Couldn't save that", e instanceof Error ? e.message : "Please try again."), [notify]);
  const dismissToast = useCallback(() => setToast(null), []);

  // One time: bring over jobs saved in this browser before accounts existed.
  const imported = useRef(false);
  useEffect(() => {
    if (!dataReady || imported.current) return;
    imported.current = true;
    try {
      if (window.localStorage.getItem(LEGACY_IMPORTED_KEY)) return;
    } catch {
      return;
    }
    void legacyJobs()
      .list()
      .then(async (old) => {
        if (old.length) {
          const r = await api<{ imported: number }>("/api/jobs/import", { body: { jobs: old } });
          if (r.imported) {
            await store.refresh();
            notify(`Moved ${r.imported} ${r.imported === 1 ? "job" : "jobs"} into your account`, "Jobs you saved on this device are now on your board everywhere.");
          }
        }
        window.localStorage.setItem(LEGACY_IMPORTED_KEY, new Date().toISOString());
      })
      .catch(() => {
        imported.current = false; // try again next visit
      });
  }, [dataReady, store, notify]);

  const matches = useMemo(() => {
    const map = new Map<string, MatchBreakdown>();
    if (!profile || (profile.skills.length === 0 && profile.targetRoles.length === 0)) return map;
    const mp = matchProfileOf(profile);
    for (const p of feed.posts) map.set(p.id, scoreMatch(p.requirements ?? extractRequirements(p), mp));
    return map;
  }, [feed.posts, profile]);

  const savedFromFeed = useMemo(() => {
    const map = new Map<string, Job>();
    for (const job of store.jobs) if (job.source_post_id) map.set(job.source_post_id, job);
    return map;
  }, [store.jobs]);

  const newJob = useCallback((status: Status = "saved") => {
    setEditing({ mode: "create", status });
    writePanelUrl({ job: "new" });
  }, []);
  const openImport = useCallback((text = "") => {
    setImporting({ text });
    writePanelUrl({ paste: "1" });
  }, []);
  const openJob = useCallback((job: Job) => {
    setViewingPost(null);
    setEditing({ mode: "edit", job });
    writePanelUrl({ job: job.id });
  }, []);
  const openPost = useCallback(
    (post: FeedPost) => {
      const mine = latest.current.jobs.find((j) => j.source_post_id === post.id);
      if (mine) return openJob(mine);
      setViewingPost(post);
      writePanelUrl({ post: post.id });
    },
    [openJob],
  );

  /** Close whichever panel is open; goes Back when we added the history entry. */
  const closePanel = useCallback(() => {
    if ((window.history.state as { vdsaPanel?: boolean } | null)?.vdsaPanel) {
      window.history.back(); // the popstate handler clears the panel
    } else {
      setEditing(null);
      setImporting(null);
      setViewingPost(null);
      writePanelUrl(null);
    }
  }, []);

  // Shortcuts: N = new job, / = search the board.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "/") {
        e.preventDefault();
        if (window.location.pathname === "/board") searchRef.current?.focus();
        else router.push("/board?focus=search");
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        newJob();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newJob, router]);

  const { move: storeMove, createMany, update, remove, restore, refresh: refreshJobs } = store;

  /** Celebrate a new application, or soften a rejection. Returns false if there was nothing to say. */
  const announce = useCallback(
    (before: Pick<Job, "status" | "applied_on">, after: Job): boolean => {
      const s = latest.current.settings;
      if (s && !countsAsApplication(before) && countsAsApplication(after)) {
        const jobs = latest.current.jobs.some((j) => j.id === after.id)
          ? latest.current.jobs.map((j) => (j.id === after.id ? after : j))
          : [...latest.current.jobs, after];
        notify(`Applied to ${after.company}`, celebration(goalProgress(jobs, s.goal, s.sprintStart, todayLocal())));
        return true;
      }
      if (after.status === "closed" && before.status !== "closed" && countsAsApplication(after)) {
        notify(`${after.company} moved to Closed`, REJECTION_NOTE);
        return true;
      }
      return false;
    },
    [notify],
  );

  const move = useCallback(
    (job: Job, status: Status, placement: Placement) => {
      void storeMove(job.id, status, placement).then((moved) => {
        if (job.status !== status && !announce(job, moved)) notify(`${job.company} moved to ${STATUS_LABEL[status]}`);
      }, fail);
    },
    [storeMove, notify, announce, fail],
  );

  /** Copy a feed post onto the member's board (once). */
  const savePost = useCallback(
    (post: FeedPost, status: Status = "saved", placement: Placement = "top") => {
      const existing = latest.current.jobs.find((j) => j.source_post_id === post.id);
      if (existing) {
        openJob(existing);
        return;
      }
      void (async () => {
        try {
        const [created] = await createMany([
          {
            company: post.company,
            role: post.role,
            location: post.location,
            experience_required: post.experience_required,
            salary_range: post.salary_range,
            apply_link: post.apply_link,
            jd: post.jd,
            status,
            source_post_id: post.id,
          },
        ]);
        const job = placement === "top" ? created : await storeMove(created.id, status, placement);
        if (!announce({ status: "saved", applied_on: "" }, job)) {
          notify(`Saved ${post.company}`, "It's in your Saved list. Apply when you're ready.", { label: "Undo", onClick: () => void remove(job.id).catch(fail) });
        }
        } catch (e) {
          fail(e);
        }
      })();
    },
    [createMany, storeMove, remove, notify, announce, openJob, fail],
  );

  const applyWithResume = useCallback(
    async (post: FeedPost, docId: string) => {
      try {
        const existing = latest.current.jobs.find((j) => j.source_post_id === post.id);
        if (existing) {
          let job = await update(existing.id, { resume_doc_id: docId });
          if (job.status === "saved") job = await storeMove(job.id, "applied", "top");
          if (!announce(existing, job)) notify(`Resume linked to ${post.company}`, "Your board card shows which resume you sent.");
          return;
        }
        const [created] = await createMany([
          {
            company: post.company,
            role: post.role,
            location: post.location,
            experience_required: post.experience_required,
            salary_range: post.salary_range,
            apply_link: post.apply_link,
            jd: post.jd,
            status: "applied",
            source_post_id: post.id,
            resume_doc_id: docId,
          },
        ]);
        announce({ status: "saved", applied_on: "" }, created);
      } catch (e) {
        fail(e);
      }
    },
    [update, storeMove, createMany, announce, notify, fail],
  );

  // Keep the panels in step with the address: Back/Forward, and opening a bookmarked link.
  useEffect(() => {
    if (!dataReady) return;
    const sync = () => {
      const params = new URL(window.location.href).searchParams;
      const jobId = params.get("job");
      if (jobId === "new") setEditing((e) => (e?.mode === "create" ? e : { mode: "create", status: "saved" }));
      else if (jobId) {
        const job = latest.current.jobs.find((j) => j.id === jobId);
        setEditing(job ? { mode: "edit", job } : null);
      } else setEditing(null);
      setImporting((i) => (params.get("paste") ? (i ?? { text: "" }) : null));
      const postId = params.get("post");
      setViewingPost(postId ? (latest.current.posts.find((p) => p.id === postId) ?? null) : null);
    };
    const frame = requestAnimationFrame(sync);
    window.addEventListener("popstate", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", sync);
    };
  }, [dataReady]);

  const goToBoard = useCallback(
    (status: Status) => {
      setTab(status);
      setQuery("");
      if (window.location.pathname !== "/board") router.push("/board");
    },
    [router],
  );

  const addJobs = async (items: NewJob[]) => {
    try {
      await createMany(items);
    } catch (e) {
      fail(e);
      return;
    }
    closePanel();
    goToBoard("saved");
    notify(`Added ${items.length} ${items.length === 1 ? "job" : "jobs"} to Saved`, "They're at the top of your Saved column.");
  };


  // --- Admin actions -------------------------------------------------------
  const { publish, update: updateFeedPost, remove: removePost, restore: restorePost } = feed;

  const publishPosts = useCallback(
    async (items: NewPost[]) => {
      await publish(items, me?.name ?? "");
      notify(`Published ${items.length} ${items.length === 1 ? "job" : "jobs"}`, "Members now see them in their job feed.");
    },
    [publish, notify, me?.name],
  );

  const updatePost = useCallback(
    async (id: string, patch: PostPatch) => {
      await updateFeedPost(id, patch);
      notify("Post updated", "The job feed shows the new details.");
    },
    [updateFeedPost, notify],
  );

  /**
   * Delete a post for everyone. The server removes it from every member's Saved column; anyone
   * who already applied keeps their card. Undo puts both back.
   */
  const deletePost = useCallback(
    async (post: FeedPost) => {
      await removePost(post.id);
      await refreshJobs();
      notify(`Deleted the ${post.company} post`, "Removed from the feed. Anyone who applied keeps it on their board.", {
        label: "Undo",
        onClick: () => void restorePost(post.id).then(refreshJobs, fail),
      });
    },
    [removePost, restorePost, refreshJobs, notify, fail],
  );

  const value: AppContextValue = {
    me,
    profile,
    isAdmin,
    saveProfile: session.saveProfile,
    reloadSession: session.reload,
    jobs: store.jobs,
    ready: dataReady && !!profile?.onboarded,
    today,
    progress,
    setGoal,
    refreshJobs,
    posts: feed.posts,
    seenBefore: feed.seenBefore,
    savedFromFeed,
    matches,
    query,
    setQuery,
    tab,
    setTab,
    searchRef,
    openJob,
    newJob,
    openImport,
    move,
    savePost,
    applyWithResume,
    openPost,
    notify,
    fail,
    publishPosts,
    updatePost,
    deletePost,
  };

  if (session.state.status === "error") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg px-6 text-center">
        <div>
          <h1 className="text-lg font-semibold">Couldn&apos;t load VDSA Jobs</h1>
          <p className="mt-1 text-sm text-muted">{session.state.message}</p>
          <Button className="mt-4" variant="primary" onClick={() => void session.reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const onNew = () => newJob(pathname === "/board" ? tab : "saved");

  return (
    <AppContext.Provider value={value}>
      <div style={{ "--chrome": CHROME } as CSSProperties} className="flex min-h-dvh flex-col bg-bg">
        <TopNav isActive={isActive} onNew={onNew} onPaste={() => openImport()} me={me} isAdmin={isAdmin} bell={bell} feedCount={feed.posts.length} boardCount={store.jobs.length} />

        <main className="min-w-0 flex-1 md:px-2 md:pb-2">
          <div className="panel-glow flex min-h-dvh flex-col pb-24 md:min-h-[calc(100dvh-var(--chrome)+2px)] md:rounded-2xl md:border md:border-line md:pb-0">
            {/* Phone top bar */}
            <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
              <Brand />
              <div className="-mr-2 flex items-center">
                <button type="button" onClick={() => openImport()} aria-label="Paste job posts" className="rounded-lg p-2 text-muted hover:text-fg">
                  <ClipboardPaste className="size-[18px]" />
                </button>
                <BellMenu bell={bell} />
                <ProfileMenu me={me} isAdmin={isAdmin} compact />
              </div>
            </div>

            {children}
          </div>
        </main>

        {/* Phone bottom bar */}
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
        >
          <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
            <TabLink href="/" icon={<HomeIcon className="size-5" />} label="Home" active={isActive("/")} />
            <TabLink href="/for-you" icon={<Sparkles className="size-5" />} label="For you" active={isActive("/for-you")} />
            <button
              type="button"
              onClick={onNew}
              aria-label="New job"
              className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-fg shadow-primary active:scale-95"
            >
              <Plus className="size-5" />
            </button>
            <TabLink href="/board" icon={<Kanban className="size-5" />} label="Board" active={isActive("/board")} />
            <TabLink href="/resume" icon={<FileText className="size-5" />} label="Resume" active={isActive("/resume")} />
          </div>
        </nav>

        <PostDetailSheet
          post={viewingPost}
          match={viewingPost ? (matches.get(viewingPost.id) ?? null) : null}
          onClose={closePanel}
          onSave={(post, status) => {
            closePanel();
            savePost(post, status);
          }}
        />

        <ImportSheet open={!!importing} initialText={importing?.text} existing={store.jobs} onClose={closePanel} onAdd={addJobs} />

        <EditSheet
          target={editing}
          onClose={closePanel}
          onSave={async (draft, target) => {
            try {
              if (target.mode === "edit") {
                const saved = await update(target.job.id, draft);
                if (!announce(target.job, saved)) notify(`Saved changes to ${saved.company}`);
              } else {
                const [created] = await createMany([draft]);
                goToBoard(draft.status);
                if (!announce({ status: "saved", applied_on: "" }, created)) notify(`Added ${draft.company} to ${STATUS_LABEL[draft.status]}`);
              }
              closePanel();
            } catch (e) {
              fail(e);
            }
          }}
          onDelete={async (job) => {
            try {
              const removed = await remove(job.id);
              closePanel();
              notify(`Deleted ${job.company}`, "Removed from your board.", { label: "Undo", onClick: () => void restore(removed).catch(fail) });
            } catch (e) {
              fail(e);
            }
          }}
        />

        <Toast toast={toast} onDismiss={dismissToast} raised />
      </div>
    </AppContext.Provider>
  );
}

// ---------------------------------------------------------------------------

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 px-1.5">
      <span aria-hidden className="relative flex size-6 items-center justify-center rounded-md bg-primary text-[11px] font-bold tracking-tight text-primary-fg">
        V
        <span className="absolute -right-0.5 -top-0.5 size-2 rounded-[2px] bg-accent ring-2 ring-bg" />
      </span>
      <span className="text-[15px] font-semibold leading-none tracking-[-0.02em]">
        VDSA <span className="font-serif text-[18px] font-normal italic tracking-normal">jobs</span>
      </span>
    </Link>
  );
}

const MAIN_NAV = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/for-you", label: "For you", Icon: Sparkles },
  { href: "/feed", label: "Job feed", Icon: Newspaper },
  { href: "/board", label: "My board", Icon: Kanban },
  { href: "/resume", label: "Resume", Icon: FileText },
  { href: "/reach-out", label: "Reach out", Icon: Handshake },
] as const;

type Bell = ReturnType<typeof useNotifications>;

/** Brand left, pill navigation centred, actions right. Desktop only. */
function TopNav({
  isActive,
  onNew,
  onPaste,
  me,
  isAdmin,
  bell,
  feedCount,
  boardCount,
}: {
  isActive: (href: string) => boolean;
  onNew: () => void;
  onPaste: () => void;
  me: Me | null;
  isAdmin: boolean;
  bell: Bell;
  feedCount: number;
  boardCount: number;
}) {
  const counts: Record<string, number> = { "/feed": feedCount, "/board": boardCount };
  return (
    <header className="sticky top-0 z-20 hidden h-14 grid-cols-[auto_1fr_auto] items-center gap-3 bg-bg/85 px-4 backdrop-blur-md md:grid xl:grid-cols-[1fr_auto_1fr]">
      <Brand />
      <nav aria-label="Main" className="flex min-w-0 items-center gap-0.5 justify-self-center rounded-full border border-line bg-panel p-1 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
        {MAIN_NAV.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              title={label}
              className={cx(
                "flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors",
                active ? "bg-select text-select-fg" : "text-muted hover:bg-nav-hover hover:text-fg",
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span className={cx(!active && "hidden lg:inline")}>{label}</span>
              {counts[href] ? <span className={cx("hidden text-[11.5px] tabular-nums xl:inline", active ? "text-select-fg/60" : "text-subtle")}>{counts[href]}</span> : null}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          onClick={onPaste}
          title="Paste job posts"
          className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-muted transition-colors hover:bg-nav-hover hover:text-fg"
        >
          <ClipboardPaste className="size-4" />
          <span className="hidden xl:inline">Paste posts</span>
        </button>
        <button
          type="button"
          onClick={onNew}
          className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-fg shadow-primary transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-4" />
          <span className="hidden lg:inline">New job</span>
        </button>
        <BellMenu bell={bell} />
        <ProfileMenu me={me} isAdmin={isAdmin} />
      </div>
    </header>
  );
}

/** A click-away pop-over anchored under its button. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

const popClass = "absolute right-0 top-full z-40 mt-2 animate-fade-in rounded-xl border border-line bg-panel shadow-[0_12px_32px_-12px_rgba(16,24,40,0.3)]";

function BellMenu({ bell }: { bell: Bell }) {
  const { open, setOpen, ref } = usePopover();
  const router = useRouter();
  const go = (n: AppNotification) => {
    setOpen(false);
    if (n.href) router.push(n.href);
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) void bell.markRead();
        }}
        aria-label={bell.unread ? `Notifications, ${bell.unread} new` : "Notifications"}
        aria-expanded={open}
        className={cx("relative flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-nav-hover hover:text-fg", open && "bg-nav-hover text-fg")}
      >
        <Bell className="size-[18px] md:size-4" />
        {bell.unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
            {bell.unread > 9 ? "9+" : bell.unread}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className={cx(popClass, "w-[min(22rem,calc(100vw-2rem))] py-2")}>
          <p className="px-3.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Notifications</p>
          {bell.items.length === 0 ? (
            <p className="px-3.5 py-6 text-center text-[13px] text-muted">Nothing yet. Referral requests and job suggestions show up here.</p>
          ) : (
            <ul className="scroll-thin max-h-[60vh] overflow-y-auto">
              {bell.items.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => go(n)} className="flex w-full gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-nav-hover">
                    <span className={cx("mt-1.5 size-1.5 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-accent")} />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium leading-5">{n.title}</span>
                      {n.body && <span className="block text-[12.5px] leading-5 text-muted">{n.body}</span>}
                      <span className="block text-[11.5px] text-subtle">{timeAgo(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ me, isAdmin, compact }: { me: Me | null; isAdmin: boolean; compact?: boolean }) {
  const { open, setOpen, ref } = usePopover();
  const router = useRouter();
  const initials = (me?.name || me?.email || "?")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const item = "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-fg transition-colors hover:bg-nav-hover";
  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Your profile and settings"
        aria-expanded={open}
        className="flex items-center gap-1 rounded-full p-0.5 pr-1 transition-colors hover:bg-nav-hover"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-[11px] font-semibold text-fg ring-1 ring-line">{initials}</span>
        {!compact && <ChevronDown className="size-3.5 text-subtle" />}
      </button>
      {open && (
        <div role="menu" className={cx(popClass, "w-64 p-1.5")}>
          <div className="px-2.5 pb-2 pt-1.5">
            <p className="truncate text-[13px] font-semibold">{me?.name ? me.name : "Member"}</p>
            <p className="truncate text-[12px] text-muted">{me?.email}</p>
          </div>
          <div className="my-1 h-px bg-line" />
          <Link href="/profile" onClick={close} className={item} role="menuitem">
            <UserRound className="size-4 text-subtle" /> My profile
          </Link>
          <Link href="/resume" onClick={close} className={item} role="menuitem">
            <FileText className="size-4 text-subtle" /> Resume &amp; skills
          </Link>
          <Link href="/feed" onClick={close} className={cx(item, "md:hidden")} role="menuitem">
            <Newspaper className="size-4 text-subtle" /> Job feed
          </Link>
          <Link href="/reach-out" onClick={close} className={cx(item, "md:hidden")} role="menuitem">
            <Handshake className="size-4 text-subtle" /> Reach out
          </Link>
          {isAdmin && (
            <Link href="/admin" onClick={close} className={item} role="menuitem">
              <ShieldCheck className="size-4 text-subtle" /> Admin
            </Link>
          )}
          <div className="my-1 h-px bg-line" />
          <div className="py-1.5">
            <ThemePicker />
          </div>
          <div className="my-1 h-px bg-line" />
          <button type="button" role="menuitem" className={item} onClick={() => void signOut((p) => router.replace(p))}>
            <LogOut className="size-4 text-subtle" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function ThemePicker({ compact }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <div className={cx("flex items-center", compact ? "mr-1 gap-1" : "gap-2 px-2.5")}>
      {!compact && <span className="mr-auto text-[12px] text-subtle">Theme</span>}
      <div role="radiogroup" aria-label="Colour theme" className="flex items-center gap-1">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={theme === t.id}
            aria-label={`${t.label} theme`}
            title={t.label}
            onClick={() => setTheme(t.id)}
            className={cx(
              "flex size-6 items-center justify-center rounded-full transition-shadow",
              theme === t.id ? "ring-2 ring-line-strong" : "hover:ring-2 hover:ring-line",
            )}
          >
            <span className="size-3.5 rounded-full" style={{ background: t.swatch }} />
          </button>
        ))}
      </div>
    </div>
  );
}


function TabLink({ href, icon, label, active }: { href: string; icon: ReactNode; label: string; active?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx("flex w-14 flex-col items-center gap-1 py-1 text-[11px] font-medium transition-colors", active ? "text-accent" : "text-subtle")}
    >
      {icon}
      {label}
    </Link>
  );
}

/** First name for greetings, or "" before the profile has one. */
export const useFirstName = () => firstName(useApp().profile?.name ?? "");
