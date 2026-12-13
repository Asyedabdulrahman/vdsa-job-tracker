import type { Metadata } from "next";
import { Suspense } from "react";
import { Ready } from "@/components/AppShell";
import { ResumeView } from "@/components/ResumeView";

export const metadata: Metadata = { title: "Resume · VDSA Job Tracker" };

export default function ResumePage() {
  return (
    <Ready>
      <Suspense>
        <ResumeView />
      </Suspense>
    </Ready>
  );
}
