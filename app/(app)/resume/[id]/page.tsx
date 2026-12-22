import type { Metadata } from "next";
import { Suspense } from "react";
import { Ready } from "@/components/AppShell";
import { ResumeIDE } from "@/components/ide/ResumeIDE";

export const metadata: Metadata = { title: "Resume IDE · VDSA Job Tracker" };

export default function ResumeBuilderPage() {
  return (
    <Ready>
      <Suspense>
        <ResumeIDE />
      </Suspense>
    </Ready>
  );
}
