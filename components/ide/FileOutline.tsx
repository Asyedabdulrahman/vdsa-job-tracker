"use client";

import type { OutlineItem } from "@/lib/latex/outline";
import { cx } from "../ui";

export function FileOutline({
  items,
  activeLine,
  onJump,
}: {
  items: OutlineItem[];
  activeLine: number;
  onJump: (line: number) => void;
}) {
  // Highlight the last outline heading at or before the cursor line
  let activeId = "";
  for (const it of items) {
    if (it.line <= activeLine) activeId = it.id;
  }

  return (
    <div className="flex h-full min-h-0 flex-col border-t border-line">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-line px-3">
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted">File outline</span>
        <span className="font-mono text-[10px] text-subtle">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="px-3 py-3 text-[12px] text-subtle">No sections found in this file.</p>
      ) : (
        <ul className="scroll-thin min-h-0 flex-1 overflow-y-auto py-1">
          {items.map((it) => {
            const isCurrent = it.id === activeId;
            return (
              <li key={it.id}>
                <button
                  type="button"
                  onClick={() => onJump(it.line)}
                  title={`Jump to line ${it.line}`}
                  className={cx(
                    "flex w-full items-center justify-between gap-2 py-1 pr-2.5 text-left text-[12px] transition-colors",
                    isCurrent ? "bg-accent/10 font-medium text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
                  )}
                  style={{ paddingLeft: `${12 + it.level * 12}px` }}
                >
                  <span className="truncate">{it.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-subtle">{it.line}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
