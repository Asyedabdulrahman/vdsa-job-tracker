"use client";

import {
  ArrowLeft,
  Check,
  Columns2,
  Download,
  History,
  LayoutPanelLeft,
  LayoutTemplate,
  Loader2,
  PanelLeft,
  PanelLeftClose,
  Send,
  Star,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { parseOutline } from "@/lib/latex/outline";
import { stripLatex } from "@/lib/latex/strip";
import { LATEX_TEMPLATES } from "@/lib/latex/templates";
import type {
  CompileSummaryDTO,
  CompilerKind,
  ProjectFileDTO,
  ProjectMetaDTO,
  VersionSummaryDTO,
} from "@/lib/latex/types";
import { extractRequirements, scoreMatch } from "@/lib/match";
import { matchProfileOf } from "@/lib/profile";
import { findSkills } from "@/lib/skills";
import { useApp } from "../AppShell";
import { MatchBadge } from "../Match";
import { Button, cx } from "../ui";
import { DiagnosticsDrawer, HistoryDrawer } from "./Drawers";
import { FileOutline } from "./FileOutline";
import { FileTree } from "./FileTree";
import { LatexEditor, type LatexEditorHandle } from "./LatexEditor";
import { PdfPreview } from "./PdfPreview";

type LayoutMode = "split" | "editor" | "pdf";
type MobilePane = "files" | "editor" | "pdf";
type SaveState = "saved" | "saving" | "error";

interface ProjectPayload {
  project: ProjectMetaDTO;
  files: ProjectFileDTO[];
  lastCompile: CompileSummaryDTO | null;
}

export function ResumeIDE() {
  const { id } = useParams<{ id: string }>();
  const { posts, profile, fail, notify, applyWithResume, savedFromFeed } = useApp();

  const [project, setProject] = useState<ProjectMetaDTO | null>(null);
  const [files, setFiles] = useState<ProjectFileDTO[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [compile, setCompile] = useState<CompileSummaryDTO | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(() => new Set());
  const [missing, setMissing] = useState(false);

  const [editorMode, setEditorMode] = useState<"code" | "visual">("code");
  const [layout, setLayout] = useState<LayoutMode>("split");
  const [mobilePane, setMobilePane] = useState<MobilePane>("editor");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [diagOpen, setDiagOpen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<VersionSummaryDTO[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [cursorLine, setCursorLine] = useState(1);
  const [titleDraft, setTitleDraft] = useState("");
  const [uploadedPdfUrl, setUploadedPdfUrl] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [showUploaded, setShowUploaded] = useState(false);

  const editorRef = useRef<LatexEditorHandle>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const compileTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const compileSeq = useRef(0);
  const latestAcceptedCompileSeq = useRef(0);
  const filesRef = useRef<ProjectFileDTO[]>([]);
  const projectRef = useRef<ProjectMetaDTO | null>(null);

  useEffect(() => {
    filesRef.current = files;
    projectRef.current = project;
  }, [files, project]);

  useEffect(() => {
    let live = true;
    api<ProjectPayload>(`/api/resume-docs/${id}/project`)
      .then((data) => {
        if (!live) return;
        setProject(data.project);
        setTitleDraft(data.project.title);
        setFiles(data.files);
        setCompile(data.lastCompile);
        const mainFile = data.files.find((f) => f.path === data.project.mainFilePath && f.kind === "file");
        const fallback = data.files.find((f) => f.kind === "file" && !f.isBinary);
        setActiveFileId((cur) => (cur && data.files.some((f) => f.id === cur) ? cur : (mainFile?.id ?? fallback?.id ?? null)));
      })
      .catch((e) => {
        if (!live) return;
        setMissing(true);
        fail(e);
      });
    return () => {
      live = false;
    };
  }, [id, fail]);

  useEffect(() => {
    let live = true;
    api<{ resume: { id: string } | null }>("/api/resume")
      .then((r) => {
        if (live && r.resume) {
          setUploadedPdfUrl(`/api/resume/file?v=${encodeURIComponent(r.resume.id)}`);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const handleUploadPdf = async (file: File) => {
    if (file.type && file.type !== "application/pdf") {
      return fail(new Error("Please upload your resume as a PDF."));
    }
    if (file.size > 5 * 1024 * 1024) {
      return fail(new Error("Please upload a PDF under 5 MB."));
    }
    setUploadingPdf(true);
    const form = new FormData();
    form.set("file", file);
    try {
      const res = await api<{ resume: { id: string; fileName: string } }>("/api/resume", { form });
      setUploadedPdfUrl(`/api/resume/file?v=${encodeURIComponent(res.resume.id)}`);
      setShowUploaded(true);
      notify("Uploaded resume PDF", `Now showing exact "${res.resume.fileName}". Toggle PDF/LaTeX anytime.`);
    } catch (e) {
      fail(e);
    } finally {
      setUploadingPdf(false);
    }
  };

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) ?? null,
    [files, activeFileId],
  );

  const mainFile = useMemo(
    () => files.find((f) => f.path === project?.mainFilePath) ?? activeFile,
    [files, project?.mainFilePath, activeFile],
  );

  const outlineItems = useMemo(
    () => (activeFile && !activeFile.isBinary && activeFile.path.endsWith(".tex") ? parseOutline(activeFile.textContent ?? "") : []),
    [activeFile],
  );

  // Live VDSA job match score calculated from stripped LaTeX
  const post = project?.postId ? posts.find((p) => p.id === project.postId) : undefined;
  const match = useMemo(() => {
    if (!post || !profile) return null;
    const req = post.requirements ?? extractRequirements(post);
    const allTex = files
      .filter((f) => f.kind === "file" && !f.isBinary && f.path.endsWith(".tex"))
      .map((f) => stripLatex(f.textContent ?? ""))
      .join("\n");
    return scoreMatch(req, { ...matchProfileOf(profile), skills: findSkills(allTex) });
  }, [post, profile, files]);

  const runCompile = useCallback(async () => {
    const seq = ++compileSeq.current;
    setCompiling(true);
    try {
      const { compile: result } = await api<{ compile: CompileSummaryDTO }>(`/api/resume-docs/${id}/compile`, {
        method: "POST",
      });
      // Stale-compile discard guard (TLA+ MonotonicDisplayedRev)
      if (seq < latestAcceptedCompileSeq.current) return;
      latestAcceptedCompileSeq.current = seq;
      setCompile(result);
      if (result.errorCount > 0) setDiagOpen(true);
    } catch (e) {
      fail(e);
    } finally {
      if (seq === compileSeq.current) setCompiling(false);
    }
  }, [id, fail]);

  // Initial compile once project loads if no compile exists yet
  const initialCompiled = useRef(false);
  useEffect(() => {
    if (!project || initialCompiled.current || compile) return;
    initialCompiled.current = true;
    const t = setTimeout(() => {
      void runCompile();
    }, 0);
    return () => clearTimeout(t);
  }, [project, compile, runCompile]);

  const flushSave = useCallback(
    async (fileId: string, text: string, expectedRev: number) => {
      setSaveState("saving");
      try {
        const res = await api<{ file: ProjectFileDTO; currentRev: number; mainFilePath: string }>(
          `/api/resume-docs/${id}/files/${fileId}`,
          { method: "PUT", body: { textContent: text, expectedRev } },
        );
        setFiles((list) =>
          list.map((f) => (f.id === fileId ? { ...f, rev: res.file.rev, sizeBytes: res.file.sizeBytes, updatedAt: res.file.updatedAt } : f)),
        );
        setProject((p) => (p ? { ...p, currentRev: res.currentRev, mainFilePath: res.mainFilePath } : p));
        setDirtyIds((prev) => {
          const next = new Set(prev);
          next.delete(fileId);
          return next;
        });
        setSaveState("saved");

        if (projectRef.current?.autoCompile) {
          if (compileTimer.current) clearTimeout(compileTimer.current);
          compileTimer.current = setTimeout(() => {
            void runCompile();
          }, 900);
        }
      } catch (e) {
        setSaveState("error");
        fail(e);
      }
    },
    [id, fail, runCompile],
  );

  const handleEditContent = useCallback(
    (nextText: string) => {
      if (!activeFile || activeFile.isBinary || activeFile.kind === "folder") return;
      const fileId = activeFile.id;
      const expectedRev = activeFile.rev;

      setFiles((list) => list.map((f) => (f.id === fileId ? { ...f, textContent: nextText } : f)));
      setDirtyIds((prev) => new Set(prev).add(fileId));
      setSaveState("saving");

      const prevTimer = saveTimers.current.get(fileId);
      if (prevTimer) clearTimeout(prevTimer);
      const t = setTimeout(() => {
        saveTimers.current.delete(fileId);
        void flushSave(fileId, nextText, expectedRev);
      }, 650);
      saveTimers.current.set(fileId, t);
    },
    [activeFile, flushSave],
  );

  const saveTitle = async () => {
    if (!project) return;
    const t = titleDraft.trim();
    if (!t || t === project.title) return setTitleDraft(project.title);
    try {
      const { project: updated } = await api<{ project: ProjectMetaDTO }>(`/api/resume-docs/${id}/project`, {
        method: "PATCH",
        body: { title: t },
      });
      setProject(updated);
    } catch (e) {
      fail(e);
    }
  };

  const patchProject = async (patch: Partial<Pick<ProjectMetaDTO, "compiler" | "autoCompile" | "isBase" | "mainFilePath">>) => {
    try {
      const { project: updated } = await api<{ project: ProjectMetaDTO }>(`/api/resume-docs/${id}/project`, {
        method: "PATCH",
        body: patch,
      });
      setProject(updated);
      if (patch.compiler || patch.mainFilePath) void runCompile();
    } catch (e) {
      fail(e);
    }
  };

  const handleCreateFile = async (path: string, kind: "file" | "folder") => {
    try {
      const res = await api<{ file: ProjectFileDTO; currentRev: number }>(`/api/resume-docs/${id}/files`, {
        method: "POST",
        body: { path, kind, textContent: kind === "file" ? "" : undefined },
      });
      setFiles((list) => [...list, res.file]);
      setProject((p) => (p ? { ...p, currentRev: res.currentRev } : p));
      if (res.file.kind === "file" && !res.file.isBinary) {
        setActiveFileId(res.file.id);
        setMobilePane("editor");
      }
    } catch (e) {
      fail(e);
    }
  };

  const handleUploadFile = async (file: File, folder: string) => {
    const form = new FormData();
    form.set("file", file);
    if (folder) form.set("folder", folder);
    try {
      const res = await api<{ file: ProjectFileDTO; currentRev: number }>(`/api/resume-docs/${id}/files`, { form });
      setFiles((list) => [...list, res.file]);
      setProject((p) => (p ? { ...p, currentRev: res.currentRev } : p));
      notify(`Uploaded ${res.file.path}`);
    } catch (e) {
      fail(e);
    }
  };

  const handleImportArchive = async (file: File) => {
    const form = new FormData();
    form.set("file", file);
    try {
      const res = await api<{ added: string[]; project: ProjectMetaDTO; files: ProjectFileDTO[]; lastCompile: CompileSummaryDTO | null }>(
        `/api/resume-docs/${id}/import`,
        { form },
      );
      setProject(res.project);
      setFiles(res.files);
      setCompile(res.lastCompile);
      const nextMain = res.files.find((f) => f.path === res.project.mainFilePath);
      if (nextMain) setActiveFileId(nextMain.id);
      notify(`Imported ${res.added.length} file(s)`);
      void runCompile();
    } catch (e) {
      fail(e);
    }
  };

  const handleRenameFile = async (f: ProjectFileDTO, newPath: string) => {
    try {
      const res = await api<{ file: ProjectFileDTO; currentRev: number; mainFilePath: string }>(
        `/api/resume-docs/${id}/files/${f.id}`,
        { method: "PUT", body: { path: newPath } },
      );
      setFiles((list) => list.map((x) => (x.id === f.id ? res.file : x)));
      setProject((p) => (p ? { ...p, currentRev: res.currentRev, mainFilePath: res.mainFilePath } : p));
    } catch (e) {
      fail(e);
    }
  };

  const handleDeleteFile = async (f: ProjectFileDTO) => {
    try {
      const res = await api<{ currentRev: number }>(`/api/resume-docs/${id}/files/${f.id}`, { method: "DELETE" });
      setFiles((list) => {
        const next = list.filter((x) => x.id !== f.id && !x.path.startsWith(`${f.path}/`));
        if (activeFileId === f.id) {
          const fallback = next.find((x) => x.path === project?.mainFilePath) ?? next.find((x) => x.kind === "file" && !x.isBinary);
          setActiveFileId(fallback?.id ?? null);
        }
        return next;
      });
      setProject((p) => (p ? { ...p, currentRev: res.currentRev } : p));
    } catch (e) {
      fail(e);
    }
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    setVersionsLoading(true);
    try {
      const { versions: list } = await api<{ versions: VersionSummaryDTO[] }>(`/api/resume-docs/${id}/versions`);
      setVersions(list);
    } catch (e) {
      fail(e);
    } finally {
      setVersionsLoading(false);
    }
  };

  const createSnapshot = async (label: string) => {
    try {
      const { version } = await api<{ version: VersionSummaryDTO }>(`/api/resume-docs/${id}/versions`, {
        method: "POST",
        body: { label },
      });
      setVersions((v) => [version, ...v]);
      notify("Snapshot saved", version.label);
    } catch (e) {
      fail(e);
    }
  };

  const restoreSnapshot = async (versionId: string) => {
    try {
      const data = await api<ProjectPayload>(`/api/resume-docs/${id}/versions/${versionId}/restore`, { method: "POST" });
      setProject(data.project);
      setFiles(data.files);
      setDirtyIds(new Set());
      const nextMain = data.files.find((f) => f.path === data.project.mainFilePath);
      if (nextMain) setActiveFileId(nextMain.id);
      notify("Version restored", "Your previous state was saved automatically.");
      void openHistory();
      void runCompile();
    } catch (e) {
      fail(e);
    }
  };

  const jumpToDiagnostic = (filePath: string, line: number) => {
    const target = files.find((f) => f.path === filePath);
    if (target) setActiveFileId(target.id);
    setMobilePane("editor");
    setEditorMode("code");
    setTimeout(() => editorRef.current?.jumpToLine(line), 40);
  };

  const linked = post ? savedFromFeed.get(post.id) : undefined;
  const sentThis = !!linked && project && linked.resume_doc_id === project.id;

  if (missing) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-lg font-semibold">Resume project not found</h1>
        <Link href="/resume" className="mt-3 inline-block text-[13px] font-medium underline underline-offset-2">
          Back to your resumes
        </Link>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="grid h-[calc(100dvh-var(--chrome))] gap-2 p-3 lg:grid-cols-[240px_1fr_1fr]" aria-busy>
        <div className="animate-pulse rounded-xl bg-surface-2/70" />
        <div className="animate-pulse rounded-xl bg-surface-2/70" />
        <div className="hidden animate-pulse rounded-xl bg-surface-2/70 lg:block" />
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-var(--chrome))] flex-col overflow-hidden bg-panel print:h-auto print:overflow-visible">
      {/* Top IDE Bar */}
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 print:hidden">
        <Link
          href="/resume"
          aria-label="Back to resumes"
          className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
        >
          <ArrowLeft className="size-4" />
        </Link>

        <button
          type="button"
          onClick={() => setSidebarOpen((s) => !s)}
          title={sidebarOpen ? "Hide file tree" : "Show file tree"}
          className="hidden size-7 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg lg:flex"
        >
          {sidebarOpen ? <PanelLeftClose className="size-4" /> : <PanelLeft className="size-4" />}
        </button>

        <input
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={() => void saveTitle()}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          aria-label="Project name"
          className="h-7 min-w-0 flex-1 rounded px-1.5 text-[14px] font-semibold outline-none hover:bg-surface-2 focus:bg-surface-2 sm:max-w-[220px]"
        />

        {project.isBase ? (
          <span className="hidden rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted sm:inline">
            Main
          </span>
        ) : (
          <button
            type="button"
            title="Set as main resume"
            onClick={() => void patchProject({ isBase: true })}
            className="hidden size-7 items-center justify-center rounded-md text-subtle hover:bg-surface-2 hover:text-fg sm:flex"
          >
            <Star className="size-3.5" />
          </button>
        )}

        <span
          className={cx(
            "hidden items-center gap-1 text-[11.5px] sm:flex",
            saveState === "error" ? "text-rose-700" : "text-subtle",
          )}
        >
          {saveState === "saving" ? <Loader2 className="size-3 animate-spin" /> : saveState === "saved" ? <Check className="size-3" /> : null}
          {saveState === "saving" ? "Saving" : saveState === "saved" ? `Saved · r${project.currentRev}` : "Save failed"}
        </span>

        <div className="ml-auto flex items-center gap-1.5">
          {match && (
            <span className="hidden items-center gap-1.5 md:flex" title="Live job match score from LaTeX text">
              <MatchBadge match={match} />
            </span>
          )}

          <input
            ref={importRef}
            type="file"
            accept=".zip,.tex"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportArchive(f);
              e.target.value = "";
            }}
          />
          <Button size="sm" variant="ghost" onClick={() => importRef.current?.click()} title="Import .zip or .tex project">
            <Upload className="size-3.5" />
            <span className="hidden xl:inline">Import</span>
          </Button>
          <a
            href={`/api/resume-docs/${id}/export`}
            title="Download Overleaf-compatible .zip project"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[12.5px] font-medium text-fg hover:bg-surface-2"
          >
            <Download className="size-3.5" />
            <span className="hidden xl:inline">.zip</span>
          </a>

          <div className="hidden items-center rounded-md border border-line bg-panel p-0.5 lg:flex">
            {(
              [
                ["editor", LayoutPanelLeft, "Editor only"],
                ["split", Columns2, "Split view"],
              ] as const
            ).map(([val, Icon, label]) => (
              <button
                key={val}
                type="button"
                title={label}
                onClick={() => setLayout(val)}
                className={cx(
                  "flex size-6 items-center justify-center rounded",
                  layout === val ? "bg-select text-select-fg" : "text-muted hover:text-fg",
                )}
              >
                <Icon className="size-3.5" />
              </button>
            ))}
          </div>

          <div className="relative hidden sm:block">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setTemplateMenuOpen((o) => !o)}
              title="Apply a built-in LaTeX resume template"
            >
              <LayoutTemplate className="size-3.5" />
              <span className="hidden xl:inline">Templates</span>
            </Button>
            {templateMenuOpen && (
              <div
                onMouseLeave={() => setTemplateMenuOpen(false)}
                className="absolute right-0 top-9 z-40 w-64 rounded-lg border border-line bg-surface p-1.5 shadow-lg"
              >
                <p className="px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-subtle">
                  Ready-made templates
                </p>
                {LATEX_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setTemplateMenuOpen(false);
                      if (!window.confirm(`Replace "${activeFile?.path ?? "main.tex"}" with "${tpl.name}"? (A snapshot will be saved in History first.)`)) {
                        return;
                      }
                      void (async () => {
                        await createSnapshot(`Before ${tpl.name} template`);
                        handleEditContent(tpl.files[0].content);
                      })();
                    }}
                    className="flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-surface-2"
                  >
                    <span className="text-[12.5px] font-medium text-fg">{tpl.name}</span>
                    <span className="text-[11px] leading-snug text-muted">{tpl.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Button size="sm" variant="ghost" onClick={() => void openHistory()}>
            <History className="size-3.5" />
            <span className="hidden sm:inline">History</span>
          </Button>

          {post && (
            <Button
              size="sm"
              variant="primary"
              disabled={!!sentThis}
              onClick={() => void applyWithResume(post, project.id)}
            >
              {sentThis ? <Check className="size-3.5" /> : <Send className="size-3.5" />}
              <span className="hidden sm:inline">{sentThis ? "Sent" : "I applied"}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Mobile pane switcher */}
      <nav className="flex shrink-0 gap-1 border-b border-line bg-panel px-2 py-1.5 lg:hidden print:hidden">
        {(["files", "editor", "pdf"] as MobilePane[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setMobilePane(p)}
            className={cx(
              "h-7 flex-1 rounded-md text-[12px] font-medium capitalize",
              mobilePane === p ? "bg-select text-select-fg" : "text-muted",
            )}
          >
            {p === "pdf" ? "Preview" : p}
          </button>
        ))}
      </nav>

      {/* Main 3-Pane Workspace */}
      <div
        className={cx(
          "grid min-h-0 flex-1 print:block",
          sidebarOpen && layout === "split" && "lg:grid-cols-[230px_minmax(0,1fr)_minmax(0,1fr)]",
          sidebarOpen && layout === "editor" && "lg:grid-cols-[230px_minmax(0,1fr)]",
          !sidebarOpen && layout === "split" && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",
          !sidebarOpen && layout === "editor" && "lg:grid-cols-[minmax(0,1fr)]",
        )}
      >
        {/* Left pane: File Tree + File Outline */}
        <aside
          className={cx(
            "min-h-0 flex-col border-r border-line bg-panel lg:flex print:hidden",
            sidebarOpen ? "flex" : "hidden lg:hidden",
            mobilePane !== "files" && "hidden lg:flex",
          )}
        >
          <div className="min-h-0 flex-[3]">
            <FileTree
              files={files}
              activeFileId={activeFileId}
              mainFilePath={project.mainFilePath}
              dirtyIds={dirtyIds}
              onSelect={(f) => {
                setActiveFileId(f.id);
                setMobilePane("editor");
              }}
              onCreate={handleCreateFile}
              onUpload={handleUploadFile}
              onRename={handleRenameFile}
              onDelete={handleDeleteFile}
              onSetMain={(f) => patchProject({ mainFilePath: f.path })}
              onCollapse={() => setSidebarOpen(false)}
            />
          </div>
          <div className="min-h-0 flex-[2]">
            <FileOutline
              items={outlineItems}
              activeLine={cursorLine}
              onJump={(line) => {
                setEditorMode("code");
                setMobilePane("editor");
                setTimeout(() => editorRef.current?.jumpToLine(line), 20);
              }}
            />
          </div>
        </aside>

        {/* Center pane: Code / Visual Editor + Diagnostics drawer */}
        <main
          className={cx(
            "flex min-h-0 min-w-0 flex-col print:hidden",
            mobilePane !== "editor" && "hidden lg:flex",
          )}
        >
          <div className="min-h-0 flex-1">
            {activeFile && !activeFile.isBinary ? (
              <LatexEditor
                ref={editorRef}
                filePath={activeFile.path}
                value={activeFile.textContent ?? ""}
                mode={editorMode}
                onModeChange={setEditorMode}
                diagnostics={compile?.diagnostics ?? []}
                onChange={handleEditContent}
                onCursorLine={setCursorLine}
                onCompileShortcut={() => void runCompile()}
                onSaveShortcut={() => void createSnapshot("Manual snapshot")}
              />
            ) : activeFile?.isBinary ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 bg-surface p-6 text-center">
                {/\.(png|jpe?g|webp|svg|gif)$/i.test(activeFile.path) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/resume-docs/${id}/files/${activeFile.id}/raw`}
                    alt={activeFile.path}
                    className="max-h-[65%] max-w-full rounded border border-line object-contain shadow-sm"
                  />
                ) : null}
                <p className="font-mono text-[12px] text-muted">{activeFile.path}</p>
                <a
                  href={`/api/resume-docs/${id}/files/${activeFile.id}/raw`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[12.5px] font-medium text-accent underline underline-offset-2"
                >
                  Open / download asset
                </a>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center bg-surface text-[13px] text-muted">
                Select a file from the tree to start editing.
              </div>
            )}
          </div>

          {diagOpen && (
            <DiagnosticsDrawer
              compile={compile}
              onJump={jumpToDiagnostic}
              onClose={() => setDiagOpen(false)}
            />
          )}
        </main>

        {/* Right pane: Compiler + PDF Preview */}
        {layout !== "editor" && (
          <section
            className={cx(
              "min-h-0 min-w-0 border-l border-line lg:block print:block print:border-0",
              mobilePane !== "pdf" && "hidden lg:block",
            )}
          >
            <PdfPreview
              docId={id}
              mainSource={mainFile?.textContent ?? ""}
              compile={compile}
              compiling={compiling}
              compiler={project.compiler}
              autoCompile={project.autoCompile}
              uploadedPdfUrl={uploadedPdfUrl}
              uploadingPdf={uploadingPdf}
              showUploaded={showUploaded}
              onToggleShowUploaded={setShowUploaded}
              onUploadPdf={(file) => void handleUploadPdf(file)}
              onRecompile={() => void runCompile()}
              onToggleAutoCompile={(next) => void patchProject({ autoCompile: next })}
              onChangeCompiler={(c: CompilerKind) => void patchProject({ compiler: c })}
              onToggleDiagnostics={() => setDiagOpen((o) => !o)}
              onPrintFallback={() => window.print()}
            />
          </section>
        )}
      </div>

      {historyOpen && (
        <HistoryDrawer
          versions={versions}
          loading={versionsLoading}
          onSnapshot={createSnapshot}
          onRestore={restoreSnapshot}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </div>
  );
}
