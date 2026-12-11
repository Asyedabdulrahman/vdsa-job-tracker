"use client";

import { ArrowLeft, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Status } from "@/lib/types";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Buttons

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-ink shadow-[0_1px_2px_rgba(16,24,40,0.08)]",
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
        "focus-visible:ring-2 focus-visible:ring-accent/30 disabled:pointer-events-none disabled:opacity-40",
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
  "w-full rounded-lg border border-line bg-surface px-3 text-[15px] text-fg placeholder:text-subtle outline-none transition-colors focus:border-accent/60 focus:ring-4 focus:ring-accent/10 sm:text-sm";

export function Field({
  label,
  hint,
  className,
  hideLabel,
  children,
}: {
  label: string;
  hint?: ReactNode;
  className?: string;
  hideLabel?: boolean;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className={cx("text-[13px] font-medium text-muted", hideLabel && "sr-only")}>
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
// Sheet: a full-screen page on phones, a centered pop-up (modal) from md up.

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
  /** 960px wide on desktop instead of 720px. */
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
    <div className="fixed inset-0 z-40 md:flex md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 hidden animate-fade-in bg-black/35 backdrop-blur-[2px] md:block" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          "relative flex h-full w-full flex-col bg-panel outline-none",
          "animate-sheet-up md:h-auto md:max-h-[min(88dvh,900px)] md:animate-modal-in md:rounded-2xl md:border md:border-line md:shadow-2xl",
          wide ? "md:max-w-[960px]" : "md:max-w-[720px]",
        )}
      >
        <header className="flex shrink-0 items-start gap-2 border-b border-line px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:gap-3 md:border-b-0 md:px-6 md:pb-2 md:pt-5">
          <Button variant="ghost" size="icon" className="size-10 shrink-0 md:hidden" onClick={onClose} aria-label="Back">
            <ArrowLeft className="size-5" />
          </Button>
          <div className="min-w-0 flex-1 pt-1.5 md:pt-0">
            <h2 id={titleId} className="truncate text-[18px] font-semibold leading-tight tracking-[-0.02em] md:text-[22px]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 truncate text-[13px] text-muted md:whitespace-normal">{subtitle}</p>}
          </div>
          <div className="-mr-2 -mt-1 hidden shrink-0 md:block">
            <Button variant="ghost" size="icon" className="size-9" onClick={onClose} aria-label="Close">
              <X className="size-[18px]" />
            </Button>
          </div>
        </header>
        <div className={cx("scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pt-4 md:px-6 md:pt-3", !flush && "pb-5")}>{children}</div>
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
  /** What happened, in a few words. */
  title: string;
  /** What it means for you (optional second line). */
  detail?: string;
  action?: { label: string; onClick: () => void };
}

export function Toast({ toast, onDismiss, raised }: { toast: ToastData | null; onDismiss: () => void; raised?: boolean }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!toast || paused) return;
    const t = setTimeout(onDismiss, toast.action ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [toast, paused, onDismiss]);

  return (
    <div
      aria-live="polite"
      className={cx(
        "pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 transition-[padding]",
        raised ? "pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6" : "pb-[max(1rem,env(safe-area-inset-bottom))]",
      )}
    >
      {toast && (
        <div
          key={toast.id}
          role="status"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          className="pointer-events-auto flex w-full max-w-[420px] animate-toast-in items-start gap-3 rounded-xl bg-[#101828] py-3 pl-4 pr-2 text-white shadow-xl shadow-black/20"
        >
          <div className="min-w-0 flex-1 py-0.5">
            <p className="text-[14px] font-semibold leading-5">{toast.title}</p>
            {toast.detail && <p className="mt-0.5 text-[13px] leading-5 text-white/70">{toast.detail}</p>}
          </div>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action!.onClick();
                onDismiss();
              }}
              className="shrink-0 rounded-md px-2.5 py-1.5 text-[13px] font-semibold text-sky-300 hover:bg-white/10"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close message"
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
