"use client";

import {
  defaultKeymap,
  history,
  historyKeymap,
  redo,
  toggleComment,
  undo,
} from "@codemirror/commands";
import {
  StreamLanguage,
  bracketMatching,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { openSearchPanel, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import {
  Bold,
  Code2,
  Eye,
  Heading,
  Italic,
  Link2,
  List,
  MessageSquare,
  Redo2,
  Search,
  Table2,
  Undo2,
  WrapText,
} from "lucide-react";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { lintLatexSource } from "@/lib/latex/diagnostics";
import type { CompileDiagnostic } from "@/lib/latex/types";
import { cx } from "../ui";
import { VisualEditor } from "./VisualEditor";

export interface LatexEditorHandle {
  jumpToLine: (line: number) => void;
  insertSnippet: (before: string, after?: string) => void;
  openSearch: () => void;
}

// Lightweight LaTeX tokenizer for CodeMirror 6 (zero external grammar bundle needed)
const latexLanguage = StreamLanguage.define({
  startState: () => ({ inMath: false }),
  token(stream, state) {
    if (stream.match(/%.*/)) return "comment";
    if (stream.match(/\$\$?/)) {
      state.inMath = !state.inMath;
      return "string";
    }
    if (stream.match(/\\(?:begin|end)\{[^}]*\}/)) return "keyword";
    if (stream.match(/\\(?:section|subsection|subsubsection|part|namesection|runsubsection|documentclass|usepackage)\*?(?=\s*[\[{])/)) {
      return "heading";
    }
    if (stream.match(/\\[a-zA-Z@]+\*?/)) return "keyword";
    if (stream.match(/\\./)) return "escape";
    if (stream.match(/[{}[\]]/)) return "bracket";
    if (stream.match(/https?:\/\/[^\s}]+/)) return "url";
    if (state.inMath) {
      stream.next();
      return "number";
    }
    stream.next();
    return null;
  },
  languageData: {
    commentTokens: { line: "%" },
  },
});

const latexHighlight = HighlightStyle.define([
  { tag: tags.comment, color: "var(--color-subtle)", fontStyle: "italic" },
  { tag: tags.heading, color: "var(--color-accent)", fontWeight: "700" },
  { tag: tags.keyword, color: "#1d4ed8", fontWeight: "500" },
  { tag: tags.bracket, color: "var(--color-muted)" },
  { tag: tags.string, color: "#047857" },
  { tag: tags.number, color: "#7c3aed" },
  { tag: tags.url, color: "#0f766e", textDecoration: "underline" },
  { tag: tags.escape, color: "#b45309" },
]);

const baseTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--color-surface)",
    color: "var(--color-fg)",
    fontSize: "13px",
  },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: "var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
    lineHeight: "1.6",
  },
  ".cm-gutters": {
    backgroundColor: "var(--color-panel)",
    color: "var(--color-subtle)",
    borderRight: "1px solid var(--color-line)",
    fontSize: "11.5px",
  },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in srgb, var(--color-surface-2) 55%, transparent)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--color-surface-2)",
    color: "var(--color-fg)",
  },
  ".cm-content": {
    padding: "12px 0",
  },
  ".cm-line": {
    padding: "0 12px",
  },
  "&.cm-focused": {
    outline: "none",
  },
});

export const LatexEditor = forwardRef<
  LatexEditorHandle,
  {
    filePath: string;
    value: string;
    readOnly?: boolean;
    mode: "code" | "visual";
    onModeChange: (m: "code" | "visual") => void;
    diagnostics: CompileDiagnostic[];
    onChange: (next: string) => void;
    onCursorLine: (line: number) => void;
    onCompileShortcut: () => void;
    onSaveShortcut: () => void;
  }
