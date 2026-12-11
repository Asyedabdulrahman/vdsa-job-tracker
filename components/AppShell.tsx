"use client";

import { ClipboardPaste, Home as HomeIcon, Kanban, Newspaper, Palette, PanelBottom, PanelLeft, PanelLeftClose, PanelLeftOpen, PanelTop, Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { todayLocal } from "@/lib/date";
import type { FeedPost, NewPost, PostPatch } from "@/lib/feed";
import { celebration, goalProgress, REJECTION_NOTE, type GoalProgress } from "@/lib/goals";
import { countsAsApplication } from "@/lib/jobs";
import { useGoalSettings, type GoalSettings } from "@/lib/settings";
import { clampWidth, SIDEBAR_DEFAULT, useSidebar } from "@/lib/sidebar";
import { CHROME, LAYOUTS, useLayout, type LayoutId } from "@/lib/layout";
import { THEMES, useTheme } from "@/lib/theme";

const RAIL_WIDTH = 48;
import type { NewJob, Placement } from "@/lib/store";
import { STATUS_LABEL, type Job, type Status } from "@/lib/types";
import { useFeed } from "@/lib/useFeed";
import { useJobs } from "@/lib/useJobs";
import { useToday } from "@/lib/useToday";
import { EditSheet, type EditTarget } from "./EditSheet";
import { ImportSheet } from "./ImportSheet";
import { PostDetailSheet } from "./PostDetailSheet";
import { Toast, cx, type ToastData } from "./ui";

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

/** Shown as the poster until sign-in arrives in step 2. */
const ADMIN_NAME = "VDSA Admin";

interface AppContextValue {
  jobs: Job[];
  /** Jobs and feed have loaded from storage (always false while rendering on the server). */
  ready: boolean;
  today: string;
  progress: GoalProgress | null;
  setGoal: (goal: number) => void;

  posts: FeedPost[];
  seenBefore: string | null;
  /** Feed post id → the member's job saved from it. */
  savedFromFeed: Map<string, Job>;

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
  /** Show a feed post's full details, or the member's own copy if it's already on their board. */
  openPost: (post: FeedPost) => void;
  notify: (title: string, detail?: string, action?: ToastData["action"]) => void;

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
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const store = useJobs();
  const feed = useFeed();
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
  const { settings, setGoal } = useGoalSettings(today);
  const progress = useMemo(
    () => (settings && today ? goalProgress(store.jobs, settings.goal, settings.sprintStart, today) : null),
    [store.jobs, settings, today],
  );

  // Latest jobs/settings for messages computed after an async change.
  const latest = useRef<{ jobs: Job[]; posts: FeedPost[]; settings: GoalSettings | null }>({ jobs: [], posts: [], settings: null });
  useEffect(() => {
    latest.current = { jobs: store.jobs, posts: feed.posts, settings };
  }, [store.jobs, feed.posts, settings]);

  const notify = useCallback(
    (title: string, detail?: string, action?: ToastData["action"]) => setToast({ id: Date.now(), title, detail, action }),
    [],
  );
  const dismissToast = useCallback(() => setToast(null), []);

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

  const { move: storeMove, createMany, update, remove, restore } = store;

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
      });
    },
    [storeMove, notify, announce],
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
          notify(`Saved ${post.company}`, "It's in your Saved list. Apply when you're ready.", { label: "Undo", onClick: () => void remove(job.id) });
        }
      })();
    },
    [createMany, storeMove, remove, notify, announce, openJob],
  );

  // Keep the panels in step with the address: Back/Forward, and opening a bookmarked link.
  useEffect(() => {
    if (!store.ready || !feed.ready) return;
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
  }, [store.ready, feed.ready]);

  const goToBoard = useCallback(
    (status: Status) => {
      setTab(status);
      setQuery("");
      if (window.location.pathname !== "/board") router.push("/board");
    },
    [router],
  );

  const addJobs = async (items: NewJob[]) => {
    await createMany(items);
    closePanel();
    goToBoard("saved");
    notify(`Added ${items.length} ${items.length === 1 ? "job" : "jobs"} to Saved`, "They're at the top of your Saved column.");
  };


  // --- Admin actions -------------------------------------------------------
  const { publish, update: updateFeedPost, remove: removePost, restore: restorePost } = feed;

  const publishPosts = useCallback(
    async (items: NewPost[]) => {
      await publish(items, ADMIN_NAME);
      notify(`Published ${items.length} ${items.length === 1 ? "job" : "jobs"}`, "Members now see them in their job feed.");
    },
    [publish, notify],
  );

  const updatePost = useCallback(
    async (id: string, patch: PostPatch) => {
      await updateFeedPost(id, patch);
      notify("Post updated", "The job feed shows the new details.");
    },
    [updateFeedPost, notify],
  );

  /**
   * Delete a post for everyone. Members who only saved it lose it from Saved; anyone who already
   * applied keeps their card. (Step 2 does the same on the server for every member.)
   */
  const deletePost = useCallback(
    async (post: FeedPost) => {
      await removePost(post.id);
      const dropped = latest.current.jobs.filter((j) => j.source_post_id === post.id && j.status === "saved");
      const removed = await Promise.all(dropped.map((j) => remove(j.id)));
      notify(`Deleted the ${post.company} post`, "Removed from the feed. Anyone who applied keeps it on their board.", {
        label: "Undo",
        onClick: () => {
          void restorePost(post.id);
          for (const j of removed) void restore(j);
        },
      });
    },
    [removePost, restorePost, remove, restore, notify],
  );

  const value: AppContextValue = {
    jobs: store.jobs,
    ready: store.ready && feed.ready,
    today,
    progress,
    setGoal,
    posts: feed.posts,
    seenBefore: feed.seenBefore,
    savedFromFeed,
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
    openPost,
    notify,
    publishPosts,
    updatePost,
    deletePost,
  };

  const sidebar = useSidebar();
  const { layout } = useLayout();
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const { setWidth: saveWidth, setCollapsed, collapsed } = sidebar;
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebar.width;
    let latestW = startW;
    const onMove = (ev: PointerEvent) => {
      latestW = clampWidth(startW + ev.clientX - startX);
      setDragWidth(latestW);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      saveWidth(latestW);
      setDragWidth(null);
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // "[" toggles the sidebar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (layout !== "sidebar") return;
      if (e.key !== "[" || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setCollapsed(!collapsed);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed, setCollapsed, layout]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const nav = { isActive, onNew: () => newJob(pathname === "/board" ? tab : "saved"), onPaste: () => openImport(), feedCount: feed.posts.length, boardCount: store.jobs.length };

  return (
    <AppContext.Provider value={value}>
      <div style={{ "--chrome": CHROME[layout] } as CSSProperties} className={cx("flex min-h-dvh bg-bg", layout === "topbar" && "md:flex-col")}>
        {layout === "topbar" && <TopNav {...nav} />}
        {/* Desktop side menu: slides closed to a slim rail, and resizes by dragging its edge. */}
        {layout === "sidebar" && (
        <aside
          style={{ width: sidebar.collapsed ? RAIL_WIDTH : (dragWidth ?? sidebar.width) }}
          className={cx(
            "sticky top-0 hidden h-dvh shrink-0 overflow-hidden md:block",
            dragWidth === null && "transition-[width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none",
          )}
        >
          <div
            inert={sidebar.collapsed}
            style={{ width: dragWidth ?? sidebar.width }}
            className={cx(
              "scroll-thin flex h-full flex-col overflow-y-auto overflow-x-hidden px-3 py-4 transition-opacity duration-200",
              sidebar.collapsed && "opacity-0",
            )}
          >
            <div className="flex items-center justify-between">
              <Brand />
              <button
                type="button"
                onClick={() => sidebar.setCollapsed(true)}
                aria-label="Hide sidebar"
                title="Hide sidebar  ( [ )"
                className="-mr-1 flex size-8 items-center justify-center rounded-lg text-subtle transition-colors hover:bg-black/[0.05] hover:text-fg"
              >
                <PanelLeftClose className="size-[18px]" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => newJob()}
              className="mt-5 flex h-9 items-center gap-2 rounded-lg border border-line bg-panel px-2.5 text-[13px] font-medium text-fg shadow-sm transition-colors hover:border-line-strong"
            >
              <Plus className="size-4" />
              New job
              <kbd className="ml-auto rounded border border-line bg-surface px-1.5 font-mono text-[10px] text-muted">N</kbd>
            </button>

            <nav className="mt-4 flex flex-col gap-0.5" aria-label="Main">
              <NavLink href="/" icon={<HomeIcon className="size-4" />} label="Home" active={isActive("/")} />
              <NavLink href="/feed" icon={<Newspaper className="size-4" />} label="Job feed" active={isActive("/feed")} count={feed.posts.length || undefined} />
              <NavLink href="/board" icon={<Kanban className="size-4" />} label="My board" active={isActive("/board")} count={store.jobs.length || undefined} />
            </nav>
            <div className="my-3 h-px bg-line" />
            <nav className="flex flex-col gap-0.5" aria-label="Actions">
              <NavButton icon={<ClipboardPaste className="size-4" />} label="Paste job posts" onClick={() => openImport()} />
            </nav>
            <div className="my-3 h-px bg-line" />
            <nav className="flex flex-col gap-0.5" aria-label="Admin">
              <NavLink href="/admin" icon={<ShieldCheck className="size-4" />} label="Admin" active={isActive("/admin")} />
            </nav>
            <div className="mt-auto flex flex-col gap-2 pt-4">
              <LayoutPicker />
              <ThemePicker />
              <p className="mt-3 px-2.5 text-[11.5px] leading-5 text-subtle">Preview · data is saved on this device.</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => sidebar.setCollapsed(false)}
            aria-label="Show sidebar"
            title="Show sidebar  ( [ )"
            tabIndex={sidebar.collapsed ? 0 : -1}
            aria-hidden={!sidebar.collapsed}
            className={cx(
              "absolute left-2 top-3.5 flex size-8 items-center justify-center rounded-lg text-muted transition-[opacity,background-color,color] duration-200 hover:bg-black/[0.05] hover:text-fg",
              sidebar.collapsed ? "opacity-100 delay-100" : "pointer-events-none opacity-0",
            )}
          >
            <PanelLeftOpen className="size-[18px]" />
          </button>

          {!sidebar.collapsed && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize sidebar"
              aria-valuenow={sidebar.width}
              tabIndex={0}
              title="Drag to resize · double-click to reset"
              onPointerDown={startResize}
              onDoubleClick={() => sidebar.setWidth(SIDEBAR_DEFAULT)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  sidebar.setWidth(sidebar.width + (e.key === "ArrowRight" ? 16 : -16));
                }
              }}
              className="group absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none outline-none"
            >
              <span className="absolute inset-y-0 right-0.5 w-0.5 rounded-full bg-transparent transition-colors group-hover:bg-line-strong group-focus-visible:bg-accent/60 group-active:bg-accent/60" />
            </div>
          )}
        </aside>
        )}

        {/* Main raised panel */}
        <main className={cx("min-w-0 flex-1", layout === "sidebar" ? "md:py-2 md:pr-2" : layout === "topbar" ? "md:px-2 md:pb-2" : "md:px-2 md:pb-[5.5rem] md:pt-2")}>
          <div className="panel-glow flex min-h-dvh flex-col pb-24 md:min-h-[calc(100dvh-var(--chrome)+2px)] md:rounded-2xl md:border md:border-line md:pb-0">
            {/* Phone top bar */}
            <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
              <Brand />
              <div className="-mr-2 flex items-center">
                <ThemePicker compact />
                <button type="button" onClick={() => openImport()} aria-label="Paste job posts" className="rounded-lg p-2 text-muted hover:text-fg">
                  <ClipboardPaste className="size-[18px]" />
                </button>
                <Link href="/admin" aria-label="Admin" className="rounded-lg p-2 text-muted hover:text-fg">
                  <ShieldCheck className="size-[18px]" />
                </Link>
              </div>
            </div>

            {children}
          </div>
        </main>

        {layout === "dock" && <Dock {...nav} />}

        {/* Phone bottom bar */}
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
        >
          <div className="mx-auto flex h-16 max-w-md items-center justify-around px-4">
            <TabLink href="/" icon={<HomeIcon className="size-5" />} label="Home" active={isActive("/")} />
            <TabLink href="/feed" icon={<Newspaper className="size-5" />} label="Feed" active={isActive("/feed")} />
            <button
              type="button"
              onClick={() => newJob(pathname === "/board" ? tab : "saved")}
              aria-label="New job"
              className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-fg shadow-lg shadow-accent/30 active:scale-95"
            >
              <Plus className="size-5" />
            </button>
            <TabLink href="/board" icon={<Kanban className="size-5" />} label="Board" active={isActive("/board")} />
          </div>
        </nav>

        <PostDetailSheet
          post={viewingPost}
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
            if (target.mode === "edit") {
              const saved = await update(target.job.id, draft);
              if (!announce(target.job, saved)) notify(`Saved changes to ${saved.company}`);
            } else {
              const [created] = await createMany([draft]);
              goToBoard(draft.status);
              if (!announce({ status: "saved", applied_on: "" }, created)) notify(`Added ${draft.company} to ${STATUS_LABEL[draft.status]}`);
            }
            closePanel();
          }}
          onDelete={async (job) => {
            const removed = await remove(job.id);
            closePanel();
            notify(`Deleted ${job.company}`, "Removed from your board.", { label: "Undo", onClick: () => void restore(removed) });
          }}
        />

        <Toast toast={toast} onDismiss={dismissToast} raised />
      </div>
    </AppContext.Provider>
  );
}

