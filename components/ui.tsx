"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Status } from "@/lib/types";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Buttons

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:opacity-90 shadow-sm",
  secondary: "bg-surface-2/60 text-fg border border-line hover:bg-surface-2",
  ghost: "text-muted hover:text-fg hover:bg-surface-2",
  danger: "bg-rose-600 text-white hover:bg-rose-700",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "icon" }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex select-none items-center justify-center gap-1.5 rounded-lg font-medium transition-[background,opacity,color] outline-none",
        "focus-visible:ring-2 focus-visible:ring-fg/20 disabled:pointer-events-none disabled:opacity-40",
        size === "md" && "h-10 px-3.5 text-sm",
        size === "sm" && "h-8 px-2.5 text-[13px]",
        size === "icon" && "size-10 text-sm",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

// ---------------------------------------------------------------------------
// Status

export const STATUS_DOT: Record<Status, string> = {
  saved: "bg-zinc-400",
  applied: "bg-sky-500",
  interviewing: "bg-violet-500",
  offer: "bg-emerald-500",
  closed: "bg-rose-400",
};

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return <span aria-hidden className={cx("inline-block size-2 shrink-0 rounded-full", STATUS_DOT[status], className)} />;
}

// ---------------------------------------------------------------------------
// Form fields

export const inputClass =
  "w-full rounded-lg border border-line bg-surface px-3 text-[15px] text-fg placeholder:text-subtle outline-none transition-colors focus:border-line-strong focus:ring-4 focus:ring-fg/5 sm:text-sm";

export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-muted">
        {label}
      </label>
      {children(id)}
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Chip({ tone = "neutral", children }: { tone?: "neutral" | "amber" | "rose" | "sky"; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-medium",
        tone === "neutral" && "bg-surface-2 text-muted",
        tone === "amber" && "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
        tone === "rose" && "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
        tone === "sky" && "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300",
      )}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Sheet: bottom sheet on phones, right-hand drawer from md up.

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  footer,
  children,
  wide,
  flush,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** Content renders its own sticky action bar flush with the bottom edge. */
  flush?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Focus the first field (or the panel) for keyboard users.
    requestAnimationFrame(() => {
      const target = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
      target?.focus({ preventScroll: true });
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 animate-fade-in bg-black/30 backdrop-blur-[2px] dark:bg-black/60" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          "absolute flex flex-col border-line bg-panel shadow-2xl outline-none",
          "inset-x-0 bottom-0 max-h-[92dvh] animate-sheet-up rounded-t-2xl border-t",
          "md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:animate-sheet-left md:rounded-none md:border-l md:border-line",
          wide ? "md:w-[560px]" : "md:w-[480px]",
        )}
      >
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong md:hidden" aria-hidden />
        <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-3 pb-3 md:pt-5">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-[20px] font-semibold leading-tight tracking-[-0.02em]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" className="-mr-2 -mt-1 size-9" onClick={onClose} aria-label="Close">
            <X className="size-[18px]" />
          </Button>
        </header>
        <div className={cx("scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5", !flush && "pb-5")}>{children}</div>
        {footer && (
          <footer className="flex shrink-0 items-center gap-2 border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toast

export interface ToastData {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void };
}

export function Toast({ toast, onDismiss, raised }: { toast: ToastData | null; onDismiss: () => void; raised?: boolean }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDismiss, toast.action ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [toast, onDismiss]);

  return (
    <div
      aria-live="polite"
      className={cx(
        "pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 transition-[padding]",
        raised ? "pb-[calc(5rem+env(safe-area-inset-bottom))]" : "pb-[max(1rem,env(safe-area-inset-bottom))]",
      )}
    >
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-auto flex animate-toast-in items-center gap-3 rounded-xl bg-zinc-900 py-2.5 pl-4 pr-2 text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
        >
          <span className="line-clamp-2 max-w-[calc(100vw-7rem)] leading-5 md:max-w-md">{toast.message}</span>
          {toast.action ? (
            <button
              type="button"
              onClick={() => {
                toast.action!.onClick();
                onDismiss();
              }}
              className="rounded-md px-2.5 py-1 font-semibold text-sky-300 hover:bg-white/10 dark:text-sky-700 dark:hover:bg-black/5"
            >
              {toast.action.label}
            </button>
          ) : (
            <span className="w-1" />
          )}
        </div>
      )}
    </div>
  );
}
