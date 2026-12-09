import type { Metadata } from "next";
import { Ready } from "@/components/AppShell";
import { FeedView } from "@/components/FeedView";

export const metadata: Metadata = { title: "Job feed · VDSA Job Tracker" };

export default function FeedPage() {
  return (
    <Ready>
      <FeedView />
    </Ready>
  );
}