// ---------------------------------------------------------------------------

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 px-1.5">
      <span aria-hidden className="flex size-6 items-center justify-center rounded-md bg-accent text-[11px] font-bold tracking-tight text-accent-fg shadow-sm shadow-accent/30">
        V
      </span>
      <span className="text-[15px] font-semibold leading-none tracking-[-0.02em]">VDSA Jobs</span>
    </Link>
  );
}

interface NavProps {
  isActive: (href: string) => boolean;
  onNew: () => void;
  onPaste: () => void;
  feedCount: number;
  boardCount: number;
}

const MAIN_NAV = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/feed", label: "Job feed", Icon: Newspaper },
  { href: "/board", label: "My board", Icon: Kanban },
  { href: "/admin", label: "Admin", Icon: ShieldCheck },
] as const;

/** Layout B: brand left, pill navigation centred, actions right. Desktop only. */
function TopNav({ isActive, onNew, onPaste, feedCount, boardCount }: NavProps) {
  const counts: Record<string, number> = { "/feed": feedCount, "/board": boardCount };
  return (
    <header className="sticky top-0 z-20 hidden h-14 grid-cols-[1fr_auto_1fr] items-center gap-4 bg-bg/85 px-4 backdrop-blur-md md:grid">
      <Brand />
      <nav aria-label="Main" className="flex items-center gap-0.5 rounded-full border border-line bg-panel p-1 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
        {MAIN_NAV.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors",
                active ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-nav-hover hover:text-fg",
              )}
            >
              <Icon className="size-4" />
              {label}
              {counts[href] ? <span className={cx("text-[11.5px] tabular-nums", active ? "text-accent-ink/70" : "text-subtle")}>{counts[href]}</span> : null}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onPaste}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-muted transition-colors hover:bg-nav-hover hover:text-fg"
        >
          <ClipboardPaste className="size-4" />
          Paste posts
        </button>
        <AppearanceMenu />
        <button
          type="button"
          onClick={onNew}
          className="ml-1 flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-accent-fg shadow-[0_1px_2px_rgba(16,24,40,0.08)] transition-colors hover:bg-accent-ink"
        >
          <Plus className="size-4" />
          New job
        </button>
      </div>
    </header>
  );
}

