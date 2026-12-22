"use client";

import { AlertCircle, AlertTriangle, Check, Clock, History, RotateCcw, Terminal, X } from "lucide-react";
import { useState } from "react";
import type { CompileDiagnostic, CompileSummaryDTO, VersionSummaryDTO } from "@/lib/latex/types";
import { Button, cx } from "../ui";

export function DiagnosticsDrawer({
  compile,
  onJump,
  onClose,
}: {
  compile: CompileSummaryDTO | null;
  onJump: (file: string, line: number) => void;
  onClose: () => void;
}) {
  const [showRaw, setShowRaw] = useState(false);
  const diags: CompileDiagnostic[] = compile?.diagnostics ?? [];

  return (
    <div className="flex max-h-64 shrink-0 flex-col border-t border-line bg-surface">
      <div className="flex h-9 items-center justify-between border-b border-line px-3">
        <div className="flex items-center gap-2 text-[12px] font-medium">
          <Terminal className="size-3.5 text-muted" />
          <span>Logs &amp; diagnostics</span>
          {compile && (
            <span className="font-mono text-[11px] text-subtle">
              {compile.errorCount} err · {compile.warningCount} warn
              {compile.durationMs != null ? ` · ${compile.durationMs}ms` : ""}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowRaw((r) => !r)}
            className="rounded px-2 py-0.5 text-[11.5px] text-muted hover:bg-surface-2 hover:text-fg"
          >
            {showRaw ? "Issues" : "Raw log"}
          </button>
          <button type="button" onClick={onClose} aria-label="Close diagnostics" className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg">
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {showRaw ? (
          <pre className="whitespace-pre-wrap p-3 font-mono text-[11.5px] leading-relaxed text-muted">
            {compile?.log || "No compiler log yet. Click Recompile."}
          </pre>
        ) : diags.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-4 text-[12.5px] text-emerald-700">
            <Check className="size-4" />
            <span>No errors or warnings.</span>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {diags.map((d, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onJump(d.file, d.line)}
                  className="flex w-full items-start gap-2 px-3 py-2 text-left text-[12px] hover:bg-surface-2"
                >
                  {d.severity === "error" ? (
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-rose-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-fg">{d.message}</span>
                    <span className="font-mono text-[10.5px] text-subtle">
                      {d.file}:{d.line}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function HistoryDrawer({
  versions,
  loading,
  onSnapshot,
  onRestore,
  onClose,
}: {
  versions: VersionSummaryDTO[];
  loading: boolean;
  onSnapshot: (label: string) => Promise<void>;
  onRestore: (versionId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      await onSnapshot(label.trim() || "Saved snapshot");
      setLabel("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-line bg-surface shadow-xl">
      <div className="flex h-12 items-center justify-between border-b border-line px-4">
        <div className="flex items-center gap-2 text-[14px] font-semibold">
          <History className="size-4 text-muted" />
          Version history
        </div>
        <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg">
          <X className="size-4" />
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
        className="flex gap-2 border-b border-line p-3"
      >
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label this snapshot..."
          className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-panel px-2.5 text-[12.5px] outline-none focus:border-accent"
        />
        <Button size="sm" type="submit" variant="primary" disabled={busy}>
          Save
        </Button>
      </form>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <p className="p-4 text-[12.5px] text-muted">Loading history…</p>
        ) : versions.length === 0 ? (
          <p className="p-4 text-[12.5px] text-muted">No snapshots yet. Save a version before making big edits.</p>
        ) : (
          <ul className="divide-y divide-line">
            {versions.map((v) => (
              <li key={v.id} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-surface-2/50">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{v.label}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-subtle">
                    <Clock className="size-3" />
                    {new Date(v.createdAt).toLocaleString()} · r{v.sourceRev} · {v.fileCount} files
                  </p>
                  <span className={cx("mt-1 inline-block rounded px-1.5 py-0.5 font-mono text-[9.5px] uppercase", v.reason === "pre_restore" ? "bg-amber-100 text-amber-800" : "bg-surface-2 text-muted")}>
                    {v.reason.replace("_", " ")}
                  </span>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    if (window.confirm(`Restore "${v.label}"? Your current state will be saved automatically first.`)) {
                      void onRestore(v.id);
                    }
                  }}
                >
                  <RotateCcw className="size-3" /> Restore
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
