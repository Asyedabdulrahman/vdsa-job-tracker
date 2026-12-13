import type { Metadata } from "next";
import { Suspense } from "react";
import { Ready } from "@/components/AppShell";
import { ReachOutView } from "@/components/ReachOutView";

export const metadata: Metadata = { title: "Reach out · VDSA Job Tracker" };

export default function ReachOutPage() {
  return (
    <Ready>
      <Suspense>
        <ReachOutView />
      </Suspense>
    </Ready>
  );
}
