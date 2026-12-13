import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";

/**
 * The shell reads the current path. On routes with a per-member id (a resume at /resume/<id>)
 * the path is only known at request time, so the shell streams in behind this boundary there;
 * every other route still prerenders.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-bg" aria-busy />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
