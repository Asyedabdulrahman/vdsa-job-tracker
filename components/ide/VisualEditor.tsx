"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { texToVisualBlocks, visualBlocksToTex, type VisualBlock } from "@/lib/latex/visualModel";

export function VisualEditor({
  source,
  onChange,
}: {
  source: string;
  onChange: (nextSource: string) => void;
}) {
  const blocks = useMemo(() => texToVisualBlocks(source), [source]);

  const update = (next: VisualBlock[]) => {
    onChange(visualBlocksToTex(next));
  };

  const replaceBlock = (id: string, fn: (b: VisualBlock) => VisualBlock) => {
    update(blocks.map((b) => (b.id === id ? fn(b) : b)));
  };

  const removeBlock = (id: string) => {
    update(blocks.filter((b) => b.id !== id));
  };

  return (
    <div className="scroll-thin h-full overflow-y-auto bg-surface p-5">
      <div className="mx-auto flex max-w-2xl flex-col gap-3">
        <p className="rounded-lg border border-line bg-panel px-3 py-2 text-[12px] text-muted">
          Visual mode edits standard LaTeX blocks directly. Custom macros and preamble stay intact as raw chips.
        </p>

        {blocks.map((b) => {
          if (b.kind === "preamble" || b.kind === "footer") return null;

          if (b.kind === "heading") {
            return (
              <div key={b.id} className="group flex items-center gap-2 rounded-lg border border-line bg-panel/60 px-3 py-2">
                <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted">
                  {b.command}
                </span>
                <input
                  value={b.text}
                  onChange={(e) => replaceBlock(b.id, () => ({ ...b, text: e.target.value }))}
                  className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeBlock(b.id)}
                  title="Remove heading"
                  className="opacity-0 transition-opacity hover:text-rose-700 group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            );
          }

          if (b.kind === "list") {
            return (
              <div key={b.id} className="rounded-lg border border-line bg-surface p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wide text-subtle">
                    {b.ordered ? "Numbered list" : "Bullet list"}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeBlock(b.id)}
                    className="text-[11px] text-subtle hover:text-rose-700"
                  >
                    Remove
                  </button>
                </div>
                <div className="flex flex-col gap-1.5">
                  {b.items.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="mt-2 font-mono text-[11px] text-muted">{b.ordered ? `${idx + 1}.` : "•"}</span>
                      <textarea
                        value={item}
                        rows={1}
                        onChange={(e) => {
                          const items = [...b.items];
                          items[idx] = e.target.value;
                          replaceBlock(b.id, () => ({ ...b, items }));
                        }}
                        className="field-sizing-content min-h-8 flex-1 resize-none rounded border border-transparent bg-panel/60 px-2 py-1.5 text-[13px] outline-none focus:border-accent"
                      />
                      {b.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const items = b.items.filter((_, i) => i !== idx);
                            replaceBlock(b.id, () => ({ ...b, items }));
                          }}
                          className="mt-1.5 text-subtle hover:text-rose-700"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => replaceBlock(b.id, () => ({ ...b, items: [...b.items, ""] }))}
                  className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-muted hover:text-fg"
                >
                  <Plus className="size-3" /> Add bullet
                </button>
              </div>
            );
          }

          if (b.kind === "paragraph") {
            return (
              <div key={b.id} className="group flex items-start gap-2 rounded-lg border border-line bg-surface px-3 py-2">
                <textarea
                  value={b.text}
                  rows={1}
                  onChange={(e) => replaceBlock(b.id, () => ({ ...b, text: e.target.value }))}
                  className="field-sizing-content min-h-7 flex-1 resize-none bg-transparent text-[13px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeBlock(b.id)}
                  className="mt-1 opacity-0 hover:text-rose-700 group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            );
          }

          return (
            <details key={b.id} className="rounded-lg border border-dashed border-line-strong bg-surface-2/40 px-3 py-2">
              <summary className="cursor-pointer font-mono text-[10.5px] uppercase tracking-wide text-muted">
                Raw LaTeX block
              </summary>
              <textarea
                value={b.raw}
                rows={Math.min(10, Math.max(2, b.raw.split("\n").length))}
                onChange={(e) => replaceBlock(b.id, () => ({ ...b, raw: e.target.value }))}
                className="mt-2 w-full rounded border border-line bg-surface p-2 font-mono text-[12px] outline-none focus:border-accent"
              />
            </details>
          );
        })}
      </div>
    </div>
  );
}