>(function LatexEditor(
  {
    filePath,
    value,
    readOnly = false,
    mode,
    onModeChange,
    diagnostics,
    onChange,
    onCursorLine,
    onCompileShortcut,
    onSaveShortcut,
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const wrapCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());
  const [wrap, setWrap] = useState(true);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursorLine);
  const onCompileRef = useRef(onCompileShortcut);
  const onSaveRef = useRef(onSaveShortcut);
  const diagsRef = useRef(diagnostics);
  const filePathRef = useRef(filePath);

  useEffect(() => {
    onChangeRef.current = onChange;
    onCursorRef.current = onCursorLine;
    onCompileRef.current = onCompileShortcut;
    onSaveRef.current = onSaveShortcut;
    diagsRef.current = diagnostics;
    filePathRef.current = filePath;
  });

  useImperativeHandle(ref, () => ({
    jumpToLine(line: number) {
      const view = viewRef.current;
      if (!view) return;
      const safeLine = Math.max(1, Math.min(line, view.state.doc.lines));
      const pos = view.state.doc.line(safeLine).from;
      view.dispatch({
        selection: { anchor: pos },
        effects: EditorView.scrollIntoView(pos, { y: "center" }),
      });
      view.focus();
    },
    insertSnippet(before: string, after = "") {
      const view = viewRef.current;
      if (!view) return;
      const { from, to } = view.state.selection.main;
      const selected = view.state.sliceDoc(from, to);
      view.dispatch({
        changes: { from, to, insert: `${before}${selected}${after}` },
        selection: { anchor: from + before.length + selected.length },
      });
      view.focus();
    },
    openSearch() {
      const view = viewRef.current;
      if (view) openSearchPanel(view);
    },
  }));

  // Mount CodeMirror once
  useEffect(() => {
    if (!hostRef.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        foldGutter(),
        bracketMatching(),
        latexLanguage,
        syntaxHighlighting(latexHighlight),
        baseTheme,
        lintGutter(),
        linter((view) => {
          const text = view.state.doc.toString();
          const fp = filePathRef.current;
          const all = fp.endsWith(".tex")
            ? [...lintLatexSource(text, fp), ...diagsRef.current.filter((d) => d.file === fp)]
            : diagsRef.current.filter((d) => d.file === fp);
          const out: Diagnostic[] = [];
          const seen = new Set<string>();
          for (const d of all) {
            const key = `${d.line}:${d.message}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const ln = Math.max(1, Math.min(d.line, view.state.doc.lines));
            const lineObj = view.state.doc.line(ln);
            out.push({
              from: lineObj.from,
              to: lineObj.to,
              severity: d.severity === "error" ? "error" : d.severity === "warning" ? "warning" : "info",
              message: d.message,
            });
          }
          return out;
        }, { delay: 400 }),
        wrapCompartment.current.of(wrap ? EditorView.lineWrapping : []),
        readOnlyCompartment.current.of(EditorState.readOnly.of(readOnly)),
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              onCompileRef.current();
              return true;
            },
          },
          {
            key: "Mod-s",
            run: () => {
              onSaveRef.current();
              return true;
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...searchKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet) {
            const line = update.state.doc.lineAt(update.state.selection.main.head).number;
            onCursorRef.current(line);
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external document updates (file switch, restore, visual edit)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value, filePath]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: wrapCompartment.current.reconfigure(wrap ? EditorView.lineWrapping : []),
    });
  }, [wrap]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: readOnlyCompartment.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  const wrapSelection = (before: string, after: string) => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const sel = view.state.sliceDoc(from, to);
    view.dispatch({
      changes: { from, to, insert: `${before}${sel}${after}` },
      selection: { anchor: from + before.length, head: from + before.length + sel.length },
    });
    view.focus();
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      {/* Overleaf-style editor toolbar */}
      <div className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-panel px-2">
        <ToolBtn label="Undo" onClick={() => viewRef.current && undo(viewRef.current)}>
          <Undo2 className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Redo" onClick={() => viewRef.current && redo(viewRef.current)}>
          <Redo2 className="size-3.5" />
        </ToolBtn>
        <Sep />
        <ToolBtn label="Insert section" onClick={() => wrapSelection("\\section{", "}")}>
          <Heading className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Bold" onClick={() => wrapSelection("\\textbf{", "}")}>
          <Bold className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Italic" onClick={() => wrapSelection("\\textit{", "}")}>
          <Italic className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Bullet list" onClick={() => wrapSelection("\\begin{itemize}\n  \\item ", "\n\\end{itemize}")}>
          <List className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Table" onClick={() => wrapSelection("\\begin{tabular}{ll}\n  A & B \\\\\n\\end{tabular}", "")}>
          <Table2 className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Hyperlink" onClick={() => wrapSelection("\\href{https://}{", "}")}>
          <Link2 className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Toggle comment" onClick={() => viewRef.current && toggleComment(viewRef.current)}>
          <MessageSquare className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Toggle word wrap" active={wrap} onClick={() => setWrap((w) => !w)}>
          <WrapText className="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Find & replace" onClick={() => viewRef.current && openSearchPanel(viewRef.current)}>
          <Search className="size-3.5" />
        </ToolBtn>

        {/* Code | Visual segmented toggle */}
        <div className="ml-auto flex shrink-0 items-center rounded-md border border-line bg-surface p-0.5">
          <button
            type="button"
            onClick={() => onModeChange("code")}
            className={cx(
              "inline-flex h-6 items-center gap-1 rounded px-2 text-[11.5px] font-medium transition-colors",
              mode === "code" ? "bg-select text-select-fg" : "text-muted hover:text-fg",
            )}
          >
            <Code2 className="size-3" /> Code
          </button>
          <button
            type="button"
            onClick={() => onModeChange("visual")}
            className={cx(
              "inline-flex h-6 items-center gap-1 rounded px-2 text-[11.5px] font-medium transition-colors",
              mode === "visual" ? "bg-select text-select-fg" : "text-muted hover:text-fg",
            )}
          >
            <Eye className="size-3" /> Visual
          </button>
        </div>
      </div>

      {/* Editor surface */}
      <div className={cx("min-h-0 flex-1", mode !== "code" && "hidden")}>
        <div ref={hostRef} className="h-full" />
      </div>
      {mode === "visual" && (
        <div className="min-h-0 flex-1">
          <VisualEditor source={value} onChange={onChange} />
        </div>
      )}
    </div>
  );
});

function ToolBtn({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cx(
        "flex size-7 shrink-0 items-center justify-center rounded transition-colors",
        active ? "bg-select text-select-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />;
}