/** Layout C: a floating dock at the bottom of the screen. Icons lift on hover and show their name. Desktop only. */
function Dock({ isActive, onNew, onPaste }: NavProps) {
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-4 left-1/2 z-30 hidden -translate-x-1/2 items-end gap-1 rounded-2xl border border-line bg-panel/85 p-1.5 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.3)] backdrop-blur-xl md:flex"
    >
      <Link href="/" aria-label="VDSA Jobs home" className="flex size-11 items-center justify-center">
        <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-accent text-[13px] font-bold text-accent-fg">
          V
        </span>
      </Link>
      <span aria-hidden className="mx-1 h-11 w-px self-center bg-line" />
      {MAIN_NAV.map(({ href, label, Icon }) => (
        <DockItem key={href} label={label} active={isActive(href)} href={href}>
          <Icon className="size-[19px]" />
        </DockItem>
      ))}
      <DockItem label="Paste job posts" onClick={onPaste}>
        <ClipboardPaste className="size-[19px]" />
      </DockItem>
      <span aria-hidden className="mx-1 h-11 w-px self-center bg-line" />
      <AppearanceMenu up />
      <button
        type="button"
        onClick={onNew}
        aria-label="New job"
        title="New job  (N)"
        className="ml-0.5 flex h-11 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-[13px] font-medium text-accent-fg shadow-[0_1px_2px_rgba(16,24,40,0.08)] transition-colors hover:bg-accent-ink"
      >
        <Plus className="size-4" />
        New job
      </button>
    </nav>
  );
}

