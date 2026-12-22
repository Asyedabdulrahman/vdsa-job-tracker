"use client";

import {
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  MoreVertical,
  Star,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { baseNameOf, parentDirOf } from "@/lib/latex/paths";
import type { ProjectFileDTO } from "@/lib/latex/types";
import { cx } from "../ui";

function fileIcon(path: string, isMain: boolean) {
  if (isMain) return <FileCode2 className="size-3.5 shrink-0 text-accent" />;
  const lower = path.toLowerCase();
  if (lower.endsWith(".tex") || lower.endsWith(".cls") || lower.endsWith(".sty")) {
    return <FileCode2 className="size-3.5 shrink-0 text-muted" />;
  }
  if (/\.(png|jpe?g|webp|svg|gif)$/.test(lower)) return <ImageIcon className="size-3.5 shrink-0 text-muted" />;
  if (/\.(ttf|otf|woff2?)$/.test(lower)) return <Type className="size-3.5 shrink-0 text-muted" />;
  return <FileText className="size-3.5 shrink-0 text-muted" />;
}

export function FileTree({
  files,
  activeFileId,
  mainFilePath,
  dirtyIds,
  onSelect,
  onCreate,
  onUpload,
  onRename,
  onDelete,
  onSetMain,
  onCollapse,
}: {
  files: ProjectFileDTO[];
  activeFileId: string | null;
  mainFilePath: string;
  dirtyIds: Set<string>;
  onSelect: (f: ProjectFileDTO) => void;
  onCreate: (path: string, kind: "file" | "folder") => Promise<void>;
  onUpload: (file: File, folder: string) => Promise<void>;
  onRename: (f: ProjectFileDTO, newPath: string) => Promise<void>;
  onDelete: (f: ProjectFileDTO) => Promise<void>;
  onSetMain: (f: ProjectFileDTO) => Promise<void>;
  onCollapse?: () => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["fonts", "sections"]));
  const [menuId, setMenuId] = useState<string | null>(null);
  const [creating, setCreating] = useState<"file" | "folder" | null>(null);
  const [draftName, setDraftName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);

  const toggleFolder = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  // Build visible ordered list respecting collapsed folders
  const folderPaths = new Set(files.filter((f) => f.kind === "folder").map((f) => f.path));
  // Also synthesize implicit folders from file paths
  for (const f of files) {
    let dir = parentDirOf(f.path);
    while (dir) {
      folderPaths.add(dir);
      dir = parentDirOf(dir);
    }
  }

  const sorted = [...files].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return a.path.localeCompare(b.path);
  });

  const isVisible = (path: string) => {
    let dir = parentDirOf(path);
    while (dir) {
      if (folderPaths.has(dir) && !expanded.has(dir)) return false;
      dir = parentDirOf(dir);
    }
    return true;
  };

  const depthOf = (path: string) => path.split("/").length - 1;

  const submitCreate = async () => {
    const clean = draftName.trim();
    if (!clean || !creating) return setCreating(null);
    await onCreate(clean, creating);
    setDraftName("");
    setCreating(null);
  };

  const submitRename = async (f: ProjectFileDTO) => {
    const clean = renameVal.trim();
    setRenamingId(null);
    if (!clean || clean === f.path) return;
    await onRename(f, clean);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-3">
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted">File tree</span>
        <div className="flex items-center gap-0.5">
          <button type="button" title="New file" onClick={() => setCreating("file")} className="flex size-6 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-fg">
            <FilePlus2 className="size-3.5" />
          </button>
          <button type="button" title="New folder" onClick={() => setCreating("folder")} className="flex size-6 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-fg">
            <FolderPlus className="size-3.5" />
          </button>
          <button type="button" title="Upload file" onClick={() => uploadRef.current?.click()} className="flex size-6 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-fg">
            <Upload className="size-3.5" />
          </button>
          {onCollapse && (
            <button type="button" title="Close sidebar" onClick={onCollapse} className="flex size-6 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-fg">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <input
          ref={uploadRef}
          type="file"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onUpload(f, "");
            e.target.value = "";
          }}
        />
      </div>

      {creating && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCreate();
          }}
          className="flex items-center gap-1 border-b border-line bg-surface-2/60 px-2 py-1.5"
        >
          <input
            autoFocus
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setCreating(null)}
            placeholder={creating === "folder" ? "sections" : "sections/skills.tex"}
            className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[12px] outline-none focus:border-accent"
          />
          <button type="submit" className="h-7 rounded bg-select px-2 text-[11.5px] font-medium text-select-fg">
            Add
          </button>
        </form>
      )}

      <ul className="scroll-thin min-h-0 flex-1 overflow-y-auto py-1">
        {sorted.map((f) => {
          if (!isVisible(f.path)) return null;
          const isMain = f.kind === "file" && f.path === mainFilePath;
          const isActive = f.id === activeFileId;
          const isDirty = dirtyIds.has(f.id);
          const depth = depthOf(f.path);

          if (renamingId === f.id) {
            return (
              <li key={f.id} className="px-2 py-1" style={{ paddingLeft: `${8 + depth * 12}px` }}>
                <input
                  autoFocus
                  value={renameVal}
                  onChange={(e) => setRenameVal(e.target.value)}
                  onBlur={() => void submitRename(f)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitRename(f);
                    if (e.key === "Escape") setRenamingId(null);
                  }}
                  className="h-6 w-full rounded border border-accent bg-surface px-1.5 text-[12px] outline-none"
                />
              </li>
            );
          }

          return (
            <li
              key={f.id}
              className={cx(
                "group relative flex h-7 items-center gap-1.5 pr-1 text-[12.5px]",
                isActive ? "bg-select font-medium text-select-fg" : "text-fg hover:bg-surface-2/80",
              )}
              style={{ paddingLeft: `${10 + depth * 12}px` }}
            >
              <button
                type="button"
                onClick={() => (f.kind === "folder" ? toggleFolder(f.path) : onSelect(f))}
                className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left"
              >
                {f.kind === "folder" ? (
                  expanded.has(f.path) ? (
                    <FolderOpen className="size-3.5 shrink-0 text-muted" />
                  ) : (
                    <Folder className="size-3.5 shrink-0 text-muted" />
                  )
                ) : (
                  fileIcon(f.path, isMain)
                )}
                <span className="truncate">{baseNameOf(f.path)}</span>
                {isDirty && <span title="Unsaved changes" className="size-1.5 shrink-0 rounded-full bg-accent" />}
              </button>

              {isMain && <span className="rounded bg-accent/15 px-1 font-mono text-[9px] uppercase text-accent">main</span>}

              <button
                type="button"
                aria-label={`Actions for ${f.path}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuId((m) => (m === f.id ? null : f.id));
                }}
                className="flex size-5 shrink-0 items-center justify-center rounded opacity-0 hover:bg-surface group-hover:opacity-100 focus:opacity-100"
              >
                <MoreVertical className="size-3.5" />
              </button>

              {menuId === f.id && (
                <div
                  onMouseLeave={() => setMenuId(null)}
                  className="absolute right-2 top-7 z-30 w-36 rounded-lg border border-line bg-surface p-1 text-[12px] text-fg shadow-lg"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuId(null);
                      setRenamingId(f.id);
                      setRenameVal(f.path);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-surface-2"
                  >
                    Rename
                  </button>
                  {f.kind === "file" && f.path.endsWith(".tex") && !isMain && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuId(null);
                        void onSetMain(f);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-surface-2"
                    >
                      <Star className="size-3" /> Set as main
                    </button>
                  )}
                  {!isMain && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuId(null);
                        if (window.confirm(`Delete "${f.path}"?`)) void onDelete(f);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="size-3" /> Delete
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
