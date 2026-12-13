import type { Metadata } from "next";
import { Suspense } from "react";
import { Ready } from "@/components/AppShell";
import { TailorStart } from "@/components/TailorStart";

export const metadata: Metadata = { title: "Tailor resume · VDSA Job Tracker" };

export default function TailorPage() {
  return (
    <Ready>
      <Suspense>
        <TailorStart />
      </Suspense>
    </Ready>
  );
}