function DockItem({ label, active, href, onClick, children }: { label: string; active?: boolean; href?: string; onClick?: () => void; children: ReactNode }) {
  const cls = cx(
    "relative flex size-11 items-center justify-center rounded-xl transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-1 hover:scale-110 motion-reduce:hover:transform-none",
    active ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-nav-hover hover:text-fg",
  );
  const inner = (
    <>
      {children}
      {active && <span aria-hidden className="absolute -bottom-0.5 size-1 rounded-full bg-accent" />}
    </>
  );
  return (
    <span className="group relative">
      {href ? (
        <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} className={cls}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} aria-label={label} className={cls}>
          {inner}
        </button>
      )}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-full left-1/2 mb-2.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-toast px-2 py-1 text-[11.5px] font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

const LAYOUT_ICON: Record<LayoutId, typeof PanelLeft> = { sidebar: PanelLeft, topbar: PanelTop, dock: PanelBottom };

/** Layout switcher: three icons (sidebar, top bar, dock). */
function LayoutPicker() {
  const { layout, setLayout } = useLayout();
  return (
    <div className="flex items-center gap-2 px-2.5">
      <span className="mr-auto text-[12px] text-subtle">Layout</span>
      <div role="radiogroup" aria-label="Layout" className="flex items-center gap-0.5 rounded-lg bg-surface-2 p-0.5 ring-1 ring-line">
        {LAYOUTS.map((l) => {
          const Icon = LAYOUT_ICON[l.id];
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={layout === l.id}
              aria-label={`${l.label} layout`}
              title={`${l.label}: ${l.hint}`}
              onClick={() => setLayout(l.id)}
              className={cx(
                "flex h-6 w-7 items-center justify-center rounded-md transition-colors",
                layout === l.id ? "bg-panel text-accent shadow-sm" : "text-subtle hover:text-fg",
              )}
            >
              <Icon className="size-3.5" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A small "Appearance" pop-over with the layout and theme pickers (used by the top bar and dock). */
function AppearanceMenu({ up }: { up?: boolean }) {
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
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Appearance"
        aria-expanded={open}
        title="Appearance"
        className={cx(
          "flex items-center justify-center text-muted transition-colors hover:bg-nav-hover hover:text-fg",
          up ? "size-11 rounded-xl" : "size-8 rounded-lg",
          open && "bg-nav-hover text-fg",
        )}
      >
        <Palette className={up ? "size-[19px]" : "size-4"} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Appearance"
          className={cx(
            "absolute right-0 z-40 flex w-64 animate-fade-in flex-col gap-2.5 rounded-xl border border-line bg-panel py-3 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.3)]",
            up ? "bottom-full mb-3" : "top-full mt-2",
          )}
        >
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Appearance</p>
          <LayoutPicker />
          <ThemePicker />
        </div>
      )}
    </div>
  );
}

/** Colour-theme switcher: one dot per look. Full row with a label in the sidebar, dots only on phones. */
function ThemePicker({ compact }: { compact?: boolean }) {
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

const navClass = (active?: boolean) =>
  cx(
    "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors disabled:opacity-40",
    active ? "bg-panel font-medium text-fg shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-line" : "text-muted hover:bg-nav-hover hover:text-fg",
  );

function NavLink({ href, icon, label, active, count }: { href: string; icon: ReactNode; label: string; active?: boolean; count?: number }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={navClass(active)}>
      <span className={active ? "text-accent" : "text-subtle"}>{icon}</span>
      {label}
      {count !== undefined && <span className="ml-auto text-xs tabular-nums text-subtle">{count}</span>}
    </Link>
  );
}

function NavButton({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={navClass(false)}>
      <span className="text-subtle">{icon}</span>
      {label}
    </button>
  );
}

function TabLink({ href, icon, label, active }: { href: string; icon: ReactNode; label: string; active?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx("flex w-16 flex-col items-center gap-1 py-1 text-[11px] font-medium transition-colors", active ? "text-accent" : "text-subtle")}
    >
      {icon}
      {label}
    </Link>
  );
}
