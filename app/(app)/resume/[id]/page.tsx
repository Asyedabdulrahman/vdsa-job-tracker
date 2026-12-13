import type { Metadata } from "next";
import { Suspense } from "react";
import { Ready } from "@/components/AppShell";
import { ResumeBuilder } from "@/components/ResumeBuilder";

export const metadata: Metadata = { title: "Resume builder · VDSA Job Tracker" };

export default function ResumeBuilderPage() {
  return (
    <Ready>
      <Suspense>
        <ResumeBuilder />
      </Suspense>
    </Ready>
  );
}
